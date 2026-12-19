// OpenAI parity: every widget OpenAI shows in "GPT-6 for everyone" and "How we built Intelligent UI", rebuilt
// in Jot (jot/<id>.jot) and written in their Intelligent UI format (iui/<id>.iui.mdx, reconstructed per
// bench/iui/FORMAT.md). Their frames are in theirs/. Each widget's numbers go in results/<id>.json; `totals` gathers them in results.json.
//
//   bun bench/openai-parity/run.ts compile [ids…]   compile the Jot, list warnings
//   bun bench/openai-parity/run.ts tokens  [ids…]   Claude + o200k: their format vs Jot (and Jot's A2UI wire)
//   bun bench/openai-parity/run.ts shots   [ids…]   headless Chrome, dark, at their column width → jot/<id>.png
//   bun bench/openai-parity/run.ts side    [ids…]   theirs left, Jot right, same height → side/<id>.png
//   bun bench/openai-parity/run.ts all     [ids…]   the four above
//   bun bench/openai-parity/run.ts totals            results/*.json → results.json, with the token totals
//   bun bench/openai-parity/run.ts report            results.json → the generated part of RESULTS.md
//
// Host data: jot/<id>.data.json, passed the way bench scenarios pass it. The .iui.mdx reads the same values as
// JS variables already in scope. Neither side's token count includes it.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { compile, init } from "../../src/lang/compile"
import { toA2UI } from "../../src/lang/a2ui"
import { counts, CLAUDE_MODEL } from "../../scripts/measure"
import { findKey } from "../../server/generate"

const here = new URL(".", import.meta.url).pathname
process.env.JOT_URL ??= "http://127.0.0.1:5193"
// drive.ts reads JOT_URL when it loads, so it's imported only after the default above is set
const { Driver } = await import("../../scripts/drive")
type D = Awaited<ReturnType<typeof Driver.open>>

/**
 * Per widget, jot/<id>.meta.json: where it was shown (page), their frame (theirs), the column width in CSS px (their
 * frame is 2x, so about half its width less the chat gutter), the page color behind it (bg), light for a light-mode
 * frame, how much of their frame's top to crop in the side-by-side (crop, frame px: the user's prompt bubble), and
 * prep: clicks that bring the Jot to the state of the frame ([{ click: selector, times?: n }]). The rest of the meta
 * (match, gaps, notes, source) is the rating, copied into results/<id>.json.
 */
type Meta = { page: "gpt-6" | "iui"; theirs: string; width: number; bg: string; light?: boolean; crop?: number; jotCrop?: number; prep?: { click: string; times?: number }[]; [k: string]: unknown }
const metaOf = (id: string): Meta => JSON.parse(readFileSync(join(here, "jot", `${id}.meta.json`), "utf8"))
const allIds = () => readdirSync(join(here, "jot")).filter((f) => f.endsWith(".meta.json")).map((f) => f.slice(0, -10)).sort()

const [stage = "compile", ...only] = process.argv.slice(2)
const ids = only.length ? only : allIds()
// one file per widget, so widgets land one commit at a time without touching each other; `totals` sums them
mkdirSync(join(here, "results"), { recursive: true })
const cache: Record<string, any> = {}
function W(id: string) {
  if (!cache[id]) {
    const p = join(here, "results", `${id}.json`)
    cache[id] = existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {}
  }
  const { page, theirs, width, bg, light, crop, jotCrop, prep, ...rating } = metaOf(id)
  Object.assign(cache[id], { page, theirs: `theirs/${theirs}`, ...rating })
  return cache[id]
}
const save = () => {
  for (const [id, r] of Object.entries(cache)) writeFileSync(join(here, "results", `${id}.json`), JSON.stringify(r, null, 1) + "\n")
}

export function load(id: string) {
  const source = readFileSync(join(here, "jot", `${id}.jot`), "utf8")
  const dp = join(here, "jot", `${id}.data.json`)
  const data: Record<string, unknown[]> = existsSync(dp) ? JSON.parse(readFileSync(dp, "utf8")) : {}
  const iui = readFileSync(join(here, "iui", `${id}.iui.mdx`), "utf8")
  return { source, data, iui }
}

/** The A2UI wire of the Jot, without host data (as bench/run.ts measures it). */
function wire(source: string, data: Record<string, unknown[]>) {
  const msgs = toA2UI(compile(source, { data }).ir) as any[]
  const dm = msgs[0]?.createSurface?.dataModel
  if (dm) for (const k of Object.keys(data)) delete dm[k]
  return msgs
}

async function stageCompile() {
  for (const id of ids) {
    const { source, data } = load(id)
    const c = compile(source, { data })
    const warns = c.report.diagnostics.filter((d: any) => d.level !== "info").map((d: any) => `${d.line}: ${d.message}`)
    W(id).compile = { warnings: warns, lines: source.trimEnd().split("\n").length }
    console.log(id, warns.length ? `WARNINGS ${JSON.stringify(warns)}` : "ok")
  }
  save()
}

async function stageTokens() {
  const { key } = await findKey()
  if (key) process.env.AI_GATEWAY_API_KEY = key
  if (!process.env.AI_GATEWAY_API_KEY) throw new Error("no AI Gateway key: the Claude column needs one")
  for (const id of ids) {
    const { source, data, iui } = load(id)
    const forms: Record<string, string> = { iui: iui.trimEnd(), jot: source.trimEnd(), jotWire: JSON.stringify(wire(source, data)), data: Object.keys(data).length ? JSON.stringify(data) : "" }
    const t: Record<string, any> = {}
    for (const [k, text] of Object.entries(forms)) t[k] = text ? await counts(text, { claude: true }) : { claude: 0, o200k: 0, chars: 0 }
    W(id).tokens = t
    const d = (a: number, b: number) => `${Math.round((1 - a / b) * 100)}%`
    console.log(id.padEnd(15), `o200k ${t.iui.o200k} → ${t.jot.o200k} (${d(t.jot.o200k, t.iui.o200k)})`, `claude ${t.iui.claude} → ${t.jot.claude} (${d(t.jot.claude, t.iui.claude)})`)
    save()
  }
}

/** results.json: every widget's results and the token totals over the widgets that have both forms. */
async function stageTotals() {
  const widgets: Record<string, any> = {}
  for (const f of readdirSync(join(here, "results")).filter((f) => f.endsWith(".json")).sort()) widgets[f.slice(0, -5)] = JSON.parse(readFileSync(join(here, "results", f), "utf8"))
  const counted = Object.values(widgets).filter((w) => w.tokens)
  const sum = (f: string, k: string) => counted.reduce((s, w) => s + (w.tokens?.[f]?.[k] ?? 0), 0)
  const totals = Object.fromEntries(["claude", "o200k"].map((k) => [k, { iui: sum("iui", k), jot: sum("jot", k), jotWire: sum("jotWire", k), saved: +(1 - sum("jot", k) / sum("iui", k)).toFixed(3) }]))
  const match = Object.values(widgets).reduce((m: Record<string, number>, w) => ((m[w.match ?? "unrated"] = (m[w.match ?? "unrated"] ?? 0) + 1), m), {})
  const tokenizers = { claude: `${CLAUDE_MODEL} (Messages API usage.input_tokens, via the AI Gateway)`, o200k: "o200k_base (js-tiktoken)" }
  writeFileSync(join(here, "results.json"), JSON.stringify({ tokenizers, widgets: Object.keys(widgets).length, counted: counted.length, match, totals, results: widgets }, null, 1) + "\n")
  console.log("totals", JSON.stringify(totals), "match", JSON.stringify(match))
}

async function stageShots() {
  let d: D | undefined
  let dark: boolean | undefined
  try {
    for (const id of ids) {
      const cfg = metaOf(id)
      // one browser per color scheme: most of their frames are dark, the screen-recorded ones light
      if (dark !== !cfg.light) {
        await d?.close()
        dark = !cfg.light
        d = await Driver.open({ width: 1400, height: 3200, dark })
      }
      const { source, data } = load(id)
      // the host's frame: their page color behind the widget and their column width
      await d!.eval(`(() => { let s = document.getElementById("oai"); if (!s) { s = document.createElement("style"); s.id = "oai"; document.head.append(s) } s.textContent = "html,body{background:${cfg.bg}!important}#stage{width:${cfg.width}px;margin:0;padding:0;display:block}#stage>.jot-root{width:100%;max-width:none;align-items:stretch}" })()`)
      const r = await d!.render(source, { data })
      await d!.settledErrors(8000, 600)
      for (const p of cfg.prep ?? []) for (let i = 0; i < (p.times ?? 1); i++) await d!.click(p.click)
      // a long response is taller than the window: grow the window to the page so the shot holds all of it
      const tall = await d!.eval<number>(`document.documentElement.scrollHeight`)
      await d!.cdp.send("Emulation.setDeviceMetricsOverride", { width: 1400, height: Math.max(3200, Math.ceil(tall) + 40), deviceScaleFactor: 2, mobile: false })
      await Bun.sleep(900)
      const file = join(here, "jot", `${id}.png`)
      await d!.shot(file, ".jot-root")
      const errs = await d!.errors()
      W(id).shot = { file: `jot/${id}.png`, width: cfg.width, escapeErrors: errs, warnings: (r.report?.diagnostics ?? []).filter((x: any) => x.level === "warn").length }
      console.log(id, errs.length ? `escape errors ${JSON.stringify(errs)}` : "ok")
      save()
    }
  } finally {
    await d?.close()
  }
}

async function stageSide() {
  const d = await Driver.open({ width: 1600, height: 1200 })
  try {
    for (const id of ids) {
      const cfg = metaOf(id)
      const b64 = (f: string) => `data:image/png;base64,${readFileSync(f).toString("base64")}`
      const theirs = join(here, "theirs", cfg.theirs)
      const jot = join(here, "jot", `${id}.png`)
      // natural sizes, then both scaled to one height (theirs after its crop)
      const size = (f: string) => d.eval<{ w: number; h: number }>(`(async () => { const i = new Image(); i.src = ${JSON.stringify(b64(f))}; await i.decode(); return { w: i.naturalWidth, h: i.naturalHeight } })()`)
      const ts = await size(theirs)
      const js = await size(jot)
      const crop = cfg.crop ?? 0
      // their frame at most 600 px wide (never enlarged), so a long response stays readable; Jot at the same height.
      // jotCrop (CSS px) shows only the top of the Jot when their frame shows only the widget's first screen
      const H = Math.round((ts.h - crop) * Math.min(1, 600 / ts.w))
      const tw = Math.round((ts.w * H) / (ts.h - crop))
      const jh = cfg.jotCrop ? Math.min(js.h, cfg.jotCrop * 2) : js.h
      const jw = Math.round((js.w * H) / jh)
      await d.cdp.send("Emulation.setDeviceMetricsOverride", { width: 3000, height: Math.max(2000, H + 100), deviceScaleFactor: 1, mobile: false })
      const html = `<div id="side" style="display:inline-flex;gap:24px;padding:20px;background:#111;font:600 15px system-ui;color:#bbb;align-items:flex-start">
        <div><div style="margin-bottom:10px">OpenAI (their frame)</div><div style="width:${tw}px;height:${H}px;overflow:hidden;border-radius:8px"><img src="${b64(theirs)}" style="display:block;width:${tw}px;margin-top:-${Math.round((crop * H) / (ts.h - crop))}px"></div></div>
        <div><div style="margin-bottom:10px">Jot${cfg.jotCrop ? " (its first screen)" : ""}</div><div style="width:${jw}px;height:${H}px;overflow:hidden;border-radius:8px"><img src="${b64(jot)}" style="display:block;width:${jw}px"></div></div></div>`
      await d.eval(`(async () => { document.body.innerHTML = ${JSON.stringify(html)}; document.body.style.margin = "0"; await Promise.all([...document.images].map((i) => i.decode())) })()`)
      const box = await d.eval(`(() => { const b = document.getElementById("side").getBoundingClientRect(); return { x: 0, y: 0, width: b.width, height: b.height } })()`)
      await d.cdp.send("Emulation.setDeviceMetricsOverride", { width: Math.ceil(box.width), height: Math.ceil(box.height), deviceScaleFactor: 1, mobile: false })
      const shot = await d.cdp.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } })
      writeFileSync(join(here, "side", `${id}.png`), Buffer.from(shot.data, "base64"))
      W(id).side = `side/${id}.png`
      console.log(id, "side", `${Math.round(box.width)}x${Math.round(box.height)}`)
      save()
    }
  } finally {
    await d.close()
  }
  save()
}

/**
 * RESULTS.md: everything between the generated markers comes from results.json (the summary numbers, the token
 * table, and per widget its side-by-side, notes and gaps). The rest of the page is written by hand.
 */
async function stageReport() {
  const r = JSON.parse(readFileSync(join(here, "results.json"), "utf8"))
  const n = (x: number) => x.toLocaleString("en-US")
  // Jot's size against theirs: "-12%" is smaller, "+81%" larger
  const pct = (jot: number, theirs: number) => { const d = Math.round((jot / theirs - 1) * 100); return `${d > 0 ? "+" : ""}${d}%` }
  const size = (jot: number, theirs: number) => (jot <= theirs ? `Jot ${Math.round((1 - jot / theirs) * 100)}% smaller` : `Jot ${Math.round((jot / theirs - 1) * 100)}% larger`)
  const pages: Record<string, string> = { "gpt-6": "GPT-6", iui: "Intelligent UI" }
  const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2 }
  const ws = Object.entries(r.results as Record<string, any>).filter(([, w]) => w.tokens)
  const t = r.totals
  const out: string[] = []
  out.push(`- **Widgets rebuilt:** ${ws.length}. ${["close", "partial", "no"].map((k) => `${r.match[k] ?? 0} ${k}`).join(", ")}.`)
  out.push(`- **Tokens, all ${ws.length} summed (their format → Jot):**`)
  out.push(`  - Claude: ${n(t.claude.iui)} → ${n(t.claude.jot)} (${size(t.claude.jot, t.claude.iui)}).`)
  out.push(`  - o200k: ${n(t.o200k.iui)} → ${n(t.o200k.jot)} (${size(t.o200k.jot, t.o200k.iui)}).`)
  for (const k of ["claude", "o200k"]) {
    const d = ws.map(([, w]) => Math.round((w.tokens.jot[k] / w.tokens.iui[k] - 1) * 100))
    const m = median(d)
    out.push(`  - Per widget, ${k === "claude" ? "Claude" : "o200k"}: median ${m > 0 ? "+" : ""}${m}%; Jot is smaller in ${d.filter((x) => x < 0).length} of ${ws.length}.`)
  }
  out.push("", "| widget | post | match | Claude (theirs → Jot, change) | o200k (theirs → Jot, change) | Jot as A2UI wire (o200k) |", "|---|---|---|---:|---:|---:|")
  for (const [id, w] of ws) {
    const k = w.tokens
    out.push(`| [${id}](#${id}) | ${pages[w.page] ?? w.page} | ${w.match ?? "unrated"} | ${k.iui.claude} → ${k.jot.claude}, ${pct(k.jot.claude, k.iui.claude)} | ${k.iui.o200k} → ${k.jot.o200k}, ${pct(k.jot.o200k, k.iui.o200k)} | ${k.jotWire.o200k} |`)
  }
  out.push(`| **total** | | | **${n(t.claude.iui)} → ${n(t.claude.jot)}, ${pct(t.claude.jot, t.claude.iui)}** | **${n(t.o200k.iui)} → ${n(t.o200k.jot)}, ${pct(t.o200k.jot, t.o200k.iui)}** | ${n(t.o200k.jotWire)} |`)
  out.push("", "## Widgets")
  for (const [id, w] of ws) {
    out.push("", `### ${id}`, "", `**${w.match ?? "unrated"}.** ${w.notes ?? ""} Source: ${w.source}. Files: [jot](jot/${id}.jot), [their format](iui/${id}.iui.mdx), [their frame](${w.theirs}).`, "")
    if (w.side) out.push(`![${id}: theirs left, Jot right](${w.side})`, "")
    for (const g of w.gaps ?? []) out.push(`- **${g.gap}** (${g.kind === "vocab" ? "vocabulary we could add" : "stated limit"}): ${g.detail}`)
    if (w.compile?.warnings?.length) out.push(`- Compile warnings: ${w.compile.warnings.join("; ")}`)
    if (w.shot?.escapeErrors?.length) out.push(`- Escape errors in the render: ${w.shot.escapeErrors.map((e: any) => e.message ?? JSON.stringify(e)).join("; ")}`)
    out.push("")
  }
  const p = join(here, "RESULTS.md")
  const md = readFileSync(p, "utf8")
  const [a, b] = ["<!-- generated by `bun bench/openai-parity/run.ts report`: start -->", "<!-- generated: end -->"]
  writeFileSync(p, md.slice(0, md.indexOf(a) + a.length) + "\n" + out.join("\n").trimEnd() + "\n" + md.slice(md.indexOf(b)))
  console.log("RESULTS.md", ws.length, "widgets")
}

if (import.meta.main) {
  await init()
  const stages: Record<string, () => Promise<void>> = { compile: stageCompile, tokens: stageTokens, shots: stageShots, side: stageSide, totals: stageTotals, report: stageReport }
  if (stage === "all") for (const s of ["compile", "tokens", "shots", "side"]) await stages[s]()
  else if (stages[stage]) await stages[stage]()
  else console.error(`unknown stage ${stage}`)
  process.exit(0)
}
