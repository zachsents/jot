// The canvas escape's draw API, in both sandboxes (QuickJS in wasm, the default, and the `?sandbox=worker`
// fallback), read back from the pixels on the page: old positional calls draw as they did; gradients
// (linear, radial, conic, hard stops, theme colors, turning with rotate); fill and stroke in one call; shape
// (polygons, open and closed polylines, pieces, SVG paths with arcs and curves); transforms; text options
// (stretched to a width, aligned, on a baseline, bold, rotated); caps, joins and alpha; the still layer
// (drawn once, under every frame, again on resize and theme change), the frame throttle, `ratio:` sizing,
// a transparent box; bad gradients, paths and options are the block's error at their line.
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

const F = "```"
const W = 600
type Err = { block: string; line?: number; message: string }
type RGBA = [number, number, number, number]

/** A canvas block around a script (the script's line 1 is the fence's line 1). */
const canvas = (script: string, size = "h:[400px]") => `canvas ${size}\n  ${F}js\n${script.trim().split("\n").map((l) => `  ${l.trim()}`).join("\n")}\n  ${F}`

async function open(sandbox: "wasm" | "worker", dark = false) {
  const d = await Driver.open({ path: `/harness.html?sandbox=${sandbox}`, width: 760, height: 900, dark })
  await d.eval(`document.head.insertAdjacentHTML("beforeend", "<style>#stage{width:${W}px;margin:0}#stage>.jot-root{padding:0;gap:0}</style>")`)
  return d
}

/** Render a canvas, let it draw, and read its pixels: colors at points, and the ink's box in regions (CSS px). */
async function look(d: Driver, src: string, points: [number, number][] = [], regions: [number, number, number, number][] = [], wait = 350) {
  await d.render(src)
  const errs = (await d.settledErrors(8000, 500)) as Err[]
  await Bun.sleep(wait)
  return { errs, ...(await read(d, points, regions)) }
}

async function read(d: Driver, points: [number, number][], regions: [number, number, number, number][] = []) {
  const box = await d.eval(`(() => { const r = document.querySelector(".jot-canvas canvas").getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })()`)
  const shot = await d.cdp.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } })
  const out = await d.eval(`(async () => {
    const img = new Image(); img.src = "data:image/png;base64,${shot.data}"; await img.decode()
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height
    const g = c.getContext("2d"); g.drawImage(img, 0, 0)
    const k = img.width / ${box.width}
    const px = ${JSON.stringify(points)}.map(([x, y]) => [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data])
    const ink = ${JSON.stringify(regions)}.map(([x0, y0, x1, y1]) => {
      const X0 = Math.round(x0 * k), Y0 = Math.round(y0 * k), w = Math.round((x1 - x0) * k), h = Math.round((y1 - y0) * k)
      const d = g.getImageData(X0, Y0, w, h).data
      let a = 1e9, b = 1e9, e = -1, f = -1, n = 0
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        if (765 - d[i] - d[i + 1] - d[i + 2] > 150) { n++; a = Math.min(a, x); b = Math.min(b, y); e = Math.max(e, x); f = Math.max(f, y) }
      }
      return n ? { x0: x0 + a / k, y0: y0 + b / k, x1: x0 + (e + 1) / k, y1: y0 + (f + 1) / k, n } : null
    })
    return { px, ink }
  })()`)
  return out as { px: RGBA[]; ink: ({ x0: number; y0: number; x1: number; y1: number; n: number } | null)[] }
}

const near = (p: RGBA | undefined, c: [number, number, number], tol = 14) => !!p && Math.abs(p[0] - c[0]) <= tol && Math.abs(p[1] - c[1]) <= tol && Math.abs(p[2] - c[2]) <= tol
const WHITE: [number, number, number] = [255, 255, 255]
const show = (v: unknown) => JSON.stringify(v)

/** A worker of the given sandbox on its own canvas, run for `ms`; returns its stats and errors (and can be resized and re-themed meanwhile). */
const runWorker = (d: Driver, sandbox: "wasm" | "worker", source: string, ms: number, poke = "") =>
  d.eval(`(async () => {
    const w = new Worker("/src/render/web/escapes/workers/${sandbox === "wasm" ? "wasm" : "canvas"}.worker.ts?worker_file&type=module", { type: "module" })
    const errors = []
    w.addEventListener("message", (e) => e.data.t === "error" && errors.push(e.data))
    const c = document.createElement("canvas"); c.style.cssText = "position:fixed;left:0;top:0;width:300px;height:200px"; document.body.append(c)
    const off = c.transferControlToOffscreen()
    const sleep = (t) => new Promise((r) => setTimeout(r, t))
    const stats = () => new Promise((r) => { const f = (e) => { if (e.data.t === "stats") { w.removeEventListener("message", f); r(e.data) } }; w.addEventListener("message", f); w.postMessage({ t: "stats" }) })
    w.postMessage({ t: "init", canvas: off, w: 300, h: 200, dpr: 1, colors: { surface: "#fff", fg: "#111" }, state: {}, source: ${JSON.stringify(source)} }, [off])
    await sleep(${ms})
    const s = await stats()
    ${poke}
    w.terminate(); c.remove()
    return { s, errors, ...(typeof extra === "undefined" ? {} : { extra }) }
  })()`)

for (const sandbox of ["wasm", "worker"] as const) {
  const tag = (s: string) => `${sandbox}: ${s}`
  const d = await open(sandbox)
  try {
    // ------------------------------------------------------------------ old positional calls, unchanged
    let r = await look(
      d,
      canvas(`
        frame(() => {
          clear("#ffffff")
          rect(10, 10, 80, 50, "#3050f0", 8)
          circle(200, 40, 25, "#20a040")
          circle(270, 40, 25, "#e08000", 4)
          line(10, 90, 150, 90, "#d03030", 6)
          path([[10, 150], [60, 120], [110, 190]], "#1090c0", 5)
          text("Middle", 400, 40, "#111111", 18)
          text("Left", 400, 80, "#111111", 14, "left")
          rect(500, 10, 40, 40, hsl(200))
          rect(300, 300, 1, 1)
        })
      `),
      [[50, 35], [11, 11], [200, 40], [270, 40], [295, 40], [8, 90], [54, 136], [60, 120], [520, 30]],
      [[330, 20, 470, 60], [380, 65, 520, 95]],
    )
    let [rc, corner, disc, ringIn, ringOn, cap, curve, ctrl, hslPx] = r.px
    check(tag("positional: a rounded rect, a disc, a ring (stroke width)"), near(rc, [0x30, 0x50, 0xf0]) && near(corner, WHITE) && near(disc, [0x20, 0xa0, 0x40]) && near(ringIn, WHITE) && near(ringOn, [0xe0, 0x80, 0x00], 40) && !r.errs.length, show({ rc, corner, disc, ringIn, ringOn, e: r.errs }))
    check(tag("positional: line keeps its round cap, path stays smoothed (off its middle point)"), near(cap, [0xd0, 0x30, 0x30], 60) && near(curve, [0x10, 0x90, 0xc0], 60) && near(ctrl, WHITE), show({ cap, curve, ctrl }))
    let [mid, left] = r.ink
    check(tag("positional: text centered on x, or starting at x with align left"), !!mid && Math.abs((mid.x0 + mid.x1) / 2 - 400) < 3 && !!left && Math.abs(left.x0 - 400) < 3 && Math.abs((left.y0 + left.y1) / 2 - 80) < 4, show({ mid, left }))
    check(tag("positional: hsl() colors"), !!hslPx && hslPx[2] > hslPx[0] + 60, show(hslPx))

    // ------------------------------------------------------------------ gradients, fill + stroke, shape
    r = await look(
      d,
      canvas(`
        frame(() => {
          clear("#ffffff")
          rect(0, 0, 200, 40, linear(0, 0, 200, 0, ["#ff0000", "#0000ff"]))
          rect(0, 50, 100, 20, linear(0, 0, 100, 0, [[0, "#000000"], [0.5, "#000000"], [0.5, "#ffffff"], [1, "#ffffff"]]))
          circle(300, 60, 50, radial(300, 60, 50, [[0, "#ffffff"], [1, "#000000"]]))
          circle(440, 60, 30, { fill: "#00ff00", stroke: linear(400, 0, 480, 0, ["#0000ff", "#0000ff"]), width: 6 })
          rect(500, 30, 60, 60, { fill: "#ffff00", stroke: "#ff00ff", width: 4, radius: 12 })
          save(); translate(60, 140); rotate(Math.PI / 2); rect(-40, -10, 80, 20, linear(-40, 0, 40, 0, ["#ff0000", "#0000ff"])); restore()
          rect(120, 110, 60, 30, linear(120, 0, 180, 0, ["accent", "accent"]))
          shape([[200, 120], [260, 120], [230, 180]], "#ff0000")
          shape([[300, 120], [360, 120], [360, 180]], { stroke: "#0000ff", width: 4 })
          shape([[400, 120], [460, 120], [460, 180]], { stroke: "#0000ff", width: 4, close: true })
          shape("M480 180 V120 H500 A30 30 0 0 1 500 180 Z", { fill: "#00aa00" })
          shape("M10 300 Q40 220 70 300 Z", "#0000aa")
          shape([[[100, 250], [160, 250]], [[100, 270], [160, 270]]], { stroke: "#000000", width: 4 })
          shape([[200, 240], [260, 240], [260, 300], [200, 300]], { fill: "#ff8800", stroke: "#000000", width: 6, join: "round" })
          circle(560, 340, 30, conic(560, 340, 0, ["#ff0000", "#0000ff"]))
        })
      `),
      [[3, 20], [197, 20], [100, 20], [45, 60], [55, 60], [300, 60], [345, 60], [440, 60], [470, 60], [530, 60], [500, 60], [501, 31], [60, 104], [60, 176], [150, 125], [230, 140], [330, 150], [340, 140], [430, 150], [525, 150], [535, 150], [40, 280], [130, 250], [130, 270], [130, 260], [230, 270], [200, 270], [585, 343], [585, 337], [535, 340]],
    )
    const P = r.px
    check(tag("linear gradient: red to blue across"), near(P[0], [255, 0, 0], 20) && near(P[1], [0, 0, 255], 20) && near(P[2], [128, 0, 128], 24) && !r.errs.length, show({ a: P[0], b: P[1], mid: P[2], e: r.errs }))
    check(tag("linear gradient: a hard stop (two stops at one offset)"), near(P[3], [0, 0, 0]) && near(P[4], WHITE), show([P[3], P[4]]))
    check(tag("radial gradient: white at the center to black at the rim"), near(P[5], WHITE, 20) && P[6][0] < 60, show([P[5], P[6]]))
    check(tag("circle: fill and stroke in one call (a gradient stroke)"), near(P[7], [0, 255, 0]) && near(P[8], [0, 0, 255], 30), show([P[7], P[8]]))
    check(tag("rect: fill, stroke and radius in one call"), near(P[9], [255, 255, 0]) && near(P[10], [255, 0, 255], 30) && near(P[11], WHITE), show([P[9], P[10], P[11]]))
    check(tag("a gradient turns with rotate (runs top to bottom)"), near(P[12], [255, 0, 0], 40) && near(P[13], [0, 0, 255], 40), show([P[12], P[13]]))
    check(tag("gradient stops take theme colors"), !!P[14] && !(P[14][0] === P[14][1] && P[14][1] === P[14][2]), show(P[14]))
    check(tag("shape: a filled polygon"), near(P[15], [255, 0, 0]), show(P[15]))
    check(tag("shape: stroked only, it stays open; close: true closes it"), near(P[16], WHITE) && near(P[17], WHITE) && near(P[18], [0, 0, 255], 40), show([P[16], P[17], P[18]]))
    check(tag("shape: an SVG path with an arc"), near(P[19], [0, 0xaa, 0]) && near(P[20], WHITE), show([P[19], P[20]]))
    check(tag("shape: an SVG path with a quadratic curve"), near(P[21], [0, 0, 0xaa]), show(P[21]))
    check(tag("shape: a list of point lists draws each piece"), near(P[22], [0, 0, 0], 30) && near(P[23], [0, 0, 0], 30) && near(P[24], WHITE), show([P[22], P[23], P[24]]))
    check(tag("shape: fill and stroke together"), near(P[25], [255, 0x88, 0]) && near(P[26], [0, 0, 0], 30), show([P[25], P[26]]))
    check(tag("conic gradient: around its center, clockwise from its angle"), near(P[27], [255, 0, 0], 30) && near(P[28], [0, 0, 255], 30) && near(P[29], [128, 0, 128], 24), show([P[27], P[28], P[29]]))

    // ------------------------------------------------------------------ transforms, text, caps, joins, alpha
    r = await look(
      d,
      canvas(`
        frame(() => {
          clear("#ffffff")
          save(); translate(100, 100); rect(0, 0, 20, 20, "#ff0000"); restore()
          rect(0, 0, 10, 10, "#0000ff")
          save(); translate(200, 50); rotate(Math.PI / 2); rect(0, -2, 40, 4, "#00ff00"); restore()
          save(); translate(300, 50); scale(3); rect(0, 0, 10, 10, "#ff00ff"); restore()
          save(); translate(400, 50); scale(4, 1); rect(0, 0, 10, 10, "#00aaaa"); restore()
          alpha(0.5); rect(500, 50, 40, 40, "#000000"); alpha(1)
          rect(560, 50, 30, 30, { fill: "#000000", alpha: 0.5 })
          text("Stretched", 20, 180, { size: 20, width: 170, align: "left", color: "#000000" })
          text("A much longer line", 300, 180, { size: 20, width: 60, align: "left", color: "#000000" })
          text("End", 300, 230, { size: 20, align: "right", color: "#000000" })
          text("Top", 400, 230, { size: 20, baseline: "top", color: "#000000" })
          text("WWW", 60, 260, { size: 20, color: "#000000" })
          text("WWW", 200, 260, { size: 20, weight: 800, color: "#000000" })
          text("ROTATED", 560, 250, { size: 16, rotate: Math.PI / 2, color: "#000000" })
          save(); translate(500, 250); rotate(Math.PI / 2); text("TURNS", 0, 0, { size: 16, color: "#000000" }); restore()
          line(20, 320, 120, 320, { color: "#000000", width: 10, cap: "butt" })
          line(20, 350, 120, 350, { color: "#000000", width: 10, cap: "square" })
          line(20, 380, 120, 380, { color: "#000000", width: 10, alpha: 0.5 })
          shape([[200, 390], [240, 330], [280, 390]], { stroke: "#000000", width: 12, join: "miter" })
          shape([[300, 390], [340, 330], [380, 390]], { stroke: "#000000", width: 12, join: "bevel" })
          save(); translate(1000, 1000)
        })
      `),
      [[110, 110], [5, 5], [200, 75], [220, 50], [325, 75], [436, 55], [520, 70], [575, 65], [17, 320], [23, 320], [17, 350], [70, 380], [240, 322], [340, 322]],
      [[10, 160, 280, 200], [290, 160, 420, 200], [200, 210, 320, 250], [360, 215, 460, 260], [20, 245, 110, 275], [150, 245, 260, 275], [540, 190, 590, 310], [470, 210, 530, 300]],
      450,
    )
    const T = r.px
    check(tag("translate, and restore puts it back"), near(T[0], [255, 0, 0]) && near(T[1], [0, 0, 255]) && !r.errs.length, show([T[0], T[1], r.errs]))
    check(tag("rotate (radians) turns what follows"), near(T[2], [0, 255, 0], 30) && near(T[3], WHITE), show([T[2], T[3]]))
    check(tag("scale, uniform and not"), near(T[4], [255, 0, 255]) && near(T[5], [0, 0xaa, 0xaa]), show([T[4], T[5]]))
    check(tag("alpha(a) and a shape's alpha blend"), near(T[6], [128, 128, 128], 16) && near(T[7], [128, 128, 128], 16), show([T[6], T[7]]))
    check(tag("a save left open at the end of a frame doesn't carry into the next"), near(T[0], [255, 0, 0]) && near(T[1], [0, 0, 255]), show([T[0], T[1]]))
    const [wide, squeezed, right, top, normal, bold, rotated, turned] = r.ink
    check(tag("text width: stretched to 170px"), !!wide && wide.x0 >= 19 && wide.x0 < 26 && wide.x1 - wide.x0 > 158 && wide.x1 - wide.x0 <= 171, show(wide))
    check(tag("text width: squeezed to 60px"), !!squeezed && Math.abs(squeezed.x1 - squeezed.x0 - 60) < 5, show(squeezed))
    check(tag("text align right ends at x"), !!right && Math.abs(right.x1 - 300) < 3, show(right))
    check(tag("text baseline top starts at y"), !!top && top.y0 >= 230 && top.y0 < 240, show(top))
    check(tag("text weight: bold inks more"), !!normal && !!bold && bold.n > normal.n * 1.2, show({ normal: normal?.n, bold: bold?.n }))
    check(tag("text rotate: reads down"), !!rotated && rotated.y1 - rotated.y0 > 2 * (rotated.x1 - rotated.x0), show(rotated))
    check(tag("text drawn after rotate() turns with it"), !!turned && turned.y1 - turned.y0 > 2 * (turned.x1 - turned.x0), show(turned))
    check(tag("line cap butt stops at the end; square goes past it"), near(T[8], WHITE) && near(T[9], [0, 0, 0], 30) && near(T[10], [0, 0, 0], 30), show([T[8], T[9], T[10]]))
    check(tag("line alpha"), near(T[11], [128, 128, 128], 16), show(T[11]))
    check(tag("join: a miter reaches past the corner, a bevel doesn't"), near(T[12], [0, 0, 0], 40) && near(T[13], WHITE), show([T[12], T[13]]))

    // ------------------------------------------------------------------ the still layer under every frame
    const still = canvas(`
      let n = 0
      still(() => { rect(0, 0, 100, 100, "#ff0000"); rect(0, 120, 60, 40, "fg") })
      frame(() => { n++; rect(n % 2 ? 150 : 250, 0, 50, 50, "#0000ff") }, { fps: 8 })
    `)
    let r2 = await look(d, canvas(`
      still(() => rect(0, 0, 100, 100, "#ff0000"))
      frame(() => { clear("#00ff00"); rect(300, 0, 20, 20, "#0000ff") })
    `), [[50, 50], [400, 300], [310, 10]])
    check(tag("still: clear() in a frame keeps the still layer, on top of its color"), near(r2.px[0], [255, 0, 0]) && near(r2.px[1], [0, 255, 0]) && near(r2.px[2], [0, 0, 255]) && !r2.errs.length, show(r2))
    await d.render(still)
    let errs = (await d.settledErrors(8000, 500)) as Err[]
    let trails = 0
    let layer = 0
    for (let i = 0; i < 6; i++) {
      await Bun.sleep(130)
      const q = await read(d, [[50, 50], [175, 25], [275, 25]])
      if (near(q.px[1], [0, 0, 255]) && near(q.px[2], [0, 0, 255])) trails++
      if (near(q.px[0], [255, 0, 0])) layer++
    }
    check(tag("still: the layer is under every frame, and a frame starts from it (no trails)"), layer === 6 && trails === 0 && !errs.length, show({ layer, trails, errs }))

    // a theme change redraws the still layer in the new colors
    const fgBefore = (await read(d, [[30, 140]])).px[0]
    await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] })
    await Bun.sleep(600)
    const fgAfter = (await read(d, [[30, 140]])).px[0]
    await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] })
    check(tag("still: a theme change redraws the layer in its colors"), fgBefore[0] < 90 && fgAfter[0] > 160, show({ fgBefore, fgAfter }))

    // drawn once: counted by the sandbox itself, on its own canvas
    const once = await runWorker(
      d,
      sandbox,
      `still(() => { for (let i = 0; i < 200; i++) rect(i, 0, 1, 10, "#f00") })\nframe(() => circle(10, 10, 5, "#00f"), { fps: 4 })`,
      2200,
      `w.postMessage({ t: "resize", w: 320, h: 200, dpr: 1 }); await sleep(300); const afterResize = await stats()
       w.postMessage({ t: "colors", colors: { surface: "#000", fg: "#eee" } }); await sleep(300); const afterTheme = await stats()
       var extra = { afterResize, afterTheme }`,
    )
    check(tag("still: drawn once (200 calls), a frame sends only what moves (1 call)"), once.s.layers === 1 && once.s.still === 200 && once.s.cmds === 1 && !once.errors.length, show(once))
    check(tag("frame { fps: 4 }: about 4 frames a second"), once.s.frames >= 8 && once.s.frames <= 11, show(once.s))
    check(tag("still: drawn again on resize and on a theme change"), once.extra?.afterResize.layers === 2 && once.extra?.afterTheme.layers === 3, show(once.extra))
    const slow = await runWorker(d, sandbox, `frame(() => rect(0, 0, 5, 5, "#000"), { fps: 1 })`, 2300)
    check(tag("frame { fps: 1 }: once a second, on the second"), slow.s.frames >= 2 && slow.s.frames <= 4, show(slow.s))

    // ------------------------------------------------------------------ sizing and the box
    const size = async (src: string) => {
      await d.render(src)
      await d.settledErrors(8000, 300)
      return d.eval<{ w: number; h: number; x: number; bg: string; shadow: string }>(`(() => { const e = document.querySelector(".jot-canvas"), b = e.getBoundingClientRect(), cs = getComputedStyle(e); return { w: b.width, h: b.height, x: b.x - document.querySelector("#stage").getBoundingClientRect().x, bg: cs.backgroundColor, shadow: cs.boxShadow } })()`)
    }
    const body = `still(() => circle(w / 2, h / 2, Math.min(w, h) / 2, "#0000ff"))`
    let b = await size(canvas(body, "ratio:1"))
    check(tag("ratio:1 is square, as wide as its column"), Math.abs(b.w - W) < 1 && Math.abs(b.h - W) < 1, show(b))
    check(tag("a canvas has no plate: transparent where it doesn't paint"), b.bg === "rgba(0, 0, 0, 0)" && b.shadow === "none", show(b))
    b = await size(canvas(body, "ratio:16/9"))
    check(tag("ratio:16/9"), Math.abs(b.h - (W * 9) / 16) < 1, show(b))
    b = await size(canvas(body, "aspect:2"))
    check(tag("aspect:2 works the same"), Math.abs(b.h - W / 2) < 1, show(b))
    b = await size(canvas(body, "ratio:1 h:[200px]"))
    check(tag("ratio with h: is at most that tall, centered"), Math.abs(b.h - 200) < 1 && Math.abs(b.w - 200) < 1 && Math.abs(b.x - (W - 200) / 2) < 1, show(b))
    await d.eval(`document.querySelector("#stage").style.width = "150px"`)
    await Bun.sleep(100)
    const nb = await d.eval<{ w: number; h: number }>(`(() => { const b = document.querySelector(".jot-canvas").getBoundingClientRect(); return { w: b.width, h: b.height } })()`)
    await d.eval(`document.querySelector("#stage").style.width = ""`)
    check(tag("ratio with h: in a narrower column keeps the ratio"), Math.abs(nb.w - 150) < 1 && Math.abs(nb.h - 150) < 1, show(nb))
    b = await size(canvas(body, "h:[150px]"))
    check(tag("h: alone as before"), Math.abs(b.h - 150) < 1 && Math.abs(b.w - W) < 1, show(b))
    await d.render(canvas(body, "ratio:1"))
    await d.settledErrors(8000, 300)
    await d.eval(`document.querySelector("#stage").style.width = "300px"`)
    await Bun.sleep(500)
    const small = await read(d, [[150, 150], [5, 5]])
    const sb = await d.eval<{ w: number; h: number }>(`(() => { const b = document.querySelector(".jot-canvas").getBoundingClientRect(); return { w: b.width, h: b.height } })()`)
    await d.eval(`document.querySelector("#stage").style.width = ""`)
    check(tag("ratio: the height follows a narrower column, and the still layer redraws at the new size"), Math.abs(sb.w - 300) < 1 && Math.abs(sb.h - 300) < 1 && near(small.px[0], [0, 0, 255]) && !near(small.px[1], [0, 0, 255]), show({ sb, px: small.px }))

    // ------------------------------------------------------------------ drawn once, no frame: nothing wipes it
    const stays = await look(d, canvas(`rect(0, 0, 600, 400, "#c0392b")`), [[300, 200]])
    check(tag("what a script draws as it starts stays"), !stays.errs.length && near(stays.px[0], [192, 57, 43]), show(stays))

    // ------------------------------------------------------------------ bad input: the block's error, at its line
    const bad: [string, string, number, RegExp][] = [
      ["a stop's offset outside 0..1", `frame(() => {\nclear()\nrect(0, 0, 10, 10, linear(0, 0, 10, 0, [[0, "#fff"], [1.5, "#000"]]))\n})`, 3, /linear: stop 1's offset must be a number from 0 to 1/],
      ["stops that aren't a list", `const g = linear(0, 0, 10, 0, "red")`, 1, /linear: stops must be a list/],
      ["a stop color that isn't a color", `const a = 1\nconst g = radial(5, 5, 5, [[0, "#fff"], [1, "not-a-color"]])`, 2, /radial: stop 1's color "not-a-color" isn't a color/],
      ["a path that stops short", `frame(() => {\nshape("M0 0 L10", { fill: "#000" })\n})`, 2, /shape: L takes 2 numbers/],
      ["a path that doesn't start with M", `still(() => shape("L 10 10 Z"))`, 1, /shape: a path starts with M/],
      ["an option the call doesn't take", `frame(() => {\n\ncircle(5, 5, 5, { colour: "red" })\n})`, 3, /circle: unknown option "colour" \(it takes fill, stroke, width, alpha\)/],
      ["shape of something else", `frame(() => shape(42))`, 1, /shape: give it \[x, y\] points/],
      ["more draw calls than a frame may make", `frame(() => {\nfor (;;) rect(0, 0, 1, 1, "#000")\n})`, 2, /over 100000 draw calls at once/],
    ]
    for (const [what, script, line, re] of bad) {
      await d.render(canvas(script, "h:[60px]"))
      await d.waitFor(`jot.errors().length > 0`, 8000)
      const e = ((await d.errors()) as Err[]).filter((x) => x.block === "canvas")
      check(tag(`bad input is an error at its line: ${what}`), e.length === 1 && e[0].line === line && re.test(e[0].message), show(e))
    }
    if (sandbox === "wasm") {
      // the prelude counts draw calls in QuickJS; a script that forges its commands (here through JSON.stringify) meets the host's count
      await d.render(canvas(`const real = JSON.stringify\nJSON.stringify = (v) => Array.isArray(v) && Array.isArray(v[0]) ? "[" + Array(200001).fill('[1,0,0,1,1,"#f00"]').join(",") + "]" : real(v)\nframe(() => rect(0, 0, 1, 1, "#00f"), { fps: 1 })`, "h:[60px]"))
      await d.waitFor(`jot.errors().length > 0`, 8000)
      const e = ((await d.errors()) as Err[]).filter((x) => x.block === "canvas")
      check(tag("forged commands past the count are still the block's error"), e.length >= 1 && /over 100000 draw calls at once/.test(e[0].message), show(e))
    }
    check(tag("the page still answers"), (await d.eval<number>("1 + 1")) === 2)
  } finally {
    await d.close()
  }
}
done()
