// The site's screenshots and recordings for the README and the report, from the site (JOT_SITE: a dev
// server, `npm run preview`, or https://jotui.sents.dev) and the harness (JOT_URL).
//   JOT_SITE=http://127.0.0.1:3000 bun scripts/media.ts [shots|og|stream|reorder|all]
// (the self-repair recording is scripts/record-repair.ts, on the harness)
// Writes docs/media/site/*.png, site/public/og.png (the link preview), docs/media/stream.mp4,
// docs/media/reorder.mp4.
import { mkdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { Driver } from "./drive"
import { Recorder } from "./record"
import { SITE, shot } from "./shot"
import { DATA } from "../src/examples/data"

const root = new URL("..", import.meta.url).pathname
const out = join(root, "docs/media")
const site = join(out, "site")
mkdirSync(site, { recursive: true })
const what = process.argv[2] ?? "all"

const ROUTES = ["/", "/why", "/gallery", "/bench", "/integrate", "/spec"]
const DEVICES = { desktop: "wide", phone: "narrow" } as const

/** Every page, wide and narrow, light and dark, each a cold load. */
async function shots() {
  for (const [device, viewport] of Object.entries(DEVICES))
    for (const scheme of ["light", "dark"] as const)
      for (const route of ROUTES) {
        const name = `${route === "/" ? "home" : route.slice(1)}-${device}-${scheme}.png`
        const r = await shot({ route, viewport, scheme, out: join(site, name) })
        console.log(`shot ${name}${r.errors.length ? ` (console: ${r.errors.join(" | ")})` : ""}`)
      }
}

/** The link-preview card: the overview at 1200x630. */
async function og() {
  const r = await shot({ route: "/", viewport: "1200x630", scheme: "light", dpr: 1, out: join(root, "site/public/og.png") })
  console.log(`og.png${r.errors.length ? ` (console: ${r.errors.join(" | ")})` : ""}`)
}

/** The overview's split view: Jot streaming in on the left, the widget building on the right. */
async function stream() {
  const d = await Driver.open({ base: SITE, path: "/", width: 1280, height: 800 })
  try {
    const rec = await Recorder.start(d.cdp, 1280, 800)
    await Bun.sleep(600)
    // start the stream over so the recording catches it from the first token
    await d.eval(`(() => { const b = [...document.querySelectorAll("button")].find(b => /restart|replay/i.test(b.getAttribute("aria-label") || b.textContent || "")); b?.click(); return !!b })()`)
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
    const rows = await d.eval<number>(`jot.root().querySelectorAll("[role=option],[role=listitem],[role=row]").length`)
    await d.eval(`(() => { const o = jot.root().querySelectorAll("[role=option],[role=listitem],[role=row]"); o[0].id = "rec-a"; o[Math.min(3, o.length - 1)].id = "rec-b" })()`)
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

if (what === "shots" || what === "all") await shots()
if (what === "og" || what === "all") await og()
if (what === "stream" || what === "all") await stream()
if (what === "reorder" || what === "all") await reorder()
