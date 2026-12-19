// The gauntlet. Runs every scenario and stress test headless (Chrome + WebGPU), measures tokens with real
// tokenizers, and writes bench/results/latest.json + latest.md.
//
//   bun bench/run.ts                     everything (needs the site built and served: JOT_URL, default :4796)
//   ONLY=scenarios|stress|a11y|live|tokens  one part (the rest is kept from the last results)
//   SCENARIO=todo                        one scenario
//
// Tokens: Claude's tokenizer (Messages API usage.input_tokens via the AI Gateway, minus the same request
// without the text) and o200k_base (tiktoken), for: the Jot source, the hand-written JSX, the A2UI wire
// JSON (what an agent writes for Switch today) and the tree IR JSON. Host data (scenario.json "data") is
// passed to every form the same way and never counted.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { compile, toWire } from "../src/lang/compile"
import { toA2UI } from "../src/lang/a2ui"
import { counts, CLAUDE_MODEL } from "../scripts/measure"
import { findKey } from "../server/generate"
import { Driver } from "../scripts/drive"

const root = new URL("..", import.meta.url).pathname
const out = join(root, "bench/results")
mkdirSync(out, { recursive: true })
process.env.JOT_URL ??= "http://127.0.0.1:4796"
const { key } = await findKey()
if (key) process.env.AI_GATEWAY_API_KEY = key

const prevPath = join(out, "latest.json")
const prev: any = existsSync(prevPath) ? JSON.parse(readFileSync(prevPath, "utf8")) : {}
const only = process.env.ONLY
const want = (part: string) => !only || only === part

export type T = (name: string, ok: boolean, detail?: unknown) => void

interface Scenario {
  id: string
  title: string
  prompt?: string
  data?: Record<string, unknown[]>
  dir: string
}

function scenarios(): Scenario[] {
  const dir = join(root, "bench/scenarios")
  return readdirSync(dir)
    .filter((d) => existsSync(join(dir, d, "scenario.json")))
    .map((d) => ({ ...JSON.parse(readFileSync(join(dir, d, "scenario.json"), "utf8")), dir: join(dir, d) }))
    .filter((s) => !process.env.SCENARIO || s.id === process.env.SCENARIO)
}

/** The A2UI wire without host data (collections given by the host aren't what the agent writes). */
function a2uiText(source: string, data: Record<string, unknown[]> = {}) {
  const ir = compile(source, { data }).ir
  const msgs = toA2UI(ir) as any[]
  const dm = msgs[0].createSurface.dataModel
  for (const k of Object.keys(data)) delete dm[k]
  return JSON.stringify(msgs)
}
function treeText(source: string, data: Record<string, unknown[]> = {}) {
  return JSON.stringify(toWire(compile(source, { data }).ir))
}

const ratio = (a: number, b: number) => (b ? 1 - a / b : 0)

// ------------------------------------------------------------------ tokens

async function measureTokens(list: Scenario[]) {
  const rows: any[] = []
  for (const s of list) {
    const jot = readFileSync(join(s.dir, "widget.jot"), "utf8")
    const jsx = readFileSync(join(s.dir, "widget.jsx"), "utf8")
    const iuiFile = join(s.dir, "widget.iui.mdx")
    const forms: Record<string, string> = { jot, jsx, a2ui: a2uiText(jot, s.data), tree: treeText(jot, s.data) }
    // OpenAI's Intelligent UI format, reconstructed (bench/iui/FORMAT.md marks what's stated and what's guessed)
    if (existsSync(iuiFile)) forms.iui = readFileSync(iuiFile, "utf8")
    const claude: Record<string, number> = {}
    const o200k: Record<string, number> = {}
    const chars: Record<string, number> = {}
    for (const [k, text] of Object.entries(forms)) {
      const c = await counts(text)
      if (c.claude !== undefined) claude[k] = c.claude
      o200k[k] = c.o200k
      chars[k] = c.chars
    }
    rows.push({ id: s.id, title: s.title, tokens: { claude, o200k, chars } })
    console.log(`tokens ${s.id}: claude ${JSON.stringify(claude)} o200k ${JSON.stringify(o200k)}`)
  }
  const agg = (tk: "claude" | "o200k") => {
    const sum = (k: string) => rows.reduce((a, r) => a + (r.tokens[tk][k] ?? 0), 0)
    const jot = sum("jot"), jsx = sum("jsx"), a2ui = sum("a2ui"), tree = sum("tree"), iui = sum("iui")
    return { jot, jsx, a2ui, tree, iui, vsJsx: ratio(jot, jsx), vsA2ui: ratio(jot, a2ui), vsTree: ratio(jot, tree), vsIui: ratio(jot, iui) }
  }
  return { rows, aggregate: { claude: agg("claude"), o200k: agg("o200k") } }
}

// ------------------------------------------------------------------ render + behaviors

async function runScenarios(list: Scenario[]) {
  const results: any[] = []
  for (const s of list) {
    const d = await Driver.open({ width: 1280, height: 900 })
    const checks: { name: string; ok: boolean; detail?: string }[] = []
    const t: T = (name, ok, detail) => {
      checks.push({ name, ok, detail: detail === undefined ? undefined : String(detail) })
      console.log(`  ${ok ? "pass" : "FAIL"} ${s.id}: ${name}${!ok && detail !== undefined ? ` (${detail})` : ""}`)
    }
    const t0 = Date.now()
    let escapeErrors: any[] = []
    try {
      const jot = readFileSync(join(s.dir, "widget.jot"), "utf8")
      const { report } = await d.render(jot, { data: s.data })
      t("compiles without warnings", !report.diagnostics.some((x: any) => x.level === "warn"), JSON.stringify(report.diagnostics.slice(0, 3)))
      escapeErrors = await d.settledErrors()
      t("no escaped-block errors", escapeErrors.length === 0, JSON.stringify(escapeErrors.slice(0, 2)))
      for (const sel of await d.eval<string[]>(`[...document.querySelectorAll(".jot-shader")].map((e, i) => '.jot-shader >> ' + i)`)) {
        const i = Number(sel.split(">> ")[1])
        await d.eval(`document.querySelectorAll(".jot-shader")[${i}].id = "shader-${i}"`)
        const p = await d.pixels(`#shader-${i}`)
        t(`shader ${i} draws a real frame`, Driver.notFlat(p), `${p.colors} colors, spread ${p.spread}`)
      }
      if (existsSync(join(s.dir, "check.ts"))) {
        const mod = await import(join(s.dir, "check.ts"))
        await mod.default(d, t)
      }
      const logs = d.logs().filter((l) => !/favicon|DevTools/.test(l))
      t("no console errors", logs.length === 0, logs.slice(0, 3).join(" | "))
      await d.shot(join(out, "shots", `${s.id}.png`), ".jot-root")
    } catch (e) {
      t("ran to the end", false, (e as Error).message)
    } finally {
      await d.close()
    }
    const behaviors = checks.filter((c) => !["compiles without warnings", "no escaped-block errors", "no console errors"].includes(c.name) && !c.name.startsWith("shader"))
    results.push({
      id: s.id,
      title: s.title,
      render: { ok: checks.every((c) => c.ok), escapeErrors: escapeErrors.length, behaviors: { passed: behaviors.filter((c) => c.ok).length, total: behaviors.length }, ms: Date.now() - t0 },
      checks,
    })
  }
  return results
}

// ------------------------------------------------------------------ stress

async function runStress() {
  const dir = join(root, "bench/stress")
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.startsWith("_"))
  const results: any[] = []
  for (const f of files) {
    const mod = await import(join(dir, f))
    if (process.env.STRESS && mod.id !== process.env.STRESS) continue
    const checks: { name: string; ok: boolean; detail?: string }[] = []
    const t: T = (name, ok, detail) => {
      checks.push({ name, ok, detail: detail === undefined ? undefined : String(detail) })
      console.log(`  ${ok ? "pass" : "FAIL"} ${mod.id}: ${name}${!ok && detail !== undefined ? ` (${detail})` : ""}`)
    }
    const t0 = Date.now()
    const d = mod.browser === false ? null : await Driver.open({ width: 1280, height: 900 })
    try {
      await mod.run(d, t)
    } catch (e) {
      t("ran to the end", false, (e as Error).message)
    } finally {
      await d?.close()
    }
    results.push({ id: mod.id, title: mod.title, passed: checks.filter((c) => c.ok).length, total: checks.length, ms: Date.now() - t0, notes: mod.notes ?? "", checks })
  }
  return results
}

// ------------------------------------------------------------------ main

const list = scenarios()
const results: any = { ...prev, measuredAt: new Date().toISOString() }
results.tokenizers = {
  claude: { label: `Claude tokenizer (${CLAUDE_MODEL.split("/")[1]}, Messages API usage.input_tokens)`, model: CLAUDE_MODEL },
  o200k: { label: "o200k_base (tiktoken)" },
}
if (want("tokens")) {
  const tk = await measureTokens(list)
  results.aggregate = tk.aggregate
  const byId = new Map((results.scenarios ?? []).map((s: any) => [s.id, s]))
  for (const r of tk.rows) byId.set(r.id, { ...(byId.get(r.id) as any), ...r })
  results.scenarios = [...byId.values()]
}
if (want("scenarios")) {
  const rs = await runScenarios(list)
  const byId = new Map((results.scenarios ?? []).map((s: any) => [s.id, s]))
  for (const r of rs) byId.set(r.id, { ...(byId.get(r.id) as any), ...r })
  results.scenarios = [...byId.values()]
}
if (want("stress")) {
  const st = await runStress()
  const byId = new Map((results.stress ?? []).map((s: any) => [s.id, s]))
  for (const r of st) byId.set(r.id, r)
  results.stress = [...byId.values()]
}
if (want("a11y")) {
  // axe-core (WCAG 2.1 A/AA) on every scenario and gallery block, light and dark, plus a keyboard sweep per scenario
  const { runA11y } = await import("./a11y")
  const a = await runA11y()
  // a filtered run (A11Y=… or SCENARIO=…) updates its targets; a full run replaces the list
  const filtered = !!(process.env.A11Y || process.env.SCENARIO)
  const byId = new Map(filtered ? (results.a11y ?? []).filter((x: any) => x.kind).map((x: any) => [x.component, x]) : [])
  for (const e of a.entries) byId.set(e.component, e)
  results.a11y = [...byId.values()]
  results.a11yMeta = a.meta
}
if (want("live")) {
  const { runLive } = await import("./live")
  results.live = await runLive()
}
// DRY=1: a trial run (while writing a scenario) prints its checks and writes nothing
if (process.env.DRY) console.log("dry run: nothing written")
else {
  // another part may have finished while this one ran: write over only the keys this run produced
  const now: any = existsSync(prevPath) ? JSON.parse(readFileSync(prevPath, "utf8")) : {}
  const merged: any = { ...now }
  for (const k of Object.keys(results)) if (results[k] !== prev[k]) merged[k] = results[k]
  writeFileSync(prevPath, JSON.stringify(merged, null, 1))
  writeFileSync(join(out, "latest.md"), (await import("./report")).markdown(merged))
  console.log(`wrote ${prevPath}`)
}
