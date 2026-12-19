// The benchmark: bench/results/latest.json, every section. Anything missing says "not measured yet".
import { getResults, type Agg, type Results } from "../results"
import { esc, ms, num, pct } from "../ui"

const NOT = (what = "") => `<p class="empty not-measured">Not measured yet${what ? `: ${what}` : "."}</p>`

const savedCell = (a?: number, b?: number) => (typeof a === "number" && typeof b === "number" && b > 0 ? `<td class="n sv">${pct(1 - a / b)}</td>` : `<td class="n dim">–</td>`)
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
  const row = (label: string, v: number | undefined, cls: string, max: number) =>
    typeof v === "number"
      ? `<div class="bar-row big"><span class="bar-label">${label}</span><div class="bar-track"><div class="bar ${cls}" style="width:${Math.max(1, (v / max) * 100)}%"></div></div><span class="bar-num">${num(v)}</span></div>`
      : ""
  const max = Math.max(c.jot ?? 0, c.jsx ?? 0, c.iui ?? 0, c.a2ui ?? 0, c.tree ?? 0)
  const stat = (v: number | undefined, label: string) =>
    typeof v === "number" ? `<div class="stat"><span class="stat-v">${pct(v)}</span><span class="stat-l">${label}</span></div>` : ""
  const cross = (a?: Agg) =>
    a && typeof a.jot === "number"
      ? `<p class="fine">Cross-check with ${esc(r?.tokenizers?.o200k?.label ?? "o200k_base (tiktoken)")}: Jot ${num(a.jot)}, JSX ${num(a.jsx)}${a.iui ? `, Intelligent UI ${num(a.iui)}` : ""}, A2UI ${num(a.a2ui)}${typeof a.vsJsx === "number" ? ` (${pct(a.vsJsx)} fewer than JSX${a.iui ? `, ${pct(a.vsIui ?? 0)} fewer than Intelligent UI` : ""}` : ""}${typeof a.vsA2ui === "number" ? `, ${pct(a.vsA2ui)} fewer than A2UI)` : typeof a.vsJsx === "number" ? ")" : ""}.</p>`
      : ""
  return `<div class="headline-grid">
      <div class="stats">${stat(c.vsJsx, "fewer tokens than hand-written JSX")}${c.iui ? stat(c.vsIui, "fewer tokens than OpenAI's Intelligent UI format") : ""}${stat(c.vsA2ui, "fewer tokens than A2UI JSON")}</div>
      <div class="bars">
        ${row("Jot", c.jot, "b-jot", max)}
        ${row("JSX", c.jsx, "b-jsx", max)}
        ${row("Intelligent UI", c.iui || undefined, "b-iui", max)}
        ${row("A2UI JSON", c.a2ui, "b-a2ui", max)}
        ${row("Tree JSON", c.tree, "b-tree", max)}
      </div>
    </div>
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
      return `<tr><th scope="row">${esc(s.title ?? s.id)}</th><td class="n">${num(t.jot)}</td><td class="n">${num(t.jsx)}</td><td class="n">${num(t.iui)}</td><td class="n">${num(t.a2ui)}</td>${savedCell(t.jot, t.jsx)}${savedCell(t.jot, t.iui)}${savedCell(t.jot, t.a2ui)}<td>${yes(rd?.ok, "renders", "broken")}</td><td class="n">${rd ? (rd.escapeErrors ? `<span class="warn-n">${rd.escapeErrors}</span>` : "0") : "–"}</td><td class="n">${beh ? `<span class="${beh.passed === beh.total ? "" : "warn-n"}">${beh.passed}/${beh.total}</span>` : "–"}</td><td class="n">${typeof rd?.ms === "number" ? ms(rd.ms) : "–"}</td></tr>`
    })
    .join("")
  const sum = (k: "jot" | "jsx" | "iui" | "a2ui") => list.reduce((a, s) => a + (s.tokens?.claude?.[k] ?? 0), 0)
  return `<div class="table-box"><table class="data">
    <thead><tr><th scope="col">Scenario</th><th scope="col" class="n">Jot</th><th scope="col" class="n">JSX</th><th scope="col" class="n">Intelligent UI</th><th scope="col" class="n">A2UI</th><th scope="col" class="n">vs JSX</th><th scope="col" class="n">vs IUI</th><th scope="col" class="n">vs A2UI</th><th scope="col">Render</th><th scope="col" class="n">Escape errors</th><th scope="col" class="n">Behaviors</th><th scope="col" class="n">Time</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr><th scope="row">All ${list.length}</th><td class="n">${num(sum("jot"))}</td><td class="n">${num(sum("jsx"))}</td><td class="n">${num(sum("iui"))}</td><td class="n">${num(sum("a2ui"))}</td>${savedCell(sum("jot"), sum("jsx"))}${savedCell(sum("jot"), sum("iui"))}${savedCell(sum("jot"), sum("a2ui"))}<td colspan="4"></td></tr></tfoot>
  </table></div>
  <p class="fine">Tokens by the Claude tokenizer. Correctness: the scenario rendered in headless Chrome, how many escaped blocks failed, and how many of its behaviors passed when driven with real keys and pointer.</p>`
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

export function mount(el: HTMLElement) {
  const paint = () => {
    const r = getResults()
    const when = r?.measuredAt ? new Date(r.measuredAt) : null
    el.innerHTML = `<div class="page page-bench">
      <header class="page-head">
        <div>
          <h1>Bench</h1>
          <p class="lede">The same widgets written three ways, counted and rendered for real. ${when && !isNaN(+when) ? `Measured ${when.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}.` : "No results file yet."}</p>
        </div>
        <nav class="toc" aria-label="Sections">${[
          ["b-tokens", "Tokens"],
          ["b-scen", "Scenarios"],
          ["b-stress", "Stress"],
          ["b-a11y", "Accessibility"],
          ["b-live", "Live"],
          ["b-parity", "Switch parity"],
        ]
          .map(([id, t]) => `<a href="#/bench" data-to="${id}">${t}</a>`)
          .join("")}</nav>
      </header>
      ${section("b-tokens", "Tokens", "", headline(r))}
      ${section("b-scen", "Scenarios", "Each scenario's tokens, savings and whether it works.", scenarios(r))}
      ${section("b-stress", "Stress tests", "Deep trees, big data, every behavior on one list, every prefix of a stream, adversarial input.", stress(r))}
      ${section("b-a11y", "Accessibility", "Roles and keyboard support per component, checked in headless Chrome.", a11y(r))}
      ${section("b-live", "Live runs", "A model writing widgets from prompts, and how many repair turns its escaped blocks needed.", live(r))}
      ${section("b-parity", "Switch parity", "Widgets from Switch recreated in Jot: what made it, what's missing, and the token difference.", parity(r))}
    </div>`
    el.querySelector(".toc")!.addEventListener("click", (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-to]")
      if (!a) return
      e.preventDefault()
      document.getElementById(a.dataset.to!)?.scrollIntoView({ behavior: "smooth", block: "start" })
    })
  }
  paint()
  addEventListener("jot-results", paint)
  return () => removeEventListener("jot-results", paint)
}

