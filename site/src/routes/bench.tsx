// The benchmark: bench/results/latest.json, every section. Anything missing says "not measured yet".
// Under the scenario table, every scenario's widget, live (bench/scenarios/<id>/widget.jot with its
// scenario.json host data, the way bench/run.ts renders it), drawn by the same renderer as the gallery.
import { createFileRoute } from "@tanstack/react-router"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import type { EscapeError } from "../../../src/render/web"
import { Tile } from "../components/tile"
import { TokenHeadline } from "../components/tokens"
import { ExtLink, Icon } from "../components/ui"
import { ms, num, pct, REPO } from "../lib/format"
import { benchState } from "../lib/hooks"
import { useReady } from "../lib/ready"
import { useResults, type Agg, type Results } from "../lib/results"
import { seo } from "../lib/seo"

export const Route = createFileRoute("/bench")({
  head: () => seo({ title: "Bench · Jot", path: "/bench", description: "The same widgets written in Jot, JSX, A2UI and Intelligent UI: tokens counted, every widget rendered and tested." }),
  component: Bench,
})

// ------------------------------------------------------------------ the widgets

interface BenchWidget {
  id: string
  title: string
  prompt: string
  source: string
  data: Record<string, unknown[]>
  /** the widget's own width (its first line's w:[…px]), for the tile's span */
  width: number
}

const SOURCES = import.meta.glob<string>("../../../bench/scenarios/*/widget.jot", { query: "?raw", import: "default", eager: true })
const META = import.meta.glob<{ id?: string; title?: string; prompt?: string; data?: Record<string, unknown[]> }>("../../../bench/scenarios/*/scenario.json", { import: "default", eager: true })
const WIDGETS = new Map<string, BenchWidget>()
for (const [path, source] of Object.entries(SOURCES)) {
  const dir = path.split("/").slice(-2, -1)[0]
  const meta = Object.entries(META).find(([p]) => p.split("/").slice(-2, -1)[0] === dir)?.[1] ?? {}
  const id = meta.id ?? dir
  const w = /w:\[(\d+)px\]/.exec(source.split("\n")[0] ?? "")
  WIDGETS.set(id, { id, title: meta.title ?? id, prompt: meta.prompt ?? "", source, data: meta.data ?? {}, width: w ? Number(w[1]) : 480 })
}

function widgetList(r: Results | null): BenchWidget[] {
  // the table's order first, then any scenario the results don't list yet
  const order = (r?.scenarios ?? []).map((s) => s.id)
  return [...WIDGETS.values()].sort((a, b) => {
    const ia = order.indexOf(a.id)
    const ib = order.indexOf(b.id)
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.id.localeCompare(b.id)
  })
}

// ------------------------------------------------------------------ small parts

function NotMeasured({ children }: { children?: ReactNode }) {
  return <p className="empty not-measured">{children ? <>Not measured yet: {children}</> : "Not measured yet."}</p>
}

// a saving is green; a format that beats Jot on a widget shows as a plain negative
function Saved({ a, b }: { a?: number; b?: number }) {
  if (typeof a !== "number" || typeof b !== "number" || !(b > 0)) return <td className="n dim">–</td>
  return <td className={a <= b ? "n sv" : "n neg"}>{a <= b ? pct(1 - a / b) : `−${pct(a / b - 1)}`}</td>
}

function Yes({ ok, yes = "pass", no = "fail" }: { ok: boolean | undefined; yes?: string; no?: string }) {
  if (ok === undefined) return <span className="dim">–</span>
  return <span className={`sup ${ok ? "sup-native" : "sup-unsupported"}`}>{ok ? yes : no}</span>
}

function Notes({ text, checks }: { text?: string; checks?: { name: string; ok: boolean; detail?: string }[] }) {
  if (!checks?.length) return <>{text ?? ""}</>
  const bad = checks.filter((c) => !c.ok).length
  return (
    <>
      {text ?? ""}
      <Collapsible className="checks" defaultOpen={bad > 0}>
        <CollapsibleTrigger className="checks-sum">
          <Icon name="chevron-right" size={12} className="checks-chev" />
          <span>
            {checks.length} checks{bad ? `, ${bad} failed` : ""}
          </span>
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <ul>
            {checks.map((c, i) => (
              <li key={i} data-ok={c.ok ? 1 : 0}>
                <span className="check-mark">{c.ok ? "✓" : "✗"}</span>
                <span>
                  {c.name}
                  {c.detail && !c.ok ? (
                    <>
                      {" "}
                      <code>{c.detail.slice(0, 200)}</code>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </CollapsiblePanel>
      </Collapsible>
    </>
  )
}

function Section({ id, title, lede, children }: { id: string; title: string; lede?: string; children: ReactNode }) {
  return (
    <section className="bench-sec" id={id} aria-labelledby={`${id}-h`}>
      <div className="sec-head">
        <h2 id={`${id}-h`}>{title}</h2>
        {lede ? <p>{lede}</p> : null}
      </div>
      {children}
    </section>
  )
}

// ------------------------------------------------------------------ the sections

function Headline({ r }: { r: Results | null }) {
  const c = r?.aggregate?.claude
  const o = r?.aggregate?.o200k
  if (!c || typeof c.jot !== "number")
    return r ? (
      <NotMeasured />
    ) : (
      <NotMeasured>
        the benchmark hasn't written <code>bench/results/latest.json</code>.
      </NotMeasured>
    )
  const cross = (a?: Agg) => {
    if (!a || typeof a.jot !== "number") return null
    let tail = ""
    if (typeof a.vsJsx === "number") tail = ` (${pct(a.vsJsx)} fewer than JSX${a.iui ? `, ${pct(a.vsIui ?? 0)} fewer than Intelligent UI` : ""}`
    if (typeof a.vsA2ui === "number") tail += `, ${pct(a.vsA2ui)} fewer than A2UI)`
    else if (typeof a.vsJsx === "number") tail += ")"
    return (
      <p className="fine">
        Cross-check with {r?.tokenizers?.o200k?.label ?? "o200k_base (tiktoken)"}: Jot {num(a.jot)}, JSX {num(a.jsx)}
        {a.iui ? `, Intelligent UI ${num(a.iui)}` : ""}, A2UI {num(a.a2ui)}
        {tail}.
      </p>
    )
  }
  return (
    <>
      <TokenHeadline results={r} />
      <p className="fine">
        Total tokens across every scenario, counted by the <b>{r?.tokenizers?.claude?.label ?? "Claude tokenizer"}</b>. The JSX baselines are hand-written: the same widget, as tight as a person would write it against a component
        library. A2UI JSON is this compiler's wire output for the same widget. Intelligent UI is OpenAI's ChatGPT format, reconstructed from <ExtLink href="https://openai.com/index/how-we-built-intelligent-ui/">their article</ExtLink>: they
        haven't published its grammar, so <ExtLink href={`${REPO}/blob/main/bench/iui/FORMAT.md`}>FORMAT.md</ExtLink> marks every rule stated or guessed, and the guesses lean toward fewer tokens.
      </p>
      {cross(o)}
    </>
  )
}

function Scenarios({ r }: { r: Results | null }) {
  const list = r?.scenarios ?? []
  if (!list.length) return <NotMeasured />
  const sum = (k: "jot" | "jsx" | "iui" | "a2ui") => list.reduce((a, s) => a + (s.tokens?.claude?.[k] ?? 0), 0)
  return (
    <>
      <div className="table-box">
        <table className="data">
          <thead>
            <tr>
              <th scope="col">Scenario</th>
              <th scope="col" className="n">Jot</th>
              <th scope="col" className="n">JSX</th>
              <th scope="col" className="n">Intelligent UI</th>
              <th scope="col" className="n">A2UI</th>
              <th scope="col" className="n">vs JSX</th>
              <th scope="col" className="n">vs IUI</th>
              <th scope="col" className="n">vs A2UI</th>
              <th scope="col">Render</th>
              <th scope="col" className="n">Escape errors</th>
              <th scope="col" className="n">Behaviors</th>
              <th scope="col" className="n">Time</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => {
              const t = s.tokens?.claude ?? {}
              const rd = s.render
              const beh = rd?.behaviors
              return (
                <tr key={s.id}>
                  <th scope="row">
                    {WIDGETS.has(s.id) ? (
                      <a className="row-link" href={`#w-${s.id}`}>
                        {s.title ?? s.id}
                      </a>
                    ) : (
                      (s.title ?? s.id)
                    )}
                  </th>
                  <td className="n">{num(t.jot)}</td>
                  <td className="n">{num(t.jsx)}</td>
                  <td className="n">{num(t.iui)}</td>
                  <td className="n">{num(t.a2ui)}</td>
                  <Saved a={t.jot} b={t.jsx} />
                  <Saved a={t.jot} b={t.iui} />
                  <Saved a={t.jot} b={t.a2ui} />
                  <td>
                    <Yes ok={rd?.ok} yes="renders" no="broken" />
                  </td>
                  <td className="n">{rd ? rd.escapeErrors ? <span className="warn-n">{rd.escapeErrors}</span> : "0" : "–"}</td>
                  <td className="n">{beh ? <span className={beh.passed === beh.total ? "" : "warn-n"}>{`${beh.passed}/${beh.total}`}</span> : "–"}</td>
                  <td className="n">{typeof rd?.ms === "number" ? ms(rd.ms) : "–"}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">All {list.length}</th>
              <td className="n">{num(sum("jot"))}</td>
              <td className="n">{num(sum("jsx"))}</td>
              <td className="n">{num(sum("iui"))}</td>
              <td className="n">{num(sum("a2ui"))}</td>
              <Saved a={sum("jot")} b={sum("jsx")} />
              <Saved a={sum("jot")} b={sum("iui")} />
              <Saved a={sum("jot")} b={sum("a2ui")} />
              <td colSpan={4} />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="fine">
        Tokens by the Claude tokenizer. Each name jumps to its widget, live, below the table. Correctness: the scenario rendered in headless Chrome, how many escaped blocks failed, and how many of its behaviors passed when driven with
        real keys and pointer.
      </p>
    </>
  )
}

function Stress({ r }: { r: Results | null }) {
  const list = r?.stress ?? []
  if (!list.length) return <NotMeasured />
  return (
    <div className="table-box">
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Test</th>
            <th scope="col">Result</th>
            <th scope="col" className="n">Passed</th>
            <th scope="col" className="n">Time</th>
            <th scope="col" className="wide">Notes</th>
          </tr>
        </thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.id}>
              <th scope="row">{s.title ?? s.id}</th>
              <td>
                <Yes ok={s.passed === s.total} />
              </td>
              <td className="n">{`${s.passed}/${s.total}`}</td>
              <td className="n">{typeof s.ms === "number" ? ms(s.ms) : "–"}</td>
              <td className="wide note-cell">
                <Notes text={s.notes} checks={s.checks} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function A11y({ r }: { r: Results | null }) {
  const list = r?.a11y ?? []
  if (!list.length) return <NotMeasured />
  return (
    <div className="table-box">
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Component</th>
            <th scope="col">Role</th>
            <th scope="col">Keyboard</th>
            <th scope="col" className="wide">Notes</th>
          </tr>
        </thead>
        <tbody>
          {list.map((a, i) => (
            <tr key={i}>
              <th scope="row">
                <code>{a.component}</code>
              </th>
              <td>
                <code className="dim-code">{a.role ?? "–"}</code>
              </td>
              <td>
                <Yes ok={a.keyboard} yes="yes" no="no" />
              </td>
              <td className="wide note-cell">{a.notes ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** a count, or a list of what was counted (newer results list each turn) */
const count = (v: unknown) => (typeof v === "number" ? v : Array.isArray(v) ? v.length : "–")

function Live({ r }: { r: Results | null }) {
  const list = r?.live ?? []
  if (!list.length) return <NotMeasured />
  const tone = (o: string) => (o === "clean" ? "sup-native" : o === "repaired" ? "sup-degraded" : "sup-unsupported")
  return (
    <div className="table-box">
      <table className="data">
        <thead>
          <tr>
            <th scope="col" className="wide">Prompt</th>
            <th scope="col">Model</th>
            <th scope="col">Outcome</th>
            <th scope="col" className="n">Repairs</th>
            <th scope="col" className="n">Turns</th>
            <th scope="col" className="n">Time</th>
          </tr>
        </thead>
        <tbody>
          {list.map((l, i) => (
            <tr key={`${l.id}/${i}`}>
              <td className="wide note-cell">{l.prompt}</td>
              <td className="nowrap">{(l.model ?? "").replace(/^anthropic\//, "")}</td>
              <td>
                <span className={`sup ${tone(l.outcome)}`}>{l.outcome}</span>
              </td>
              <td className="n">{count(l.retries)}</td>
              <td className="n">{count(l.attempts)}</td>
              <td className="n">{typeof l.ms === "number" ? ms(l.ms) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Parity({ r }: { r: Results | null }) {
  const list = r?.parity ?? []
  if (!list.length) return <NotMeasured />
  const tone = (x: string) => (x === "yes" ? "sup-native" : x === "partial" ? "sup-degraded" : "sup-unsupported")
  const done = list.filter((p) => p.recreated === "yes").length
  const part = list.filter((p) => p.recreated === "partial").length
  return (
    <>
      <p className="fine sec-sum">
        {done} of {list.length} recreated in full, {part} in part.
      </p>
      <div className="table-box">
        <table className="data">
          <thead>
            <tr>
              <th scope="col">Widget</th>
              <th scope="col">Recreated</th>
              <th scope="col" className="n">Jot</th>
              <th scope="col" className="n">Original</th>
              <th scope="col" className="n">Delta</th>
              <th scope="col" className="wide">Missing</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p, i) => (
              <tr key={i}>
                <th scope="row">{p.widget}</th>
                <td>
                  <span className={`sup ${tone(p.recreated)}`}>{p.recreated}</span>
                </td>
                <td className="n">{num(p.jotTokens)}</td>
                <td className="n">{num(p.originalTokens)}</td>
                <td className="n">
                  {typeof p.delta === "number" ? <span className={p.delta <= 0 ? "sv" : "warn-n"}>{`${p.delta > 0 ? "+" : ""}${Math.abs(p.delta) < 1 && p.delta !== 0 ? pct(p.delta) : num(p.delta)}`}</span> : "–"}
                </td>
                <td className="wide note-cell">{p.missing ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

const WidgetTile = memo(function WidgetTile({ w, full, tokens, onDrawn, onEscapeError }: { w: BenchWidget; full: boolean; tokens: { jot?: number; jsx?: number } | undefined; onDrawn: (w: BenchWidget, error?: string) => void; onEscapeError: (w: BenchWidget, e: EscapeError) => void }) {
  return (
    <Tile
      className={full ? "wtile wtile-full" : "wtile"}
      id={`w-${w.id}`}
      data-id={w.id}
      aria-labelledby={`w-${w.id}-h`}
      what="widget"
      source={w.source}
      data={w.data}
      final
      onDrawn={(error) => onDrawn(w, error)}
      onEscapeError={(e) => onEscapeError(w, e)}
      head={
        <>
          <div className="tile-title">
            <h3 className="wtile-name" id={`w-${w.id}-h`}>
              {w.title}
            </h3>
            {tokens && typeof tokens.jot === "number" ? (
              <span className="wtile-tok">
                {num(tokens.jot)} tokens
                {tokens.jsx ? (
                  <>
                    , <span className="sv">{pct(1 - tokens.jot / tokens.jsx)}</span> fewer than JSX
                  </>
                ) : null}
              </span>
            ) : null}
          </div>
          {w.prompt ? (
            <p className="tile-cap" title={w.prompt}>
              {w.prompt}
            </p>
          ) : null}
        </>
      }
    />
  )
})

function Widgets({ list, r, onDrawn, onEscapeError }: { list: BenchWidget[]; r: Results | null; onDrawn: (w: BenchWidget, error?: string) => void; onEscapeError: (w: BenchWidget, e: EscapeError) => void }) {
  if (!list.length)
    return (
      <NotMeasured>
        no scenarios in <code>bench/scenarios</code>.
      </NotMeasured>
    )
  // two columns: a widget up to 680px wide takes one, a wider one the whole row. An odd count of narrow
  // ones would leave a hole, so the widest of them takes the row instead.
  const narrow = list.filter((w) => w.width <= 680)
  const full = new Set(list.filter((w) => w.width > 680).map((w) => w.id))
  if (narrow.length % 2) full.add([...narrow].sort((a, b) => b.width - a.width)[0].id)
  return (
    <div className="wgrid">
      {list.map((w) => (
        <WidgetTile key={w.id} w={w} full={full.has(w.id)} tokens={r?.scenarios?.find((s) => s.id === w.id)?.tokens?.claude} onDrawn={onDrawn} onEscapeError={onEscapeError} />
      ))}
    </div>
  )
}

const TOC = [
  ["b-tokens", "Tokens"],
  ["b-scen", "Scenarios"],
  ["b-widgets", "Widgets"],
  ["b-stress", "Stress"],
  ["b-a11y", "Accessibility"],
  ["b-live", "Live runs"],
  ["b-parity", "Switch parity"],
] as const

function Bench() {
  const r = useResults()
  const when = r?.measuredAt ? new Date(r.measuredAt) : null
  const list = widgetList(r)

  // every widget reports once, drawn or thrown; the page is ready when all have
  const left = useRef(WIDGETS.size)
  const [done, setDone] = useState(WIDGETS.size === 0)
  useEffect(() => {
    benchState.tiles = WIDGETS.size
    benchState.rendered = 0
    benchState.thrown = []
    benchState.escapeErrors = []
  }, [])
  const onDrawn = useCallback((w: BenchWidget, error?: string) => {
    if (error) benchState.thrown.push({ id: w.id, error })
    else benchState.rendered++
    if (--left.current === 0) setDone(true)
  }, [])
  const onEscapeError = useCallback((w: BenchWidget, e: EscapeError) => {
    benchState.escapeErrors.push({ id: w.id, message: e.message })
  }, [])
  useReady(done)
  // a link to a section or a widget lands on it once the widgets above it have drawn, so it stays put
  useEffect(() => {
    if (!done) return
    // an old link said /bench?w=<id>
    const w = new URLSearchParams(location.search).get("w")
    const id = location.hash ? decodeURIComponent(location.hash.slice(1)) : w ? `w-${w}` : ""
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" })
  }, [done])

  return (
    <div className="page page-bench">
      <header className="page-head">
        <div>
          <h1>Bench</h1>
          <p className="lede">
            The same widgets written four ways, counted and rendered for real.{" "}
            {when && !isNaN(+when) ? `Measured ${when.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}.` : "No results file yet."}
          </p>
        </div>
        <nav className="toc" aria-label="Sections">
          {TOC.map(([id, t]) => (
            <a key={id} href={`#${id}`}>
              {t}
            </a>
          ))}
        </nav>
      </header>
      <Section id="b-tokens" title="Tokens">
        <Headline r={r} />
      </Section>
      <Section id="b-scen" title="Scenarios" lede="Each scenario's tokens, savings and whether it works.">
        <Scenarios r={r} />
      </Section>
      <Section id="b-widgets" title="Widgets" lede="Every scenario's Jot, live, with the host data the benchmark gives it. Press, drag and type in them.">
        <Widgets list={list} r={r} onDrawn={onDrawn} onEscapeError={onEscapeError} />
      </Section>
      <Section id="b-stress" title="Stress tests" lede="Deep trees, big data, every behavior on one list, every prefix of a stream, adversarial input.">
        <Stress r={r} />
      </Section>
      <Section id="b-a11y" title="Accessibility" lede="Roles and keyboard support per component, checked in headless Chrome.">
        <A11y r={r} />
      </Section>
      <Section id="b-live" title="Live runs" lede="A model writing widgets from prompts, and how many repair turns its escaped blocks needed.">
        <Live r={r} />
      </Section>
      <Section id="b-parity" title="Switch parity" lede="Widgets from Switch recreated in Jot: what made it, what's missing, and the token difference.">
        <Parity r={r} />
      </Section>
    </div>
  )
}
