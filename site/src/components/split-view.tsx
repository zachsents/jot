// The streaming split view on the overview: Jot source streaming in token by token next to its live render.
// A `!action` shows as a toast; a `?action` waits in a bar under the widget for Approve or Deny.
//
// The stream itself is a small engine (SplitStream) that scripts and checks drive through
// window.__jotSite.view(); the component draws its state. The renderer and the compiler load in the browser
// only, so the server draws the panes at their final size with nothing in them yet.
import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/react/progress"
import { ScrollArea, ScrollAreaContent, ScrollAreaViewport, createScrollAreaController } from "@ui-sdk/react/scroll-area"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { Toast, ToastRegion, ToastTitle, createToaster } from "@ui-sdk/react/toast"
import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react"
import type { Compiled } from "../../../src/lang/compile"
import type { AgentEvent, EscapeError, WebRenderer } from "../../../src/render/web"
import { COMPILE_TIME_TIP, formatMs, timedCompile } from "../lib/compile-time"
import { highlightShorthand } from "../lib/highlight"
import { live } from "../lib/hooks"
import { Btn, Icon, IconBtn } from "./ui"
import { loadLibs } from "./widget"

const TOKENS_PER_SEC = 42
const SPEEDS = [
  { value: "0.5", label: "½×" },
  { value: "1", label: "1×" },
  { value: "3", label: "3×" },
]

export function splitTokens(src: string): string[] {
  return src.match(/\s*\w+|\s*[^\w\s]|\s+/g) ?? (src ? [src] : [])
}

type Libs = Awaited<ReturnType<typeof loadLibs>>
type Source = { source: string; data?: Record<string, unknown[]> }
type Pending = { id: number; ev: AgentEvent; resolve: (ok: boolean) => void }

/** The stream: which tokens are shown, the renderer drawing them, what the widget sent. No DOM until
 *  `attach`, so it's safe to make on the server. */
export class SplitStream {
  renderer: WebRenderer | null = null
  compiled: Compiled | null = null
  /** how long the last compile took, in ms: each streamed prefix once, the whole source as the mean of a few */
  compileMs: number | null = null
  /** ?actions waiting for Approve or Deny, oldest first */
  readonly pending: Pending[] = []
  /** what the widget sent, newest last (checks read it) */
  readonly sent: { action: string; kind: "after" | "before"; decision?: "approved" | "denied" }[] = []
  playing = true
  speed = 1
  pos = 0

  private tokens: string[]
  private data: Record<string, unknown[]>
  private shown = ""
  private libs: Libs | null = null
  private host: HTMLElement | null = null
  private raf = 0
  private budget = 0
  private last = 0
  private nextId = 1
  private listeners = new Set<() => void>()
  /** what the widget said, for a toast */
  notify: (title: ReactNode, kind: "ok" | "warn") => void = () => {}

  constructor(ex: Source) {
    this.tokens = splitTokens(ex.source)
    this.data = ex.data ?? {}
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  private changed() {
    this.listeners.forEach((fn) => fn())
  }

  /** The browser's side: the renderer and compiler, and the element the widget draws into. Starts the stream. */
  attach(libs: Libs, host: HTMLElement) {
    this.libs = libs
    this.host = host
    this.start(true)
  }

  get source() {
    return this.shown
  }
  get total() {
    return this.tokens.length
  }
  get done() {
    return this.tokens.length > 0 && this.pos >= this.tokens.length
  }
  escapeErrors(): EscapeError[] {
    return this.renderer?.escapeErrors() ?? []
  }

  /** Replay another source token by token. */
  load(ex: Source) {
    this.tokens = splitTokens(ex.source)
    this.data = ex.data ?? {}
    this.start(true)
  }

  restart() {
    this.start(true)
  }

  toggle() {
    if (this.done) return this.restart()
    this.playing = !this.playing
    if (this.playing) this.loop()
    this.changed()
  }

  skip() {
    cancelAnimationFrame(this.raf)
    this.pos = this.tokens.length
    this.playing = false
    this.show(this.tokens.join(""))
  }

  seek(n: number) {
    cancelAnimationFrame(this.raf)
    this.playing = false
    this.pos = Math.max(0, Math.min(this.tokens.length, n))
    this.show(this.tokens.slice(0, this.pos).join(""))
    return { pos: this.pos, total: this.tokens.length }
  }

  setSpeed(s: number) {
    this.speed = s
  }

  /** Approve or deny a waiting ?action. */
  decide(id: number, ok: boolean) {
    const i = this.pending.findIndex((p) => p.id === id)
    if (i < 0) return
    const [p] = this.pending.splice(i, 1)
    this.sent.push({ action: p.ev.action, kind: "before", decision: ok ? "approved" : "denied" })
    p.resolve(ok)
    this.changed()
    this.notify(
      ok ? (
        <>
          approved <code>?{p.ev.action}</code>
        </>
      ) : (
        <>
          denied <code>?{p.ev.action}</code>: nothing happened
        </>
      ),
      ok ? "ok" : "warn",
    )
  }

  /** The line still streaming, while there is one. */
  partial(): { line: number; type: string } | null {
    if (!this.playing || !this.compiled?.ir.nodes.length) return null
    return findPartial(this.compiled.ir.nodes as unknown[])
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    for (const p of this.pending.splice(0)) p.resolve(false)
    try {
      this.renderer?.destroy()
    } catch {}
    this.renderer = null
    this.libs = null
    this.host = null
    this.listeners.clear()
  }

  // ------------------------------------------------------------------

  private start(play: boolean) {
    cancelAnimationFrame(this.raf)
    this.pos = 0
    this.budget = 0
    this.playing = play
    if (!this.libs) return this.changed()
    this.fresh()
    this.show("")
    if (play) this.loop()
  }

  private fresh() {
    const { libs, host } = this
    if (!libs || !host) return
    try {
      this.renderer?.destroy()
    } catch {}
    host.replaceChildren()
    for (const p of this.pending.splice(0)) p.resolve(false)
    this.sent.length = 0
    // hooks from a renderer that has since been replaced (a worker that reports late) are dropped
    const r: WebRenderer = new libs[0].WebRenderer(host, {
      emit: (ev) => {
        if (this.renderer !== r) return
        this.sent.push({ action: ev.action, kind: "after" })
        this.notify(
          <>
            sent <code>!{ev.action}</code> to the agent
          </>,
          "ok",
        )
      },
      approve: (ev) =>
        this.renderer === r
          ? new Promise<boolean>((resolve) => {
              this.pending.push({ id: this.nextId++, ev, resolve })
              this.changed()
            })
          : Promise.resolve(false),
    })
    this.renderer = r
  }

  /** Draw a (possibly partial) source now. */
  private show(text: string) {
    this.shown = text
    if (this.libs && this.renderer) {
      try {
        const t = timedCompile(this.libs[1].compile, text, { data: this.data }, this.done ? 3 : 0)
        this.compiled = t.compiled
        this.compileMs = t.ms
        this.renderer.render(this.compiled.ir)
      } catch (e) {
        console.warn("render failed", e)
      }
    }
    this.changed()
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
          if (this.pos >= this.tokens.length) this.playing = false
          this.show(this.tokens.slice(0, this.pos).join(""))
        }
      }
      if (this.playing) this.raf = requestAnimationFrame(step)
    }
    this.raf = requestAnimationFrame(step)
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

/** The split view for one example; a new example replays in the same panes. `onDrawn` runs once the
 *  first renderer exists. */
export function SplitView({ example, onDrawn }: { example: Source; onDrawn?: () => void }) {
  const [stream] = useState(() => new SplitStream(example))
  const [toaster] = useState(() => createToaster())
  const [scroll] = useState(() => createScrollAreaController())
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const host = useRef<HTMLDivElement>(null)
  const drawn = useRef(onDrawn)
  drawn.current = onDrawn
  const first = useRef(example)

  useEffect(() => {
    const off = stream.subscribe(redraw)
    stream.notify = (title, kind) => {
      toaster.dismiss()
      toaster(title, { type: kind === "warn" ? "warning" : "default", duration: 2400 })
    }
    live.view = stream
    let gone = false
    const theme = () => stream.renderer?.onTheme()
    addEventListener("jot-theme", theme)
    void loadLibs().then((libs) => {
      if (gone || !host.current) return
      stream.attach(libs, host.current)
      drawn.current?.()
    })
    return () => {
      gone = true
      off()
      removeEventListener("jot-theme", theme)
      toaster.dismiss()
      stream.destroy()
      if (live.view === stream) live.view = null
    }
  }, [stream, toaster])

  // another example: replay it (the first one starts when the libraries arrive)
  useEffect(() => {
    if (example === first.current) return
    first.current = example
    stream.load(example)
    scroll.scrollToEnd()
  }, [example, stream, scroll])

  const total = stream.total
  const done = stream.done
  const playing = stream.playing
  const shown = stream.source
  const lines = useMemo(() => highlightShorthand(shown), [shown])
  const active = playing ? lines.length - 1 : -1
  const state = playing ? "streaming" : shown ? "done" : "idle"
  const partial = stream.partial()
  const waiting = stream.pending[0]

  return (
    <div className="split" data-done={done ? "1" : undefined}>
      <section className="pane pane-src" aria-label="Jot source">
        <div className="pane-head">
          <div className="pane-title">
            <span className="dot dot-src" />
            Jot{" "}
            <span className="pane-meta" style={{ minWidth: `${String(total).length * 2 + 8}ch` }}>
              {total ? (
                <>
                  {stream.pos}/{total}
                  <span className="meta-word"> tokens</span>
                </>
              ) : null}
            </span>
          </div>
          <div className="player">
            <IconBtn className="sv-restart" size="sm" icon="restart" iconSize={15} label="Replay from the start" onClick={() => (scroll.scrollToEnd(), stream.restart())} />
            <IconBtn
              className="sv-play"
              size="sm"
              icon={playing ? "pause" : "play"}
              iconSize={15}
              label={playing ? "Pause" : done ? "Play it again" : "Play"}
              onClick={() => stream.toggle()}
            />
            <IconBtn className="sv-skip" size="sm" icon="skip" iconSize={15} label="Jump to the end" onClick={() => stream.skip()} />
            <SegmentedControl className="seg sv-speed" aria-label="Stream speed" defaultValue="1" onValueChange={(v) => v && stream.setSpeed(Number(v))}>
              <SegmentedControlIndicator className="seg-indicator" />
              {SPEEDS.map((s) => (
                <SegmentedControlItem key={s.value} className="seg-item" value={s.value}>
                  {s.label}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
        </div>
        <Progress className="progress" value={stream.pos} max={Math.max(1, total)} aria-label="Stream progress" getValueLabel={() => `${stream.pos} of ${total} tokens`}>
          <ProgressTrack className="progress-track">
            <ProgressIndicator className="progress-fill" />
          </ProgressTrack>
        </Progress>
        <ScrollArea className="code-scroll" stickToEnd controller={scroll}>
          <ScrollAreaViewport className="code sv-code" tabIndex={0} role="region" aria-label="Streaming Jot source">
            <ScrollAreaContent className="code-lines">
              {lines.map((l, i) => (
                <div key={i} className={i === active ? "ln ln-active" : "ln"}>
                  <span className="ln-n">{i + 1}</span>
                  <span className="ln-t">
                    <span dangerouslySetInnerHTML={{ __html: l || " " }} />
                    {i === active ? <span className="caret" /> : null}
                  </span>
                </div>
              ))}
            </ScrollAreaContent>
          </ScrollAreaViewport>
        </ScrollArea>
      </section>
      <section className="pane pane-view" aria-label="Live render">
        <div className="pane-head">
          <div className="pane-title">
            <span className="dot dot-view" />
            Render{" "}
            <span className="pane-meta sv-ms" style={{ minWidth: "19ch" }} title={COMPILE_TIME_TIP}>
              {stream.compileMs === null ? null : (
                <>
                  <span className="meta-word">compiled in </span>
                  {formatMs(stream.compileMs)}
                </>
              )}
            </span>
          </div>
          <span className="status sv-status" data-state={state}>
            <span className="status-dot" />
            <span>{state === "streaming" ? "streaming" : state === "done" ? "complete" : ""}</span>
          </span>
        </div>
        <div className="stage-wrap">
          <div className="stage sv-stage">
            <div ref={host} className="stage-inner sv-stage-inner" />
          </div>
          <div className="stage-foot">
            <div className="partial-note sv-partial" aria-hidden="true">
              {partial ? (
                <>
                  line {partial.line} is still streaming; <code>{partial.type}</code> renders anyway
                </>
              ) : null}
            </div>
            <div className="approval-bar sv-approval" hidden={!waiting} role="alert">
              {waiting ? (
                <>
                  <span className="approval-icon">
                    <Icon name="help" size={16} />
                  </span>
                  <span className="approval-text">
                    <code>?{waiting.ev.action}</code> waits for the agent's OK
                  </span>
                  <Btn size="sm" data-decide="deny" data-id={waiting.id} onClick={() => stream.decide(waiting.id, false)}>
                    Deny
                  </Btn>
                  <Btn size="sm" tone="accent" data-decide="approve" data-id={waiting.id} onClick={() => stream.decide(waiting.id, true)}>
                    Approve
                  </Btn>
                </>
              ) : null}
            </div>
          </div>
          <ToastRegion className="sv-toasts" toaster={toaster} maxVisible={1} side="bottom" align="center">
            {() => (
              <Toast className="sv-toast">
                <ToastTitle className="sv-toast-title" />
              </Toast>
            )}
          </ToastRegion>
        </div>
      </section>
    </div>
  )
}
