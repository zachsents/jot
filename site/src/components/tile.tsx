// A widget tile (the gallery's and the bench's): a head the page gives, the live widget, and a foot that
// says what it sent the agent, with the events and the source a press away.
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from "react"
import { COMPILE_TIME_TIP, formatMs } from "../lib/compile-time"
import { highlightShorthand } from "../lib/highlight"
import { Outbox, useOutbox } from "./outbox"
import { Btn, IconBtn } from "./ui"
import { Widget, WidgetError, type WidgetHooks } from "./widget"

export function Tile({
  head,
  source,
  data,
  final,
  what = "block",
  onEscapeError,
  onDrawn,
  ...props
}: Omit<ComponentProps<"article">, "children"> & {
  head: ReactNode
  source: string
  data?: Record<string, unknown[]>
  final?: boolean
  /** what the error card calls it */
  what?: string
} & Pick<WidgetHooks, "onEscapeError" | "onDrawn">) {
  const box = useOutbox()
  const [error, setError] = useState<string | null>(null)
  const [ms, setMs] = useState<number | null>(null)
  const [evOpen, setEvOpen] = useState(false)
  const [srcOpen, setSrcOpen] = useState(false)
  const pend = box.pending[0]
  // a ?action opens the events, where its Approve and Deny are
  useEffect(() => {
    if (pend) setEvOpen(true)
  }, [pend])
  const lines = useMemo(() => (srcOpen ? highlightShorthand(source.replace(/\s+$/, "")) : null), [srcOpen, source])
  const cls = ["tile", props.className, box.count ? "has-events" : "", error ? "thrown" : ""].filter(Boolean).join(" ")
  return (
    <article {...props} className={cls}>
      <header className="tile-head">{head}</header>
      <div className="tile-stage">
        {error ? <WidgetError what={what} error={error} /> : null}
        <Widget
          source={source}
          data={data}
          final={final}
          className={error ? "tile-widget hidden" : "tile-widget"}
          onEvent={box.event}
          onApprove={box.approve}
          onEscapeError={(e) => {
            box.error(e)
            onEscapeError?.(e)
          }}
          onDrawn={(err) => {
            if (err) setError(err)
            onDrawn?.(err)
          }}
          onCompiled={setMs}
        />
      </div>
      <footer className="tile-foot">
        <span className="tile-last" aria-live="polite">
          {pend ? (
            <>
              <code>?{pend.ev.action}</code> waits for approval
            </>
          ) : box.count ? (
            `${box.count} sent to the agent`
          ) : (
            "No events yet"
          )}
        </span>
        <span className="tile-ms" title={COMPILE_TIME_TIP}>
          {ms === null ? null : `compiled in ${formatMs(ms)}`}
        </span>
        <Collapsible className="tile-coll" open={evOpen} onOpenChange={setEvOpen}>
          <IconBtn icon="inbox" label={evOpen ? "Hide the events" : "Show the events"} as={<CollapsibleTrigger render={<Btn size="sm" variant="ghost" icon aria-label={evOpen ? "Hide the events" : "Show the events"} className={evOpen ? "on" : ""} />} />} iconSize={15} />
          <CollapsiblePanel className="tile-panel tile-ev">
            <Outbox box={box} compact empty="Nothing sent yet." max={12} />
          </CollapsiblePanel>
        </Collapsible>
        <Collapsible className="tile-coll" open={srcOpen} onOpenChange={setSrcOpen}>
          <IconBtn icon="code" label={srcOpen ? "Hide the source" : "Show the source"} as={<CollapsibleTrigger render={<Btn size="sm" variant="ghost" icon aria-label={srcOpen ? "Hide the source" : "Show the source"} className={srcOpen ? "on" : ""} />} />} iconSize={15} />
          <CollapsiblePanel className="tile-panel tile-src-panel">
            <pre className="tile-src code-block">
              {lines?.map((l, i) => (
                <span key={i}>
                  <span className="ln-t" dangerouslySetInnerHTML={{ __html: l || " " }} />
                  {"\n"}
                </span>
              ))}
            </pre>
          </CollapsiblePanel>
        </Collapsible>
      </footer>
    </article>
  )
}
