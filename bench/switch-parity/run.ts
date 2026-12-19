// Switch parity: compile, measure, screenshot and behavior-check every Jot recreation in jot/ against its
// Switch original in originals/. Writes measured/<id>.json (merged per stage, so stages and widgets run alone).
//
//   bun bench/switch-parity/run.ts compile [ids…]   compile, warnings, IR side by side (prints)
//   bun bench/switch-parity/run.ts tokens  [ids…]   Claude + o200k: original messages, Jot source, Jot → A2UI wire
//   bun bench/switch-parity/run.ts shots   [ids…]   headless Chrome, light and dark (JOT_URL, default :4796)
//   bun bench/switch-parity/run.ts checks  [ids…]   behaviors: checks/<id>.ts drives the harness
//
// Host data: jot/<id>.data.json (collections), passed the way bench scenarios pass it, never counted in the
// "ui" token figures (the original's updateDataModel isn't counted there either). "full" counts both.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { compile } from "../../src/lang/compile"
import { toA2UI } from "../../src/lang/a2ui"
import { counts } from "../../scripts/measure"
import { findKey } from "../../server/generate"

const here = new URL(".", import.meta.url).pathname
const jotDir = join(here, "jot")
const origDir = join(here, "originals")
const shotDir = join(here, "shots")
const measuredDir = join(here, "measured")
const COLUMN = 560
process.env.JOT_URL ??= "http://127.0.0.1:4796"
// drive.ts reads JOT_URL when it loads, so it's imported only after the default above is set
const { Driver } = await import("../../scripts/drive")

const [stage = "compile", ...only] = process.argv.slice(2)
const allIds = readdirSync(jotDir)
  .filter((f) => f.endsWith(".jot"))
  .map((f) => f.slice(0, -4))
  .sort()
const ids = only.length ? allIds.filter((id) => only.includes(id)) : allIds

mkdirSync(measuredDir, { recursive: true })
const out: Record<string, any> = Object.fromEntries(
  ids.map((id) => [id, existsSync(join(measuredDir, `${id}.json`)) ? JSON.parse(readFileSync(join(measuredDir, `${id}.json`), "utf8")) : {}]),
)
const save = () => ids.forEach((id) => writeFileSync(join(measuredDir, `${id}.json`), JSON.stringify(out[id], null, 1) + "\n"))

export function load(id: string) {
  const source = readFileSync(join(jotDir, `${id}.jot`), "utf8")
  const dp = join(jotDir, `${id}.data.json`)
  const data: Record<string, unknown[]> = existsSync(dp) ? JSON.parse(readFileSync(dp, "utf8")) : {}
  const orig = JSON.parse(readFileSync(join(origDir, `${id}.json`), "utf8"))
  return { source, data, orig }
}

/** The A2UI wire of the Jot, without host data (as bench/run.ts measures it). */
function wire(source: string, data: Record<string, unknown[]>) {
  const msgs = toA2UI(compile(source, { data }).ir) as any[]
  const dm = msgs[0]?.createSurface?.dataModel
  if (dm) for (const k of Object.keys(data)) delete dm[k]
  return msgs
}

function paths(v: unknown, acc: Set<string>) {
  if (Array.isArray(v)) v.forEach((x) => paths(x, acc))
  else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) {
      if (k === "@path" && typeof x === "string") acc.add(x)
      else if (k === "path" && typeof x === "string") acc.add(`[${x}]`)
      else paths(x, acc)
    }
    if ((v as any)["@call"]) acc.add(`@call:${(v as any)["@call"]}`)
  }
  return acc
}

function origComponents(orig: any) {
  const comps: any[] = []
  for (const m of orig.messages) if (m.updateComponents) comps.push(...m.updateComponents.components)
  return comps.map((c) => {
    const { id, component, catalogId, ...props } = c
    const house = catalogId ? !catalogId.includes("basic") : !String(orig.messages[0]?.createSurface?.catalogId ?? "").includes("basic")
    return `${id}: ${component}${house && !["Column", "Row", "Text", "List", "Image", "Button", "Divider", "Card", "Icon"].includes(component) ? "*" : ""} ${[...paths(props, new Set())].join(" ")}`.trim()
  })
}

function jotComponents(msgs: any[]) {
  const comps: any[] = msgs.flatMap((m) => m.updateComponents?.components ?? m.createSurface?.components ?? [])
  return comps.map((c) => {
    const { id, component, ...props } = c
    return `${id}: ${component} ${[...paths(props, new Set())].join(" ")}`.trim()
  })
}

async function stageCompile() {
  for (const id of ids) {
    const { source, data, orig } = load(id)
    const c = compile(source, { data })
    const warns = c.report.diagnostics.filter((d) => d.level !== "info")
    const infos = c.report.diagnostics.filter((d) => d.level === "info")
    const msgs = wire(source, data)
    const jc = jotComponents(msgs)
    const oc = origComponents(orig)
    out[id] = { ...out[id], compile: { warnings: warns.map((d) => `${d.line}: ${d.message}`), info: infos.map((d) => `${d.line}: ${d.message}`), jotComponents: jc.length, origComponents: oc.length } }
    console.log(`\n=== ${id}  ${warns.length ? `WARNINGS ${warns.length}` : "ok"}  orig ${oc.length} comps / jot ${jc.length}`)
    for (const w of warns) console.log(`  ! ${w.line}: ${w.message}`)
    for (const i of infos) console.log(`  i ${i.line}: ${i.message}`)
    if (process.env.VERBOSE) {
      console.log("  original:")
      oc.forEach((l) => console.log(`    ${l}`))
      console.log("  jot:")
      jc.forEach((l) => console.log(`    ${l}`))
    }
  }
  save()
}

async function stageTokens() {
  const { key } = await findKey()
  if (key) process.env.AI_GATEWAY_API_KEY = key
  for (const id of ids) {
    const { source, data, orig } = load(id)
    const origFull = JSON.stringify(orig.messages)
    const origUi = JSON.stringify(orig.messages.filter((m: any) => !m.updateDataModel))
    const dataText = Object.keys(data).length ? JSON.stringify(data) : ""
    const jotWire = JSON.stringify(wire(source, data))
    const forms: Record<string, string> = { origFull, origUi, jot: source, jotWire, data: dataText }
    const t: Record<string, any> = {}
    for (const [k, text] of Object.entries(forms)) t[k] = text ? await counts(text) : { claude: 0, o200k: 0, chars: 0 }
    out[id] = { ...out[id], tokens: t }
    const d = (a: number, b: number) => (b ? +(1 - a / b).toFixed(3) : null)
    console.log(id, `o200k ui ${t.origUi.o200k}→${t.jot.o200k} (${d(t.jot.o200k, t.origUi.o200k)})`, `claude ui ${t.origUi.claude ?? "-"}→${t.jot.claude ?? "-"}`, `wire ${t.jotWire.o200k}`)
    save()
  }
}

// The harness has no camera: a `feed tool:` gets this stand-in frame (a dim chamber, labeled as a stand-in)
const FRAME = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3f45"/><stop offset="1" stop-color="#1c1f22"/></linearGradient></defs><rect width="1280" height="720" fill="url(#g)"/><text x="640" y="372" font-family="Helvetica, Arial" font-size="30" fill="#8a9099" text-anchor="middle">camera frame (stand-in)</text></svg>`)}`

// …and no blob store: a model at the core's `/blobs/<hash>` gets the site's demo bracket (also a stand-in)
const MODEL = readFileSync(join(here, "../../site/public/media/bracket.stl")).toString("base64")

/** Stand-ins for what only Switch has: a camera frame for `feed tool:`, a model file for `/blobs/` urls. */
async function standIns(d: Awaited<ReturnType<typeof Driver.open>>) {
  await d.eval(`jot.setPicture(() => Promise.resolve({ url: ${JSON.stringify(FRAME)} }))`)
  d.cdp.on("Fetch.requestPaused", (e: any) =>
    void d.cdp.send("Fetch.fulfillRequest", { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "model/stl" }], body: MODEL }),
  )
  await d.cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/blobs/*" }] })
}

async function stageShots() {
  for (const dark of [false, true]) {
    const d = await Driver.open({ width: 720, height: 2400, dark })
    try {
      await standIns(d)
      // a space column: the widget gets a fixed width, as Switch gives it, instead of shrinking to its content
      await d.eval(`document.head.insertAdjacentHTML("beforeend", "<style>#stage{width:${COLUMN}px;margin:16px;display:block}#stage>.jot-root{width:100%;max-width:none;align-items:stretch}</style>")`)
      for (const id of ids) {
        const { source, data } = load(id)
        const r = await d.render(source, { data })
        await Bun.sleep(id.includes("catalog__charts") || /chart|usage/.test(id) ? 1500 : 500)
        const file = join(shotDir, `${id}.jot${dark ? ".dark" : ""}.png`)
        await d.shot(file, ".jot-root")
        const errs = await d.errors()
        out[id] = { ...out[id], [dark ? "shotDark" : "shot"]: { file: `shots/${id}.jot${dark ? ".dark" : ""}.png`, escapeErrors: errs.length, warnings: (r.report?.diagnostics ?? []).filter((x: any) => x.level === "warn").length } }
        console.log(dark ? "dark" : "light", id, errs.length ? `escape errors ${JSON.stringify(errs)}` : "ok")
      }
    } finally {
      await d.close()
    }
    save()
  }
}

async function stageChecks() {
  const withChecks = ids.filter((id) => existsSync(join(here, "checks", `${id}.ts`)))
  if (!withChecks.length) return console.log("no checks for", ids.join(" "))
  const d = await Driver.open({ width: 720, height: 2400 })
  try {
    await standIns(d)
    for (const id of withChecks) {
      const { source, data } = load(id)
      await d.render(source, { data })
      await Bun.sleep(300)
      const results: { name: string; ok: boolean; detail?: unknown }[] = []
      const t = (name: string, ok: boolean, detail?: unknown) => {
        results.push({ name, ok, ...(ok || detail === undefined ? {} : { detail }) })
        console.log(`  ${ok ? "pass" : "FAIL"} ${id}: ${name}${!ok && detail !== undefined ? `  (${JSON.stringify(detail)})` : ""}`)
      }
      try {
        const mod = await import(join(here, "checks", `${id}.ts`))
        await mod.default(d, t, { source, data })
      } catch (e) {
        t("check ran", false, (e as Error).message)
      }
      out[id] = { ...out[id], behaviors: results }
    }
  } finally {
    await d.close()
  }
  save()
}

if (import.meta.main) {
  const stages: Record<string, () => Promise<void>> = { compile: stageCompile, tokens: stageTokens, shots: stageShots, checks: stageChecks }
  if (stage === "all") for (const s of ["compile", "tokens", "shots", "checks"]) await stages[s]()
  else if (stages[stage]) await stages[stage]()
  else console.error(`unknown stage ${stage}`)
  process.exit(0)
}
