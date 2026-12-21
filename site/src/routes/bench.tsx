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
import { getParity, useResults, type Agg, type ParityTok, type Results, type Tok } from "../lib/results"
import { seo } from "../lib/seo"

export const Route = createFileRoute("/bench")({
  head: () => seo({ title: "Benchmarks · Jot", path: "/bench", description: "Compare token counts for the same widgets in Jot, JSX, A2UI and Intelligent UI. Check the render and test results for each widget." }),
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

const isN = (v: unknown): v is number => typeof v === "number" && isFinite(v)

/** How Jot's count compares with another format's, in words used everywhere on the page: "70% fewer" /
 * "15% more". Jot ahead is green (sv); Jot behind is a plain loss (neg); a tie is dim. */
function Diff({ jot, other }: { jot?: number; other?: number }) {
  if (!isN(jot) || !isN(other) || !(other > 0)) return <span className="dim">–</span>
  const fewer = jot <= other
  const p = Math.round(Math.abs(fewer ? 1 - jot / other : jot / other - 1) * 100)
  if (p === 0) return <span className="dim">same</span>
  return <span className={fewer ? "sv" : "neg"}>{`${p}% ${fewer ? "fewer" : "more"}`}</span>
}

/** A token cell: Claude's count (primary) with o200k's under it, dim. */
function Two({ c, o }: { c?: number; o?: number }) {
  return (
    <td className="n">
      <span className="t1">{num(c)}</span>
      <span className="t2">{num(o)}</span>
    </td>
  )
}
/** A "vs" cell: the Claude difference, o200k's under it. */
function TwoDiff({ c, o }: { c: [number | undefined, number | undefined]; o: [number | undefined, number | undefined] }) {
  return (
    <td className="n">
      <span className="t1">
        <Diff jot={c[0]} other={c[1]} />
      </span>
      <span className="t2">
        <Diff jot={o[0]} other={o[1]} />
      </span>
    </td>
  )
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
        <code>bench/results/latest.json</code> is missing.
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
        The <b>{r?.tokenizers?.claude?.label ?? "Claude tokenizer"}</b> counted tokens across all scenarios. We wrote concise JSX by hand with a component library.
        The Jot compiler outputs A2UI JSON for each widget. We reconstructed the Intelligent UI format for ChatGPT from <ExtLink href="https://openai.com/index/how-we-built-intelligent-ui/">OpenAI’s article</ExtLink>.
        OpenAI did not publish the grammar. <ExtLink href={`${REPO}/blob/main/bench/iui/FORMAT.md`}>FORMAT.md</ExtLink> identifies which rules we inferred. Our assumptions favor lower token counts.
      </p>
      {cross(o)}
    </>
  )
}

function Scenarios({ r }: { r: Results | null }) {
  const list = r?.scenarios ?? []
  if (!list.length) return <NotMeasured />
  const sum = (t: "claude" | "o200k", k: "jot" | "jsx" | "iui" | "a2ui") => list.reduce((a, s) => a + (s.tokens?.[t]?.[k] ?? 0), 0)
  const tot = (t: "claude" | "o200k") => ({ jot: sum(t, "jot"), jsx: sum(t, "jsx"), iui: sum(t, "iui"), a2ui: sum(t, "a2ui") })
  const tc = tot("claude")
  const to = tot("o200k")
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
              const o = s.tokens?.o200k ?? {}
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
                  <Two c={t.jot} o={o.jot} />
                  <Two c={t.jsx} o={o.jsx} />
                  <Two c={t.iui} o={o.iui} />
                  <Two c={t.a2ui} o={o.a2ui} />
                  <TwoDiff c={[t.jot, t.jsx]} o={[o.jot, o.jsx]} />
                  <TwoDiff c={[t.jot, t.iui]} o={[o.jot, o.iui]} />
                  <TwoDiff c={[t.jot, t.a2ui]} o={[o.jot, o.a2ui]} />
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
              <Two c={tc.jot} o={to.jot} />
              <Two c={tc.jsx} o={to.jsx} />
              <Two c={tc.iui} o={to.iui} />
              <Two c={tc.a2ui} o={to.a2ui} />
              <TwoDiff c={[tc.jot, tc.jsx]} o={[to.jot, to.jsx]} />
              <TwoDiff c={[tc.jot, tc.iui]} o={[to.jot, to.iui]} />
              <TwoDiff c={[tc.jot, tc.a2ui]} o={[to.jot, to.a2ui]} />
              <td colSpan={4} />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="fine">
        Each cell shows the Claude token count above the lighter {r?.tokenizers?.o200k?.label ?? "o200k_base"} count. “vs” shows how many fewer or more tokens Jot uses. Select a scenario to try the widget below.
        The tests render each scenario in headless Chrome. They count failed escape blocks and test behaviors with real keyboard and pointer input.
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

function Parity() {
  const p = getParity()
  const list = p?.widgets ?? []
  if (!list.length) return <NotMeasured />
  const tone = (x?: string) => (x === "yes" ? "sup-native" : x === "partial" ? "sup-degraded" : "sup-unsupported")
  const rec = p?.summary?.recreated
  const count = (k: "yes" | "partial" | "no") => rec?.[k] ?? list.filter((w) => w.recreated === k).length
  const all = p?.summary?.tokens?.all
  const total = p?.summary?.widgets ?? list.length
  // Jot against the original: fewer is a saving, more a loss (the clock timers)
  const delta = (t?: ParityTok) => {
    const d = isN(t?.delta) ? t.delta : isN(t?.original) && isN(t?.jot) && t.original > 0 ? 1 - t.jot / t.original : undefined
    if (!isN(d)) return <span className="dim">–</span>
    const q = Math.round(Math.abs(d) * 100)
    if (q === 0) return <span className="dim">same</span>
    return <span className={d > 0 ? "sv" : "neg"}>{`${q}% ${d > 0 ? "fewer" : "more"}`}</span>
  }
  const line = (t?: ParityTok, cls = "t1") => (
    <span className={cls}>
      {isN(t?.original) && isN(t?.jot) ? `${num(t.original)} → ${num(t.jot)}` : "–"} {delta(t)}
    </span>
  )
  return (
    <>
      <p className="fine sec-sum">
        Of {total} Switch widgets, <b>{count("yes")} match fully, {count("partial")} match in part and {count("no")} do not match</b>.
        {all?.claude ? (
          <>
            {" "}
            The Claude tokenizer counted {num(all.claude.original)} tokens for the original Switch A2UI and {num(all.claude.jot)} for Jot ({delta(all.claude)})
            {all.o200k ? (
              <>
                . With o200k, the totals are {num(all.o200k.original)} vs {num(all.o200k.jot)} ({delta(all.o200k)})
              </>
            ) : null}
            .
          </>
        ) : null}
      </p>
      <div className="table-box">
        <table className="data parity-table">
          <thead>
            <tr>
              <th scope="col">Widget</th>
              <th scope="col">Recreated</th>
              <th scope="col" className="n">Original → Jot</th>
              <th scope="col" className="wide">Missing</th>
            </tr>
          </thead>
          <tbody>
            {list.map((w) => (
              <tr key={w.id}>
                <th scope="row">{w.id.replace("__", "/")}</th>
                <td>{w.recreated ? <span className={`sup ${tone(w.recreated)}`}>{w.recreated}</span> : <span className="dim">–</span>}</td>
                <td className="n">
                  {line(w.tokens?.claude)}
                  {line(w.tokens?.o200k, "t2")}
                </td>
                <td className="wide note-cell">{w.missingText || w.missing?.join(", ") || ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="fine">Each cell compares the original Switch A2UI with Jot source. The first line shows Claude tokens. The lighter line shows o200k_base tokens. “More” means Jot uses more tokens.</p>
    </>
  )
}

const FORMATS = [
  ["jsx", "JSX"],
  ["iui", "Intelligent UI"],
  ["a2ui", "A2UI"],
] as const

/** Jot's token count and each other format's, with Jot's difference against it. Claude on top, o200k dim below. */
function TokenCompare({ t }: { t: { claude?: Tok; o200k?: Tok } | undefined }) {
  if (!t || !isN(t.claude?.jot)) return null
  const row = (label: string, k: "claude" | "o200k") => {
    const x = t[k]
    return (
      <tr className={k === "claude" ? "wc-main" : "wc-sub"}>
        <th scope="row">{label}</th>
        <td className="n">
          <span className="wc-n">{num(x?.jot)}</span>
        </td>
        {FORMATS.map(([f]) => (
          <td className="n" key={f}>
            <span className="wc-n">{num(x?.[f])}</span>
            <Diff jot={x?.jot} other={x?.[f]} />
          </td>
        ))}
      </tr>
    )
  }
  return (
    <table className="wcmp">
      <thead>
        <tr>
          <td />
          <th scope="col" className="n">Jot</th>
          {FORMATS.map(([f, l]) => (
            <th scope="col" className="n" key={f}>{l}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {row("Claude", "claude")}
        {row("o200k", "o200k")}
      </tbody>
    </table>
  )
}

const WidgetTile = memo(function WidgetTile({ w, full, tokens, onDrawn, onEscapeError }: { w: BenchWidget; full: boolean; tokens: { claude?: Tok; o200k?: Tok } | undefined; onDrawn: (w: BenchWidget, error?: string) => void; onEscapeError: (w: BenchWidget, e: EscapeError) => void }) {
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
          </div>
          <TokenCompare t={tokens} />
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
        <WidgetTile key={w.id} w={w} full={full.has(w.id)} tokens={r?.scenarios?.find((s) => s.id === w.id)?.tokens} onDrawn={onDrawn} onEscapeError={onEscapeError} />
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
          <h1>Benchmarks</h1>
          <p className="lede">
            The benchmark counts tokens in four formats and renders each widget.{" "}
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
      <Section id="b-scen" title="Scenarios" lede="Compare token counts and savings. Check the test results for each scenario.">
        <Scenarios r={r} />
      </Section>
      <Section id="b-widgets" title="Widgets" lede="Try each Jot widget with the same host data as the benchmark. Use the pointer to click or drag items. Use the keyboard to enter text.">
        <Widgets list={list} r={r} onDrawn={onDrawn} onEscapeError={onEscapeError} />
      </Section>
      <Section id="b-stress" title="Stress tests" lede="The tests cover deep trees, large datasets and adversarial input. They also check all behaviors on one list and every prefix of a stream.">
        <Stress r={r} />
      </Section>
      <Section id="b-a11y" title="Accessibility" lede="The tests check each component’s role and keyboard support in headless Chrome.">
        <A11y r={r} />
      </Section>
      <Section id="b-live" title="Live runs" lede="The model generated widgets from prompts. The table shows how many turns each repair took for escaped blocks.">
        <Live r={r} />
      </Section>
      <Section id="b-parity" title="Switch parity" lede="Compare each Switch widget with its Jot version. Check for missing features and differences in token counts.">
        <Parity />
      </Section>
    </div>
  )
}
