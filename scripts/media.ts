// The site's screenshots and recordings for the README and the report, from a built site (JOT_URL).
//   JOT_URL=http://127.0.0.1:4796 bun scripts/media.ts [shots|stream|reorder|all]
// Writes docs/media/site/*.png, docs/media/stream.mp4, docs/media/reorder.mp4.
import { mkdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { Driver } from "./drive"
import { Recorder } from "./record"
import { DATA } from "../src/examples/data"
import { BROKEN, RUNS } from "../bench/live"

const root = new URL("..", import.meta.url).pathname
const out = join(root, "docs/media")
const site = join(out, "site")
mkdirSync(site, { recursive: true })
const what = process.argv[2] ?? "all"

const ROUTES = ["", "why", "gallery", "live", "bench", "spec"]
const DEVICES = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }

async function shots() {
  for (const [device, size] of Object.entries(DEVICES))
    for (const dark of [false, true]) {
      const d = await Driver.open({ path: "/", ...size, dark })
      try {
        for (const r of ROUTES) {
          await d.eval(`location.hash = "#/${r}"`)
          await Bun.sleep(r === "" ? 4500 : r === "gallery" ? 3500 : 1800)
          const name = `${r || "home"}-${device}-${dark ? "dark" : "light"}.png`
          await d.shot(join(site, name))
          console.log(`shot ${name}`)
        }
      } finally {
        await d.close()
      }
    }
}

/** The landing's split view: Jot streaming in on the left, the widget building on the right. */
async function stream() {
  const d = await Driver.open({ path: "/", width: 1280, height: 800 })
  try {
    await d.eval(`location.hash = "#/"`)
    const rec = await Recorder.start(d.cdp, 1280, 800)
    await Bun.sleep(600)
    // start the stream over so the recording catches it from the first token
    await d.eval(`(() => { const b = [...document.querySelectorAll("button")].find(b => /restart/i.test(b.getAttribute("aria-label") || b.textContent || "")); b?.click(); return !!b })()`)
    await Bun.sleep(14000)
    console.log(`stream.mp4: ${await rec.save(join(out, "stream.mp4"))} frames`)
  } finally {
    await d.close()
  }
}

/** A sortable list reordered by pointer, then by keyboard (Space, arrows, Space). */
async function reorder() {
  const d = await Driver.open({ width: 500, height: 440 })
  try {
    const src = readFileSync(join(root, "src/examples/todo.ui"), "utf8")
    await d.render(src, { data: { todos: DATA.todos as unknown[] } })
    await d.frames(10)
    const rec = await Recorder.start(d.cdp, 1000, 880)
    await Bun.sleep(700)
    const rows = await d.eval<number>(`jot.root().querySelectorAll("[role=option]").length`)
    await d.eval(`(() => { const o = jot.root().querySelectorAll("[role=option]"); o[0].id = "rec-a"; o[Math.min(3, o.length - 1)].id = "rec-b" })()`)
    await d.drag("#rec-a", "#rec-b", 40)
    await Bun.sleep(900)
    await d.focus("#rec-a")
    await Bun.sleep(400)
    await d.key(" ")
    await Bun.sleep(500)
    for (let i = 0; i < 2; i++) {
      await d.key("ArrowUp")
      await Bun.sleep(450)
    }
    await d.key(" ")
    await Bun.sleep(1200)
    console.log(`reorder.mp4 (${rows} rows): ${await rec.save(join(out, "reorder.mp4"))} frames`)
  } finally {
    await d.close()
  }
}

/** Live self-repair on the site: a deliberately broken widget streams in, its four failing blocks go back
 *  to the real model, and the fixes land while the blocks show "fixing". */
async function repair() {
  const d = await Driver.open({ path: "/", width: 1280, height: 860 })
  try {
    await d.eval(`location.hash = "#/live"`)
    await Bun.sleep(1500)
    const rec = await Recorder.start(d.cdp, 1280, 860)
    await Bun.sleep(500)
    const run = RUNS.find((r) => r.id === "broken")!
    const res = await d.eval<any>(`__shorthand.live(${JSON.stringify(run.prompt)}, ${JSON.stringify(run.model)}, ${JSON.stringify(BROKEN)}).then(r => ({ outcome: r?.outcome, attempts: r?.attempts?.length, errors: r?.attempts?.map(a => a.errors?.length ?? 0) }))`)
    await Bun.sleep(2500)
    console.log(`repair.mp4 ${JSON.stringify(res)}: ${await rec.save(join(out, "repair.mp4"))} frames`)
  } finally {
    await d.close()
  }
}

if (what === "shots" || what === "all") await shots()
if (what === "repair" || what === "all") await repair()
if (what === "stream" || what === "all") await stream()
if (what === "reorder" || what === "all") await reorder()
