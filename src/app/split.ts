// The streaming split view: Jot source streaming token by token | the live render | the IR (A2UI wire or
// the tree), plus a lower row with a page-owned pane, the compiler report and the agent outbox.
// Used by the landing page (replaying examples) and by live mode (a model writing).
import "@ui-sdk/web/tooltip"
import "@ui-sdk/web/segmented-control"

import { compile, type Compiled } from "../lang/compile"
import { toA2UI } from "../lang/a2ui"
import { WebRenderer, type AgentEvent } from "../render/web"
import { setQuietErrors } from "../render/web/escapes/components"
import { highlightJSON, highlightShorthand } from "./highlight"
import { Outbox } from "./outbox"
import { reportHTML } from "./report"
import { $, esc, ic, iconBtn, setIconBtn } from "./ui"

const TOKENS_PER_SEC = 42

export function splitTokens(src: string): string[] {
  return src.match(/\s*\w+|\s*[^\w\s]|\s+/g) ?? (src ? [src] : [])
}

export interface SplitOpts {
  /** "replay": an example streams on a timer with play/pause/speed; "live": a model writes into it */
  mode: "replay" | "live"
  asideTitle: string
  asideDot?: string
  /** what the outbox says before anything happens */
  outboxEmpty?: string
}

export class SplitView {
  readonly el: HTMLElement
  readonly aside: HTMLElement
  renderer: WebRenderer | null = null
  compiled: Compiled | null = null
  readonly outbox: Outbox
  /** called once a replay reaches the end */
  onDone: () => void = () => {}

  private data: Record<string, unknown[]> = {}
  private shown = ""
  private tokens: string[] = []
  private pos = 0
  private playing = false
  private speed = 1
  private raf = 0
  private budget = 0
  private last = 0
  private streaming = false
  private irView: "a2ui" | "tree" = "a2ui"
  private irTimer = 0
  private repTimer = 0
  private toastTimer = 0
  private cleanup: (() => void)[] = []

  constructor(
    host: HTMLElement,
    private opts: SplitOpts,
  ) {
    const replay = opts.mode === "replay"
    this.el = document.createElement("div")
    this.el.className = "split"
    this.el.innerHTML = `
    <div class="split-top" data-ir="open">
      <section class="pane pane-src" aria-label="Jot source">
        <div class="pane-head">
          <div class="pane-title"><span class="dot dot-src"></span>Jot <span class="pane-meta sv-src-meta"></span></div>
          <div class="player"${replay ? "" : " hidden"}>
            ${iconBtn({ icon: "restart", label: "Replay from the start", cls: "sm sv-restart", size: 15 })}
            ${iconBtn({ icon: "pause", label: "Pause", cls: "sm sv-play", size: 15 })}
            ${iconBtn({ icon: "skip", label: "Jump to the end", cls: "sm sv-skip", size: 15 })}
            <ui-segmented-control class="seg sv-speed" aria-label="Stream speed" default-value="1">
              <ui-segmented-control-indicator></ui-segmented-control-indicator>
              <ui-segmented-control-item value="0.5">½×</ui-segmented-control-item>
              <ui-segmented-control-item value="1">1×</ui-segmented-control-item>
              <ui-segmented-control-item value="3">3×</ui-segmented-control-item>
            </ui-segmented-control>
          </div>
        </div>
        <div class="progress"><div class="progress-fill sv-progress"></div></div>
        <div class="code sv-code" tabindex="0" role="region" aria-label="Streaming Jot source"></div>
      </section>
      <section class="pane pane-view" aria-label="Live render">
        <div class="pane-head">
          <div class="pane-title"><span class="dot dot-view"></span>Render</div>
          <span class="status sv-status" data-state="idle"><span class="status-dot"></span><span class="sv-status-text"></span></span>
        </div>
        <div class="stage-wrap">
          <div class="stage sv-stage"><div class="stage-inner sv-stage-inner"></div></div>
          <p class="stage-empty sv-stage-empty" hidden>The widget renders here while the model writes it.</p>
          <div class="stage-foot">
            <div class="partial-note sv-partial" aria-hidden="true"></div>
            <div class="toast sv-toast" role="status" aria-live="polite"></div>
            <div class="approval-bar sv-approval" hidden role="alert"></div>
          </div>
        </div>
      </section>
      <section class="pane pane-ir" aria-label="Widget IR">
        <div class="pane-head">
          <div class="pane-title"><span class="dot dot-ir"></span>IR <span class="pane-meta sv-ir-meta"></span></div>
          <div class="ir-tools">
            <ui-segmented-control class="seg sv-ir-view" aria-label="IR view" default-value="a2ui">
              <ui-segmented-control-indicator></ui-segmented-control-indicator>
              <ui-segmented-control-item value="a2ui">A2UI</ui-segmented-control-item>
              <ui-segmented-control-item value="tree">Tree</ui-segmented-control-item>
            </ui-segmented-control>
            ${iconBtn({ icon: "panel-close", label: "Collapse the IR panel", cls: "sm sv-ir-toggle", size: 15, attrs: 'aria-expanded="true"' })}
          </div>
        </div>
        <pre class="json sv-ir" tabindex="0" role="region" aria-label="IR JSON"></pre>
      </section>
    </div>
    <div class="split-low">
      <section class="pane pane-aside" aria-label="${esc(opts.asideTitle)}">
        <div class="pane-head"><div class="pane-title"><span class="dot ${opts.asideDot ?? "dot-tok"}"></span>${esc(opts.asideTitle)}</div></div>
        <div class="pane-body sv-aside"></div>
      </section>
      <section class="pane pane-report" aria-label="Compiler report">
        <div class="pane-head"><div class="pane-title"><span class="dot dot-rep"></span>Compiler report</div></div>
        <div class="pane-body report sv-report"></div>
      </section>
      <section class="pane pane-out" aria-label="Agent outbox">
        <div class="pane-head"><div class="pane-title"><span class="dot dot-out"></span>Agent outbox <span class="pane-meta sv-out-meta"></span></div></div>
        <div class="pane-body sv-outbox"></div>
      </section>
    </div>`
    host.append(this.el)
    this.aside = $(".sv-aside", this.el)
    this.outbox = new Outbox($(".sv-outbox", this.el), {
      empty:
        opts.outboxEmpty ??
        "Press something marked <code>!action</code> or <code>?action</code> in the render. What the widget would send the agent shows up here, and <code>?</code> requests wait for your answer.",
    })
    this.outbox.onChange = () => {
      const n = this.outbox.count
      $(".sv-out-meta", this.el).textContent = n ? `${n}` : ""
      this.paintApproval()
    }

    const on = (sel: string, type: string, fn: (e: Event) => void) => $(sel, this.el).addEventListener(type, fn)
    on(".sv-play", "click", () => {
      if (this.pos >= this.tokens.length) return this.restart()
      this.playing = !this.playing
      this.syncPlay()
      if (this.playing) this.loop()
    })
    on(".sv-restart", "click", () => this.restart())
    on(".sv-skip", "click", () => this.skip())
    on(".sv-speed", "valuechange", (e) => (this.speed = Number((e as CustomEvent).detail.value)))
    on(".sv-ir-view", "valuechange", (e) => {
      this.irView = (e as CustomEvent).detail.value
      this.paintIR(true)
    })
    on(".sv-ir-toggle", "click", () => this.setIR(this.el.querySelector(".split-top")!.getAttribute("data-ir") !== "open"))
    on(".sv-approval", "click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-decide]")
      if (b) this.outbox.decide(Number(b.dataset.id), b.dataset.decide === "approve")
    })
    this.setIR(localStorage.getItem("jot.ir") !== "closed", false)
    const theme = () => this.renderer?.onTheme()
    addEventListener("jot-theme", theme)
    this.cleanup.push(() => removeEventListener("jot-theme", theme))
    this.paintStatus()
    if (opts.mode === "live") {
      this.paintSource()
      $(".sv-report", this.el).innerHTML = reportHTML(null)
      $(".sv-ir", this.el).innerHTML = `<span class="hl-comment">// the widget as A2UI messages, once there is one</span>`
    }
  }

  // ------------------------------------------------------------------ the widget

  private fresh() {
    this.renderer?.destroy()
    const host = $(".sv-stage-inner", this.el)
    host.innerHTML = ""
    this.outbox.clear()
    // hooks from a renderer that has since been replaced (a worker that reports late) are dropped
    const r: WebRenderer = new WebRenderer(host, {
      emit: (ev) => {
        if (this.renderer !== r) return
        this.outbox.event(ev)
        this.toast(`sent <code>!${esc(ev.action)}</code> to the agent`)
      },
      approve: (ev) => (this.renderer === r ? this.ask(ev) : Promise.resolve(false)),
      escapeError: (e) => this.renderer === r && this.outbox.error(e),
    })
    this.renderer = r
  }

  private async ask(ev: AgentEvent) {
    const ok = await this.outbox.approve(ev)
    this.toast(ok ? `approved <code>?${esc(ev.action)}</code>` : `denied <code>?${esc(ev.action)}</code>: nothing happened`, ok ? "ok" : "warn")
    return ok
  }

  /** Draw a (possibly partial) source now. */
  show(text: string) {
    this.shown = text
    try {
      this.compiled = compile(text, { data: this.data })
      this.renderer!.render(this.compiled.ir)
    } catch (e) {
      console.warn("render failed", e)
    }
    this.paintSource()
    this.paintIR()
    this.paintReport()
    this.paintMeta()
  }

  /** Replay a source token by token. */
  load(ex: { source: string; data?: Record<string, unknown[]> }, autoplay = true) {
    cancelAnimationFrame(this.raf)
    this.data = ex.data ?? {}
    this.tokens = splitTokens(ex.source)
    this.pos = 0
    this.budget = 0
    this.streaming = false
    this.fresh()
    this.playing = autoplay
    this.show("")
    if (autoplay) this.loop()
    else this.skip()
  }

  /** Live mode: start empty; the caller streams text in with `live()` and ends with `liveEnd()`. */
  liveStart(data: Record<string, unknown[]> = {}) {
    cancelAnimationFrame(this.raf)
    this.data = data
    this.tokens = []
    this.pos = 0
    this.playing = false
    this.streaming = true
    this.fresh()
    this.show("")
  }
  live(text: string) {
    this.tokens = splitTokens(text)
    this.pos = this.tokens.length
    this.show(text)
  }
  liveEnd(text = this.shown) {
    this.streaming = false
    this.tokens = splitTokens(text)
    this.pos = this.tokens.length
    this.show(text)
  }
  /** Replace the source without a fresh widget (a repair spliced in). */
  replaceSource(text: string) {
    this.tokens = splitTokens(text)
    this.pos = this.tokens.length
    this.show(text)
  }
  quiet(on: boolean) {
    if (this.renderer) setQuietErrors(this.renderer, on)
    $(".sv-stage", this.el).classList.toggle("repairing", on)
  }
  /** a status to show next to "Render" while live mode works */
  liveStatus: { state: string; text: string } | null = null
  setLiveStatus(s: { state: string; text: string } | null) {
    this.liveStatus = s
    // a block that fails while the model is still writing waits for the check; after that, it's being fixed
    $(".sv-stage", this.el).dataset.phase = s?.state === "streaming" ? "writing" : "fixing"
    this.paintStatus()
  }

  get source() {
    return this.shown
  }
  get done() {
    return !this.streaming && this.tokens.length > 0 && this.pos >= this.tokens.length
  }

  restart() {
    this.pos = 0
    this.budget = 0
    this.fresh()
    this.show("")
    this.playing = true
    this.loop()
  }
  skip() {
    this.pos = this.tokens.length
    this.playing = false
    this.show(this.tokens.join(""))
    this.finished()
  }
  seek(n: number) {
    this.playing = false
    this.pos = Math.max(0, Math.min(this.tokens.length, n))
    this.show(this.tokens.slice(0, this.pos).join(""))
    return { pos: this.pos, total: this.tokens.length }
  }
  get total() {
    return this.tokens.length
  }

  private loop() {
    cancelAnimationFrame(this.raf)
    this.last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - this.last) / 1000)
      this.last = now
      if (this.playing && this.pos < this.tokens.length) {
        this.budget += dt * TOKENS_PER_SEC * this.speed
        const n = Math.floor(this.budget)
        if (n > 0) {
          this.budget -= n
          this.pos = Math.min(this.tokens.length, this.pos + n)
          this.show(this.tokens.slice(0, this.pos).join(""))
        }
      }
      if (this.pos >= this.tokens.length && this.playing) {
        this.playing = false
        this.finished()
        return
      }
      if (this.playing) this.raf = requestAnimationFrame(step)
    }
    this.raf = requestAnimationFrame(step)
    this.syncPlay()
  }

  private finished() {
    this.paintSource()
    this.paintMeta()
    this.el.dataset.done = "1"
    this.onDone()
  }

  // ------------------------------------------------------------------ painting

  private syncPlay() {
    const done = this.pos >= this.tokens.length && this.tokens.length > 0
    const b = $(".sv-play", this.el)
    setIconBtn(b, this.playing ? "pause" : "play", this.playing ? "Pause" : done ? "Play it again" : "Play", 15)
    const pct = this.tokens.length ? (this.pos / this.tokens.length) * 100 : 0
    $(".sv-progress", this.el).style.transform = `scaleX(${pct / 100})`
    if (!done) delete this.el.dataset.done
  }

  private paintSource() {
    const lines = highlightShorthand(this.shown)
    const active = this.playing || this.streaming ? lines.length - 1 : -1
    const code = $(".sv-code", this.el)
    const empty = this.opts.mode === "live" && !this.shown
    $(".sv-stage-empty", this.el).hidden = !empty
    if (empty) {
      code.innerHTML = `<p class="code-empty">${this.streaming ? "Waiting for the first token…" : "Jot shows up here as the model writes it, one token at a time."}</p>`
      this.syncPlay()
      return
    }
    code.innerHTML = lines
      .map(
        (l, i) =>
          `<div class="ln${i === active ? " ln-active" : ""}"><span class="ln-n">${i + 1}</span><span class="ln-t">${l || " "}${i === active ? '<span class="caret"></span>' : ""}</span></div>`,
      )
      .join("")
    if (active >= 0) code.scrollTop = code.scrollHeight
    this.syncPlay()
  }

  private paintMeta() {
    const total = this.tokens.length
    const meta = $(".sv-src-meta", this.el)
    const width = `${String(total).length * 2 + 8}ch`
    meta.style.minWidth = width
    meta.innerHTML = total ? `${this.pos}/${total}<span class="meta-word"> tokens</span>` : ""
    this.paintStatus()
    const partial = this.compiled?.ir.nodes.length ? findPartial(this.compiled.ir.nodes) : null
    const live = this.playing || this.streaming
    $(".sv-partial", this.el).innerHTML =
      live && partial ? `line ${partial.line} is still streaming; <code>${esc(partial.type)}</code> renders anyway` : ""
  }

  private paintStatus() {
    const st = $(".sv-status", this.el)
    let state = "idle"
    let text = ""
    if (this.liveStatus) ({ state, text } = this.liveStatus)
    else if (this.playing || this.streaming) (state = "streaming"), (text = "streaming")
    else if (this.shown) (state = "done"), (text = "complete")
    st.dataset.state = state
    $(".sv-status-text", st).textContent = text
  }

  private paintIR(now = false) {
    if (this.irTimer && !now) return
    clearTimeout(this.irTimer)
    this.irTimer = window.setTimeout(() => {
      this.irTimer = 0
      const c = this.compiled
      if (!c) return
      let text = ""
      let meta = ""
      try {
        const wire = toA2UI(c.ir)
        const wireText = JSON.stringify(wire)
        const comps = (wire[0] as any)?.createSurface?.components?.length ?? 0
        meta = `${comps} components · ${(wireText.length / 1024).toFixed(1)} KB`
        const obj = this.irView === "a2ui" ? wire : { version: c.ir.version, state: c.ir.state, nodes: c.ir.nodes }
        text = JSON.stringify(obj, (k, v) => (typeof v === "string" && v.length > 240 && (k === "source" || k === "code") ? v.slice(0, 240) + "…" : Array.isArray(v) && v.length > 24 && typeof v[0] === "object" && k !== "components" && k !== "nodes" && k !== "children" ? [...v.slice(0, 24), `… ${v.length - 24} more`] : v), 2)
      } catch (e) {
        text = `// couldn't build the wire: ${String((e as Error).message)}`
      }
      $(".sv-ir", this.el).innerHTML = highlightJSON(text)
      $(".sv-ir-meta", this.el).textContent = meta
    }, now ? 0 : 90)
  }

  private paintReport() {
    if (this.repTimer) return
    this.repTimer = window.setTimeout(() => {
      this.repTimer = 0
      $(".sv-report", this.el).innerHTML = reportHTML(this.compiled)
    }, 120)
  }

  private paintApproval() {
    const bar = $(".sv-approval", this.el)
    const p = this.outbox.pending[0]
    if (!p) {
      bar.hidden = true
      bar.innerHTML = ""
      return
    }
    bar.hidden = false
    bar.innerHTML = `<span class="approval-icon">${ic("help", 16)}</span><span class="approval-text"><code>?${esc(p.ev.action)}</code> waits for the agent's approval</span><button type="button" class="ab sm" data-decide="deny" data-id="${p.id}">Deny</button><button type="button" class="ab sm primary" data-decide="approve" data-id="${p.id}">Approve</button>`
  }

  private toast(html: string, kind: "ok" | "warn" = "ok") {
    const t = $(".sv-toast", this.el)
    t.innerHTML = html
    t.dataset.kind = kind
    t.dataset.show = "1"
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => (t.dataset.show = ""), 2400)
  }

  private setIR(open: boolean, save = true) {
    const top = $(".split-top", this.el)
    top.setAttribute("data-ir", open ? "open" : "closed")
    const b = $(".sv-ir-toggle", this.el)
    setIconBtn(b, open ? "panel-close" : "panel-open", open ? "Collapse the IR panel" : "Show the IR panel", 15)
    b.setAttribute("aria-expanded", String(open))
    if (save) localStorage.setItem("jot.ir", open ? "open" : "closed")
    if (open) this.paintIR(true)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    clearTimeout(this.irTimer)
    clearTimeout(this.repTimer)
    clearTimeout(this.toastTimer)
    this.outbox.clear()
    this.renderer?.destroy()
    this.renderer = null
    this.cleanup.forEach((f) => f())
    this.el.remove()
  }
}

function findPartial(ns: any[]): any {
  for (const n of ns) {
    if (n.partial) return n
    const r = findPartial(n.children ?? [])
    if (r) return r
  }
  return null
}
