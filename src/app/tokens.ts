// The token comparison: total tokens across the benchmark's widgets, by format, from
// bench/results/latest.json. Shared by the landing page and the bench page.
import { getResults, type Results } from "./results"
import { esc, num, pct } from "./ui"

/** The stats and bars, or "" when the benchmark hasn't measured tokens. */
export function tokenHeadline(r: Results | null = getResults(), opts: { layout?: "stack" | "row"; compact?: boolean } = {}) {
  const c = r?.aggregate?.claude
  if (!c || typeof c.jot !== "number") return ""
  // compact: the formats an agent writes today, without this compiler's own tree JSON
  const max = Math.max(c.jot ?? 0, c.jsx ?? 0, c.iui ?? 0, c.a2ui ?? 0, opts.compact ? 0 : (c.tree ?? 0))
  const big = opts.compact ? "" : " big"
  const row = (label: string, v: number | undefined, cls: string) =>
    typeof v === "number" && v > 0
      ? `<div class="bar-row${big}"><span class="bar-label">${label}</span><div class="bar-track"><div class="bar ${cls}" style="width:${Math.max(1, (v / max) * 100)}%"></div></div><span class="bar-num">${num(v)}</span></div>`
      : ""
  // a long label, and a short one for a narrow screen
  const stat = (v: number | undefined, label: string, short: string) =>
    typeof v === "number" ? `<div class="stat"><span class="stat-v">${pct(v)}</span><span class="stat-l"><span class="l-long">${label}</span><span class="l-short">${short}</span></span></div>` : ""
  return `<div class="headline-grid${opts.layout === "row" ? " headline-row" : ""}${opts.compact ? " headline-compact" : ""}">
      <div class="stats">${stat(c.vsJsx, "fewer tokens than hand-written JSX", "fewer than JSX")}${c.iui ? stat(c.vsIui, "fewer than OpenAI's Intelligent UI format", "fewer than Intelligent UI") : ""}${stat(c.vsA2ui, "fewer than A2UI JSON", "fewer than A2UI")}</div>
      <div class="bars">
        ${row("Jot", c.jot, "b-jot")}
        ${row("Intelligent UI", c.iui, "b-iui")}
        ${opts.compact ? "" : row("Tree JSON", c.tree, "b-tree")}
        ${row("A2UI JSON", c.a2ui, "b-a2ui")}
        ${row("JSX", c.jsx, "b-jsx")}
      </div>
    </div>`
}

/** How many widgets the totals cover, and the tokenizer's name. */
export function tokenBasis(r: Results | null = getResults()) {
  return { n: r?.scenarios?.length ?? 0, tokenizer: esc(r?.tokenizers?.claude?.label ?? "Claude tokenizer") }
}
