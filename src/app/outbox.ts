// The agent outbox: what the widget sends back to the agent. `!action` events (after a change), `?action`
// approval requests (before a change; they wait here for Approve or Deny) and escaped blocks that failed.
import type { AgentEvent, EscapeError } from "../render/web"
import { highlightJSON } from "./highlight"
import { esc, ic, time } from "./ui"

type Entry =
  | { kind: "event"; ev: AgentEvent; decided?: "approved" | "denied" }
  | { kind: "pending"; ev: AgentEvent; resolve: (ok: boolean) => void; id: number }
  | { kind: "error"; err: EscapeError }

let seq = 0

export class Outbox {
  private entries: Entry[] = []
  /** called whenever the list changes (counts, pending approvals) */
  onChange: () => void = () => {}

  constructor(
    readonly el: HTMLElement,
    private opts: { compact?: boolean; empty: string; max?: number },
  ) {
    el.classList.add("outbox")
    if (opts.compact) el.classList.add("outbox-compact")
    el.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-decide]")
      if (b) this.decide(Number(b.dataset.id), b.dataset.decide === "approve")
    })
    this.paint()
  }

  get count() {
    return this.entries.length
  }
  get pending() {
    return this.entries.filter((e): e is Extract<Entry, { kind: "pending" }> => e.kind === "pending")
  }

  clear() {
    for (const p of this.pending) p.resolve(false)
    this.entries = []
    this.paint()
  }

  event(ev: AgentEvent) {
    this.entries.unshift({ kind: "event", ev })
    this.paint()
  }

  error(err: EscapeError) {
    // a block that fails again replaces its earlier error
    this.entries = this.entries.filter((e) => !(e.kind === "error" && e.err.nodeId === err.nodeId))
    this.entries.unshift({ kind: "error", err })
    this.paint()
  }

  /** A `?action`: it waits in the outbox until someone approves or denies it. */
  approve(ev: AgentEvent): Promise<boolean> {
    return new Promise((resolve) => {
      this.entries.unshift({ kind: "pending", ev, resolve, id: ++seq })
      this.paint()
    })
  }

  decide(id: number, ok: boolean) {
    const i = this.entries.findIndex((e) => e.kind === "pending" && e.id === id)
    if (i < 0) return
    const p = this.entries[i] as Extract<Entry, { kind: "pending" }>
    this.entries[i] = { kind: "event", ev: { ...p.ev, at: Date.now() }, decided: ok ? "approved" : "denied" }
    this.paint()
    p.resolve(ok)
  }

  private paint() {
    const { el, opts } = this
    if (!this.entries.length) {
      el.innerHTML = `<p class="empty">${opts.empty}</p>`
      this.onChange()
      return
    }
    el.innerHTML = this.entries
      .slice(0, opts.max ?? 40)
      .map((e, i) => this.entryHTML(e, i === 0))
      .join("")
    this.onChange()
  }

  private entryHTML(e: Entry, first: boolean): string {
    const open = first && !this.opts.compact ? " open" : ""
    if (e.kind === "pending") {
      const { at, ...rest } = e.ev
      return `<div class="ev ev-pending" role="group" aria-label="Approval request ?${esc(e.ev.action)}">
        <div class="ev-row"><span class="pill pill-before">?${esc(e.ev.action)}</span><span class="ev-src">waits for approval</span><span class="ev-t">${time(at)}</span></div>
        ${this.opts.compact ? "" : `<pre class="json small">${highlightJSON(JSON.stringify({ event: "ui.approval_request", ...rest }, null, 2))}</pre>`}
        <div class="ev-actions"><button type="button" class="ab sm" data-decide="deny" data-id="${e.id}">${ic("x", 14)}<span>Deny</span></button><button type="button" class="ab sm primary" data-decide="approve" data-id="${e.id}">${ic("check", 14)}<span>Approve</span></button></div>
      </div>`
    }
    if (e.kind === "error") {
      const { at, ...rest } = e.err
      return `<details class="ev ev-error"${open}><summary><span class="pill pill-error">${esc(e.err.block)} error</span><span class="ev-src">L${e.err.nodeLine}${e.err.line ? ` · line ${e.err.line} of the fence` : ""}</span><span class="ev-t">${time(at)}</span></summary><pre class="json small">${highlightJSON(JSON.stringify({ event: "ui.escape_error", ...rest }, null, 2))}</pre></details>`
    }
    const { at, ...rest } = e.ev
    const sigil = e.ev.kind === "before" ? "?" : "!"
    const tag = e.decided ? `<span class="ev-tag" data-kind="${e.decided}">${e.decided}</span>` : ""
    const body = e.decided
      ? { event: "ui.approval", approved: e.decided === "approved", ...rest }
      : { event: "ui.event", ...rest }
    return `<details class="ev"${open}><summary><span class="pill ${e.ev.kind === "before" ? "pill-before" : "pill-after"}">${sigil}${esc(e.ev.action)}</span><span class="ev-src">${esc(e.ev.type)} · L${e.ev.line}</span>${tag}<span class="ev-t">${time(at)}</span></summary><pre class="json small">${highlightJSON(JSON.stringify(body, null, 2))}</pre></details>`
  }
}
