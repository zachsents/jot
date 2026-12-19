// A bare page for tests and the benchmark: render Jot, read state, events and escape errors, drive it.
// window.jot.render(source, { data }) → { ir, report }; window.jot.events (agent outbox); window.jot.state()
import "../render/web/styles/base.css"
import { compile, toWire } from "../lang/compile"
import { WebRenderer, type AgentEvent, type EscapeError } from "../render/web"
import { setQuietErrors } from "../render/web/escapes/components"
import { toA2UI, fromA2UI } from "../lang/a2ui"
import { LiveSession, serverGenerator, type Generator, type LiveStatus } from "../live/session"

const stage = document.getElementById("stage")!
let renderer: WebRenderer | null = null
const events: AgentEvent[] = []
const escapeErrors: EscapeError[] = []
let approveAnswer = true
const statuses: unknown[] = []
/** A stand-in for a host that runs tools: given, each event's call settles as it says (a check sets it). */
let toolAnswer: ((ev: AgentEvent) => unknown) | null = null
/** A stand-in for Switch's picture route (`feed tool:`): given, a feed polls it. */
let pictureSource: ((req: { tool: string; args: Record<string, unknown>; have?: string }) => unknown) | null = null
const opened: unknown[] = []
/** A stand-in for a host that draws other widgets (`widget src:`): given, it draws into the element. */
let widgetHost: ((el: HTMLElement, req: { app: string; name: string; input: Record<string, unknown> }) => (() => void) | false) | null = null
/** what `meta` told the host, each change */
const metas: unknown[] = []

function fresh() {
  renderer?.destroy()
  events.length = 0
  escapeErrors.length = 0
  statuses.length = 0
  metas.length = 0
  opened.length = 0
  renderer = new WebRenderer(stage, {
    emit: (ev) => {
      events.push(ev)
      if (toolAnswer) return Promise.resolve().then(() => toolAnswer!(ev))
    },
    open: (req) => {
      opened.push(req)
    },
    // `href:` on a press: recorded with the widgets `open:` asked for, never a real tab
    openUrl: (url) => {
      opened.push({ url })
    },
    picture: (req) => (pictureSource ? (pictureSource(req) as Promise<any>) : null),
    widget: (el, req) => (widgetHost ? widgetHost(el, req) : false),
    meta: (m) => {
      metas.push(m)
    },
    approve: async (ev) => {
      events.push(ev)
      return approveAnswer
    },
    status: (s) => statuses.push(s),
    escapeError: (e) => {
      escapeErrors.push(e)
      ;(api as any).session?.lateError()
    },
  })
  return renderer
}

const api = {
  /**
   * Render a whole document (a fresh widget each time unless keep is set). It's complete unless `final`
   * is false (a prefix of a stream, whose last line may be half written).
   */
  render(source: string, opts: { data?: Record<string, unknown[]>; keep?: boolean; final?: boolean } = {}) {
    const r = opts.keep && renderer ? renderer : fresh()
    const c = compile(source, { data: opts.data, final: opts.final ?? true })
    r.render(c.ir)
    return { ir: c.ir, report: c.report }
  },
  compile,
  toWire,
  get renderer() {
    return renderer
  },
  events,
  escapeErrors,
  statuses,
  state: () => renderer?.plainState() ?? {},
  setApprove(v: boolean) {
    approveAnswer = v
  },
  /** Answer every event as a host running its tool would: a value resolves it, a throw rejects it (`null` stops). */
  setTool(fn: ((ev: AgentEvent) => unknown) | null) {
    toolAnswer = fn
  },
  /** Feed pictures to `feed tool:` (resolve `{ blob }` or `{ url }`, `null` for unchanged; `null` stops). */
  setPicture(fn: typeof pictureSource) {
    pictureSource = fn
  },
  opened,
  /** Draw `widget src:` as a host would (return a cleanup, or false when it can't; `null` stops). */
  setWidget(fn: typeof widgetHost) {
    widgetHost = fn
  },
  metas,
  /** The host's data changed (A2UI updateDataModel). */
  setData(value: Record<string, unknown>, path?: string) {
    renderer?.setData(value, path)
  },
  errors: () => renderer?.escapeErrors() ?? [],
  settled: (t?: number, g?: number) => renderer?.settled(t, g),
  /** the root element of the widget */
  root: () => renderer?.el ?? null,
  toA2UI,
  fromA2UI,
  /** Render A2UI messages (the wire IR) directly. */
  renderA2UI(messages: unknown[]) {
    const r = fresh()
    const ir = fromA2UI(messages)
    r.render(ir)
    return { ir }
  },
  /**
   * Live mode against the server's model: write a widget, run its blocks, repair. `first` replaces the
   * model's first answer with a given widget (a deliberately broken one), so the repair turns are real.
   */
  async live(prompt: string, opts: { model?: string; first?: string; maxRepairs?: number } = {}) {
    const r = fresh()
    const real = serverGenerator()
    let turn = 0
    const gen: Generator = async function* (req, signal) {
      if (turn++ === 0 && opts.first) {
        // stream the canned widget in small pieces, as a model would
        for (let i = 0; i < opts.first.length; i += 12) yield opts.first.slice(i, i + 12)
        return
      }
      yield* real(req, signal)
    }
    const statuses: LiveStatus[] = []
    const t0 = performance.now()
    const session = new LiveSession(
      gen,
      {
        update: (src, final) => r.render(compile(src, { final }).ir),
        check: async () => {
          await r.settled(10000, 1500)
          const states = r.escapeStates()
          return r.escapeErrors().map((e) => ({ ...e, source: states.find((s) => s.nodeId === e.nodeId)?.source }))
        },
        quiet: (on) => setQuietErrors(r, on),
      },
      (s) => statuses.push(JSON.parse(JSON.stringify(s))),
      opts.maxRepairs,
    )
    ;(api as any).session = session
    const status = await session.run(prompt, opts.model)
    return { status, statuses, attempts: session.attempts, source: session.source, ms: Math.round(performance.now() - t0), errorsShown: r.el.querySelectorAll(".jot-escape-error").length }
  },
  /** Live mode with a scripted model: each turn answers the next string (for deterministic repair checks). */
  async liveScripted(turns: string[], opts: { maxRepairs?: number } = {}) {
    const r = fresh()
    const asked: unknown[] = []
    let i = 0
    const gen: Generator = async function* (req) {
      asked.push(JSON.parse(JSON.stringify(req)))
      const t = turns[i++] ?? ""
      for (let k = 0; k < t.length; k += 16) yield t.slice(k, k + 16)
    }
    const statuses: LiveStatus[] = []
    const session = new LiveSession(
      gen,
      {
        update: (src, final) => r.render(compile(src, { final }).ir),
        check: async () => {
          await r.settled(10000, 1500)
          const states = r.escapeStates()
          return r.escapeErrors().map((e) => ({ ...e, source: states.find((s) => s.nodeId === e.nodeId)?.source }))
        },
        quiet: (on) => setQuietErrors(r, on),
      },
      (s) => statuses.push(JSON.parse(JSON.stringify(s))),
      opts.maxRepairs,
    )
    ;(api as any).session = session
    ;(api as any).scripted = { asked, statuses }
    const status = await session.run("scripted")
    return { status, statuses, asked, source: session.source }
  },
}
;(window as any).jot = api
document.documentElement.dataset.ready = "1"
