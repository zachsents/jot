// What the web draws for every canvas block there is, to hold the native crate's drawing against: each block's
// script, state, colors, size and time as a case, and the browser's own picture of it.
//
//   JOT_URL=http://127.0.0.1:4796 bun scripts/canvases.ts <folder>     with the harness served (npx vite --port 4796)
//   cargo run --release --example draw -- <folder>                     in blocks/: its pictures, and how far apart
//
// A widget of bench/switch-parity is laid out as its committed picture was, and that picture's canvas is cut out
// of it too (`<case>.shot.png`).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import { Driver } from "./drive"

const root = join(import.meta.dir, "..")
const to = process.argv[2]
if (!to) throw new Error("which folder?")
mkdirSync(to, { recursive: true })

/** The js fences right under a canvas, as the block has them (the fence's indent taken off). */
function scripts(jot: string): string[] {
  const out: string[] = []
  const lines = jot.split("\n")
  lines.forEach((l, i) => {
    const m = /^( *)canvas\b/.exec(l)
    const f = m && /^( *)```js\s*$/.exec(lines[i + 1] ?? "")
    if (!f) return
    const end = lines.findIndex((x, k) => k > i + 1 && x.trim() === "```")
    out.push(lines.slice(i + 2, end).map((x) => x.slice(f[1].length)).join("\n"))
  })
  return out
}

const files = ["bench/switch-parity/jot", "bench/openai-parity/jot", "bench/results/live", "src/gallery"].flatMap((d) => readdirSync(join(root, d)).filter((f) => f.endsWith(".jot")).map((f) => join(root, d, f)))

for (const dark of [false, true]) {
  const d = await Driver.open({ width: 720, height: 2400, dark })
  try {
    await d.eval(`document.head.insertAdjacentHTML("beforeend", "<style>#stage{width:560px;margin:16px;display:block}#stage>.jot-root{width:100%;max-width:none;align-items:stretch}</style>")`)
    for (const file of files) {
      const source = readFileSync(file, "utf8")
      const blocks = scripts(source)
      if (!blocks.length) continue
      const id = basename(file, ".jot")
      const parity = file.includes("switch-parity")
      // a gallery page is many widgets: each on its own
      const parts = file.includes("/gallery/") ? source.split(/^(?=\/\/ --- )/m).filter((p) => scripts(p).length) : [source]
      for (const [k, part] of parts.entries()) {
        const at = file.replace(/\.jot$/, ".data.json")
        await d.render(part, { data: existsSync(at) ? JSON.parse(readFileSync(at, "utf8")) : {} })
        await d.settledErrors(6000, 600)
        await Bun.sleep(900)
        const count = scripts(part).length
        for (let i = 0; i < count; i++) {
          const el = `[...document.querySelectorAll(".jot-canvas-el")][${i}]`
          if (!(await d.eval(`!!${el}`))) continue
          const box = await d.eval<{ x: number; y: number; w: number; h: number; rx: number; ry: number }>(`(() => { const b = ${el}.getBoundingClientRect(), r = document.querySelector(".jot-root").getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, w: b.width, h: b.height, rx: b.x - r.x, ry: b.y - r.y } })()`)
          if (!box.w || !box.h) continue // on a tab that is not shown
          const colors = await d.eval(`(() => { const cs = getComputedStyle(document.querySelector(".jot-root")), o = {}; for (const t of ["neutral", "accent", "positive", "warning", "danger", "info", "muted"]) { o[t] = cs.getPropertyValue("--c-" + t).trim(); o[t + "-soft"] = cs.getPropertyValue("--c-" + t + "-soft").trim() } for (const k of ["fg", "fg-2", "fg-3", "bg", "surface", "surface-2", "line"]) o[k] = cs.getPropertyValue("--" + k).trim(); o.muted = o["fg-3"]; return o })()`)
          // what's behind it is the page's: a plain ground, so the two are compared on the same one
          await d.eval(`(() => { document.querySelectorAll(".jot-root, .jot-root *, body, html").forEach((e) => { if (!e.contains(${el}) && e !== ${el}) return; e.style.setProperty("background", "${dark ? "#000" : "#fff"}", "important") }) })()`)
          await d.frames(2)
          // inside one second, so a clock's hands are where the native one puts them
          await Bun.sleep(1300 - (Date.now() % 1000))
          const now = Date.now()
          const { data } = await d.cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 1 } })
          const name = `${id}${parts.length > 1 ? `-${k + 1}` : ""}${count > 1 ? `-${i + 1}` : ""}${dark ? ".dark" : ""}`
          writeFileSync(join(to, `${name}.web.png`), Buffer.from(data, "base64"))
          const state = await d.eval("JSON.parse(JSON.stringify(jot.state()))")
          const shot = parity ? { file: `bench/switch-parity/shots/${id}.jot${dark ? ".dark" : ""}.png`, x: box.rx, y: box.ry } : undefined
          writeFileSync(join(to, `${name}.json`), JSON.stringify({ name, script: scripts(part)[i], state, colors, w: box.w, h: box.h, now, zone: new Date(now).getTimezoneOffset(), dark, shot }, null, 1))
          console.log(name, box.w, box.h)
        }
      }
    }
  } finally {
    await d.close()
  }
}
