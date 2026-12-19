// The results as a markdown page (bench/results/latest.md), from latest.json.

const pct = (x?: number) => (x === undefined || Number.isNaN(x) ? "–" : `${Math.round(x * 100)}%`)
const n = (x?: number) => (x === undefined ? "–" : String(x))

export function markdown(r: any): string {
  const L: string[] = []
  L.push(`# Jot benchmark results`, "", `Measured ${r.measuredAt}. Tokenizers: ${r.tokenizers?.claude?.label ?? "Claude"} (primary), ${r.tokenizers?.o200k?.label ?? "o200k_base"} (cross-check).`, "")
  L.push(
    "The JSX/MDX baselines are hand-written (idiomatic React with a headless component library), so they're a fair guess at what a model writes, not a measurement of one. The A2UI column is the same widget as the A2UI v1.0 JSON Jot compiles to, which is what an agent writes for Switch today. The Intelligent UI column is OpenAI's ChatGPT format (Markdown + JSX primitives + JS), reconstructed from their article; bench/iui/FORMAT.md marks every rule as stated or guessed, and guesses lean toward fewer tokens. Host data is passed to every form the same way and never counted.",
    "",
  )
  const a = r.aggregate
  if (a) {
    L.push("## Aggregate", "", "| Tokenizer | Jot | JSX | Intelligent UI | A2UI JSON | Tree IR JSON | saved vs JSX | saved vs Intelligent UI | saved vs A2UI |", "|---|---:|---:|---:|---:|---:|---:|---:|---:|")
    for (const k of ["claude", "o200k"]) {
      const x = a[k]
      if (x) L.push(`| ${k === "claude" ? "Claude" : "o200k"} | ${x.jot} | ${x.jsx} | ${n(x.iui || undefined)} | ${x.a2ui} | ${x.tree} | **${pct(x.vsJsx)}** | **${pct(x.iui ? x.vsIui : undefined)}** | **${pct(x.vsA2ui)}** |`)
    }
    L.push("")
  }
  if (r.scenarios?.length) {
    L.push("## Scenarios", "", "| Scenario | Jot | JSX | IUI | A2UI | vs JSX | vs IUI | vs A2UI | o200k Jot/JSX/IUI/A2UI | renders clean | behaviors |", "|---|---:|---:|---:|---:|---:|---:|---:|---|---|---|")
    for (const s of r.scenarios) {
      const c = s.tokens?.claude ?? {}
      const o = s.tokens?.o200k ?? {}
      const rd = s.render
      L.push(
        `| ${s.title} | ${n(c.jot)} | ${n(c.jsx)} | ${n(c.iui)} | ${n(c.a2ui)} | ${pct(c.jsx ? 1 - c.jot / c.jsx : undefined)} | ${pct(c.iui ? 1 - c.jot / c.iui : undefined)} | ${pct(c.a2ui ? 1 - c.jot / c.a2ui : undefined)} | ${n(o.jot)}/${n(o.jsx)}/${n(o.iui)}/${n(o.a2ui)} | ${rd ? (rd.ok ? "yes" : "**no**") : "–"} | ${rd ? `${rd.behaviors.passed}/${rd.behaviors.total}` : "–"} |`,
      )
    }
    L.push("")
  }
  if (r.stress?.length) {
    L.push("## Stress tests", "", "| Test | Passed | Time | Notes |", "|---|---|---:|---|")
    for (const s of r.stress) L.push(`| ${s.title} | ${s.passed}/${s.total} | ${(s.ms / 1000).toFixed(1)}s | ${s.notes ?? ""} |`)
    const fails = r.stress.flatMap((s: any) => (s.checks ?? []).filter((c: any) => !c.ok).map((c: any) => `- ${s.title}: ${c.name}${c.detail ? ` (${c.detail})` : ""}`))
    if (fails.length) L.push("", "Failures:", "", ...fails)
    L.push("")
  }
  if (r.a11y?.length) {
    const m = r.a11yMeta
    const pass = r.a11y.filter((x: any) => x.ok).length
    L.push(
      "## Accessibility",
      "",
      `${pass} of ${r.a11y.length} pass: axe-core${m?.axe ? ` ${m.axe}` : ""} (${(m?.tags ?? []).join(", ")}) on every scenario and gallery block in light and dark, and a keyboard-only Tab sweep on each scenario (gallery blocks aren't swept).`,
      "",
      "| Component | Pass | Role | Keyboard | Notes |",
      "|---|---|---|---|---|",
    )
    for (const x of r.a11y) L.push(`| ${x.component} | ${x.ok ? "yes" : "**no**"} | ${x.role ?? ""} | ${x.keyboard === undefined ? "not swept" : x.keyboard ? "yes" : "**no**"} | ${x.notes ?? ""} |`)
    L.push("")
  }
  if (r.live?.length) {
    L.push("## Live runs (real Claude, self-repair)", "", "| Run | Model | Outcome | Repair retries | Time |", "|---|---|---|---:|---:|")
    for (const x of r.live) L.push(`| ${x.title ?? x.id} | ${x.model} | ${x.outcome} | ${x.retries} | ${(x.ms / 1000).toFixed(1)}s |`)
    L.push("")
  }
  if (r.parity?.length) {
    L.push("## Switch widget parity", "", "| Widget | Recreated | Jot tokens | Original tokens | Delta | What's missing |", "|---|---|---:|---:|---:|---|")
    for (const x of r.parity) L.push(`| ${x.widget} | ${x.recreated} | ${n(x.jotTokens)} | ${n(x.originalTokens)} | ${x.delta === undefined ? "–" : pct(x.delta)} | ${x.missing ?? ""} |`)
    L.push("")
  }
  return L.join("\n")
}
