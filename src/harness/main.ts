// A bare page for tests and the benchmark: render Jot, read state, events and escape errors, drive it.
// window.jot.render(source, { data }) → { ir, report }; window.jot.events (agent outbox); window.jot.state()
import "../render/web/styles/base.css"
import { compile, toWire } from "../lang/compile"
import { WebRenderer, type AgentEvent, type EscapeError } from "../render/web"

const stage = document.getElementById("stage")!
let renderer: WebRenderer | null = null
const events: AgentEvent[] = []
const escapeErrors: EscapeError[] = []
let approveAnswer = true
const statuses: unknown[] = []

function fresh() {
  renderer?.destroy()
  events.length = 0
  escapeErrors.length = 0
  statuses.length = 0
  renderer = new WebRenderer(stage, {
    emit: (ev) => events.push(ev),
    approve: async (ev) => {
      events.push(ev)
      return approveAnswer
    },
    status: (s) => statuses.push(s),
    escapeError: (e) => escapeErrors.push(e),
  })
  return renderer
}

const api = {
  /** Render a whole document (a fresh widget each time unless keep is set). */
  render(source: string, opts: { data?: Record<string, unknown[]>; keep?: boolean } = {}) {
    const r = opts.keep && renderer ? renderer : fresh()
    const c = compile(source, { data: opts.data })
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
  errors: () => renderer?.escapeErrors() ?? [],
  settled: (t?: number, g?: number) => renderer?.settled(t, g),
  /** the root element of the widget */
  root: () => renderer?.el ?? null,
}
;(window as any).jot = api
document.documentElement.dataset.ready = "1"
