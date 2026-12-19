// OpenAI parity: every widget OpenAI shows in "GPT-6 for everyone" and "How we built Intelligent UI", rebuilt
// in Jot (jot/<id>.jot) and written in their Intelligent UI format (iui/<id>.iui.mdx, reconstructed per
// bench/iui/FORMAT.md). Their frames are in theirs/. Writes results.json (merged per stage).
//
//   bun bench/openai-parity/run.ts compile [ids…]   compile the Jot, list warnings
//   bun bench/openai-parity/run.ts tokens  [ids…]   Claude + o200k: their format vs Jot (and Jot's A2UI wire)
//   bun bench/openai-parity/run.ts shots   [ids…]   headless Chrome, dark, at their column width → jot/<id>.png
//   bun bench/openai-parity/run.ts side    [ids…]   theirs left, Jot right, same height → side/<id>.png
//   bun bench/openai-parity/run.ts all     [ids…]
//
// Host data: jot/<id>.data.json, passed the way bench scenarios pass it. The .iui.mdx reads the same values as
// JS variables already in scope. Neither side's token count includes it.

import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { compile } from "../../src/lang/compile"
import { toA2UI } from "../../src/lang/a2ui"
import { counts, CLAUDE_MODEL } from "../../scripts/measure"
import { findKey } from "../../server/generate"

const here = new URL(".", import.meta.url).pathname
process.env.JOT_URL ??= "http://127.0.0.1:5193"
// drive.ts reads JOT_URL when it loads, so it's imported only after the default above is set
const { Driver } = await import("../../scripts/drive")
type D = Awaited<ReturnType<typeof Driver.open>>

/**
 * Per widget: where it was shown, their frame, the column width in CSS px (their frame is 2x, so about half its
 * width less the chat gutter), the page color behind it, how much of their frame's top to crop in the side-by-side
 * (the user's prompt bubble, which isn't part of the answer), and steps that bring the Jot to the state of the frame.
 */
const WIDGETS: Record<string, { page: "gpt-6" | "iui"; theirs: string; width: number; bg: string; crop?: number; prep?: (d: D) => Promise<void> }> = {
  "bake-sale": { page: "iui", theirs: "bake-sale.png", width: 172, bg: "#000000", prep: async (d) => { for (let i = 0; i < 6; i++) await d.click(".jot-root button") } },
  "launch-tasks": { page: "iui", theirs: "launch-tasks.png", width: 127, bg: "#000000", prep: (d) => d.click(".jot-root [role=checkbox]") },
  weather: { page: "iui", theirs: "weather.png", width: 410, bg: "#212121" },
  "weather-before": { page: "iui", theirs: "weather-before.png", width: 410, bg: "#212121" },
  bagels: { page: "gpt-6", theirs: "bagels.png", width: 268, bg: "#1f2525", crop: 125 },
  "5k": { page: "gpt-6", theirs: "5k.png", width: 268, bg: "#1d2323", crop: 112 },
  "time-zones": { page: "gpt-6", theirs: "time-zones.png", width: 268, bg: "#222222", crop: 115 },
  "star-trails": { page: "gpt-6", theirs: "star-trails.png", width: 268, bg: "#1f242a", crop: 128 },
  clapping: { page: "gpt-6", theirs: "clapping.png", width: 268, bg: "#242227", crop: 98 },
  "draft-diff": { page: "gpt-6", theirs: "draft-diff.png", width: 268, bg: "#292621", crop: 98 },
  bike: { page: "iui", theirs: "bike.png", width: 485, bg: "#000000", crop: 262 },
  sunset: { page: "iui", theirs: "sunset.png", width: 370, bg: "#000000", crop: 265 },
  "watch-sizes": { page: "iui", theirs: "watch-sizes.png", width: 370, bg: "#000000", crop: 185 },
}

const [stage = "compile", ...only] = process.argv.slice(2)
const ids = only.length ? only : Object.keys(WIDGETS)
const resultsPath = join(here, "results.json")
const results: Record<string, any> = existsSync(resultsPath) ? JSON.parse(readFileSync(resultsPath, "utf8")) : {}
results.widgets ??= {}
const save = () => writeFileSync(resultsPath, JSON.stringify(results, null, 1) + "\n")
const W = (id: string) => (results.widgets[id] ??= {})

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
  results.tokenizers = { claude: `${CLAUDE_MODEL} (Messages API usage.input_tokens, via the AI Gateway)`, o200k: "o200k_base (js-tiktoken)" }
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
  const sum = (f: string, k: string) => Object.values(results.widgets as Record<string, any>).reduce((s, w) => s + (w.tokens?.[f]?.[k] ?? 0), 0)
  results.totals = Object.fromEntries(["claude", "o200k"].map((k) => [k, { iui: sum("iui", k), jot: sum("jot", k), jotWire: sum("jotWire", k), saved: +(1 - sum("jot", k) / sum("iui", k)).toFixed(3) }]))
  console.log("totals", JSON.stringify(results.totals))
  save()
}

async function stageShots() {
  const d = await Driver.open({ width: 900, height: 3200, dark: true })
  try {
    for (const id of ids) {
      const cfg = WIDGETS[id]
      const { source, data } = load(id)
      // the host's frame: their page color behind the widget and their column width
      await d.eval(`(() => { let s = document.getElementById("oai"); if (!s) { s = document.createElement("style"); s.id = "oai"; document.head.append(s) } s.textContent = "html,body{background:${cfg.bg}!important}#stage{width:${cfg.width}px;margin:0;padding:0;display:block}#stage>.jot-root{width:100%;max-width:none;align-items:stretch}" })()`)
      const r = await d.render(source, { data })
      await d.settledErrors(8000, 600)
      if (cfg.prep) await cfg.prep(d)
      await Bun.sleep(900)
      const file = join(here, "jot", `${id}.png`)
      await d.shot(file, ".jot-root")
      const errs = await d.errors()
      W(id).shot = { file: `jot/${id}.png`, width: cfg.width, escapeErrors: errs, warnings: (r.report?.diagnostics ?? []).filter((x: any) => x.level === "warn").length }
      console.log(id, errs.length ? `escape errors ${JSON.stringify(errs)}` : "ok")
      save()
    }
  } finally {
    await d.close()
  }
}

async function stageSide() {
  const d = await Driver.open({ width: 1600, height: 1200 })
  try {
    for (const id of ids) {
      const cfg = WIDGETS[id]
      const b64 = (f: string) => `data:image/png;base64,${readFileSync(f).toString("base64")}`
      const theirs = join(here, "theirs", cfg.theirs)
      const jot = join(here, "jot", `${id}.png`)
      // natural sizes, then both scaled to one height (theirs after its crop)
      const size = (f: string) => d.eval<{ w: number; h: number }>(`(async () => { const i = new Image(); i.src = ${JSON.stringify(b64(f))}; await i.decode(); return { w: i.naturalWidth, h: i.naturalHeight } })()`)
      const ts = await size(theirs)
      const js = await size(jot)
      const crop = cfg.crop ?? 0
      const H = Math.min(1400, ts.h - crop)
      const tw = Math.round((ts.w * H) / (ts.h - crop))
      const jw = Math.round((js.w * H) / js.h)
      await d.cdp.send("Emulation.setDeviceMetricsOverride", { width: 3000, height: 2000, deviceScaleFactor: 1, mobile: false })
      const html = `<div id="side" style="display:inline-flex;gap:24px;padding:20px;background:#111;font:600 15px system-ui;color:#bbb;align-items:flex-start">
        <div><div style="margin-bottom:10px">OpenAI (their frame)</div><div style="width:${tw}px;height:${H}px;overflow:hidden;border-radius:8px"><img src="${b64(theirs)}" style="display:block;width:${tw}px;margin-top:-${Math.round((crop * H) / (ts.h - crop))}px"></div></div>
        <div><div style="margin-bottom:10px">Jot</div><img src="${b64(jot)}" style="display:block;width:${jw}px;height:${H}px;border-radius:8px"></div></div>`
      await d.eval(`(async () => { document.body.innerHTML = ${JSON.stringify(html)}; document.body.style.margin = "0"; await Promise.all([...document.images].map((i) => i.decode())) })()`)
      const box = await d.eval(`(() => { const b = document.getElementById("side").getBoundingClientRect(); return { x: 0, y: 0, width: b.width, height: b.height } })()`)
      await d.cdp.send("Emulation.setDeviceMetricsOverride", { width: Math.ceil(box.width), height: Math.ceil(box.height), deviceScaleFactor: 1, mobile: false })
      const shot = await d.cdp.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } })
      writeFileSync(join(here, "side", `${id}.png`), Buffer.from(shot.data, "base64"))
      W(id).side = `side/${id}.png`
      console.log(id, "side", `${Math.round(box.width)}x${Math.round(box.height)}`)
    }
  } finally {
    await d.close()
  }
  save()
}

if (import.meta.main) {
  const stages: Record<string, () => Promise<void>> = { compile: stageCompile, tokens: stageTokens, shots: stageShots, side: stageSide }
  if (stage === "all") for (const s of ["compile", "tokens", "shots", "side"]) await stages[s]()
  else if (stages[stage]) await stages[stage]()
  else console.error(`unknown stage ${stage}`)
  process.exit(0)
}
