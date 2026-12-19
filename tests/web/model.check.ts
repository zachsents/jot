// The live family's `model`: a 3D part in Switch's studio (house/model.rs, model3d.rs; iPhone ModelPart.swift).
// three.js stays unloaded on a page with no model (and for a model with no file); STL (binary and ASCII), GLB and glTF
// (a buffer beside it) load and draw, as do Switch's /blobs/<hash>?type= urls and files known only by their bytes;
// `up:`; `color:` and `material:` (Switch's names too); a file that fails says why on the model and on the error
// channel, keeps the last good part, and clears once a good one comes; `error:` from data; the spinner; the size
// tokens; role, name and roledescription; the keyboard (turn, zoom, reset), a drag, one finger and a pinch; Ctrl+wheel
// zooms while a plain wheel scrolls the page; `autorotate` (idle, input, reduced motion); frames only when something
// changes, none offscreen; the theme; `live` (80 ms after its args change, never on the first render, one call at a
// time, the newest values, src/name/error written back, a failed call's error); one WebGL context however many models
// and renders, let go when the last model goes; every gallery block and every prefix of it.
//
//   JOT_URL=http://127.0.0.1:5181 bun tests/web/model.check.ts
//   JOT_MODEL_GALLERY=<file.jot>   the gallery blocks to render (else src/gallery/live.jot's model blocks)
//   JOT_SHOTS=<dir>                screenshots of each gallery block, light and dark, wide and narrow
import { existsSync, readFileSync } from "node:fs"
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

const MEDIA = "/site/public/media"
const media = (f: string) => new Uint8Array(readFileSync(new URL(`../../site/public/media/${f}`, import.meta.url)))
const sleep = (ms: number) => Bun.sleep(ms)
const SHOTS = process.env.JOT_SHOTS
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol
// a Switch blob url's hash (64 hex)
const HASH = `3f2a${"0".repeat(58)}aa`
const HASH2 = `7c1b${"0".repeat(58)}bb`

// In the page from the first byte: WebGL contexts made and lost, and helpers to read the models.
const PAGE = `(() => {
  // the dev server's hundreds of modules would fill the default 250 and hide the ones the check looks for
  performance.setResourceTimingBufferSize(100000)
  const gl = { made: 0, lost: 0 }
  window.__gl = gl
  const seen = new WeakSet()
  for (const C of [HTMLCanvasElement, typeof OffscreenCanvas === "undefined" ? null : OffscreenCanvas]) {
    if (!C) continue
    const get = C.prototype.getContext
    C.prototype.getContext = function (type, ...rest) {
      const c = get.call(this, type, ...rest)
      if (c && /webgl/i.test(String(type)) && !seen.has(c)) {
        seen.add(c)
        gl.made++
        this.addEventListener("webglcontextlost", () => gl.lost++)
      }
      return c
    }
  }
  const all = () => [...document.querySelectorAll(".jot-model")]
  window.M = {
    el: (i = 0) => all()[i],
    count: () => all().length,
    info: (i = 0) => all()[i]?.jotModel?.info() ?? null,
    ready: (i = 0) => { const x = M.info(i); return !!x && x.phase === "ready" && x.frames > 0 },
    allReady: () => all().length > 0 && all().every((_, i) => M.ready(i)),
    phase: (i = 0) => M.info(i)?.phase ?? all()[i]?.dataset.phase ?? null,
    note: (i = 0) => { const n = all()[i]?.querySelector(".jot-model-note"); return n && !n.hidden ? n.textContent : "" },
    corner: (i = 0) => !!all()[i]?.querySelector(".jot-model-note[data-corner]:not([hidden])"),
    spin: (i = 0) => { const s = all()[i]?.querySelector(".jot-model-spin"); return !s || s.hidden ? "" : s.hasAttribute("data-corner") ? "corner" : "middle" },
    view: (i = 0) => all()[i]?.querySelector(".jot-model-view"),
    label: (i = 0) => M.view(i)?.getAttribute("aria-label") ?? "",
    goal: (i = 0) => { const x = M.info(i); return { theta: x.camera.theta + x.turning.theta, phi: x.camera.phi + x.turning.phi, distance: x.camera.distance } },
    modelErrors: () => jot.errors().filter((e) => e.block === "model"),
    /** the part's pixels on its canvas: solid (the part), soft (its shadow), and the part's mean color */
    coverage: (i = 0) => {
      const c = all()[i].querySelector("canvas")
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data
      let solid = 0, soft = 0, r = 0, g = 0, b = 0, n = 0
      for (let k = 0; k < d.length; k += 4 * 5, n++) {
        const a = d[k + 3]
        if (a >= 250) { solid++; r += d[k]; g += d[k + 1]; b += d[k + 2] } else if (a > 6) soft++
      }
      return { solid: solid / n, soft: soft / n, rgb: solid ? [r / solid, g / solid, b / solid].map(Math.round) : null }
    },
  }
})()`

/** The harness (Vite's HMR socket already stubbed by the driver), with the page helpers above, and the blob server. */
async function open(opts: { dark?: boolean; width?: number; height?: number } = {}) {
  const d = await Driver.open(opts)
  await d.cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: PAGE })
  await d.eval("window.__stale = 1")
  await d.cdp.send("Page.reload", {})
  if (!(await d.waitFor("!window.__stale && !!window.jot && !!window.M", 30000))) throw new Error("the harness didn't reload")
  return d
}

/**
 * Switch's blob urls and slow files, served by the check: /blobs/<key> answers from BLOBS (a 404 otherwise);
 * /hang/<file> waits until released, then answers with that media file.
 */
const BLOBS: Record<string, Uint8Array> = {
  [HASH]: media("bracket.stl"),
  [HASH2]: media("mug.glb"),
  "sniff-glb": media("mug.glb"),
  "sniff-ascii": media("nut-ascii.stl"),
  garbage: new Uint8Array(Array.from({ length: 4000 }, (_, i) => (i * 7919 + 13) % 251)),
  "cut-stl": media("bracket.stl").slice(0, 3000),
}
function serve(d: Driver) {
  const held: { id: string; file: string }[] = []
  const answer = (id: string, body: Uint8Array | null) =>
    d.cdp
      .send("Fetch.fulfillRequest", body ? { requestId: id, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/octet-stream" }], body: Buffer.from(body).toString("base64") } : { requestId: id, responseCode: 404, responseHeaders: [{ name: "Content-Type", value: "text/plain" }], body: "" })
      .catch(() => {})
  d.cdp.on("Fetch.requestPaused", (p: any) => {
    const u = new URL(p.request.url)
    if (u.pathname.startsWith("/hang/")) held.push({ id: p.requestId, file: u.pathname.slice(6) })
    else void answer(p.requestId, BLOBS[u.pathname.slice(7)] ?? null)
  })
  return {
    start: () => d.cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/blobs/*" }, { urlPattern: "*/hang/*" }] }),
    held: () => held.length,
    release: async () => {
      for (const h of held.splice(0)) await answer(h.id, media(h.file))
    },
  }
}

function galleryBlocks(): { file: string; blocks: string[] } {
  const file = process.env.JOT_MODEL_GALLERY ?? new URL("../../src/gallery/live.jot", import.meta.url).pathname
  if (!existsSync(file)) return { file, blocks: [] }
  const blocks = readFileSync(file, "utf8")
    .split(/^(?=\/\/ --- )/m)
    .filter((b) => /^\/\/ --- model\b/.test(b))
    // the site serves /media/; the harness serves the files where they are
    .map((b) => b.replaceAll('"/media/', `"${MEDIA}/`))
  return { file, blocks }
}

const d = await open({ width: 900, height: 800 })
const blobs = serve(d)
const info = (i = 0) => d.eval<any>(`M.info(${i})`)
const goal = (i = 0) => d.eval<{ theta: number; phi: number; distance: number }>(`M.goal(${i})`)
const ready = (i = 0, ms = 15000) => d.waitFor(`M.ready(${i})`, ms)
const allReady = (ms = 20000) => d.waitFor(`M.allReady()`, ms)
/** wait until the camera has stopped coasting (or `ms` passes); its state */
async function settled(i = 0, ms = 4000) {
  await d.waitFor(`(() => { const x = M.info(${i}); return !!x && !x.turning.theta && !x.turning.phi })()`, ms)
  await d.frames(2)
  return (await info(i)).camera as { theta: number; phi: number; distance: number }
}

try {
  // ------------------------------------------------------------------ three.js only when a model is on the page
  const threeNow = () =>
    d.eval<{ three: string; fetched: string[] }>(
      `({ three: typeof window.__THREE__, fetched: performance.getEntriesByType("resource").map((e) => e.name).filter((n) => /three|model\\/view/.test(n)) })`,
    )
  await d.render(`card "Notes"\n  text "Nothing to turn here"`)
  await sleep(500)
  const none = await threeNow()
  check("a page with no model never loads three.js (no three global, no three or model/view module fetched)", none.three === "undefined" && none.fetched.length === 0, JSON.stringify(none))
  await d.render(`model src:""`)
  await sleep(500)
  const empty = await threeNow()
  check("a model with no file doesn't load it either, and says No model", empty.three === "undefined" && empty.fetched.length === 0 && (await d.eval(`M.note()`)) === "No model", JSON.stringify({ ...empty, note: await d.eval(`M.note()`) }))
  await blobs.start()

  // ------------------------------------------------------------------ formats: each loads and draws
  const formats: [string, string, (x: any) => boolean][] = [
    ["a binary STL", `${MEDIA}/bracket.stl`, (x) => x.format === "stl" && x.triangles === 916 && x.meshes === 1],
    ["an ASCII STL", `${MEDIA}/nut-ascii.stl`, (x) => x.format === "stl" && x.triangles === 368],
    ["a GLB (two meshes)", `${MEDIA}/mug.glb`, (x) => x.format === "glb" && x.meshes === 2],
    ["a glTF whose buffer is a file beside it", `${MEDIA}/mug.gltf`, (x) => x.format === "gltf" && x.meshes === 2],
    ["Switch's blob url, by ?type=model/stl", `/blobs/${HASH}?type=model%2Fstl`, (x) => x.format === "stl" && x.triangles === 916],
    ["Switch's blob url, by ?type=model/gltf-binary", `/blobs/${HASH2}?type=model%2Fgltf-binary`, (x) => x.format === "glb" && x.meshes === 2],
    ["a GLB known only by its bytes", `/blobs/sniff-glb`, (x) => x.format === "glb"],
    ["an ASCII STL known only by its bytes", `/blobs/sniff-ascii`, (x) => x.format === "stl" && x.triangles === 368],
  ]
  for (const [i, [what, src, ok]] of formats.entries()) {
    await d.render(`model src:"${src}"`)
    const loaded = await ready(0, i === 0 ? 30000 : 15000)
    if (i === 0) {
      const now = await threeNow()
      check("the first model loads three.js then (its own chunk)", now.three !== "undefined" && now.fetched.length > 0, JSON.stringify({ three: now.three, fetched: now.fetched.length }))
    }
    const x = await info()
    const cov = loaded ? await d.eval<any>(`M.coverage()`) : null
    check(`${what} loads and draws (the part on its canvas, its shadow under it)`, loaded && ok(x) && cov.solid > 0.04 && cov.solid < 0.9 && cov.soft > 0.003, JSON.stringify({ phase: x?.phase, format: x?.format, triangles: x?.triangles, meshes: x?.meshes, cov }))
  }

  // ------------------------------------------------------------------ up: STL is Z-up, glTF Y-up; up: overrides
  const heightOf = async (src: string) => {
    await d.render(src)
    await ready()
    return (await info()).size as [number, number, number]
  }
  const stl = await heightOf(`model src:"${MEDIA}/bracket.stl"`)
  const stlY = await heightOf(`model src:"${MEDIA}/bracket.stl" up:y`)
  const stlZ = await heightOf(`model src:"${MEDIA}/bracket.stl" up:z`)
  check("an STL stands Z-up by default (the bracket 20 mm tall), up:y keeps its Y up (26), up:z is the default", near(stl[1], 20, 0.05) && near(stlY[1], 26, 0.05) && near(stlZ[1], 20, 0.05), JSON.stringify({ stl, stlY, stlZ }))
  const glb = await heightOf(`model src:"${MEDIA}/mug.glb"`)
  const glbZ = await heightOf(`model src:"${MEDIA}/mug.glb" up:z`)
  check("a glTF stays Y-up (the mug 93.6 mm tall), up:z turns a Z-up file upright (its Z, 79.2 mm, goes up)", near(glb[1], 0.0936, 0.0005) && near(glbZ[1], 0.0792, 0.0005), JSON.stringify({ glb, glbZ }))
  await d.render(`model src:"${MEDIA}/bracket.stl" up:@up`, { data: { up: "z" } as any })
  await ready()
  const fetchedBefore = await d.eval<number>(`performance.getEntriesByType("resource").filter((e) => e.name.includes("bracket.stl")).length`)
  await d.eval(`jot.setData({ up: "y" })`)
  await d.waitFor(`Math.abs(M.info().size[1] - 26) < 0.05`, 5000)
  const fetchedAfter = await d.eval<number>(`performance.getEntriesByType("resource").filter((e) => e.name.includes("bracket.stl")).length`)
  check("up: from data turns the part over in place (no new fetch)", near((await info()).size[1], 26, 0.05) && fetchedAfter === fetchedBefore, JSON.stringify({ size: (await info()).size, fetchedBefore, fetchedAfter }))

  // ------------------------------------------------------------------ color: and material:
  const look = async (attrs: string, src = `${MEDIA}/bracket.stl`) => {
    await d.render(`model src:"${src}" ${attrs}`)
    await ready()
    await d.frames(2)
    return { mats: (await info()).materials as { color: string; roughness: number; metalness: number; layer: number }[], cov: await d.eval<any>(`M.coverage()`) }
  }
  const blueMetal = await look(`color:2f6fde material:metal`)
  check("color:2f6fde (no #) material:metal: a blue metal part, and it draws blue", blueMetal.mats[0].color === "#2f6fde" && blueMetal.mats[0].metalness === 1 && near(blueMetal.mats[0].roughness, 0.3, 0.01) && blueMetal.cov.rgb[2] > blueMetal.cov.rgb[0] + 20, JSON.stringify(blueMetal))
  const goldSilk = await look(`color:"#c9a227" material:silk`)
  check('color:"#c9a227" material:silk: silk (a sheen, printed layers) in that color', goldSilk.mats[0].color === "#c9a227" && near(goldSilk.mats[0].metalness, 0.6, 0.01) && near(goldSilk.mats[0].layer, 0.2, 1e-6) && goldSilk.cov.rgb[0] > goldSilk.cov.rgb[2] + 20, JSON.stringify(goldSilk))
  const plaMatte = await look(`material:pla_matte`)
  check("Switch's pla_matte is matte PLA (its grey, rough, printed layers)", plaMatte.mats[0].color === "#d9d6cf" && near(plaMatte.mats[0].roughness, 0.6, 0.01) && near(plaMatte.mats[0].layer, 0.2, 1e-6), JSON.stringify(plaMatte.mats))
  const resin = await look(`material:resin`)
  const glossy = await look(`material:glossy`)
  check("resin is smooth (no layers), glossy is a shiny print", resin.mats[0].layer === 0 && near(resin.mats[0].roughness, 0.32, 0.01) && near(glossy.mats[0].roughness, 0.18, 0.01) && glossy.mats[0].layer > 0, JSON.stringify({ resin: resin.mats, glossy: glossy.mats }))
  const own = await look(``, `${MEDIA}/mug.glb`)
  const tinted = await look(`color:2f6fde`, `${MEDIA}/mug.glb`)
  check("a glTF keeps its own colors (terracotta and cream); color: paints every part", own.mats.map((m) => m.color).join() === "#b9583a,#efe6d8" && tinted.mats.every((m) => m.color === "#2f6fde"), JSON.stringify({ own: own.mats.map((m) => m.color), tinted: tinted.mats.map((m) => m.color) }))
  await d.render(`model src:"${MEDIA}/bracket.stl" color:@c`, { data: { c: "c9a227" } as any })
  await ready()
  const f0 = (await info()).frames
  await d.eval(`jot.setData({ c: "2f6fde" })`)
  await d.waitFor(`M.info().materials[0].color === "#2f6fde"`, 4000)
  await d.frames(3)
  check("color: from data repaints the part in place (a new frame, the same file)", (await info()).materials[0].color === "#2f6fde" && (await info()).frames > f0, JSON.stringify({ mats: (await info()).materials, f0, f1: (await info()).frames }))

  // ------------------------------------------------------------------ a file that fails: the box and the agent hear why
  await d.render(`model src:@src name:@name`, { data: { src: `${MEDIA}/missing-part.stl`, name: "" } as any })
  await d.waitFor(`M.phase() === "failed"`, 8000)
  let note = await d.eval<string>(`M.note()`)
  let errs = await d.eval<any[]>(`M.modelErrors()`)
  check("a missing file: the box says so (Can't load missing-part.stl / File not found)", note.includes("Can't load missing-part.stl") && note.includes("File not found") && (await d.eval<boolean>(`M.el().hasAttribute("data-error")`)), note)
  check("…and the error channel says why, in full (the url and its 404)", errs.length === 1 && /can't load the model/.test(errs[0].message) && /missing-part\.stl/.test(errs[0].message) && /404/.test(errs[0].message), JSON.stringify(errs))
  check("…and so does its accessible name", (await d.eval<string>(`M.label()`)).includes("Can't load missing-part.stl: File not found."), await d.eval(`M.label()`))
  await d.eval(`jot.setData({ src: "${MEDIA}/bracket.stl" })`)
  await ready()
  await d.frames(2)
  errs = await d.eval<any[]>(`M.modelErrors()`)
  check("a good src recovers: the part draws, the note and the error go", (await d.eval(`M.note()`)) === "" && errs.length === 0 && !(await d.eval<boolean>(`M.el().hasAttribute("data-error")`)), JSON.stringify({ note: await d.eval(`M.note()`), errs }))
  await d.eval(`jot.setData({ src: "${MEDIA}/missing-clip.stl" })`)
  await d.waitFor(`!!M.info().error`, 8000)
  await d.frames(2)
  const kept = await info()
  note = await d.eval<string>(`M.note()`)
  check("a failed swap keeps the last good part on screen, and says so in a corner", kept.phase === "ready" && kept.src.endsWith("bracket.stl") && (await d.eval<boolean>(`M.corner()`)) && note.includes("Can't load missing-clip.stl"), JSON.stringify({ phase: kept.phase, src: kept.src, note }))
  check("…named by what's on screen, with the failure", /^bracket\.stl\. .*Can't load missing-clip\.stl/.test(await d.eval<string>(`M.label()`)), await d.eval(`M.label()`))
  check("…and tells the agent", (await d.eval<any[]>(`M.modelErrors()`)).some((e) => /missing-clip\.stl/.test(e.message)), JSON.stringify(await d.eval(`M.modelErrors()`)))
  await d.eval(`jot.setData({ src: "${MEDIA}/mug.glb" })`)
  await d.waitFor(`M.info().format === "glb" && !M.info().error`, 8000)
  await d.frames(2)
  check("…until the next good file clears it", (await d.eval(`M.note()`)) === "" && (await d.eval<any[]>(`M.modelErrors()`)).length === 0, JSON.stringify({ note: await d.eval(`M.note()`), errs: await d.eval(`M.modelErrors()`) }))
  const unreadable: [string, string, RegExp, RegExp][] = [
    ["bytes that aren't a 3D file", `/blobs/garbage`, /Not a 3D file/, /isn't an STL, GLB or glTF/],
    ["a cut-off STL", `/blobs/cut-stl?type=model%2Fstl`, /Not a readable STL/, /isn't a readable STL/],
  ]
  for (const [what, src, short, full] of unreadable) {
    await d.render(`model src:"${src}"`)
    await d.waitFor(`M.phase() === "failed"`, 8000)
    const n = await d.eval<string>(`M.note()`)
    const e = await d.eval<any[]>(`M.modelErrors()`)
    check(`${what}: the box says why (${short.source}) and so does the error channel`, short.test(n) && e.length === 1 && full.test(e[0].message), JSON.stringify({ n, e }))
  }
  await d.render(`model name:"Bracket"`)
  await sleep(200)
  check("a model with no src at all tells the agent to give it a file", (await d.eval<any[]>(`M.modelErrors()`)).some((e) => /no src/.test(e.message)), JSON.stringify(await d.eval(`M.modelErrors()`)))

  // ------------------------------------------------------------------ error: from data
  await d.render(`model src:"${MEDIA}/bracket.stl" error:@err`, { data: { err: "The fillet is larger than the wall (6 mm > 4 mm)" } as any })
  await ready()
  await d.frames(2)
  check("error: from data shows over the part, in a corner, with the stop mark", (await d.eval(`M.note()`)) === "The fillet is larger than the wall (6 mm > 4 mm)" && (await d.eval<boolean>(`M.corner()`)) && (await d.eval<boolean>(`!M.el().querySelector(".jot-model-stop").hidden`)), await d.eval(`M.note()`))
  check("…in its accessible name too, and it isn't the renderer's error to report", (await d.eval<string>(`M.label()`)).includes("The fillet is larger") && (await d.eval<any[]>(`M.modelErrors()`)).length === 0, await d.eval(`M.label()`))
  await d.eval(`jot.setData({ err: "" })`)
  await d.frames(3)
  check("an empty error: clears it", (await d.eval(`M.note()`)) === "" && !(await d.eval<boolean>(`M.el().hasAttribute("data-error")`)), await d.eval(`M.note()`))

  // ------------------------------------------------------------------ while it loads: a quiet spinner, no placeholder
  await d.render(`model src:@src`, { data: { src: `/hang/bracket.stl` } as any })
  await d.waitFor(`M.phase() === "loading"`, 5000)
  await sleep(150)
  check("loading: a spinner in the middle, busy, nothing else drawn", (await d.eval(`M.spin()`)) === "middle" && (await d.eval(`M.view().getAttribute("aria-busy")`)) === "true" && (await d.eval(`M.note()`)) === "" && (await d.eval<string>(`M.label()`)).endsWith("Loading."), JSON.stringify({ spin: await d.eval(`M.spin()`), label: await d.eval(`M.label()`) }))
  await blobs.release()
  await ready()
  check("…gone once the part is in", (await d.eval(`M.spin()`)) === "" && (await d.eval(`M.view().getAttribute("aria-busy")`)) === "false", await d.eval(`M.spin()`))
  await d.eval(`jot.setData({ src: "/hang/mug.glb" })`)
  await sleep(250)
  check("the next file on its way: the part stays, a small spinner in the corner", (await d.eval(`M.spin()`)) === "corner" && (await info()).format === "stl", await d.eval(`M.spin()`))
  await blobs.release()
  await d.waitFor(`M.info().format === "glb"`, 8000)
  check("…and the new part replaces it", (await d.eval(`M.spin()`)) === "" && (await info()).format === "glb", JSON.stringify({ spin: await d.eval(`M.spin()`), format: (await info()).format }))

  // ------------------------------------------------------------------ size: 4:3, h:, aspect:
  const box = () => d.eval<{ w: number; h: number }>(`(() => { const r = M.el().getBoundingClientRect(); return { w: r.width, h: r.height } })()`)
  await d.render(`model src:"${MEDIA}/bracket.stl" w:[600px]`)
  const b43 = await box()
  await d.render(`model src:"${MEDIA}/bracket.stl" w:[600px] h:[260px]`)
  const bh = await box()
  await d.render(`model src:"${MEDIA}/bracket.stl" w:[600px] aspect:[16/9]`)
  const b169 = await box()
  check("a 4:3 box by default; h: sets the height; aspect: the shape", near(b43.w / b43.h, 4 / 3, 0.01) && near(bh.h, 260, 0.5) && near(bh.w, 600, 0.5) && near(b169.w / b169.h, 16 / 9, 0.01), JSON.stringify({ b43, bh, b169 }))
  await d.render(`model src:"${MEDIA}/bracket.stl" w:[900px]`)
  check("w: wider than the page shrinks to it", (await box()).w <= 900, JSON.stringify(await box()))

  // ------------------------------------------------------------------ role, name, focus, keyboard
  await d.render(`model src:"${MEDIA}/bracket.stl" name:"Bracket"`)
  await ready()
  const a11y = await d.eval<any>(`(() => { const v = M.view(); return { role: v.getAttribute("role"), rd: v.getAttribute("aria-roledescription"), label: v.getAttribute("aria-label"), tab: v.tabIndex } })()`)
  check('the view is an img, "3D model", focusable, named by name: with how to use it', a11y.role === "img" && a11y.rd === "3D model" && a11y.tab === 0 && /^Bracket\. Drag or use the arrow keys to turn it, \+ and − to zoom, 0 to reset\.$/.test(a11y.label), JSON.stringify(a11y))
  await d.render(`model src:"${MEDIA}/nut-ascii.stl"`)
  await ready()
  check("…else by its file's name", (await d.eval<string>(`M.label()`)).startsWith("nut-ascii.stl."), await d.eval(`M.label()`))
  await d.render(`model "Gear housing" src:"${MEDIA}/bracket.stl"`)
  await ready()
  check("…or its title", (await d.eval<string>(`M.label()`)).startsWith("Gear housing."), await d.eval(`M.label()`))
  await d.render(`model src:"${MEDIA}/bracket.stl" name:"Bracket"`)
  await ready()
  await d.eval(`document.activeElement?.blur()`)
  await d.key("Tab")
  if (!(await d.eval<boolean>(`document.activeElement === M.view()`))) await d.focus(".jot-model-view")
  const focused = await d.eval<any>(`(() => { const v = M.view(); return { active: document.activeElement === v, visible: v.matches(":focus-visible"), ring: getComputedStyle(v).boxShadow } })()`)
  check("it takes the focus, with a visible focus ring", focused.active && focused.visible && focused.ring !== "none", JSON.stringify(focused))
  const home = await settled()
  const step = Math.PI / 12
  await d.key("ArrowLeft")
  let g = await goal()
  check("← turns it 15° round", near(g.theta - home.theta, step, 1e-6) && near(g.phi, home.phi, 1e-6), JSON.stringify({ home, g }))
  await sleep(250)
  const coasting = await info()
  check("…coasting there (damped), drawing as it goes", coasting.camera.theta - home.theta > step * 0.3 && coasting.frames > 2, JSON.stringify(coasting.camera))
  const landed = await settled()
  check("…and landing on it", near(landed.theta - home.theta, step, 1e-6), JSON.stringify({ home, landed }))
  await d.key("ArrowRight", { shift: true })
  g = await goal()
  check("Shift+→ turns 45° the other way", near(g.theta - landed.theta, -3 * step, 1e-6), JSON.stringify(g))
  await d.key("ArrowUp")
  g = await goal()
  const afterUp = g
  check("↑ tips it 15° (the camera rises)", near(g.phi - home.phi, -step, 1e-6), JSON.stringify(g))
  await d.key("ArrowDown")
  g = await goal()
  check("↓ tips it back", near(g.phi, afterUp.phi + step, 1e-6), JSON.stringify(g))
  const z0 = (await info()).camera.distance
  await d.key("+")
  const z1 = (await info()).camera.distance
  await d.key("=")
  const z2 = (await info()).camera.distance
  await d.key("-")
  const z3 = (await info()).camera.distance
  await d.key("_")
  const z4 = (await info()).camera.distance
  check("+ and = zoom in, − and _ zoom out (by 1.25)", near(z1, z0 / 1.25, 1e-6) && near(z2, z1 / 1.25, 1e-6) && near(z3, z2 * 1.25, 1e-6) && near(z4, z3 * 1.25, 1e-6), JSON.stringify({ z0, z1, z2, z3, z4 }))
  const beforeCtrl = await goal()
  await d.key("ArrowLeft", { ctrl: true })
  check("Ctrl+arrows stay the browser's", near((await goal()).theta, beforeCtrl.theta, 1e-9), JSON.stringify({ beforeCtrl, after: await goal() }))
  await d.key("0")
  const back = await settled()
  check("0 resets the view (home, framed again)", near(back.theta, home.theta, 1e-6) && near(back.phi, home.phi, 1e-6) && near(back.distance, home.distance, 1e-6) && (await info()).framed === true, JSON.stringify({ home, back }))

  // ------------------------------------------------------------------ a drag, a finger, a pinch, the wheel
  const tall = await d.eval<number>(`M.view().clientHeight`)
  await d.drag(".jot-model-view", { dx: 150, dy: 0 })
  g = await goal()
  check("a drag sideways turns it (its height's worth is once round)", near(g.theta - back.theta, (-2 * Math.PI * 150) / tall, 0.05) && near(g.phi, back.phi, 1e-6), JSON.stringify({ g, back, expect: (-2 * Math.PI * 150) / tall }))
  await settled()
  await d.drag(".jot-model-view", { dx: 0, dy: 60 })
  const gd = await goal()
  check("a drag down tips it", gd.phi < back.phi - 0.3, JSON.stringify(gd))
  await d.key("0")
  await settled()
  const c = await d.center(".jot-model-view")
  const touchDrag = async (points: (i: number) => { x: number; y: number; id: number }[]) => {
    await d.cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(0) })
    for (let i = 1; i <= 10; i++) {
      await d.cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points(i) })
      await sleep(16)
    }
    await d.cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await d.frames(2)
  }
  const t0 = await goal()
  await touchDrag((i) => [{ x: c.x + i * 10, y: c.y, id: 1 }])
  check("one finger sideways turns it", (await goal()).theta < t0.theta - 0.5, JSON.stringify({ t0, t1: await goal() }))
  const p0 = (await info()).camera.distance
  await touchDrag((i) => [
    { x: c.x - 30 - i * 3, y: c.y, id: 1 },
    { x: c.x + 30 + i * 3, y: c.y, id: 2 },
  ])
  const p1 = (await info()).camera.distance
  check("two fingers apart zoom in (by how far apart they moved)", near(p1, p0 * (60 / 120), p0 * 0.02), JSON.stringify({ p0, p1 }))
  await d.key("0")
  await settled()
  await d.eval(`window.__wheels = []; window.addEventListener("wheel", (e) => __wheels.push(e.defaultPrevented), { passive: true })`)
  const w0 = (await info()).camera.distance
  const wc = await d.center(".jot-model-view")
  await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: wc.x, y: wc.y, deltaX: 0, deltaY: -100, modifiers: 2 })
  await d.frames(2)
  const w1 = (await info()).camera.distance
  await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: wc.x, y: wc.y, deltaX: 0, deltaY: 100, modifiers: 4 })
  await d.frames(2)
  const w2 = (await info()).camera.distance
  await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: wc.x, y: wc.y, deltaX: 0, deltaY: 100, modifiers: 0 })
  await d.frames(2)
  const w3 = (await info()).camera.distance
  const wheels = await d.eval<boolean[]>(`__wheels`)
  check("Ctrl+wheel zooms in, ⌘+wheel out (the page doesn't zoom)", w1 < w0 * 0.7 && near(w2, w0, w0 * 1e-6) && wheels[0] === true && wheels[1] === true, JSON.stringify({ w0, w1, w2, wheels }))
  check("a plain wheel doesn't zoom and isn't kept from the page", near(w3, w2, 1e-9) && wheels[2] === false, JSON.stringify({ w2, w3, wheels }))
  await d.render(`col w:[600px]\n  model src:"${MEDIA}/bracket.stl"\n  col h:[2400px]`)
  await ready()
  const top0 = await d.eval<number>(`M.el().getBoundingClientRect().top`)
  const sc = await d.center(".jot-model-view")
  await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: sc.x, y: sc.y, deltaX: 0, deltaY: 200, modifiers: 0 })
  await d.frames(4)
  const top1 = await d.eval<number>(`M.el().getBoundingClientRect().top`)
  check("…it scrolls the page past the model", top1 < top0 - 100, JSON.stringify({ top0, top1 }))

  // ------------------------------------------------------------------ frames only when something changes, none offscreen
  await d.render(`model src:"${MEDIA}/bracket.stl"`)
  await ready()
  await sleep(300)
  const rest0 = (await info()).frames
  await sleep(700)
  const rest1 = (await info()).frames
  check("at rest it draws nothing (no frame loop)", rest1 === rest0, JSON.stringify({ rest0, rest1 }))
  await d.render(`col w:[600px]\n  col h:[2400px]\n  model src:"${MEDIA}/bracket.stl" autorotate`)
  await d.waitFor(`M.info()?.phase === "ready"`, 8000)
  await sleep(500)
  const off = await info()
  check("a spinning model below the fold isn't drawn", off.visible === false && off.frames === 0 && off.spinning === true, JSON.stringify({ visible: off.visible, frames: off.frames, spinning: off.spinning }))
  await d.eval(`M.el().scrollIntoView({ block: "center" })`)
  await sleep(300)
  const on0 = await info()
  await sleep(600)
  const on = await info()
  check("…scrolled into view, it draws and spins", on.visible === true && on.frames - on0.frames >= 4 && on.camera.theta < on0.camera.theta, JSON.stringify({ visible: on.visible, frames: [on0.frames, on.frames] }))
  await d.eval(`window.scrollTo(0, 0); document.scrollingElement.scrollTop = 0`)
  await sleep(300)
  const gone0 = (await info()).frames
  await sleep(500)
  const gone1 = (await info()).frames
  check("…and out of view again, it stops drawing", (await info()).visible === false && gone1 === gone0, JSON.stringify({ gone0, gone1 }))

  // ------------------------------------------------------------------ autorotate: idle, input, reduced motion
  await d.render(`model src:"${MEDIA}/bracket.stl" autorotate`)
  await ready()
  const s0 = (await info()).camera.theta
  await sleep(800)
  const s1 = await info()
  check("autorotate spins it slowly while idle (15°/s)", s1.spinning && near(s0 - s1.camera.theta, ((2 * Math.PI) / 24) * 0.8, 0.12), JSON.stringify({ s0, s1: s1.camera.theta }))
  await d.focus(".jot-model-view")
  await d.key("ArrowLeft")
  check("a key stops it", (await info()).spinning === false, JSON.stringify((await info()).spinning))
  await settled()
  const still0 = (await info()).camera.theta
  await sleep(500)
  check("…for good (it stays where it was left)", (await info()).camera.theta === still0, JSON.stringify({ still0, now: (await info()).camera.theta }))
  await d.render(`model src:"${MEDIA}/mug.glb" autorotate`)
  await ready()
  await sleep(200)
  await d.drag(".jot-model-view", { dx: 40, dy: 0 })
  check("a drag stops it too", (await info()).spinning === false, JSON.stringify((await info()).spinning))
  await d.render(`model src:"${MEDIA}/bracket.stl" autorotate`)
  await ready()
  await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value: "reduce" }] })
  await d.frames(3)
  check("reduced motion stops a spinning model", (await info()).spinning === false, JSON.stringify((await info()).spinning))
  await d.render(`model src:"${MEDIA}/mug.glb" autorotate`)
  await ready()
  const r0 = (await info()).camera.theta
  await sleep(600)
  check("…and one that comes under reduced motion never spins", (await info()).spinning === false && (await info()).camera.theta === r0, JSON.stringify({ r0, r1: (await info()).camera.theta }))
  await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value: "no-preference" }] })
  await d.frames(3)

  // ------------------------------------------------------------------ the theme: the paper and the studio follow it
  await d.render(`model src:"${MEDIA}/bracket.stl"`)
  await ready()
  const light = { info: await info(), bg: await d.eval<string>(`getComputedStyle(M.view()).backgroundImage`) }
  await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] })
  await d.waitFor(`M.info().dark === true`, 4000)
  await d.frames(3)
  const dark = { info: await info(), bg: await d.eval<string>(`getComputedStyle(M.view()).backgroundImage`) }
  check("dark: the studio redraws for it, the paper turns charcoal", light.info.dark === false && dark.info.dark === true && dark.info.frames > light.info.frames && dark.bg !== light.bg, JSON.stringify({ light: [light.info.dark, light.info.frames], dark: [dark.info.dark, dark.info.frames] }))
  await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] })
  await d.waitFor(`M.info().dark === false`, 4000)

  // ------------------------------------------------------------------ live: re-asks its action as its args change
  await d.eval(`(() => {
    window.T = { calls: [], inflight: 0, max: 0, delay: 250, answer: (a) => ({ src: "${MEDIA}/mug.glb?w=" + a.sliders[0].value, name: "Mug.glb", error: "" }) }
    jot.setTool((ev) => {
      if (ev.action !== "part_build") return undefined
      T.calls.push({ t: performance.now(), args: JSON.parse(JSON.stringify(ev.args ?? null)) })
      T.inflight++
      T.max = Math.max(T.max, T.inflight)
      return new Promise((res, rej) => setTimeout(() => { T.inflight--; try { res(T.answer(ev.args)) } catch (e) { rej(e) } }, T.delay))
    })
  })()`)
  const part = {
    script: "/Users/me/parts/bracket.py",
    params: "/Users/me/parts/bracket.params.json",
    title: "Bracket",
    name: "Bracket.stl",
    src: `${MEDIA}/bracket.stl`,
    error: "",
    sliders: [{ key: "width_mm", label: "Width", value: 40, min: 20, max: 80 }],
  }
  await d.render(
    `col w:[600px]\n  model src:@part.src name:@part.name error:@part.error live !part_build args:part.script,part.params,part.sliders\n  col @part.sliders\n    slider ^value min:^min max:^max "{^label}"`,
    { data: { part } as any },
  )
  await ready()
  await sleep(300)
  check("live: nothing is called on the first render", (await d.eval<number>(`T.calls.length`)) === 0, JSON.stringify(await d.eval(`T.calls`)))
  const setValue = (v: number) => d.eval(`(() => { T.changed = performance.now(); jot.setData(${v}, "part.sliders.0.value") })()`)
  await setValue(41)
  await d.waitFor(`T.calls.length === 1`, 3000)
  const first = await d.eval<any>(`({ wait: T.calls[0].t - T.changed, args: T.calls[0].args })`)
  check("a slider value changed in the data calls !part_build about 80 ms later", first.wait >= 70 && first.wait < 250, JSON.stringify(first.wait))
  check("…with its args (script, params, the sliders with the new value)", first.args?.script === part.script && first.args?.params === part.params && first.args?.sliders?.[0]?.value === 41, JSON.stringify(first.args))
  await d.waitFor(`jot.state().part?.src?.endsWith("w=41")`, 3000)
  await d.waitFor(`M.info()?.format === "glb"`, 8000)
  const st = await d.eval<any>(`jot.state().part`)
  check("the result's src and name are written back to the data, and the model shows the new file", st.src === `${MEDIA}/mug.glb?w=41` && st.name === "Mug.glb" && (await info()).format === "glb", JSON.stringify({ src: st.src, name: st.name }))
  await d.eval(`T.calls = []; T.max = 0; T.delay = 700`)
  await d.eval(`(() => { for (const v of [42, 43, 44]) jot.setData(v, "part.sliders.0.value") })()`)
  await d.waitFor(`T.calls.length === 1`, 3000)
  await setValue(45)
  await sleep(40)
  await setValue(46)
  await d.waitFor(`T.calls.length >= 2 && T.inflight === 0`, 5000)
  await sleep(400)
  const burst = await d.eval<any>(`({ values: T.calls.map((c) => c.args.sliders[0].value), max: T.max, src: jot.state().part.src, stale: performance.getEntriesByType("resource").some((e) => e.name.includes("w=44")) })`)
  check("quick changes go as one call with the newest values; changes during a call wait for it, then only the newest go", JSON.stringify(burst.values) === "[44,46]" && burst.max === 1, JSON.stringify(burst))
  check("…and a stale result isn't written (the newest one is)", burst.src === `${MEDIA}/mug.glb?w=46` && burst.stale === false, JSON.stringify(burst))
  await d.eval(`T.delay = 60; T.answer = () => ({ error: "The fillet is larger than the wall" })`)
  await setValue(47)
  await d.waitFor(`jot.state().part.error === "The fillet is larger than the wall"`, 3000)
  await d.frames(2)
  check("an error in the result is written back and shown over the last good part", (await d.eval<any>(`jot.state().part.src`)) === `${MEDIA}/mug.glb?w=46` && (await d.eval<string>(`M.note()`)) === "The fillet is larger than the wall", JSON.stringify({ src: await d.eval(`jot.state().part.src`), note: await d.eval(`M.note()`) }))
  await d.eval(`T.answer = (a) => ({ src: "${MEDIA}/bracket.stl?w=" + a.sliders[0].value, name: "Bracket.stl", error: "" })`)
  await setValue(48)
  await d.waitFor(`jot.state().part.error === "" && jot.state().part.src.endsWith("w=48")`, 3000)
  await d.frames(2)
  check("…and cleared by the next good build", (await d.eval<string>(`M.note()`)) === "", await d.eval(`M.note()`))
  await d.eval(`T.answer = () => { throw new Error("bracket.py raised ValueError: hole wider than the wall") }`)
  await setValue(49)
  await d.waitFor(`/hole wider/.test(jot.state().part.error)`, 3000)
  check("a call that fails writes its error (the src stays)", /hole wider/.test(await d.eval<string>(`jot.state().part.error`)) && (await d.eval<string>(`jot.state().part.src`)).endsWith("w=48"), JSON.stringify(await d.eval(`jot.state().part`)))
  await d.eval(`T.answer = (a) => ({ content: [{ type: "text", text: "built" }], structuredContent: { src: "${MEDIA}/bracket.stl?w=" + a.sliders[0].value, name: "Bracket.stl", error: "" } })`)
  await setValue(50)
  await d.waitFor(`jot.state().part.src.endsWith("w=50")`, 3000)
  check("an MCP result's structuredContent is read the same way", (await d.eval<string>(`jot.state().part.error`)) === "", JSON.stringify(await d.eval(`jot.state().part`)))
  const n0 = await d.eval<number>(`T.calls.length`)
  await d.eval(`jot.setData("Bracket v2", "part.title")`)
  await sleep(300)
  check("data outside its args changing doesn't call it", (await d.eval<number>(`T.calls.length`)) === n0, JSON.stringify(await d.eval(`T.calls.length`)))
  await d.click("ui-slider-thumb")
  const n1 = await d.eval<number>(`T.calls.length`)
  await d.eval(`T.changed = performance.now()`)
  await d.key("ArrowRight")
  await d.waitFor(`T.calls.length > ${n1}`, 3000)
  const ui = await d.eval<any>(`({ wait: T.calls.at(-1).t - T.changed, value: T.calls.at(-1).args.sliders[0].value, data: jot.state().part.sliders[0].value })`)
  check("moving the slider itself calls it with the new value", ui.value === 51 && ui.data === 51 && ui.wait >= 70 && ui.wait < 400, JSON.stringify(ui))
  await d.eval(`jot.setTool(null)`)

  // ------------------------------------------------------------------ disposal: one context, whatever the renders
  const gl0 = await d.eval<{ made: number; lost: number }>(`({ ...window.__gl })`)
  for (let i = 0; i < 10; i++) {
    await d.render(`row gap:2 w:[600px]\n  model src:"${MEDIA}/bracket.stl" color:${i % 2 ? "2f6fde" : "c9a227"}\n  model src:"${MEDIA}/mug.glb"`)
    await allReady()
  }
  const gl1 = await d.eval<{ made: number; lost: number }>(`({ ...window.__gl })`)
  check("10 fresh renders of two models: WebGL contexts don't pile up (one, shared)", gl1.made - gl0.made <= 1 && gl1.made - gl1.lost <= 1, JSON.stringify({ gl0, gl1 }))
  const mem0 = await d.eval<any>(`M.el().jotModel.stats()`)
  for (let i = 0; i < 10; i++) {
    await d.eval(`jot.render(${JSON.stringify(`row gap:2 w:[600px]\n  model src:"${MEDIA}/bracket.stl" color:${i % 2 ? "2f6fde" : "c9a227"} material:${i % 3 ? "matte" : "silk"}\n  model src:"${MEDIA}/${i % 2 ? "mug.glb" : "nut-ascii.stl"}"`)}, { keep: true })`)
    await d.frames(2)
    await allReady()
  }
  await sleep(300)
  const gl2 = await d.eval<{ made: number; lost: number }>(`({ ...window.__gl })`)
  const mem1 = await d.eval<any>(`M.el().jotModel.stats()`)
  check("10 re-renders in place: still one context, two canvases, geometries and textures don't grow", gl2.made === gl1.made && gl2.made - gl2.lost <= 1 && (await d.eval<number>(`document.querySelectorAll("canvas").length`)) === 2 && mem1.memory.geometries <= mem0.memory.geometries + 2 && mem1.memory.textures <= mem0.memory.textures + 1, JSON.stringify({ gl2, mem0, mem1 }))
  await d.render(`grid cols:4 gap:2 w:[800px]\n${Array.from({ length: 8 }, (_, i) => `  model src:"${MEDIA}/${["bracket.stl", "mug.glb", "nut-ascii.stl", "mug.gltf"][i % 4]}" material:${["matte", "silk", "metal", "resin"][i % 4]}`).join("\n")}`)
  await allReady()
  const covs = await d.eval<number[]>(`Array.from({ length: M.count() }, (_, i) => M.coverage(i).solid)`)
  const gl3 = await d.eval<{ made: number; lost: number }>(`({ ...window.__gl })`)
  check("eight models on a page: all drawn, from one context", covs.length === 8 && covs.every((s) => s > 0.02) && gl3.made - gl3.lost <= 1, JSON.stringify({ covs, gl3 }))
  await d.eval(`window.__stats = M.el().jotModel.stats`)
  await d.render(`text "No models now"`)
  await d.waitFor(`window.__gl.made === window.__gl.lost`, 4000)
  const gl4 = await d.eval<{ made: number; lost: number }>(`({ ...window.__gl })`)
  check("once the last model goes, its context is let go (disposed, lost)", gl4.made === gl4.lost, JSON.stringify({ gl4, stats: await d.eval(`__stats()`) }))
  await d.render(`model src:"${MEDIA}/bracket.stl"`)
  check("…and a new model makes one again and draws", (await ready()) && (await d.eval<number>(`window.__gl.made - window.__gl.lost`)) === 1, JSON.stringify(await d.eval(`window.__gl`)))

  // ------------------------------------------------------------------ the gallery: every block, every prefix
  const { file, blocks } = galleryBlocks()
  const names = blocks.map((b) => /^\/\/ --- ([\w-]+)/.exec(b)![1])
  check(`gallery: model blocks in ${file.split("/").pop()}`, ["model", "model-glb", "model-finish", "model-live", "model-error"].every((n) => names.includes(n)), names.join())
  for (const [i, b] of blocks.entries()) {
    await d.render(b)
    const drawn = await allReady(20000)
    await sleep(200)
    const errsNow = await d.errors()
    const broken = await d.eval<number>(`document.querySelectorAll(".jot-broken").length`)
    check(`gallery ${names[i]}: renders clean, every model drawn`, drawn && errsNow.length === 0 && broken === 0, JSON.stringify({ drawn, errsNow, broken }))
    const lines = b.split("\n")
    let thrown = 0
    let brokenAt = ""
    for (let k = 1; k <= lines.length; k++) {
      const head = lines.slice(0, k - 1).join("\n")
      const line = lines[k - 1]
      for (const cut of [line, line.slice(0, Math.ceil(line.length / 2))]) {
        const prefix = head ? `${head}\n${cut}` : cut
        const r = await d.eval(`(() => { try { jot.render(${JSON.stringify(prefix)}, { keep: true, final: false }); return document.querySelectorAll(".jot-broken").length } catch (e) { return "throw: " + e.message } })()`)
        if (r !== 0) {
          thrown++
          brokenAt ||= `line ${k}: ${String(r)}`
        }
      }
    }
    check(`gallery ${names[i]}: every prefix renders`, thrown === 0, brokenAt)
  }
  await sleep(800)

  const logs = d.logs().filter((l) => /^(exception|console\.error)/.test(l) && !/Failed to load resource|net::|404/i.test(l))
  check("no uncaught page errors", logs.length === 0, JSON.stringify(logs.slice(0, 3)))
} finally {
  await d.close()
}

// screenshots of each gallery block, light and dark, wide and narrow (JOT_SHOTS=<dir>)
if (SHOTS) {
  const { blocks } = galleryBlocks()
  for (const [dark, width] of [[false, 720], [true, 720], [false, 360], [true, 360]] as const) {
    const s = await open({ dark, width })
    try {
      for (const b of blocks) {
        const name = /^\/\/ --- ([\w-]+)/.exec(b)![1]
        await s.render(b)
        await s.waitFor(`M.allReady()`, 20000)
        await s.frames(4)
        await s.shot(`${SHOTS}/${name}-${dark ? "dark" : "light"}-${width}.png`, ".jot-root > *:not([hidden])")
      }
    } finally {
      await s.close()
    }
  }
}
done()
