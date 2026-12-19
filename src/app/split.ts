// The streaming split view on the landing page: Jot source streaming token by token next to the live
// render. A `!action` shows as a toast; a `?action` waits in a bar under the widget for Approve or Deny.
import "@ui-sdk/web/tooltip"
import "@ui-sdk/web/segmented-control"

import { compile, type Compiled } from "../lang/compile"
import { WebRenderer, type AgentEvent } from "../render/web"
import { highlightShorthand } from "./highlight"
import { $, esc, ic, iconBtn, setIconBtn } from "./ui"

const TOKENS_PER_SEC = 42

export function splitTokens(src: string): string[] {
  return src.match(/\s*\w+|\s*[^\w\s]|\s+/g) ?? (src ? [src] : [])
}

export class SplitView {
  readonly el: HTMLElement
  renderer: WebRenderer | null = null
  compiled: Compiled | null = null
  /** called once a replay reaches the end */
  onDone: () => void = () => {}
  /** ?actions waiting for Approve or Deny, oldest first */
  readonly pending: { id: number; ev: AgentEvent; resolve: (ok: boolean) => void }[] = []
  /** what the widget sent, newest last (checks read it) */
  readonly sent: { action: string; kind: "after" | "before"; decision?: "approved" | "denied" }[] = []

  private data: Record<string, unknown[]> = {}
  private shown = ""
  private tokens: string[] = []
  private pos = 0
  private playing = false
  private speed = 1
  private raf = 0
  private budget = 0
  private last = 0
  private nextId = 1
  private toastTimer = 0
  private cleanup: (() => void)[] = []

  constructor(host: HTMLElement) {
    this.el = document.createElement("div")
    this.el.className = "split"
    this.el.innerHTML = `
      <section class="pane pane-src" aria-label="Jot source">
        <div class="pane-head">
          <div class="pane-title"><span class="dot dot-src"></span>Jot <span class="pane-meta sv-src-meta"></span></div>
          <div class="player">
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
          <div class="stage-foot">
            <div class="partial-note sv-partial" aria-hidden="true"></div>
            <div class="toast sv-toast" role="status" aria-live="polite"></div>
            <div class="approval-bar sv-approval" hidden role="alert"></div>
          </div>
        </div>
      </section>`
    host.append(this.el)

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
    on(".sv-approval", "click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-decide]")
      if (b) this.decide(Number(b.dataset.id), b.dataset.decide === "approve")
    })
    const theme = () => this.renderer?.onTheme()
    addEventListener("jot-theme", theme)
    this.cleanup.push(() => removeEventListener("jot-theme", theme))
    this.paintStatus()
  }

  // ------------------------------------------------------------------ the widget

  private fresh() {
    this.renderer?.destroy()
    const host = $(".sv-stage-inner", this.el)
    host.innerHTML = ""
    this.clearPending()
    this.sent.length = 0
    // hooks from a renderer that has since been replaced (a worker that reports late) are dropped
    const r: WebRenderer = new WebRenderer(host, {
      emit: (ev) => {
        if (this.renderer !== r) return
        this.sent.push({ action: ev.action, kind: "after" })
        this.toast(`sent <code>!${esc(ev.action)}</code> to the agent`)
      },
      approve: (ev) => (this.renderer === r ? this.ask(ev) : Promise.resolve(false)),
    })
    this.renderer = r
  }

  private ask(ev: AgentEvent) {
    return new Promise<boolean>((resolve) => {
      this.pending.push({ id: this.nextId++, ev, resolve })
      this.paintApproval()
    })
  }

  /** Approve or deny a waiting ?action. */
  decide(id: number, ok: boolean) {
    const i = this.pending.findIndex((p) => p.id === id)
    if (i < 0) return
    const [p] = this.pending.splice(i, 1)
    this.sent.push({ action: p.ev.action, kind: "before", decision: ok ? "approved" : "denied" })
    p.resolve(ok)
    this.paintApproval()
    this.toast(ok ? `approved <code>?${esc(p.ev.action)}</code>` : `denied <code>?${esc(p.ev.action)}</code>: nothing happened`, ok ? "ok" : "warn")
  }

  private clearPending() {
    for (const p of this.pending.splice(0)) p.resolve(false)
    if (this.el.isConnected) this.paintApproval()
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
    this.paintMeta()
  }

  /** Replay a source token by token. */
  load(ex: { source: string; data?: Record<string, unknown[]> }, autoplay = true) {
    cancelAnimationFrame(this.raf)
    this.data = ex.data ?? {}
    this.tokens = splitTokens(ex.source)
    this.pos = 0
    this.budget = 0
    this.fresh()
    this.playing = autoplay
    this.show("")
    if (autoplay) this.loop()
    else this.skip()
  }

  get source() {
    return this.shown
  }
  get done() {
    return this.tokens.length > 0 && this.pos >= this.tokens.length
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
    const active = this.playing ? lines.length - 1 : -1
    const code = $(".sv-code", this.el)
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
    meta.style.minWidth = `${String(total).length * 2 + 8}ch`
    meta.innerHTML = total ? `${this.pos}/${total}<span class="meta-word"> tokens</span>` : ""
    this.paintStatus()
    const partial = this.compiled?.ir.nodes.length ? findPartial(this.compiled.ir.nodes) : null
    $(".sv-partial", this.el).innerHTML =
      this.playing && partial ? `line ${partial.line} is still streaming; <code>${esc(partial.type)}</code> renders anyway` : ""
  }

  private paintStatus() {
    const st = $(".sv-status", this.el)
    const state = this.playing ? "streaming" : this.shown ? "done" : "idle"
    st.dataset.state = state
    $(".sv-status-text", st).textContent = state === "streaming" ? "streaming" : state === "done" ? "complete" : ""
  }

  private paintApproval() {
    const bar = $(".sv-approval", this.el)
    const p = this.pending[0]
    if (!p) {
      bar.hidden = true
      bar.innerHTML = ""
      return
    }
    bar.hidden = false
    bar.innerHTML = `<span class="approval-icon">${ic("help", 16)}</span><span class="approval-text"><code>?${esc(p.ev.action)}</code> waits for the agent's OK</span><button type="button" class="ab sm" data-decide="deny" data-id="${p.id}">Deny</button><button type="button" class="ab sm primary" data-decide="approve" data-id="${p.id}">Approve</button>`
  }

  private toast(html: string, kind: "ok" | "warn" = "ok") {
    const t = $(".sv-toast", this.el)
    t.innerHTML = html
    t.dataset.kind = kind
    t.dataset.show = "1"
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => (t.dataset.show = ""), 2400)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    clearTimeout(this.toastTimer)
    this.clearPending()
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
