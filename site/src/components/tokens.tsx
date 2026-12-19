// The token comparison: total tokens across the benchmark's widgets, by format, from
// bench/results/latest.json. Shared by the overview and the bench page.
import { num, pct } from "../lib/format"
import { useResults, type Results } from "../lib/results"

/** The stats and bars, or nothing when the benchmark hasn't measured tokens. */
export function TokenHeadline({ results, layout = "stack", compact }: { results?: Results | null; layout?: "stack" | "row"; compact?: boolean }) {
  const live = useResults()
  const c = (results === undefined ? live : results)?.aggregate?.claude
  if (!c || typeof c.jot !== "number") return null
  // compact: the formats an agent writes today, without this compiler's own tree JSON
  const max = Math.max(c.jot ?? 0, c.jsx ?? 0, c.iui ?? 0, c.a2ui ?? 0, compact ? 0 : (c.tree ?? 0))
  const row = (label: string, v: number | undefined, cls: string) =>
    typeof v === "number" && v > 0 ? (
      <div className={compact ? "bar-row" : "bar-row big"}>
        <span className="bar-label">{label}</span>
        <div className="bar-track">
          <div className={`bar ${cls}`} style={{ width: `${Math.max(1, (v / max) * 100)}%` }} />
        </div>
        <span className="bar-num">{num(v)}</span>
      </div>
    ) : null
  // a long label, and a short one for a narrow screen
  const stat = (v: number | undefined, label: string, short: string) =>
    typeof v === "number" ? (
      <div className="stat">
        <span className="stat-v">{pct(v)}</span>
        <span className="stat-l">
          <span className="l-long">{label}</span>
          <span className="l-short">{short}</span>
        </span>
      </div>
    ) : null
  return (
    <div className={["headline-grid", layout === "row" && "headline-row", compact && "headline-compact"].filter(Boolean).join(" ")}>
      <div className="stats">
        {stat(c.vsJsx, "fewer tokens than hand-written JSX", "fewer than JSX")}
        {c.iui ? stat(c.vsIui, "fewer than OpenAI's Intelligent UI format", "fewer than Intelligent UI") : null}
        {stat(c.vsA2ui, "fewer than A2UI JSON", "fewer than A2UI")}
      </div>
      <div className="bars">
        {row("Jot", c.jot, "b-jot")}
        {row("Intelligent UI", c.iui, "b-iui")}
        {compact ? null : row("Tree JSON", c.tree, "b-tree")}
        {row("A2UI JSON", c.a2ui, "b-a2ui")}
        {row("JSX", c.jsx, "b-jsx")}
      </div>
    </div>
  )
}

/** How many widgets the totals cover, and the tokenizer's name. */
export function tokenBasis(r: Results | null) {
  return { n: r?.scenarios?.length ?? 0, tokenizer: r?.tokenizers?.claude?.label ?? "Claude tokenizer" }
}
