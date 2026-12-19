// The agent outbox: what a widget sends back to the agent. `!action` events (after a change), `?action`
// approval requests (before a change; they wait here for Approve or Deny) and escaped blocks that failed.
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { useCallback, useMemo, useRef, useState } from "react"
import type { AgentEvent, EscapeError } from "../../../src/render/web"
import { time } from "../lib/format"
import { highlightJSON } from "../lib/highlight"
import { Btn, Icon } from "./ui"

export type Entry =
  | { kind: "event"; key: number; ev: AgentEvent; decided?: "approved" | "denied" }
  | { kind: "pending"; key: number; ev: AgentEvent }
  | { kind: "error"; key: number; err: EscapeError }

let seq = 0

/** The outbox's entries and what a renderer's hooks call. Newest first. */
export function useOutbox() {
  const [entries, setEntries] = useState<Entry[]>([])
  const waiting = useRef(new Map<number, (ok: boolean) => void>())
  const event = useCallback((ev: AgentEvent) => setEntries((l) => [{ kind: "event", key: ++seq, ev }, ...l]), [])
  // a block that fails again replaces its earlier error
  const error = useCallback((err: EscapeError) => setEntries((l) => [{ kind: "error", key: ++seq, err }, ...l.filter((e) => !(e.kind === "error" && e.err.nodeId === err.nodeId))]), [])
  /** a `?action`: it waits until someone approves or denies it */
  const approve = useCallback(
    (ev: AgentEvent) =>
      new Promise<boolean>((resolve) => {
        const key = ++seq
        waiting.current.set(key, resolve)
        setEntries((l) => [{ kind: "pending", key, ev }, ...l])
      }),
    [],
  )
  const decide = useCallback((key: number, ok: boolean) => {
    const resolve = waiting.current.get(key)
    if (!resolve) return
    waiting.current.delete(key)
    setEntries((l) => l.map((e) => (e.kind === "pending" && e.key === key ? { kind: "event", key, ev: { ...e.ev, at: Date.now() }, decided: ok ? "approved" : "denied" } : e)))
    resolve(ok)
  }, [])
  const clear = useCallback(() => {
    for (const resolve of waiting.current.values()) resolve(false)
    waiting.current.clear()
    setEntries([])
  }, [])
  const pending = useMemo(() => entries.filter((e): e is Extract<Entry, { kind: "pending" }> => e.kind === "pending"), [entries])
  return { entries, pending, count: entries.length, event, error, approve, decide, clear }
}
export type OutboxState = ReturnType<typeof useOutbox>

function Json({ value }: { value: unknown }) {
  return <pre className="json small" dangerouslySetInnerHTML={{ __html: highlightJSON(JSON.stringify(value, null, 2)) }} />
}

/** The entries as a list: each one opens to the JSON the agent gets. */
export function Outbox({ box, empty, max = 40, compact }: { box: OutboxState; empty: string; max?: number; compact?: boolean }) {
  const cls = compact ? "outbox outbox-compact" : "outbox"
  if (!box.entries.length)
    return (
      <div className={cls}>
        <p className="empty">{empty}</p>
      </div>
    )
  return (
    <div className={cls}>
      {box.entries.slice(0, max).map((e, i) => {
        const first = i === 0 && !compact
        if (e.kind === "pending") {
          const { at, ...rest } = e.ev
          return (
            <div key={e.key} className="ev ev-pending" role="group" aria-label={`Approval request ?${e.ev.action}`}>
              <div className="ev-row">
                <span className="pill pill-before">?{e.ev.action}</span>
                <span className="ev-src">waits for approval</span>
                <span className="ev-t">{time(at)}</span>
              </div>
              {compact ? null : <Json value={{ event: "ui.approval_request", ...rest }} />}
              <div className="ev-actions">
                <Btn size="sm" onClick={() => box.decide(e.key, false)}>
                  <Icon name="x" size={14} />
                  <span>Deny</span>
                </Btn>
                <Btn size="sm" tone="accent" onClick={() => box.decide(e.key, true)}>
                  <Icon name="check" size={14} />
                  <span>Approve</span>
                </Btn>
              </div>
            </div>
          )
        }
        if (e.kind === "error") {
          const { at, ...rest } = e.err
          return (
            <Collapsible key={e.key} className="ev ev-error" defaultOpen={first}>
              <CollapsibleTrigger className="ev-sum">
                <span className="pill pill-error">{e.err.block} error</span>
                <span className="ev-src">
                  L{e.err.nodeLine}
                  {e.err.line ? ` · line ${e.err.line} of the fence` : ""}
                </span>
                <span className="ev-t">{time(at)}</span>
              </CollapsibleTrigger>
              <CollapsiblePanel>
                <Json value={{ event: "ui.escape_error", ...rest }} />
              </CollapsiblePanel>
            </Collapsible>
          )
        }
        const { at, ...rest } = e.ev
        const body = e.decided ? { event: "ui.approval", approved: e.decided === "approved", ...rest } : { event: "ui.event", ...rest }
        return (
          <Collapsible key={e.key} className="ev" defaultOpen={first}>
            <CollapsibleTrigger className="ev-sum">
              <span className={`pill ${e.ev.kind === "before" ? "pill-before" : "pill-after"}`}>
                {e.ev.kind === "before" ? "?" : "!"}
                {e.ev.action}
              </span>
              <span className="ev-src">
                {e.ev.type} · L{e.ev.line}
              </span>
              {e.decided ? (
                <span className="ev-tag" data-kind={e.decided}>
                  {e.decided}
                </span>
              ) : null}
              <span className="ev-t">{time(at)}</span>
            </CollapsibleTrigger>
            <CollapsiblePanel>
              <Json value={body} />
            </CollapsiblePanel>
          </Collapsible>
        )
      })}
    </div>
  )
}
