// One Jot widget on a page, wired to a host: the MCP Apps view and the browser preview both use it.
// The host gets everything the widget does (events, approvals, state, failed blocks) and can drive it
// back (new source, state, presses), so an agent can do anything a person can do on it.
import "../render/web/styles/base.css"
import { compile, init } from "../lang/compile"
import { WebRenderer, type AgentEvent, type EscapeError } from "../render/web"
import { setQuietErrors } from "../render/web/escapes/components"

export interface WidgetHost {
  /** an !action fired (after the change) */
  event(ev: AgentEvent): void
  /** a ?action wants the agent's OK; resolve true to let it through */
  approve(ev: AgentEvent): Promise<boolean>
  /** the widget's state changed (debounced) */
  state(s: Record<string, unknown>): void
  /** escaped blocks that failed, once the render has settled (empty when all are clean) */
  errors(errs: EscapeError[]): void
}

// the compiler is wasm: start loading it now, in the background (a show() before it's ready loads it at once)
init().catch(() => {})

export type Command =
  | { t: "source"; source: string; data?: Record<string, unknown[]> }
  | { t: "state"; values: Record<string, unknown> }
  | { t: "press"; target: string }
  | { t: "set"; target: string; value: unknown }

export class Widget {
  r: WebRenderer
  source = ""
  private stateTimer = 0
  private settleRun = 0
  private settledOnce = false

  constructor(
    readonly stage: HTMLElement,
    readonly host: WidgetHost,
  ) {
    this.r = this.make()
  }

  private make() {
    const r = new WebRenderer(this.stage, {
      emit: (ev) => this.host.event(ev),
      approve: (ev) => this.host.approve(ev),
      // a block that fails later (a click handler, a timer) is reported too, so the agent can repair it
      escapeError: () => {
        if (this.settledOnce) this.host.errors(this.r.escapeErrors())
      },
    })
    r.sinks.add({ state: () => this.queueState() })
    return r
  }

  private queueState() {
    clearTimeout(this.stateTimer)
    this.stateTimer = window.setTimeout(() => this.host.state(this.r.plainState()), 250)
  }

  /**
   * Draw (or redraw) a whole document. While it streams, call it with each prefix and `final` false; the
   * complete source (`final`, the default) leaves nothing partial and reports the blocks that failed.
   */
  show(source: string, data?: Record<string, unknown[]>, final = true) {
    this.source = source
    const c = compile(source, { data, final })
    this.r.render(c.ir)
    if (final) void this.settle()
    return c
  }

  /** Once blocks have run, report the ones that failed (or that all are clean). */
  async settle() {
    const run = ++this.settleRun
    this.settledOnce = false
    await this.r.settled(10000, 1200)
    if (run !== this.settleRun) return
    this.settledOnce = true
    this.host.errors(this.r.escapeErrors())
  }

  /** Hold failed blocks as "repairing" while the agent fixes them, instead of showing the error. */
  quiet(on: boolean) {
    setQuietErrors(this.r, on)
  }

  apply(cmd: Command): { ok: boolean; message?: string } {
    if (cmd.t === "source") {
      this.show(cmd.source, cmd.data)
      return { ok: true }
    }
    if (cmd.t === "state") {
      for (const [k, v] of Object.entries(cmd.values)) this.r.setState(k, v)
      return { ok: true }
    }
    const el = this.find(cmd.target)
    if (!el) return { ok: false, message: `no element #${cmd.target}` }
    if (cmd.t === "press") {
      const target = (el.matches("button, [role=button], a, input, [tabindex]") ? el : el.querySelector("button, [role=button], a, input, [tabindex]")) as HTMLElement | null
      ;(target ?? el).click()
      return { ok: true }
    }
    this.r.setState(cmd.target, cmd.value)
    return { ok: true }
  }

  private find(target: string): HTMLElement | undefined {
    const id = target.replace(/^#/, "")
    for (const [, e] of this.r.entries()) if (e.node.id === id) return e.el
    return this.r.elementFor(id)
  }
}

/** A short plain-text line for an event, for a chat message. */
export function describe(ev: AgentEvent): string {
  const what = ev.kind === "before" ? `?${ev.action}` : `!${ev.action}`
  const val = ev.value === undefined ? "" : ` value=${JSON.stringify(ev.value)}`
  const item = ev.item === undefined ? "" : ` item=${JSON.stringify(ev.item)}`
  return `${what} on ${ev.type}${ev.node ? ` (${ev.node})` : ""}${val}${item}`
}
