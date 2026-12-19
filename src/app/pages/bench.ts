// The benchmark: bench/results/latest.json, every section. Anything missing says "not measured yet".
// Under the scenario table, every scenario's widget, live (bench/scenarios/<id>/widget.jot with its
// scenario.json host data, the way bench/run.ts renders it), drawn by the same renderer as the gallery.
import { compile } from "../../lang/compile"
import { WebRenderer } from "../../render/web"
import { highlightShorthand } from "../highlight"
import { Outbox } from "../outbox"
import { getResults, type Agg, type Results } from "../results"
import { tokenHeadline } from "../tokens"
import { $, esc, ic, iconBtn, ms, num, pct, setIconBtn } from "../ui"

const NOT = (what = "") => `<p class="empty not-measured">Not measured yet${what ? `: ${what}` : "."}</p>`

// a saving is green; a format that beats Jot on a widget shows as a plain negative
const savedCell = (a?: number, b?: number) =>
  typeof a === "number" && typeof b === "number" && b > 0 ? `<td class="n${a <= b ? " sv" : " neg"}">${a <= b ? pct(1 - a / b) : `−${pct(a / b - 1)}`}</td>` : `<td class="n dim">–</td>`
const yes = (ok: boolean | undefined, yesText = "pass", noText = "fail") =>
  ok === undefined ? `<span class="dim">–</span>` : `<span class="sup ${ok ? "sup-native" : "sup-unsupported"}">${ok ? yesText : noText}</span>`

function notes(text?: string, checks?: { name: string; ok: boolean; detail?: string }[]) {
  const t = text ? esc(text) : ""
  if (!checks?.length) return t
  const bad = checks.filter((c) => !c.ok).length
  return `${t}<details class="checks"${bad ? " open" : ""}><summary>${checks.length} checks${bad ? `, ${bad} failed` : ""}</summary><ul>${checks
    .map((c) => `<li data-ok="${c.ok ? 1 : 0}"><span class="check-mark">${c.ok ? "✓" : "✗"}</span><span>${esc(c.name)}${c.detail && !c.ok ? ` <code>${esc(c.detail.slice(0, 200))}</code>` : ""}</span></li>`)
    .join("")}</ul></details>`
}

function section(id: string, title: string, lede: string, body: string) {
  return `<section class="bench-sec" id="${id}" aria-labelledby="${id}-h"><div class="sec-head"><h2 id="${id}-h">${title}</h2>${lede ? `<p>${lede}</p>` : ""}</div>${body}</section>`
}

function headline(r: Results | null) {
  const c = r?.aggregate?.claude
  const o = r?.aggregate?.o200k
  if (!c || typeof c.jot !== "number") return r ? NOT() : NOT("the benchmark hasn't written <code>bench/results/latest.json</code>.")
  const cross = (a?: Agg) =>
    a && typeof a.jot === "number"
      ? `<p class="fine">Cross-check with ${esc(r?.tokenizers?.o200k?.label ?? "o200k_base (tiktoken)")}: Jot ${num(a.jot)}, JSX ${num(a.jsx)}${a.iui ? `, Intelligent UI ${num(a.iui)}` : ""}, A2UI ${num(a.a2ui)}${typeof a.vsJsx === "number" ? ` (${pct(a.vsJsx)} fewer than JSX${a.iui ? `, ${pct(a.vsIui ?? 0)} fewer than Intelligent UI` : ""}` : ""}${typeof a.vsA2ui === "number" ? `, ${pct(a.vsA2ui)} fewer than A2UI)` : typeof a.vsJsx === "number" ? ")" : ""}.</p>`
      : ""
  return `${tokenHeadline(r)}
    <p class="fine">Total tokens across every scenario, counted by the <b>${esc(r?.tokenizers?.claude?.label ?? "Claude tokenizer")}</b>. The JSX baselines are hand-written: the same widget, as tight as a person would write it against a component library. A2UI JSON is this compiler's wire output for the same widget. Intelligent UI is OpenAI's ChatGPT format, reconstructed from <a href="https://openai.com/index/how-we-built-intelligent-ui/" target="_blank" rel="noopener noreferrer">their article</a>: they haven't published its grammar, so <a href="https://github.com/zachsents/jot/blob/main/bench/iui/FORMAT.md" target="_blank" rel="noopener noreferrer">FORMAT.md</a> marks every rule stated or guessed, and the guesses lean toward fewer tokens.</p>
    ${cross(o)}`
}

function scenarios(r: Results | null) {
  const list = r?.scenarios ?? []
  if (!list.length) return NOT()
  const rows = list
    .map((s) => {
      const t = s.tokens?.claude ?? {}
      const rd = s.render
      const beh = rd?.behaviors
      const name = WIDGETS.has(s.id) ? `<a class="row-link" href="#/bench?w=${esc(s.id)}" data-to="w-${esc(s.id)}">${esc(s.title ?? s.id)}</a>` : esc(s.title ?? s.id)
      return `<tr><th scope="row">${name}</th><td class="n">${num(t.jot)}</td><td class="n">${num(t.jsx)}</td><td class="n">${num(t.iui)}</td><td class="n">${num(t.a2ui)}</td>${savedCell(t.jot, t.jsx)}${savedCell(t.jot, t.iui)}${savedCell(t.jot, t.a2ui)}<td>${yes(rd?.ok, "renders", "broken")}</td><td class="n">${rd ? (rd.escapeErrors ? `<span class="warn-n">${rd.escapeErrors}</span>` : "0") : "–"}</td><td class="n">${beh ? `<span class="${beh.passed === beh.total ? "" : "warn-n"}">${beh.passed}/${beh.total}</span>` : "–"}</td><td class="n">${typeof rd?.ms === "number" ? ms(rd.ms) : "–"}</td></tr>`
    })
    .join("")
  const sum = (k: "jot" | "jsx" | "iui" | "a2ui") => list.reduce((a, s) => a + (s.tokens?.claude?.[k] ?? 0), 0)
  return `<div class="table-box"><table class="data">
    <thead><tr><th scope="col">Scenario</th><th scope="col" class="n">Jot</th><th scope="col" class="n">JSX</th><th scope="col" class="n">Intelligent UI</th><th scope="col" class="n">A2UI</th><th scope="col" class="n">vs JSX</th><th scope="col" class="n">vs IUI</th><th scope="col" class="n">vs A2UI</th><th scope="col">Render</th><th scope="col" class="n">Escape errors</th><th scope="col" class="n">Behaviors</th><th scope="col" class="n">Time</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr><th scope="row">All ${list.length}</th><td class="n">${num(sum("jot"))}</td><td class="n">${num(sum("jsx"))}</td><td class="n">${num(sum("iui"))}</td><td class="n">${num(sum("a2ui"))}</td>${savedCell(sum("jot"), sum("jsx"))}${savedCell(sum("jot"), sum("iui"))}${savedCell(sum("jot"), sum("a2ui"))}<td colspan="4"></td></tr></tfoot>
  </table></div>
  <p class="fine">Tokens by the Claude tokenizer. Each name jumps to its widget, live, below the table. Correctness: the scenario rendered in headless Chrome, how many escaped blocks failed, and how many of its behaviors passed when driven with real keys and pointer.</p>`
}

function stress(r: Results | null) {
  const list = r?.stress ?? []
  if (!list.length) return NOT()
  return `<div class="table-box"><table class="data">
    <thead><tr><th scope="col">Test</th><th scope="col">Result</th><th scope="col" class="n">Passed</th><th scope="col" class="n">Time</th><th scope="col" class="wide">Notes</th></tr></thead>
    <tbody>${list
      .map(
        (s) =>
          `<tr><th scope="row">${esc(s.title ?? s.id)}</th><td>${yes(s.passed === s.total)}</td><td class="n">${s.passed}/${s.total}</td><td class="n">${typeof s.ms === "number" ? ms(s.ms) : "–"}</td><td class="wide note-cell">${notes(s.notes, s.checks)}</td></tr>`,
      )
      .join("")}</tbody></table></div>`
}

function a11y(r: Results | null) {
  const list = r?.a11y ?? []
  if (!list.length) return NOT()
  return `<div class="table-box"><table class="data">
    <thead><tr><th scope="col">Component</th><th scope="col">Role</th><th scope="col">Keyboard</th><th scope="col" class="wide">Notes</th></tr></thead>
    <tbody>${list
      .map((a) => `<tr><th scope="row"><code>${esc(a.component)}</code></th><td><code class="dim-code">${esc(a.role ?? "–")}</code></td><td>${yes(a.keyboard, "yes", "no")}</td><td class="wide note-cell">${esc(a.notes ?? "")}</td></tr>`)
      .join("")}</tbody></table></div>`
}

function live(r: Results | null) {
  const list = r?.live ?? []
  if (!list.length) return NOT()
  const tone = (o: string) => (o === "clean" ? "sup-native" : o === "repaired" ? "sup-degraded" : "sup-unsupported")
  return `<div class="table-box"><table class="data">
    <thead><tr><th scope="col" class="wide">Prompt</th><th scope="col">Model</th><th scope="col">Outcome</th><th scope="col" class="n">Repairs</th><th scope="col" class="n">Turns</th><th scope="col" class="n">Time</th></tr></thead>
    <tbody>${list
      .map(
        (l) =>
          `<tr><td class="wide note-cell">${esc(l.prompt)}</td><td class="nowrap">${esc((l.model ?? "").replace(/^anthropic\//, ""))}</td><td><span class="sup ${tone(l.outcome)}">${esc(l.outcome)}</span></td><td class="n">${l.retries ?? "–"}</td><td class="n">${l.attempts ?? "–"}</td><td class="n">${typeof l.ms === "number" ? ms(l.ms) : "–"}</td></tr>`,
      )
      .join("")}</tbody></table></div>`
}

function parity(r: Results | null) {
  const list = r?.parity ?? []
  if (!list.length) return NOT()
  const tone = (x: string) => (x === "yes" ? "sup-native" : x === "partial" ? "sup-degraded" : "sup-unsupported")
  const done = list.filter((p) => p.recreated === "yes").length
  const part = list.filter((p) => p.recreated === "partial").length
  return `<p class="fine sec-sum">${done} of ${list.length} recreated in full, ${part} in part.</p><div class="table-box"><table class="data">
    <thead><tr><th scope="col">Widget</th><th scope="col">Recreated</th><th scope="col" class="n">Jot</th><th scope="col" class="n">Original</th><th scope="col" class="n">Delta</th><th scope="col" class="wide">Missing</th></tr></thead>
    <tbody>${list
      .map(
        (p) =>
          `<tr><th scope="row">${esc(p.widget)}</th><td><span class="sup ${tone(p.recreated)}">${esc(p.recreated)}</span></td><td class="n">${num(p.jotTokens)}</td><td class="n">${num(p.originalTokens)}</td><td class="n">${typeof p.delta === "number" ? `<span class="${p.delta <= 0 ? "sv" : "warn-n"}">${p.delta > 0 ? "+" : ""}${Math.abs(p.delta) < 1 && p.delta !== 0 ? pct(p.delta) : num(p.delta)}</span>` : "–"}</td><td class="wide note-cell">${esc(p.missing ?? "")}</td></tr>`,
      )
      .join("")}</tbody></table></div>`
}

// ------------------------------------------------------------------ the widgets, live

interface Widget {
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
const WIDGETS = new Map<string, Widget>()
for (const [path, source] of Object.entries(SOURCES)) {
  const dir = path.split("/").slice(-2, -1)[0]
  const meta = Object.entries(META).find(([p]) => p.split("/").slice(-2, -1)[0] === dir)?.[1] ?? {}
  const id = meta.id ?? dir
  const w = /w:\[(\d+)px\]/.exec(source.split("\n")[0] ?? "")
  WIDGETS.set(id, { id, title: meta.title ?? id, prompt: meta.prompt ?? "", source, data: meta.data ?? {}, width: w ? Number(w[1]) : 480 })
}

/** What the site check reads. */
export const benchState = { tiles: 0, rendered: 0, thrown: [] as { id: string; error: string }[], escapeErrors: [] as { id: string; message: string }[] }

interface Tile {
  w: Widget
  el: HTMLElement
  renderer: WebRenderer | null
  outbox: Outbox
}

function widgetList(r: Results | null): Widget[] {
  // the table's order first, then any scenario the results don't list yet
  const order = (r?.scenarios ?? []).map((s) => s.id)
  return [...WIDGETS.values()].sort((a, b) => {
    const ia = order.indexOf(a.id)
    const ib = order.indexOf(b.id)
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.id.localeCompare(b.id)
  })
}

function widgetsSection(list: Widget[], r: Results | null) {
  if (!list.length) return NOT("no scenarios in <code>bench/scenarios</code>.")
  // two columns: a widget up to 680px wide takes one, a wider one the whole row. An odd count of narrow
  // ones would leave a hole, so the widest of them takes the row instead.
  const narrow = list.filter((w) => w.width <= 680)
  const full = new Set(list.filter((w) => w.width > 680).map((w) => w.id))
  if (narrow.length % 2) full.add([...narrow].sort((a, b) => b.width - a.width)[0].id)
  const tok = (id: string) => r?.scenarios?.find((s) => s.id === id)?.tokens?.claude
  return `<div class="wgrid">${list
    .map((w) => {
      const t = tok(w.id)
      const tokens = t && typeof t.jot === "number" ? `<span class="wtile-tok">${num(t.jot)} tokens${t.jsx ? `, <span class="sv">${pct(1 - t.jot / t.jsx)}</span> fewer than JSX` : ""}</span>` : ""
      return `<article class="tile wtile${full.has(w.id) ? " wtile-full" : ""}" id="w-${esc(w.id)}" data-id="${esc(w.id)}" aria-labelledby="w-${esc(w.id)}-h">
        <header class="tile-head">
          <div class="tile-title"><h3 class="wtile-name" id="w-${esc(w.id)}-h">${esc(w.title)}</h3>${tokens}</div>
          ${w.prompt ? `<p class="tile-cap" title="${esc(w.prompt)}">${esc(w.prompt)}</p>` : ""}
        </header>
        <div class="tile-stage"><div class="tile-widget"></div></div>
        <footer class="tile-foot">
          <span class="tile-last" aria-live="polite"><span class="tile-last-text">No events yet</span></span>
          ${iconBtn({ icon: "inbox", label: "Show the events", cls: "sm ghost tile-ev-btn", size: 15, attrs: `aria-expanded="false" aria-controls="w-${esc(w.id)}-ev"` })}
          ${iconBtn({ icon: "code", label: "Show the source", cls: "sm ghost tile-src-btn", size: 15, attrs: `aria-expanded="false" aria-controls="w-${esc(w.id)}-src"` })}
        </footer>
        <div class="tile-panel tile-ev" id="w-${esc(w.id)}-ev" hidden></div>
        <pre class="tile-panel tile-src code-block" id="w-${esc(w.id)}-src" hidden></pre>
      </article>`
    })
    .join("")}</div>`
}

function wireTile(w: Widget, el: HTMLElement): Tile {
  const outbox = new Outbox($(".tile-ev", el), { compact: true, empty: "Nothing sent yet.", max: 12 })
  const tile: Tile = { w, el, renderer: null, outbox }
  const evBtn = $(".tile-ev-btn", el)
  const srcBtn = $(".tile-src-btn", el)
  const setPanel = (btn: HTMLElement, panel: HTMLElement, open: boolean, what: "events" | "source") => {
    panel.hidden = !open
    btn.setAttribute("aria-expanded", String(open))
    setIconBtn(btn, what === "events" ? "inbox" : "code", `${open ? "Hide" : "Show"} the ${what}`, 15)
    btn.classList.toggle("on", open)
  }
  evBtn.addEventListener("click", () => setPanel(evBtn, $(".tile-ev", el), !!$(".tile-ev", el).hidden, "events"))
  srcBtn.addEventListener("click", () => {
    const pre = $(".tile-src", el)
    if (!pre.innerHTML) pre.innerHTML = highlightShorthand(w.source.replace(/\s+$/, "")).map((l) => `<span class="ln-t">${l || " "}</span>`).join("\n")
    setPanel(srcBtn, pre, !!pre.hidden, "source")
  })
  outbox.onChange = () => {
    const n = outbox.count
    const pend = outbox.pending[0]
    const last = $(".tile-last-text", el)
    if (pend) {
      last.innerHTML = `<code>?${esc(pend.ev.action)}</code> waits for approval`
      setPanel(evBtn, $(".tile-ev", el), true, "events")
    } else if (n) last.innerHTML = `${n} sent to the agent`
    else last.textContent = "No events yet"
    el.classList.toggle("has-events", n > 0)
  }
  // drawn now, before the page paints: no placeholder, nothing moves in later
  const host = $(".tile-widget", el)
  try {
    const c = compile(w.source, { data: w.data, final: true })
    tile.renderer = new WebRenderer(host, {
      emit: (ev) => outbox.event(ev),
      approve: (ev) => outbox.approve(ev),
      escapeError: (e) => {
        outbox.error(e)
        benchState.escapeErrors.push({ id: w.id, message: e.message })
      },
    })
    tile.renderer.render(c.ir)
    benchState.rendered++
  } catch (e) {
    const error = String((e as Error)?.message ?? e)
    benchState.thrown.push({ id: w.id, error })
    try {
      tile.renderer?.destroy()
    } catch {}
    tile.renderer = null
    host.innerHTML = `<div class="err-card" role="alert"><span class="err-icon">${ic("alert", 16)}</span><div><strong>This widget threw while rendering</strong><code>${esc(error.slice(0, 300))}</code></div></div>`
  }
  return tile
}

export function mount(el: HTMLElement, sub?: string) {
  let tiles: Tile[] = []
  const drop = () => {
    for (const t of tiles) {
      t.outbox.clear()
      try {
        t.renderer?.destroy()
      } catch {}
    }
    tiles = []
  }
  const paint = () => {
    drop()
    const r = getResults()
    const when = r?.measuredAt ? new Date(r.measuredAt) : null
    const list = widgetList(r)
    el.innerHTML = `<div class="page page-bench">
      <header class="page-head">
        <div>
          <h1>Bench</h1>
          <p class="lede">The same widgets written four ways, counted and rendered for real. ${when && !isNaN(+when) ? `Measured ${when.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}.` : "No results file yet."}</p>
        </div>
        <nav class="toc" aria-label="Sections">${[
          ["b-tokens", "Tokens"],
          ["b-scen", "Scenarios"],
          ["b-widgets", "Widgets"],
          ["b-stress", "Stress"],
          ["b-a11y", "Accessibility"],
          ["b-live", "Live runs"],
          ["b-parity", "Switch parity"],
        ]
          .map(([id, t]) => `<a href="#/bench" data-to="${id}">${t}</a>`)
          .join("")}</nav>
      </header>
      ${section("b-tokens", "Tokens", "", headline(r))}
      ${section("b-scen", "Scenarios", "Each scenario's tokens, savings and whether it works.", scenarios(r))}
      ${section("b-widgets", "Widgets", "Every scenario's Jot, live, with the host data the benchmark gives it. Press, drag and type in them.", widgetsSection(list, r))}
      ${section("b-stress", "Stress tests", "Deep trees, big data, every behavior on one list, every prefix of a stream, adversarial input.", stress(r))}
      ${section("b-a11y", "Accessibility", "Roles and keyboard support per component, checked in headless Chrome.", a11y(r))}
      ${section("b-live", "Live runs", "A model writing widgets from prompts, and how many repair turns its escaped blocks needed.", live(r))}
      ${section("b-parity", "Switch parity", "Widgets from Switch recreated in Jot: what made it, what's missing, and the token difference.", parity(r))}
    </div>`
    benchState.tiles = list.length
    benchState.rendered = 0
    benchState.thrown = []
    benchState.escapeErrors = []
    tiles = list.map((w) => wireTile(w, document.getElementById(`w-${w.id}`)!))
    el.querySelector(".page-bench")!.addEventListener("click", (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-to]")
      if (!a) return
      e.preventDefault()
      const to = document.getElementById(a.dataset.to!)
      to?.scrollIntoView({ behavior: "smooth", block: "start" })
      if (a.dataset.to!.startsWith("w-")) history.replaceState(null, "", `#/bench?w=${a.dataset.to!.slice(2)}`)
    })
  }
  paint()
  const want = /w=([\w-]+)/.exec(sub ?? "")?.[1]
  if (want) requestAnimationFrame(() => document.getElementById(`w-${want}`)?.scrollIntoView({ block: "start" }))
  const theme = () => tiles.forEach((t) => t.renderer?.onTheme())
  addEventListener("jot-results", paint)
  addEventListener("jot-theme", theme)
  return () => {
    removeEventListener("jot-results", paint)
    removeEventListener("jot-theme", theme)
    drop()
  }
}
