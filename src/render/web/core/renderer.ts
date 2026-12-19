// The web backend's core: reconciles the widget IR into the DOM on each node's stable key, owns the state
// store, the agent channel (!after / ?before events), escaped-block health, and stacks behaviors.
// It names no component and no behavior: those are modules in ../components and ../traits that register.

import type { IR, IRNode } from "../../../lang/ir"
import { evalExpr, evalValue, fmt, isExpr, type Scope } from "../../../lang/eval"
import { TONES } from "../../../lang/vocab"
import { Store } from "./store"
import { cssKey, styleSheetFor, tokenDecls } from "./style"
import { componentImpl, elementTrait, isGroupTrait, propWrappersFor, type Built, type Ctx, type Entry, type TraitArgs } from "./registry"
import { cssProblems, jsonProblem } from "../escapes/validate"
import { logicWorker, watchdogLimit } from "../escapes/sandbox"
import { watchdog } from "../escapes/watchdog"

export type { Ctx, Entry } from "./registry"

export interface AgentEvent {
  kind: "after" | "before"
  action: string
  node: string
  type: string
  line: number
  value?: unknown
  item?: unknown
  state: Record<string, unknown>
  at: number
}

/**
 * An escaped block that failed in the real render: a WGSL compile, pipeline or draw error, a canvas or
 * logic script that threw, a Vega-Lite spec that didn't parse, compile or find its fields. A component can
 * report its own problem the same way (a chart bound to a collection that doesn't exist, a video with no
 * src): then `block` is the component's type. It goes to the agent on the same channel as a user's actions
 * (`ui.escape_error`), so it can fix the block or the line.
 */
export interface EscapeError {
  block: "shader" | "canvas" | "logic" | "chart" | "html" | "json" | "style" | "data" | (string & {})
  /** the IR node's key */
  nodeId: string
  /** the line inside the fence, when the error says */
  line?: number
  /** the Jot line of the element that owns the fence (or of the component) */
  nodeLine: number
  message: string
  at: number
}

export type EscapeState = "pending" | "ok" | "error" | "unsupported"

export interface RendererHooks {
  emit(ev: AgentEvent): void
  approve(ev: AgentEvent): Promise<boolean>
  status?(s: { node: string; kind: string; ok: boolean; message?: string }): void
  /** an escaped block failed (or failed again with a new message) */
  escapeError?(e: EscapeError): void
  /** a toast, an announcement: things the host may show outside the widget */
  notify?(n: { kind: string; text: string; tone?: string }): void
}

/** `owned`: tied to a node's lifecycle (dropped by its cleanups); else dropped once its element has left the page. */
type Updater = { el: Element; fn: () => void; owned: boolean; seen: boolean }
type Pending = { el: Element; fn: () => (() => void) | void; stop?: (() => void) | void; tries: number; dead: boolean }
/** `nodeId`: the IR key it reports as, when the record's own key differs (a component's, per collection item) */
type EscapeRec = { block: EscapeError["block"]; nodeLine: number; source: string; state: EscapeState; error?: EscapeError; nodeId?: string }

/** Layout types whose children are items when they carry group traits or a collection. */
const CONTAINERS = new Set(["row", "col", "grid", "stack", "list", "wrap"])

export class WebRenderer {
  readonly el: HTMLElement
  readonly store = new Store()
  readonly scopeId = `jot${Math.random().toString(36).slice(2, 8)}`
  /** shared bag for modules (toggle anchors, sort bookkeeping, overlay hosts) */
  readonly shared = new Map<string, unknown>()
  /** ids a person (or the logic) changed; defaults no longer follow the stream for them */
  readonly touched = new Set<string>()
  private cache = new Map<string, Entry>()
  private seen = new Set<string>()
  private updaters = new Set<Updater>()
  private styleEl: HTMLStyleElement
  private userStyle: HTMLStyleElement
  ir?: IR
  private logic?: { worker: Worker; source: string; stop?: () => void }
  /** sandboxes that hear state, events and theme colors (canvas workers, shaders) */
  readonly sinks = new Set<{ state?(s: Record<string, unknown>): void; event?(action: string, payload: unknown): void; colors?(c: Record<string, string>): void }>()
  private colorsCache: Record<string, string> | null = null
  private dataSeeded = new Set<string>()
  private escapes = new Map<string, EscapeRec>()
  private logicBlocks: { key: string; line: number; start: number; lines: number; source: string }[] = []
  /** the cleanups of the node being built or reconciled now (a watch registered meanwhile is tied to it) */
  private building: (() => void)[][] = []
  /** run-once-connected callbacks waiting for their element to reach the document */
  private pendingConnect: Pending[] = []
  private connectFrame = 0
  /** children a behavior added to a node's element: reconcile leaves them in place */
  private ownedEls = new WeakSet<Element>()
  /** CSS properties a behavior took over on an element: style tokens stop writing them */
  private styleClaims = new WeakMap<Element, Map<string, number>>()
  private styleRestore = new WeakMap<Element, (() => void)[]>()
  /** defaults components seeded at mount, kept while the compiled default stays what it was */
  private seeds = new Map<string, { from: string; value: unknown }>()

  constructor(
    host: HTMLElement,
    readonly hooks: RendererHooks,
  ) {
    this.el = document.createElement("div")
    this.el.className = `jot-root ${this.scopeId}`
    this.styleEl = document.createElement("style")
    this.userStyle = document.createElement("style")
    host.append(this.styleEl, this.userStyle, this.el)
    this.store.subscribe((changed) => this.onStore(changed))
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => this.onTheme())
  }

  // ------------------------------------------------------------------ theme

  onTheme() {
    this.colorsCache = null
    const colors = this.colors()
    this.sinks.forEach((s) => s.colors?.(colors))
    // nodes that read colors at build time rebuild
    for (const [k, e] of this.cache) {
      if (e.data?.themed) {
        e.cleanups.forEach((c) => c())
        this.cache.delete(k)
      }
    }
    if (this.ir) this.render(this.ir)
  }

  colors(): Record<string, string> {
    if (this.colorsCache) return this.colorsCache
    const cs = getComputedStyle(this.el)
    const out: Record<string, string> = {}
    for (const t of TONES) {
      out[t] = cs.getPropertyValue(`--c-${t}`).trim()
      out[`${t}-soft`] = cs.getPropertyValue(`--c-${t}-soft`).trim()
    }
    for (const k of ["fg", "fg-2", "fg-3", "bg", "surface", "surface-2", "line"]) out[k] = cs.getPropertyValue(`--${k}`).trim()
    out.muted = out["fg-3"]
    this.colorsCache = out
    return out
  }

  // ------------------------------------------------------------------ lifecycle

  scope(ctx: Ctx): Scope {
    return { state: this.store.values, item: ctx.item?.() }
  }

  destroy() {
    for (const e of this.cache.values()) e.cleanups.forEach((c) => c())
    this.cache.clear()
    this.updaters.clear()
    this.pendingConnect = []
    cancelAnimationFrame(this.connectFrame)
    this.logic?.worker.terminate()
    this.el.remove()
    this.styleEl.remove()
    this.userStyle.remove()
  }

  /** Render (or re-render) a whole IR. Cheap enough to call on every streamed token. */
  render(ir: IR) {
    this.ir = ir
    // defaults follow the stream (a half-written `=5` was `=`) until someone changes the value
    const seeded: Record<string, unknown> = {}
    for (const [id, ent] of Object.entries(ir.state)) {
      if (this.touched.has(id)) continue
      let d = ent.default
      // a default a component seeded (seedDefault) stands while the compiled one is still what it replaced
      const seed = this.seeds.get(id)
      if (seed && seed.from === JSON.stringify(d ?? null)) d = seed.value as typeof d
      else if (seed) this.seeds.delete(id)
      if (d === null || d === undefined) continue
      if (!Object.is(this.store.values[id], d)) {
        if (id in this.store.values) this.store.set(id, d)
        else this.store.values[id] = seeded[id] = d
      }
    }
    for (const [name, rows] of Object.entries(ir.data)) {
      if (this.dataSeeded.has(name)) continue
      this.dataSeeded.add(name)
      this.store.values[name] = seeded[name] = rows.map((r, i) =>
        r && typeof r === "object" && !("id" in (r as object)) ? { id: `r${i}`, ...(r as object) } : r,
      )
    }
    // state that first appears mid-stream reaches the sandboxes already running (a canvas above its slider)
    if (Object.keys(seeded).length) {
      this.logic?.worker.postMessage({ t: "state", state: this.plain(seeded) })
      this.sinks.forEach((s) => s.state?.(seeded))
    }
    this.styleEl.textContent = styleSheetFor(ir.nodes)
    this.seen = new Set()
    this.reconcile(this.el, ir.nodes, { prefix: "" })
    for (const [k, e] of this.cache) {
      if (!this.seen.has(k)) {
        e.cleanups.forEach((c) => c())
        this.cache.delete(k)
      }
    }
    this.runFences(ir)
    this.runUpdaters()
    this.flushConnected()
  }

  /** Style fences are scoped to the widget; logic fences run together in one sandboxed worker. */
  private runFences(ir: IR) {
    const css: string[] = []
    const logicNodes: IRNode[] = []
    const styleNodes: IRNode[] = []
    const dataNodes: IRNode[] = []
    const walk = (n: IRNode) => {
      if (n.type === "data" && n.escape?.complete) dataNodes.push(n)
      if (n.type === "style" && n.escape?.complete) {
        css.push(n.escape.source)
        styleNodes.push(n)
      }
      if (n.type === "logic" && n.escape?.complete) logicNodes.push(n)
      n.children.forEach(walk)
    }
    ir.nodes.forEach(walk)
    this.userStyle.textContent = css.length ? `@scope (.${this.scopeId}) {\n${css.join("\n")}\n}` : ""
    // CSS the browser would drop silently is this block's error
    for (const [k, rec] of this.escapes) if ((rec.block === "style" && !styleNodes.some((n) => n.key === k)) || (rec.block === "data" && !dataNodes.some((n) => n.key === k))) this.escapes.delete(k)
    // a data fence that doesn't parse leaves its collection empty: that's the block's error
    for (const n of dataNodes) {
      const prev = this.escapes.get(n.key)
      if (prev && prev.source === n.escape!.source) continue
      this.escapes.set(n.key, { block: "data", nodeLine: n.line, source: n.escape!.source, state: "pending" })
      const bad = jsonProblem(n.escape!.source)
      if (bad) this.escapeFailed(n.key, `@${n.bind}: ${bad.message}`, bad.line)
      else this.escapeOk(n.key)
    }
    for (const n of styleNodes) {
      const prev = this.escapes.get(n.key)
      if (prev && prev.source === n.escape!.source) continue
      this.escapes.set(n.key, { block: "style", nodeLine: n.line, source: n.escape!.source, state: "pending" })
      const problems = cssProblems(n.escape!.source)
      if (problems.length) this.escapeFailed(n.key, problems.map((p) => (p.line ? `line ${p.line}: ${p.message}` : p.message)).join("; "), problems[0].line)
      else this.escapeOk(n.key)
    }
    const source = logicNodes.map((n) => n.escape!.source).join("\n;\n")
    if (source && this.logic?.source !== source) {
      // the blocks run as one script: remember where each starts, so an error maps back to its fence
      let start = 1
      for (const b of this.logicBlocks) this.escapes.delete(b.key)
      this.logicBlocks = logicNodes.map((n) => {
        const lines = n.escape!.source.split("\n").length
        const b = { key: n.key, line: n.line, start, lines, source: n.escape!.source }
        start += lines + 1
        this.escapes.set(n.key, { block: "logic", nodeLine: n.line, source: b.source, state: "pending" })
        return b
      })
      this.startLogic(source)
    } else if (!source && this.logicBlocks.length) {
      for (const b of this.logicBlocks) this.escapes.delete(b.key)
      this.logicBlocks = []
      this.logic?.worker.terminate()
      this.logic = undefined
    }
  }

  private startLogic(source: string) {
    this.logic?.stop?.()
    this.logic?.worker.terminate()
    const worker = logicWorker()
    worker.onmessage = (e) => {
      const m = e.data
      if (m.t === "set") {
        this.touched.add(m.id)
        this.store.set(m.id, m.v)
      } else if (m.t === "error") {
        this.hooks.status?.({ node: "logic", kind: "logic", ok: false, message: m.message })
        const b = this.logicBlocks.find((x) => m.line && m.line >= x.start && m.line < x.start + x.lines) ?? this.logicBlocks[0]
        if (b) this.escapeFailed(b.key, m.message, m.line && m.line >= b.start ? m.line - b.start + 1 : undefined)
      } else if (m.t === "ready") {
        this.hooks.status?.({ node: "logic", kind: "logic", ok: true })
        for (const b of this.logicBlocks) this.escapeOk(b.key)
      }
    }
    worker.onerror = (e) => {
      e.preventDefault()
      const b = this.logicBlocks[0]
      if (b) this.escapeFailed(b.key, e.message || "the logic script crashed")
    }
    worker.postMessage({ t: "start", source, state: this.plainState() })
    const stop = watchdog(worker, (message) => {
      const b = this.logicBlocks[0]
      if (b) this.escapeFailed(b.key, message)
    }, watchdogLimit())
    this.logic = { worker, source, stop }
  }

  // ------------------------------------------------------------------ escaped blocks

  /** Register a complete escaped block; returns a reporter the block calls as it compiles, runs or fails. */
  trackEscape(n: IRNode, block: EscapeError["block"], cleanups: (() => void)[]) {
    const rec: EscapeRec = { block, nodeLine: n.line, source: n.escape?.source ?? "", state: "pending" }
    this.escapes.set(n.key, rec)
    cleanups.push(() => {
      if (this.escapes.get(n.key) === rec) this.escapes.delete(n.key)
    })
    return {
      ok: () => {
        if (this.escapes.get(n.key) !== rec) return
        this.hooks.status?.({ node: n.key, kind: block, ok: true })
        this.escapeOk(n.key)
      },
      fail: (message: string, line?: number) => {
        if (this.escapes.get(n.key) !== rec) return
        this.hooks.status?.({ node: n.key, kind: block, ok: false, message })
        this.escapeFailed(n.key, message, line)
      },
      unsupported: (message: string) => {
        if (this.escapes.get(n.key) !== rec) return
        rec.state = "unsupported"
        this.hooks.status?.({ node: n.key, kind: block, ok: false, message })
      },
      current: () => this.escapes.get(n.key) === rec,
    }
  }

  private escapeFailed(key: string, message: string, line?: number) {
    const st = this.escapes.get(key)
    if (!st) return
    if (st.state === "error" && st.error?.message === message) return
    st.state = "error"
    st.error = { block: st.block, nodeId: st.nodeId ?? key, line, nodeLine: st.nodeLine, message, at: Date.now() }
    this.hooks.escapeError?.(st.error)
  }

  /**
   * A component's own error channel (not a fenced block): a chart bound to a collection that doesn't exist,
   * a video or image with no src. `fail` reports the problem to the agent on the same path as a failed block
   * (`{ block, nodeId, line, nodeLine, message }`, `block` being the component's type); `clear` takes it back
   * once the problem is gone. It ends with the node (its cleanups).
   */
  reportFor(n: IRNode, ctx: Ctx, cleanups: (() => void)[]) {
    const key = `component:${ctx.prefix}${n.key}`
    const rec: EscapeRec = { block: n.type, nodeLine: n.line, source: "", state: "ok", nodeId: n.key }
    let live = true
    cleanups.push(() => {
      live = false
      if (this.escapes.get(key) === rec) this.escapes.delete(key)
    })
    return {
      fail: (message: string, line?: number) => {
        if (!live) return
        if (this.escapes.get(key) !== rec) this.escapes.set(key, rec)
        this.hooks.status?.({ node: n.key, kind: n.type, ok: false, message })
        this.escapeFailed(key, message, line)
      },
      clear: () => {
        if (this.escapes.get(key) !== rec) return
        this.escapes.delete(key)
        rec.state = "ok"
        rec.error = undefined
        this.hooks.status?.({ node: n.key, kind: n.type, ok: true })
      },
    }
  }

  private escapeOk(key: string) {
    const st = this.escapes.get(key)
    // a block that already failed stays failed (a later frame can't undo a throw)
    if (st && st.state === "pending") st.state = "ok"
  }

  /** The escaped blocks that failed in this render, in source order. */
  escapeErrors(): EscapeError[] {
    // one per node and message (a component in every row of a collection reports once)
    const seen = new Set<string>()
    return [...this.escapes.values()]
      .filter((e) => e.state === "error" && e.error)
      .map((e) => e.error!)
      .filter((e) => {
        const k = `${e.nodeId}\n${e.message}`
        if (seen.has(k)) return false
        seen.add(k)
        return true
      })
      .sort((a, b) => a.nodeLine - b.nodeLine)
  }

  /** Each complete escaped block, its state and its source (the agent's repair prompt quotes the failing ones). */
  escapeStates() {
    return [...this.escapes.entries()].map(([key, e]) => ({ nodeId: e.nodeId ?? key, block: e.block, nodeLine: e.nodeLine, state: e.state, source: e.source }))
  }

  /**
   * Resolves once every escaped block has compiled, started or failed (or the timeout passes), then
   * waits `grace` more for the errors that only show when a frame runs or a timer fires.
   */
  async settled(timeout = 8000, grace = 1500) {
    const t = performance.now()
    while (performance.now() - t < timeout && [...this.escapes.values()].some((e) => e.state === "pending")) await new Promise((r) => setTimeout(r, 100))
    await new Promise((r) => setTimeout(r, grace))
  }

  // ------------------------------------------------------------------ state

  plain<T>(v: T): T {
    try {
      return structuredClone(v)
    } catch {
      return JSON.parse(JSON.stringify(v ?? null))
    }
  }

  plainState() {
    return this.plain(this.store.values)
  }

  /** Set a state value as a person's change (defaults stop following the stream for it). */
  setState(id: string, v: unknown) {
    this.touched.add(id)
    this.store.set(id, v)
  }

  private onStore(changed: Set<string>) {
    const snapshot: Record<string, unknown> = {}
    for (const k of changed) snapshot[k] = this.store.values[k]
    this.logic?.worker.postMessage({ t: "state", state: this.plain(snapshot) })
    this.sinks.forEach((s) => s.state?.(snapshot))
    this.runUpdaters()
  }

  private runUpdaters() {
    for (const u of this.updaters) {
      if (!u.el.isConnected) {
        // an owned updater waits (its element may be built but not attached yet, or hidden away by its
        // component) until its node's cleanup drops it; an unowned one goes once its element has left the page
        if (!u.owned && u.seen) this.updaters.delete(u)
        continue
      }
      u.seen = true
      try {
        u.fn()
      } catch {}
    }
  }

  /**
   * Run `fn` now and again whenever state changes, while `el` is part of the widget. The updater lives as
   * long as the node being built (or reconciled) when it's registered, or as long as `owner` (cleanups) says;
   * one registered outside any node goes once its element has been on the page and left it.
   */
  watch(el: Element, fn: () => void, owner?: (() => void)[]) {
    const list = owner ?? this.building[this.building.length - 1]
    const u: Updater = { el, fn, owned: !!list, seen: false }
    this.updaters.add(u)
    list?.push(() => this.updaters.delete(u))
    try {
      fn()
    } catch {}
  }

  /** How many updaters are live (a check that re-renders don't leak them). */
  updaterCount() {
    return this.updaters.size
  }

  /** Run `body` with `cleanups` as the owner of anything it registers (watches, connected callbacks). */
  private within<T>(cleanups: (() => void)[], body: () => T): T {
    this.building.push(cleanups)
    try {
      return body()
    } finally {
      this.building.pop()
    }
  }

  // ------------------------------------------------------------------ element lifecycle (for behaviors)

  /** Run `fn` once `el` is in the document (now, if it is); its cleanup joins `cleanups`. */
  whenConnected(el: Element, fn: () => (() => void) | void, cleanups: (() => void)[]) {
    const p: Pending = { el, fn, tries: 0, dead: false }
    cleanups.push(() => {
      p.dead = true
      if (typeof p.stop === "function") p.stop()
    })
    if (el.isConnected) p.stop = fn()
    else {
      this.pendingConnect.push(p)
      // the render that builds it connects it; anything still out (a popup's content) is retried per frame
      cancelAnimationFrame(this.connectFrame)
      this.connectFrame = requestAnimationFrame(() => this.flushConnected())
    }
  }

  private flushConnected() {
    if (!this.pendingConnect.length) return
    const later: Pending[] = []
    for (const p of this.pendingConnect) {
      if (p.dead) continue
      if (p.el.isConnected) {
        try {
          p.stop = p.fn()
        } catch {}
      } else if (++p.tries < 600) later.push(p)
    }
    this.pendingConnect = later
    cancelAnimationFrame(this.connectFrame)
    if (later.length) this.connectFrame = requestAnimationFrame(() => this.flushConnected())
  }

  /** Put a behavior's own element in `host` and keep it there: reconcile never removes it. */
  own(host: HTMLElement, child: Element) {
    this.ownedEls.add(child)
    if (child.parentNode !== host) host.append(child)
    return () => {
      this.ownedEls.delete(child)
      child.remove()
    }
  }

  isOwned(el: Element) {
    return this.ownedEls.has(el)
  }

  /** A behavior takes CSS properties of `el` over: style tokens stop writing them until it hands them back. */
  claimStyle(el: Element, props: string[]) {
    let m = this.styleClaims.get(el)
    if (!m) this.styleClaims.set(el, (m = new Map()))
    for (const p of props) m.set(p, (m.get(p) ?? 0) + 1)
    let held = true
    return () => {
      if (!held) return
      held = false
      for (const p of props) {
        const c = (m!.get(p) ?? 1) - 1
        if (c > 0) m!.set(p, c)
        else m!.delete(p)
      }
      // what the tokens say comes back
      this.styleRestore.get(el)?.forEach((f) => f())
    }
  }

  /**
   * A component seeds its #id's default at mount (a page starts at 1, a list-valued control starts as a
   * list, a flag word isn't a value). It's written now unless someone changed the value or the node is a
   * collection item's, and later renders keep it while the compiled default is still the one it replaced.
   */
  seedDefault(n: IRNode, ctx: Ctx, value: unknown) {
    const id = n.id
    if (!id || ctx.item || this.touched.has(id)) return
    this.seeds.set(id, { from: JSON.stringify(this.ir?.state[id]?.default ?? null), value })
    if (!Object.is(this.store.values[id], value)) this.store.set(id, value)
  }

  // ------------------------------------------------------------------ reconcile

  reconcile(container: HTMLElement, nodes: IRNode[], ctx: Ctx) {
    const els: HTMLElement[] = []
    for (const n of nodes) {
      if (n.type === "data" || n.type === "def") continue
      const el = this.ensure(n, ctx)
      if (el) els.push(el)
    }
    this.place(container, els)
  }

  /** Put `els` in order in `container` and drop any other child, except those a behavior owns. */
  place(container: HTMLElement, els: HTMLElement[]) {
    let cur = container.firstElementChild
    for (const el of els) {
      while (cur && cur !== el && this.ownedEls.has(cur)) cur = cur.nextElementSibling
      if (cur === el) cur = el.nextElementSibling
      else container.insertBefore(el, cur)
    }
    if (container.children.length <= els.length) return
    const want = new Set<Element>(els)
    for (const c of Array.from(container.children)) if (!want.has(c) && !this.ownedEls.has(c)) c.remove()
  }

  /** A node draws its children as items: it repeats them per `@collection` row, or stacks group behaviors on them. */
  isItemHost(n: IRNode) {
    const impl = componentImpl(n.type)
    if (impl?.ownsChildren || impl?.reconcile) return false
    if (n.bind && (CONTAINERS.has(n.type) || !impl)) return true
    return CONTAINERS.has(n.type) && n.traits.some(isGroupTrait)
  }

  private sig(n: IRNode, ctx: Ctx) {
    return JSON.stringify(this.drawnFrom(n, false)) + (ctx.itemKey ?? "")
  }

  /**
   * What a node is drawn from. A component that draws its own children draws them from its whole subtree, so all
   * of it counts: an item streaming into a listbox's last `section`, two levels down, rebuilds the listbox.
   */
  private drawnFrom(n: IRNode, whole: boolean): Record<string, unknown> {
    const { children, ...rest } = n
    const r: Record<string, unknown> = { ...rest }
    const impl = componentImpl(n.type)
    if (whole || impl?.ownsChildren) r.kids = children.map((c) => this.drawnFrom(c, true))
    else if (this.isItemHost(n)) r.kids = children.map((c) => c.key)
    if (impl?.sig) r.extra = impl.sig(n, this)
    return r
  }

  private ensure(n: IRNode, ctx: Ctx): HTMLElement | null {
    const fullKey = ctx.prefix + n.key
    const sig = this.sig(n, ctx)
    let entry = this.cache.get(fullKey)
    if (!entry || entry.sig !== sig) {
      entry?.cleanups.forEach((c) => c())
      const cleanups: (() => void)[] = []
      let built: Built
      try {
        built = this.build(n, ctx, cleanups)
      } catch (e) {
        // a component that throws draws as a marked box, never takes the widget down
        const box = document.createElement("div")
        box.className = "jot-broken"
        box.textContent = `${n.type}: ${(e as Error).message}`
        built = { el: box }
        this.hooks.status?.({ node: n.key, kind: n.type, ok: false, message: (e as Error).message })
      }
      entry = { sig, el: built.el, host: built.host, cleanups, node: n, data: {} }
      this.cache.set(fullKey, entry)
      built.el.dataset.key = n.key
      built.el.dataset.type = n.type
      built.el.classList.add(`k-${cssKey(n.key)}`)
      if (n.partial) built.el.classList.add("jot-partial")
      const ent = entry
      this.within(cleanups, () => {
        if (built.styleEl && built.styleEl !== built.el) {
          const outer: typeof n.style.base = {}
          const inner: typeof n.style.base = {}
          for (const [k, v] of Object.entries(n.style.base)) {
            inner[k] = v
            if (SIZE_TOKENS.has(k)) outer[k] = v
          }
          this.applyBaseStyle(built.el, n, ctx, outer)
          this.applyBaseStyle(built.styleEl, n, ctx, inner)
        } else this.applyBaseStyle(built.el, n, ctx)
        this.wrapProps(ent, n, ctx)
        this.attachTraits(ent, n, ctx)
      })
    }
    entry.node = n
    this.seen.add(fullKey)
    const impl = componentImpl(n.type)
    const ent = entry
    this.within(entry.cleanups, () => {
      if (this.isItemHost(n)) this.reconcileItems(ent, n, ctx)
      else if (impl?.reconcile) impl.reconcile({ entry: ent, n, ctx, r: this })
      else if (ent.host && !impl?.ownsChildren) this.reconcile(ent.host, n.children, ctx)
    })
    return entry.outer ?? entry.el
  }

  private build(n: IRNode, ctx: Ctx, cleanups: (() => void)[]): Built {
    return this.within(cleanups, () => {
      if (this.isItemHost(n) && n.traits.some(isGroupTrait)) {
        const group = componentImpl("__group")!
        return group.build({ n, ctx, r: this, cleanups })
      }
      const impl = componentImpl(n.type) ?? componentImpl("__unknown")!
      return impl.build({ n, ctx, r: this, cleanups })
    })
  }

  /** Props any element can carry that wrap it (`tip:`): each registered wrapper gets the element so far. */
  private wrapProps(entry: Entry, n: IRNode, ctx: Ctx) {
    let outer = entry.el
    for (const [prop, w] of propWrappersFor(n)) {
      try {
        outer = w.wrap({ el: outer, n, ctx, r: this, cleanups: entry.cleanups }) ?? outer
      } catch (e) {
        this.hooks.status?.({ node: n.key, kind: `${prop}:`, ok: false, message: (e as Error).message })
      }
    }
    if (outer !== entry.el) entry.outer = outer
  }

  private traitArgs(entry: Entry, n: IRNode, ctx: Ctx): TraitArgs {
    const el = entry.el
    return {
      el,
      n,
      ctx,
      r: this,
      entry,
      whenConnected: (fn) => this.whenConnected(el, fn, entry.cleanups),
      own: (child, host = el) => this.own(host, child),
      claimStyle: (...props) => this.claimStyle(el, props),
    }
  }

  private attachTraits(entry: Entry, n: IRNode, ctx: Ctx) {
    for (const t of n.traits) {
      const impl = elementTrait(t)
      if (!impl) continue
      try {
        const args = this.traitArgs(entry, n, ctx)
        const stop = impl.attach(args)
        if (stop) entry.cleanups.push(stop)
        const connected = impl.connected
        if (connected) this.whenConnected(entry.el, () => connected(args), entry.cleanups)
      } catch (e) {
        this.hooks.status?.({ node: n.key, kind: `+${t}`, ok: false, message: (e as Error).message })
      }
    }
  }

  /** A node's rows: its `@collection` (sorted by `sort:` when asked), or its children as static items. */
  itemsOf(n: IRNode, ctx: Ctx): { key: string; nodes: IRNode[]; ctx: Ctx }[] {
    if (!n.bind) {
      const items = n.children.filter((c) => c.type !== "data" && c.type !== "def").map((c) => ({ key: c.key, nodes: [c], ctx }))
      // a static group someone reordered keeps that order
      const order = this.shared.get(`order:${ctx.prefix}${n.key}`) as string[] | undefined
      if (order) items.sort((a, b) => (order.indexOf(a.key) + 1 || 1e9) - (order.indexOf(b.key) + 1 || 1e9))
      return items
    }
    const rows = this.rows(n)
    return rows.map((r, i) => {
      const key = String((r as any)?.id ?? i)
      return {
        key,
        nodes: n.children,
        ctx: {
          prefix: `${ctx.prefix}${n.key}/${key}/`,
          item: () => (((this.store.get(n.bind!) as any[]) ?? []).find((x) => String(x?.id ?? "") === key) ?? r) as Record<string, unknown>,
          itemKey: key,
          itemIndex: i,
          collection: n.bind,
        },
      }
    })
  }

  /** The bound collection, applying `sort:#id` / `sort:field` and `filter:#id` (a substring over the row's text). */
  rows(n: IRNode): any[] {
    if (!n.bind) return []
    let rows = (this.store.get(n.bind) as any[]) ?? []
    if (!Array.isArray(rows)) rows = []
    const sortV = n.props.sort
    const sortBy = isExpr(sortV) && sortV.k === "state" ? this.store.get(sortV.id) : sortV
    const applied = this.shared.get(`sort:${n.key}`)
    if (typeof sortBy === "string" && sortBy && applied !== sortBy) {
      this.shared.set(`sort:${n.key}`, sortBy)
      const desc = sortBy.startsWith("-") || /rating|score|stars|votes|likes/.test(sortBy)
      const field = sortBy.replace(/^-/, "")
      rows = [...rows].sort((a, b) => {
        const x = a?.[field]
        const y = b?.[field]
        const c = typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""))
        return desc ? -c : c
      })
      // the sorted order becomes the order (so a later drag starts from what's shown)
      queueMicrotask(() => this.store.set(n.bind!, rows))
    }
    const filterV = n.props.filter
    const q = isExpr(filterV) ? evalValue(filterV, { state: this.store.values }) : filterV
    if (typeof q === "string" && q.trim()) {
      const needle = q.trim().toLowerCase()
      rows = rows.filter((r) => JSON.stringify(Object.values(r ?? {})).toLowerCase().includes(needle))
    }
    const limit = Number(evalValue(n.props.limit, { state: this.store.values }))
    if (Number.isFinite(limit) && limit > 0) rows = rows.slice(0, limit)
    return rows
  }

  /** Each item gets a wrapper (`jot-item`, a part of the group primitive when behaviors are stacked). */
  reconcileItems(entry: Entry, n: IRNode, ctx: Ctx) {
    const el = entry.host ?? entry.el
    const grouped = n.traits.some(isGroupTrait)
    const render = () => {
      n = entry.node
      const items = this.itemsOf(n, ctx)
      const els: HTMLElement[] = []
      for (const it of items) {
        const k = `${ctx.prefix}${n.key}#${it.key}`
        let ent = this.cache.get(k)
        if (!ent) {
          const li = document.createElement(grouped ? "jot-item" : "div") as HTMLElement
          li.setAttribute("value", it.key)
          li.className = `jot-item k-${cssKey(n.key)}-item`
          if (!grouped && n.type === "list") li.setAttribute("role", "listitem")
          const inner = document.createElement("div")
          inner.className = "jot-item-body"
          li.append(inner)
          ent = { sig: "", el: li, host: inner, cleanups: [], node: n, data: {} }
          this.cache.set(k, ent)
          // a bound checkbox's field shows as the item's checked state (`> item :checked …`)
          const cb = findBoundToggle(n.children)
          if (cb && it.ctx.item) {
            const itemOf = it.ctx.item
            this.watch(li, () => li.toggleAttribute("data-checked", !!itemOf()?.[cb]), ent.cleanups)
          }
        }
        this.seen.add(k)
        this.reconcile(ent.host!, it.nodes, it.ctx)
        els.push(ent.el)
      }
      ;(el as any).value = items.map((i) => i.key)
      this.place(el, els)
      // forget items that left the collection
      const prefix = `${ctx.prefix}${n.key}#`
      const live = new Set(items.map((x) => x.key))
      for (const [k, e] of this.cache) {
        if (k.startsWith(prefix) && !k.slice(prefix.length).includes("/") && !live.has(k.slice(prefix.length))) {
          e.cleanups.forEach((c) => c())
          this.cache.delete(k)
        }
      }
    }
    const d = entry.data!
    if (!d.itemsWatch) {
      d.itemsWatch = true
      let last: unknown[] = []
      this.watch(el, () => {
        const node = entry.node
        const deps = [
          node.bind ? this.store.get(node.bind) : null,
          isExpr(node.props.sort) ? evalValue(node.props.sort, { state: this.store.values }) : node.props.sort,
          isExpr(node.props.filter) ? evalValue(node.props.filter, { state: this.store.values }) : node.props.filter,
          isExpr(node.props.limit) ? evalValue(node.props.limit, { state: this.store.values }) : node.props.limit,
        ]
        if (deps.some((x, i) => x !== last[i]) || d.dirty) {
          d.dirty = false
          render()
          last = [node.bind ? this.store.get(node.bind) : null, ...deps.slice(1)]
        }
      })
    } else render()
  }

  // ------------------------------------------------------------------ helpers for components

  /**
   * The node's style tokens on its element. Each declaration is written when its value changes (static
   * tokens once), never over a property a behavior claimed (claimStyle), so a state change doesn't undo
   * what a behavior set (a resize's width).
   */
  applyBaseStyle(el: HTMLElement, n: IRNode, ctx: Ctx, base = n.style.base) {
    const keys = Object.keys(base)
    if (!keys.length) return
    const written = new Map<string, string>()
    const apply = (force = false) => {
      const scope = this.scope(ctx)
      const claimed = this.styleClaims.get(el)
      for (const [k, raw] of Object.entries(base)) {
        const v = evalValue(raw, scope)
        if (v === undefined) continue
        const { css, attrs } = tokenDecls(k, v, n.type)
        for (const [p, val] of Object.entries(css)) {
          if (claimed?.has(p) || (!force && written.get(p) === val)) continue
          written.set(p, val)
          el.style.setProperty(p, val)
        }
        for (const [a, val] of Object.entries(attrs)) {
          if (!force && written.get(`@${a}`) === val) continue
          written.set(`@${a}`, val)
          el.setAttribute(a, val)
        }
      }
    }
    // a behavior that hands a property back gets the token's value again
    const restores = this.styleRestore.get(el) ?? []
    restores.push(() => apply(true))
    this.styleRestore.set(el, restores)
    if (keys.some((k) => isExpr(base[k]))) this.watch(el, () => apply())
    else apply()
  }

  /** Set an element's text, leaving any children a behavior owns in place. */
  private setText(el: HTMLElement, s: string) {
    const kept = Array.from(el.children).filter((c) => this.ownedEls.has(c))
    if (!kept.length) {
      if (el.textContent !== s) el.textContent = s
      return
    }
    let t = el.firstChild
    if (!(t instanceof Text)) el.prepend((t = document.createTextNode("")))
    if ((t as Text).data !== s) (t as Text).data = s
    for (const c of Array.from(el.childNodes)) if (c !== t && !(c instanceof Element && this.ownedEls.has(c))) c.remove()
  }

  /** Keep an element's text equal to the node's text (or value), live. */
  text(el: HTMLElement, n: IRNode, ctx: Ctx, fallback = "") {
    const e = n.text ?? n.value
    if (!e) {
      this.setText(el, fallback)
      return
    }
    this.watch(el, () => {
      const v = evalExpr(e, this.scope(ctx))
      this.setText(el, typeof v === "string" ? v : fmt(v))
    })
  }

  /** Keep a text node bound to any expression or value. */
  bindText(el: HTMLElement, v: unknown, ctx: Ctx) {
    this.watch(el, () => {
      const x = isExpr(v) ? evalExpr(v, this.scope(ctx)) : v
      this.setText(el, typeof x === "string" ? x : fmt(x))
    })
  }

  /** The node's label string now (its first string), or a fallback. */
  label(n: IRNode, ctx: Ctx, fallback = "") {
    const v = n.text ? evalExpr(n.text, this.scope(ctx)) : undefined
    return typeof v === "string" && v ? v : fallback
  }

  /** An accessible name: `label:` if given, else its text, else its id or type. */
  ariaName(n: IRNode, ctx: Ctx) {
    return String(evalValue(n.props.label, this.scope(ctx)) ?? this.label(n, ctx, n.id ?? n.type))
  }

  prop(n: IRNode, ctx: Ctx, key: string): unknown {
    return evalValue(n.props[key], this.scope(ctx))
  }

  private emitEvent(n: IRNode, kind: "after" | "before", action: string, ctx: Ctx, value?: unknown): AgentEvent {
    const ev: AgentEvent = { kind, action, node: n.key, type: n.type, line: n.line, state: this.publicState(), at: Date.now() }
    if (value !== undefined) ev.value = value
    const item = ctx.item?.()
    if (item) ev.item = item
    return ev
  }

  publicState() {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(this.store.values)) {
      if (Array.isArray(v) && v.length > 20) out[k] = v.map((r: any) => r?.id ?? r)
      else out[k] = v
    }
    return out
  }

  /** Run the node's events: before-hooks wait for approval, after-hooks report. Resolves false when vetoed. */
  async fire(n: IRNode, ctx: Ctx, value?: unknown, only?: string): Promise<boolean> {
    const events = only ? n.events.filter((e) => e.action === only) : n.events
    for (const e of events.filter((e) => e.kind === "before")) {
      const ev = this.emitEvent(n, "before", e.action, ctx, value)
      const ok = await this.hooks.approve(ev)
      if (!ok) return false
      this.local(e.action, ev)
    }
    for (const e of events.filter((e) => e.kind === "after")) {
      const ev = this.emitEvent(n, "after", e.action, ctx, value)
      this.hooks.emit(ev)
      this.local(e.action, ev)
    }
    return true
  }

  hasBefore(n: IRNode) {
    return n.events.some((e) => e.kind === "before")
  }

  /** Deliver an action to the logic and canvas sandboxes (`on(action, fn)`). */
  local(action: string, ev: { value?: unknown; item?: unknown; node?: string }) {
    // the change that fired this (a pick, a press's inc:) reaches the sandboxes before its event does, so
    // `on("pick", () => state.season)` reads the new value; the page's own updaters still run on the microtask
    const pending = this.store.pendingIds()
    if (pending.size) {
      const snapshot: Record<string, unknown> = {}
      for (const k of pending) snapshot[k] = this.store.values[k]
      this.logic?.worker.postMessage({ t: "state", state: this.plain(snapshot) })
      this.sinks.forEach((s) => s.state?.(snapshot))
    }
    const payload = this.plain({ action, value: ev.value, item: ev.item, node: ev.node })
    this.logic?.worker.postMessage({ t: "event", action, event: payload })
    this.sinks.forEach((s) => s.event?.(action, payload))
  }

  /** The value a stateful control holds: its `^field` on the current item, else its `#id`. */
  valueOf(n: IRNode, ctx: Ctx): unknown {
    const field = n.value && n.value.k === "field" ? n.value.name : undefined
    if (field) return ctx.item?.()?.[field]
    if (n.id) return this.store.get(n.id)
    if (n.value) return evalExpr(n.value, this.scope(ctx))
    return n.default
  }

  /** Write a stateful control's value (to its item field or its #id). */
  putValue(n: IRNode, ctx: Ctx, v: unknown) {
    const field = n.value && n.value.k === "field" ? n.value.name : undefined
    if (field && ctx.collection && ctx.itemKey !== undefined) {
      const list = (this.store.get(ctx.collection) as any[]) ?? []
      this.store.set(
        ctx.collection,
        list.map((r) => (String(r?.id) === ctx.itemKey ? { ...r, [field]: v } : r)),
      )
    } else if (n.id) this.setState(n.id, v)
  }

  /**
   * Bind a stateful control two-way with the store (or an item field), with before/after hooks.
   * `event` is the UI SDK change event (`valuechange`, `checkedchange`…), whose `detail.value` is the value;
   * with a ?before hook the change is held (preventDefault) until the agent approves it.
   */
  bindValue(n: IRNode, ctx: Ctx, el: HTMLElement, event: string, read: () => unknown, write: (v: unknown) => void, pick = (e: Event) => (e as CustomEvent).detail?.value) {
    let approving = false
    el.addEventListener(event, (e: Event) => {
      if (e.target !== el && (e as CustomEvent).detail === undefined) return
      const v = pick(e)
      if (approving) return
      if (this.hasBefore(n)) {
        e.preventDefault()
        approving = true
        this.fire(n, ctx, v).then((ok) => {
          if (ok) {
            write(v)
            this.putValue(n, ctx, v)
          }
          approving = false
        })
        return
      }
      this.putValue(n, ctx, v)
      void this.fire(n, ctx, v)
    })
    this.watch(el, () => {
      const v = this.valueOf(n, ctx)
      if (v !== undefined && !Object.is(read(), v)) write(v)
    })
  }

  private idIndex?: { ir: IR; byId: Map<string, IRNode> }

  /** The node that declares `#id` in the current IR (a `toggles:` target, say). */
  nodeById(id: string): IRNode | undefined {
    const ir = this.ir
    if (!ir) return undefined
    if (this.idIndex?.ir !== ir) {
      const byId = new Map<string, IRNode>()
      const walk = (ns: IRNode[]) => {
        for (const n of ns) {
          if (n.id && !byId.has(n.id)) byId.set(n.id, n)
          walk(n.children)
        }
      }
      walk(ir.nodes)
      this.idIndex = { ir, byId }
    }
    return this.idIndex.byId.get(id)
  }

  /** Elements already rendered for a node key (an anchor to place a popup beside, a part to address). */
  elementFor(key: string): HTMLElement | undefined {
    for (const [k, e] of this.cache) if (k === key || k.endsWith(key)) return e.el
    return undefined
  }

  entries() {
    return this.cache
  }
}

/** Tokens that size an element: with a look element inside a wrapper (Built.styleEl), both get them. */
const SIZE_TOKENS = new Set(["w", "h", "minw", "maxw", "minh", "maxh", "grow"])

function findBoundToggle(nodes: IRNode[]): string | undefined {
  for (const n of nodes) {
    if ((n.type === "checkbox" || n.type === "switch") && n.value?.k === "field") return n.value.name
    const r = findBoundToggle(n.children)
    if (r) return r
  }
  return undefined
}
