// The web backend's core: reconciles the widget IR into the DOM on each node's stable key, owns the state
// store, the agent channel (!after / ?before events), escaped-block health, and stacks behaviors.
// It names no component and no behavior: those are modules in ../components and ../traits that register.

import type { IR, IRNode } from "../../../lang/ir"
import { evalExpr, evalValue, fmt, isExpr, type Scope } from "../../../lang/eval"
import { TONES } from "../../../lang/vocab"
import { Store } from "./store"
import { cssKey, styleSheetFor, tokenDecls } from "./style"
import { componentImpl, elementTrait, isGroupTrait, type Built, type Ctx, type Entry } from "./registry"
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
 * logic script that threw, a Vega-Lite spec that didn't parse, compile or find its fields. It goes to the
 * agent on the same channel as a user's actions (`ui.escape_error`), so it can fix the block.
 */
export interface EscapeError {
  block: "shader" | "canvas" | "logic" | "chart" | "html" | "json" | "style" | "data"
  /** the IR node's key */
  nodeId: string
  /** the line inside the fence, when the error says */
  line?: number
  /** the Jot line of the element that owns the fence */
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

type Updater = { el: Element; fn: () => void }
type EscapeRec = { block: EscapeError["block"]; nodeLine: number; source: string; state: EscapeState; error?: EscapeError }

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
      if (ent.default === null || ent.default === undefined || this.touched.has(id)) continue
      if (!Object.is(this.store.values[id], ent.default)) {
        if (id in this.store.values) this.store.set(id, ent.default)
        else this.store.values[id] = seeded[id] = ent.default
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
    st.error = { block: st.block, nodeId: key, line, nodeLine: st.nodeLine, message, at: Date.now() }
    this.hooks.escapeError?.(st.error)
  }

  private escapeOk(key: string) {
    const st = this.escapes.get(key)
    // a block that already failed stays failed (a later frame can't undo a throw)
    if (st && st.state === "pending") st.state = "ok"
  }

  /** The escaped blocks that failed in this render, in source order. */
  escapeErrors(): EscapeError[] {
    return [...this.escapes.values()]
      .filter((e) => e.state === "error" && e.error)
      .map((e) => e.error!)
      .sort((a, b) => a.nodeLine - b.nodeLine)
  }

  /** Each complete escaped block, its state and its source (the agent's repair prompt quotes the failing ones). */
  escapeStates() {
    return [...this.escapes.entries()].map(([nodeId, e]) => ({ nodeId, block: e.block, nodeLine: e.nodeLine, state: e.state, source: e.source }))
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
        // elements built but not yet attached stay; detached and uncached ones go
        if (!(u.el as any).__jotLive) this.updaters.delete(u)
        continue
      }
      try {
        u.fn()
      } catch {}
    }
  }

  /** Run `fn` now and again whenever state changes, while `el` is part of the widget. */
  watch(el: Element, fn: () => void) {
    ;(el as any).__jotLive = true
    this.updaters.add({ el, fn })
    try {
      fn()
    } catch {}
  }

  // ------------------------------------------------------------------ reconcile

  reconcile(container: HTMLElement, nodes: IRNode[], ctx: Ctx) {
    const els: HTMLElement[] = []
    for (const n of nodes) {
      if (n.type === "data" || n.type === "def") continue
      const el = this.ensure(n, ctx)
      if (el) els.push(el)
    }
    let i = 0
    for (const el of els) {
      const at = container.children[i]
      if (at !== el) container.insertBefore(el, at ?? null)
      i++
    }
    while (container.children.length > els.length) container.lastElementChild!.remove()
  }

  /** A node draws its children as items: it repeats them per `@collection` row, or stacks group behaviors on them. */
  isItemHost(n: IRNode) {
    const impl = componentImpl(n.type)
    if (impl?.ownsChildren || impl?.reconcile) return false
    if (n.bind && (CONTAINERS.has(n.type) || !impl)) return true
    return CONTAINERS.has(n.type) && n.traits.some(isGroupTrait)
  }

  private sig(n: IRNode, ctx: Ctx) {
    const { children, ...rest } = n
    const r: Record<string, unknown> = { ...rest }
    const impl = componentImpl(n.type)
    if (impl?.ownsChildren) r.kids = children.map((c) => this.sig(c, ctx))
    if (this.isItemHost(n)) r.kids = children.map((c) => c.key)
    if (impl?.sig) r.extra = impl.sig(n, this)
    return JSON.stringify(r) + (ctx.itemKey ?? "")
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
      this.applyBaseStyle(built.el, n, ctx)
      this.attachTraits(entry, n, ctx)
    }
    entry.node = n
    this.seen.add(fullKey)
    const impl = componentImpl(n.type)
    if (this.isItemHost(n)) this.reconcileItems(entry, n, ctx)
    else if (impl?.reconcile) impl.reconcile({ entry, n, ctx, r: this })
    else if (entry.host && !impl?.ownsChildren) this.reconcile(entry.host, n.children, ctx)
    return entry.el
  }

  private build(n: IRNode, ctx: Ctx, cleanups: (() => void)[]): Built {
    if (this.isItemHost(n) && n.traits.some(isGroupTrait)) {
      const group = componentImpl("__group")!
      return group.build({ n, ctx, r: this, cleanups })
    }
    const impl = componentImpl(n.type) ?? componentImpl("__unknown")!
    return impl.build({ n, ctx, r: this, cleanups })
  }

  private attachTraits(entry: Entry, n: IRNode, ctx: Ctx) {
    for (const t of n.traits) {
      const impl = elementTrait(t)
      if (!impl) continue
      try {
        const stop = impl.attach({ el: entry.el, n, ctx, r: this, entry })
        if (stop) entry.cleanups.push(stop)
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
            this.watch(li, () => li.toggleAttribute("data-checked", !!itemOf()?.[cb]))
          }
        }
        this.seen.add(k)
        this.reconcile(ent.host!, it.nodes, it.ctx)
        els.push(ent.el)
      }
      ;(el as any).value = items.map((i) => i.key)
      let i = 0
      for (const li of els) {
        const at = el.children[i]
        if (at !== li) el.insertBefore(li, at ?? null)
        i++
      }
      while (el.children.length > els.length) el.lastElementChild!.remove()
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

  applyBaseStyle(el: HTMLElement, n: IRNode, ctx: Ctx, base = n.style.base) {
    if (!Object.keys(base).length) return
    this.watch(el, () => {
      const scope = this.scope(ctx)
      for (const [k, raw] of Object.entries(base)) {
        const v = evalValue(raw, scope)
        if (v === undefined) continue
        const { css, attrs } = tokenDecls(k, v, n.type)
        for (const [p, val] of Object.entries(css)) el.style.setProperty(p, val)
        for (const [a, val] of Object.entries(attrs)) el.setAttribute(a, val)
      }
    })
  }

  /** Keep an element's text equal to the node's text (or value), live. */
  text(el: HTMLElement, n: IRNode, ctx: Ctx, fallback = "") {
    const e = n.text ?? n.value
    if (!e) {
      el.textContent = fallback
      return
    }
    this.watch(el, () => {
      const v = evalExpr(e, this.scope(ctx))
      const s = typeof v === "string" ? v : fmt(v)
      if (el.textContent !== s) el.textContent = s
    })
  }

  /** Keep a text node bound to any expression or value. */
  bindText(el: HTMLElement, v: unknown, ctx: Ctx) {
    this.watch(el, () => {
      const x = isExpr(v) ? evalExpr(v, this.scope(ctx)) : v
      const s = typeof x === "string" ? x : fmt(x)
      if (el.textContent !== s) el.textContent = s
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

  /** Elements already rendered for a node key (an anchor to place a popup beside, a part to address). */
  elementFor(key: string): HTMLElement | undefined {
    for (const [k, e] of this.cache) if (k === key || k.endsWith(key)) return e.el
    return undefined
  }

  entries() {
    return this.cache
  }
}

function findBoundToggle(nodes: IRNode[]): string | undefined {
  for (const n of nodes) {
    if ((n.type === "checkbox" || n.type === "switch") && n.value?.k === "field") return n.value.name
    const r = findBoundToggle(n.children)
    if (r) return r
  }
  return undefined
}
