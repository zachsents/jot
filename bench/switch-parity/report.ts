// Switch parity report: results.json and RESULTS.md from what run.ts measured (measured/<id>.json) and the
// judgments in assess.json (each widget's rating, what it relies on, what's approximated, the round before).
//
//   bun bench/switch-parity/report.ts
//
// Ratings and notes are judgments, kept in assess.json by hand; every number here is computed.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const here = new URL(".", import.meta.url).pathname
const read = (f: string) => JSON.parse(readFileSync(join(here, f), "utf8"))
const assess = read("assess.json")
const ids = readdirSync(join(here, "jot"))
  .filter((f) => f.endsWith(".jot"))
  .map((f) => f.slice(0, -4))
  .sort()

type Pair = { original: number; jot: number; delta: number }
const delta = (jot: number, orig: number) => (orig ? +(1 - jot / orig).toFixed(3) : 0)
const pair = (orig: number, jot: number): Pair => ({ original: orig, jot, delta: delta(jot, orig) })
const pct = (d: number) => `${Math.round(d * 100)}%`
const n = (x: number) => x.toLocaleString("en-US")
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? +(s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2).toFixed(3) : 0
}

// the original's template without its data and surface id: variants of one template share it
function template(id: string) {
  const orig = read(`originals/${id}.json`)
  const strip = (v: any): any =>
    Array.isArray(v) ? v.map(strip) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "surfaceId").map(([k, x]) => [k, strip(x)])) : v
  return JSON.stringify(strip(orig.messages.filter((m: any) => !m.updateDataModel)))
}

const widgets = ids.map((id) => {
  const m = existsSync(join(here, "measured", `${id}.json`)) ? read(`measured/${id}.json`) : {}
  const a = assess.widgets[id]
  if (!a) throw new Error(`assess.json has no judgment for ${id}`)
  const t = m.tokens
  if (!t) throw new Error(`measured/${id}.json has no tokens: run \`bun bench/switch-parity/run.ts tokens ${id}\``)
  const behaviors = m.behaviors ?? null
  const before = assess.before.perWidget[id]
  return {
    id,
    app: a.app,
    widget: a.widget,
    title: a.title,
    source: a.source,
    mcpApp: a.mcpApp,
    recreated: a.recreated,
    before: before ? { recreated: before.recreated, missing: before.missing, jot: { o200k: before.o200k, claude: before.claude } } : null,
    uses: a.uses ?? [],
    approximated: a.approximated ?? "",
    left: a.left ?? [],
    ir: a.ir ?? "",
    behaviorsNote: a.behaviorsNote ?? "",
    behaviors: behaviors && { passed: behaviors.filter((b: any) => b.ok).length, total: behaviors.length, failed: behaviors.filter((b: any) => !b.ok).map((b: any) => b.name) },
    tokens: {
      o200k: pair(t.origUi.o200k, t.jot.o200k),
      claude: pair(t.origUi.claude, t.jot.claude),
      jotWire: { o200k: t.jotWire.o200k, claude: t.jotWire.claude },
      withData: { original: { o200k: t.origFull.o200k, claude: t.origFull.claude }, jot: { o200k: t.jot.o200k + t.data.o200k, claude: t.jot.claude + t.data.claude } },
    },
    compile: { warnings: m.compile?.warnings?.length ?? null, originalComponents: m.compile?.origComponents ?? null, jotComponents: m.compile?.jotComponents ?? null },
    shots: {
      jot: m.shot?.file ?? null,
      jotDark: m.shotDark?.file ?? null,
      escapeErrors: (m.shot?.escapeErrors ?? 0) + (m.shotDark?.escapeErrors ?? 0),
      switch: a.switchShot?.file ?? null,
      switchNote: a.switchShot?.note ?? "",
      side: a.side ?? null,
    },
    template: template(id),
  }
})

// ---- summary ----
const count = (key: "recreated", list = widgets) => ({ yes: list.filter((w) => w[key] === "yes").length, partial: list.filter((w) => w[key] === "partial").length, no: list.filter((w) => w[key] === "no").length })
const sum = (list: typeof widgets, k: "o200k" | "claude") => pair(list.reduce((s, w) => s + w.tokens[k].original, 0), list.reduce((s, w) => s + w.tokens[k].jot, 0))
const tokens = (list: typeof widgets) => ({ count: list.length, o200k: sum(list, "o200k"), claude: sum(list, "claude") })
const seen = new Set<string>()
const unique = widgets.filter((w) => (seen.has(w.template) ? false : (seen.add(w.template), true)))
const native = widgets.filter((w) => !w.mcpApp)
const withData = (k: "o200k" | "claude") => pair(widgets.reduce((s, w) => s + w.tokens.withData.original[k], 0), widgets.reduce((s, w) => s + w.tokens.withData.jot[k], 0))
const checked = widgets.filter((w) => w.behaviors)
const summary = {
  widgets: widgets.length,
  recreated: count("recreated"),
  before: assess.before.recreated,
  tokens: {
    all: tokens(widgets),
    uniqueTemplates: tokens(unique),
    withoutMcpApps: tokens(native),
    withData: { o200k: withData("o200k"), claude: withData("claude") },
    medianDelta: { o200k: median(widgets.map((w) => w.tokens.o200k.delta)), claude: median(widgets.map((w) => w.tokens.claude.delta)) },
    jotWorse: widgets.filter((w) => w.tokens.o200k.delta < 0 || w.tokens.claude.delta < 0).map((w) => w.id),
    jotWire: { o200k: widgets.reduce((s, w) => s + w.tokens.jotWire.o200k, 0), claude: widgets.reduce((s, w) => s + w.tokens.jotWire.claude, 0) },
    jotWireWithoutMcpApps: { o200k: native.reduce((s, w) => s + w.tokens.jotWire.o200k, 0), claude: native.reduce((s, w) => s + w.tokens.jotWire.claude, 0) },
  },
  tokensBefore: assess.before.tokens,
  behaviors: { widgetsChecked: checked.length, passed: checked.reduce((s, w) => s + w.behaviors!.passed, 0), total: checked.reduce((s, w) => s + w.behaviors!.total, 0) },
  behaviorsBefore: assess.before.behaviors,
  switchShots: { published: widgets.filter((w) => w.shots.switch).length },
  warnings: widgets.reduce((s, w) => s + (w.compile.warnings ?? 0), 0),
}

// what the widgets rely on, per added name; what's left, per gap key
const usedBy = (key: string) => widgets.filter((w) => w.uses.includes(key)).map((w) => w.id)
const leftIn = (key: string) => widgets.filter((w) => w.left.includes(key)).map((w) => w.id)
const added = assess.added.map((x: any) => ({ ...x, widgets: usedBy(x.key) }))
const gaps = Object.entries(assess.gaps).map(([key, g]: [string, any]) => ({ key, ...g, before: widgets.filter((w) => w.before?.missing.includes(key)).map((w) => w.id), left: leftIn(key) }))

const results = {
  measuredAt: new Date().toISOString().slice(0, 19),
  method: assess.method,
  summary,
  added,
  gaps,
  grammar: assess.grammar,
  rendererBugs: assess.rendererBugs,
  bugsThisRound: assess.bugsThisRound ?? [],
  widgets: widgets.map(({ template, ...w }) => w),
}
writeFileSync(join(here, "results.json"), JSON.stringify(results, null, 1) + "\n")

// ---- RESULTS.md ----
const S = summary
const T = S.tokens
const B = S.tokensBefore

/** Why the Jot total moved against the round before: what the four former no widgets add, what the rest add, and the
 *  widgets that grew most (each one's note in the table says what it now draws). */
function grewLines(): string[] {
  const moved = widgets.filter((w) => w.before).map((w) => ({ id: w.id, was: w.before!.jot.claude, now: w.tokens.claude.jot, wasNo: w.before!.recreated === "no" }))
  const sum = (xs: typeof moved) => xs.reduce((a, x) => a + x.now - x.was, 0)
  const total = sum(moved)
  if (total <= 0) return []
  const no = moved.filter((x) => x.wasNo)
  const top = moved.filter((x) => !x.wasNo && x.now > x.was).sort((a, b) => b.now - b.was - (a.now - a.was)).slice(0, 4)
  return [
    `  - The Jot side is ${n(total)} Claude tokens larger than the round before because the recreations now say what they had to leave out: the ${no.length} former no widgets add ${n(sum(no))}, and the biggest growth is ${top.map((x) => `${x.id.replace("__", "/")} (${n(x.was)} → ${n(x.now)})`).join(", ")}. ${assess.text.grew ?? ""}`.trimEnd(),
  ]
}
const list = (ws: string[]) => ws.map((id) => id.replace("__", "/")).join(", ")
const md: string[] = []
const p = (...lines: string[]) => md.push(...lines, "")

p(`# Switch parity: every Switch widget in Jot`)
p(assess.text.intro)
p(`**Method**`, ...assess.text.method.map((l: string) => `- ${l}`))
p(`**Rating.** ${assess.text.rating.lead}`, ...assess.text.rating.rules.map((l: string) => `- ${l}`))

p(`## Summary`)
const rc = S.recreated
const rb = S.before
md.push(
  `- **Recreated:** ${rc.yes} yes, ${rc.partial} partial, ${rc.no} no, out of ${S.widgets} (the round before: ${rb.yes} yes, ${rb.partial} partial, ${rb.no} no).`,
  ...assess.text.summary.map((l: string) => `  - ${l}`),
  `- **Tokens, all ${S.widgets} summed** (orig → jot, fewer):`,
  `  - Claude: ${n(T.all.claude.original)} → ${n(T.all.claude.jot)} (${pct(T.all.claude.delta)} fewer; the round before: ${n(B.all.claude.jot)}, ${pct(B.all.claude.delta)}).`,
  `  - o200k: ${n(T.all.o200k.original)} → ${n(T.all.o200k.jot)} (${pct(T.all.o200k.delta)} fewer; the round before: ${n(B.all.o200k.jot)}, ${pct(B.all.o200k.delta)}).`,
  `  - Median per widget: ${pct(T.medianDelta.claude)} fewer (Claude), ${pct(T.medianDelta.o200k)} fewer (o200k).`,
  ...grewLines(),
  `- **Tokens, without the ${S.widgets - T.withoutMcpApps.count} McpApp pages** (${assess.text.mcpApps}, whose originals are whole HTML documents): the fairer figure for the house and basic parts.`,
  `  - Claude: ${n(T.withoutMcpApps.claude.original)} → ${n(T.withoutMcpApps.claude.jot)} (${pct(T.withoutMcpApps.claude.delta)} fewer; the round before: ${n(B.withoutMcpApps.claude.jot)}, ${pct(B.withoutMcpApps.claude.delta)}).`,
  `  - o200k: ${n(T.withoutMcpApps.o200k.original)} → ${n(T.withoutMcpApps.o200k.jot)} (${pct(T.withoutMcpApps.o200k.delta)} fewer; the round before: ${n(B.withoutMcpApps.o200k.jot)}, ${pct(B.withoutMcpApps.o200k.delta)}).`,
  `- **Tokens, ${T.uniqueTemplates.count} distinct templates** (variants of one template counted once): Claude ${n(T.uniqueTemplates.claude.original)} → ${n(T.uniqueTemplates.claude.jot)} (${pct(T.uniqueTemplates.claude.delta)} fewer), o200k ${n(T.uniqueTemplates.o200k.original)} → ${n(T.uniqueTemplates.o200k.jot)} (${pct(T.uniqueTemplates.o200k.delta)} fewer).`,
  `- **Tokens, with host data counted on both sides:** Claude ${n(T.withData.claude.original)} → ${n(T.withData.claude.jot)} (${pct(T.withData.claude.delta)} fewer), o200k ${n(T.withData.o200k.original)} → ${n(T.withData.o200k.jot)} (${pct(T.withData.o200k.delta)} fewer).`,
)
if (T.jotWorse.length) {
  md.push(`- **Where Jot is larger:**`)
  for (const id of T.jotWorse) {
    const w = widgets.find((x) => x.id === id)!
    md.push(`  - ${id.replace("__", "/")}: Claude ${w.tokens.claude.original} → ${w.tokens.claude.jot} (${pct(-w.tokens.claude.delta)} more), o200k ${w.tokens.o200k.original} → ${w.tokens.o200k.jot}. ${assess.text.worse?.[id] ?? ""}`.trimEnd())
  }
} else md.push(`- **Jot is smaller on every widget**, on both tokenizers.`)
md.push(
  `- **Jot's own A2UI wire** (the Jot compiled back to A2UI) is ${n(T.jotWire.claude)} Claude tokens for all ${S.widgets}, against ${n(T.all.claude.original)} for the originals; without the McpApps, ${n(T.jotWireWithoutMcpApps.claude)} against ${n(T.withoutMcpApps.claude.original)}.`,
  `- **Behaviors:** ${S.behaviors.widgetsChecked} widgets checked, ${S.behaviors.passed} of ${S.behaviors.total} checks pass (the round before: ${S.behaviorsBefore.widgetsChecked} widgets, ${S.behaviorsBefore.passed} of ${S.behaviorsBefore.total}).`,
  `- **Compile:** ${S.warnings ? `${S.warnings} warnings` : `all ${S.widgets} compile with no warnings`}.`,
  `- **Switch pictures:** ${assess.text.switchShots}`,
  "",
)

p(`## What this round added`, assess.text.addedLead)
for (const x of added) md.push(`- **${x.name}**: ${x.what}${x.widgets.length ? ` Used by ${x.widgets.length}: ${list(x.widgets)}.` : ""}`)
md.push("")

p(`## The grammar`, ...assess.grammar.map((l: string) => `- ${l}`))

p(`## Table`, `Tokens are the UI only (no data), "before" is the last round's rating. The notes say what's approximated.`)
md.push(`| widget | before | now | Claude (orig → jot, fewer) | o200k (orig → jot, fewer) | checks | Switch shot | notes |`, `|---|---|---|---|---|---|---|---|`)
for (const w of widgets) {
  const shot = w.shots.switch ? `[yes](${w.shots.switch})` : w.shots.switchNote || "none"
  const checks = w.behaviors ? `${w.behaviors.passed}/${w.behaviors.total}` : "n/a"
  md.push(`| ${w.id} | ${w.before?.recreated ?? "new"} | ${w.recreated} | ${w.tokens.claude.original} → ${w.tokens.claude.jot}, ${pct(w.tokens.claude.delta)} | ${w.tokens.o200k.original} → ${w.tokens.o200k.jot}, ${pct(w.tokens.o200k.delta)} | ${checks} | ${shot} | ${w.approximated.replace(/\|/g, "\\|")} |`)
}
md.push("")

p(`## The four that couldn't be said before`, assess.text.sideLead)
for (const s of assess.side) md.push(`- **${s.id.replace("__", "/")}**: ${s.text}${s.file ? ` ![${s.id}](${s.file})` : ""}`)
md.push("")

const open = gaps.filter((g) => g.left.length)
p(`## What's left`, assess.text.leftLead)
for (const g of open) md.push(`- **${g.title ?? g.key}** (\`${g.key}\`, ${g.left.length} widget${g.left.length > 1 ? "s" : ""}: ${list(g.left)}): ${g.now?.note ?? g.proposal}`)
md.push("")
p(`**Gaps from the round before, and what closed them**`)
for (const g of gaps) md.push(`- \`${g.key}\` (${g.before.length} widget${g.before.length === 1 ? "" : "s"}): ${g.now?.status === "added" ? `added: ${g.now.by}` : g.now?.status === "limit" ? `still a limit: ${g.now.note}` : g.now?.by ?? "open"}`)
md.push("")

p(`## Renderer and tooling bugs from the round before`)
assess.rendererBugs.forEach((b: any, i: number) => {
  const [word, ...rest] = String(b.status).split(": ")
  md.push(`${i + 1}. ${b.bug}. **${word}**${rest.length ? `: ${rest.join(": ")}` : ""}`)
})
md.push("")

if (assess.bugsThisRound?.length) {
  p(`## Bugs this round's recreations found`)
  assess.bugsThisRound.forEach((b: any, i: number) => {
    const [word, ...rest] = String(b.status).split(": ")
    md.push(`${i + 1}. ${b.bug}. **${word}**${rest.length ? `: ${rest.join(": ")}` : ""}`)
  })
  md.push("")
}

writeFileSync(join(here, "RESULTS.md"), md.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n")
console.log(`${S.widgets} widgets: ${rc.yes} yes, ${rc.partial} partial, ${rc.no} no; Claude ${n(T.all.claude.original)} → ${n(T.all.claude.jot)}; checks ${S.behaviors.passed}/${S.behaviors.total}`)
