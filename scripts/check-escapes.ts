// Headless check of every drawing escape (WGSL shader, canvas script) in a real Chrome with WebGPU.
// For each example it loads the page the way a visitor sees it (streamed in, the default), and again
// jumped to the end, then asserts: no escape error (WGSL compile, pipeline, canvas script), the
// shader really ran on WebGPU, and the drawn pixels are not one solid color. For the shader it
// also asserts the frame changes over time and when each bound slider moves.
//
//   bun scripts/check-escapes.ts [url]          (default http://localhost:4795)
//   SHOTS=dir bun scripts/check-escapes.ts      (also saves the shader frames it compared)
//   ONLY=shader bun scripts/check-escapes.ts     (just the shader, or ONLY=doodle)
import { writeFileSync, mkdirSync } from "node:fs"
import { CDP, launchChrome } from "./chrome"
import { join } from "node:path"

const URL_ = process.argv[2] ?? "http://localhost:4795"
const SHOTS = process.env.SHOTS
let failed = 0
const fail = (m: string) => {
  failed++
  console.log(`  FAIL ${m}`)
}
const pass = (m: string) => console.log(`  ok   ${m}`)

/** Screenshot the element and measure its pixels in the page: how many distinct colors, the spread. */
async function pixels(cdp: CDP, sel: string) {
  const box = await cdp.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })()`)
  const shot = await cdp.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } })
  const stats = await cdp.eval(`(async () => {
    const img = new Image(); img.src = "data:image/png;base64,${shot.data}"; await img.decode()
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height
    const g = c.getContext("2d"); g.drawImage(img, 0, 0)
    const d = g.getImageData(0, 0, c.width, c.height).data
    const colors = new Set(); let min = 765, max = 0, sum = 0, n = 0
    for (let i = 0; i < d.length; i += 4 * 7) {
      const v = d[i] + d[i + 1] + d[i + 2]; colors.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | (d[i + 2] >> 3))
      min = Math.min(min, v); max = Math.max(max, v); sum += v; n++
    }
    return { colors: colors.size, spread: max - min, mean: sum / n, w: c.width, h: c.height }
  })()`)
  return { ...stats, png: shot.data as string }
}

/** Mean absolute difference between two screenshots, 0..255. */
async function diff(cdp: CDP, a: string, b: string) {
  return cdp.eval<number>(`(async () => {
    const load = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data }
    const x = await load(${JSON.stringify(a)}), y = await load(${JSON.stringify(b)})
    let s = 0; for (let i = 0; i < x.length; i += 4) s += Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2])
    return s / (x.length / 4) / 3
  })()`)
}

// a black frame with an error banner over it still has ~50 colors; a real shader frame has thousands
const notSolid = (p: { colors: number; spread: number }) => p.colors >= 300 && p.spread >= 200

async function setSlider(cdp: CDP, id: string, v: number) {
  // through the renderer's store, the same path a drag takes
  await cdp.eval(`window.__shorthand.renderer.store.set(${JSON.stringify(id)}, ${v})`)
}

async function load(cdp: CDP, example: string, mode: "streamed" | "jumped") {
  await cdp.send("Page.navigate", { url: `${URL_}/#${example}` })
  await cdp.waitFor(`!!window.__shorthand && document.readyState === "complete"`)
  await cdp.eval(`window.__shorthand.select(${JSON.stringify(example)})`)
  if (mode === "jumped") await cdp.eval(`window.__shorthand.skip()`)
  // streamed: let it play to the end like a visitor sees it
  const done = await cdp.waitFor(`document.querySelector("#view-meta")?.dataset.state === "done"`, 60000)
  if (!done) fail(`${example} (${mode}): never finished streaming`)
  await Bun.sleep(600)
}

async function escapeErrors(cdp: CDP) {
  return cdp.eval<string[]>(`[...document.querySelectorAll(".sh-escape-error")].map((e) => e.textContent)`)
}

async function checkShader(cdp: CDP, mode: "streamed" | "jumped") {
  console.log(`shader, ${mode}`)
  cdp.logs = []
  await load(cdp, "shader", mode)
  const errs = await escapeErrors(cdp)
  errs.length ? fail(`escape errors: ${errs.join(" | ")}`) : pass("no WGSL or pipeline error")
  const backend = await cdp.eval(`document.querySelector(".sh-shader")?.dataset.backend`)
  backend === "webgpu" ? pass("running on WebGPU") : fail(`backend is ${backend}, not webgpu`)
  const gpuLogs = cdp.logs.filter((l) => /wgsl|webgpu|pipeline|shader/i.test(l))
  gpuLogs.length ? fail(`console: ${gpuLogs.join(" | ")}`) : pass("no WebGPU console errors")
  const sel = ".sh-shader canvas"
  const a = await pixels(cdp, sel)
  notSolid(a) ? pass(`frame has detail (${a.colors} colors, spread ${a.spread})`) : fail(`frame is flat (${a.colors} colors, spread ${a.spread}, mean ${a.mean.toFixed(0)})`)
  await Bun.sleep(700)
  const b = await pixels(cdp, sel)
  const dt = await diff(cdp, a.png, b.png)
  dt > 1 ? pass(`animates over time (diff ${dt.toFixed(1)})`) : fail(`still frame over 0.7s (diff ${dt.toFixed(2)})`)
  for (const [id, lo, hi] of [["speed", 0, 3], ["glow", 0.3, 2]] as const) {
    await setSlider(cdp, id, lo)
    await Bun.sleep(250)
    const p = await pixels(cdp, sel)
    await setSlider(cdp, id, hi)
    await Bun.sleep(250)
    const q = await pixels(cdp, sel)
    const d = await diff(cdp, p.png, q.png)
    d > 4 ? pass(`#${id} ${lo}→${hi} changes the frame (diff ${d.toFixed(1)})`) : fail(`#${id} ${lo}→${hi} barely changes the frame (diff ${d.toFixed(2)})`)
    if (id === "speed") {
      // with speed 0 the pattern must hold still: proves u.speed really reaches the GPU
      await setSlider(cdp, "speed", 0)
      await Bun.sleep(200)
      const s1 = await pixels(cdp, sel)
      await Bun.sleep(500)
      const s2 = await pixels(cdp, sel)
      const ds = await diff(cdp, s1.png, s2.png)
      ds < dt / 2 ? pass(`speed 0 freezes the motion (diff ${ds.toFixed(2)} vs ${dt.toFixed(1)})`) : fail(`speed 0 still moves (diff ${ds.toFixed(2)})`)
    }
    await setSlider(cdp, id, 1)
  }
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    writeFileSync(join(SHOTS, `shader-${mode}.png`), Buffer.from(b.png, "base64"))
  }
}

async function checkCanvas(cdp: CDP, mode: "streamed" | "jumped") {
  console.log(`doodle canvas, ${mode}`)
  cdp.logs = []
  await load(cdp, "doodle", mode)
  const errs = await escapeErrors(cdp)
  errs.length ? fail(`escape errors: ${errs.join(" | ")}`) : pass("no canvas script error")
  const sel = ".sh-canvas-el"
  const a = await pixels(cdp, sel)
  // empty canvas draws a dot grid and "draw here": not a solid fill
  a.colors >= 3 && a.spread >= 30 ? pass(`canvas drew (${a.colors} colors, spread ${a.spread})`) : fail(`canvas is flat (${a.colors} colors, spread ${a.spread})`)
  // draw a stroke with the default brush, then a thin one, and compare the ink: proves #brush,
  // declared below the canvas, reached the sandboxed script
  const box = await cdp.eval(`(() => { const r = document.querySelector(".sh-canvas-el").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`)
  const at = (f: number) => ({ x: box.x + box.w * (0.2 + 0.6 * f), y: box.y + box.h * (0.5 + 0.3 * Math.sin(f * 6)) })
  const stroke = async () => {
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", ...at(0), button: "left", buttons: 1, clickCount: 1 })
    for (let i = 1; i <= 30; i++) await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at(i / 30), button: "left", buttons: 1 })
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at(1), button: "left", buttons: 0, clickCount: 1 })
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x + 2, y: box.y + 2 })
    await Bun.sleep(300)
  }
  const inked = async (base: string) =>
    cdp.eval<number>(`(async () => {
      const load = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data }
      const x = await load(${JSON.stringify(base)}), y = await load(${JSON.stringify((await pixels(cdp, sel)).png)})
      let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 60) n++
      return n
    })()`)
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x + 2, y: box.y + 2 })
  await Bun.sleep(200)
  const blank = (await pixels(cdp, sel)).png
  await stroke()
  const wide = await inked(blank)
  await cdp.eval(`window.__shorthand.renderer.el.querySelector("button[aria-label='Clear'], button:has(.sh-icon-trash)")?.click() ?? [...window.__shorthand.renderer.el.querySelectorAll("button")].find((b) => /clear/i.test(b.textContent))?.click()`)
  await setSlider(cdp, "brush", 1)
  await Bun.sleep(300)
  const blank2 = (await pixels(cdp, sel)).png
  await stroke()
  const thin = await inked(blank2)
  wide > 200 ? pass(`stroke drew (${wide} px inked)`) : fail(`stroke didn't draw (${wide} px)`)
  wide > thin * 2.5 ? pass(`#brush reaches the script (brush 6: ${wide} px, brush 1: ${thin} px)`) : fail(`#brush doesn't reach the script (brush 6: ${wide} px, brush 1: ${thin} px)`)
}

const chrome = await launchChrome()
try {
  const cdp = chrome.cdp
  await cdp.send("Runtime.enable")
  await cdp.send("Page.enable")
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  await cdp.send("Page.navigate", { url: URL_ })
  await cdp.waitFor(`!!window.__shorthand`)
  const gpu = await cdp.eval(`(async () => !!(navigator.gpu && await navigator.gpu.requestAdapter()))()`)
  if (!gpu) fail("this Chrome has no WebGPU adapter, so the shader can't be checked")
  else {
    const only = process.env.ONLY
    if (!only || only === "shader") for (const mode of ["streamed", "jumped"] as const) await checkShader(cdp, mode)
    if (!only || only === "doodle") for (const mode of ["streamed", "jumped"] as const) await checkCanvas(cdp, mode)
  }
} catch (e) {
  fail(String(e))
} finally {
  await chrome.close()
}
console.log(failed ? `\n${failed} failed` : "\nall escapes draw")
process.exit(failed ? 1 : 0)
