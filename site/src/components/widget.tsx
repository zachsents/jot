// A live Jot widget: the source compiled in the browser and drawn by the renderer, the same as the gallery.
// The renderer needs the DOM, so it loads in the browser only; the server leaves the host empty.
import { useEffect, useRef, type ReactNode } from "react"
import type { AgentEvent, EscapeError, FeedFrame, WebRenderer } from "../../../src/render/web"
import { timedCompile } from "../lib/compile-time"
import { loaded } from "../lib/embeds"
import { Icon } from "./ui"

// ------------------------------------------------------------------ the demo picture source
// The site has no camera, so a `feed tool:` here gets its frames from this demo tool, drawn on a canvas as Switch's
// picture route would send them: a printer's bed with its nozzle laying a vase (a frame a second), a resin printer's
// vat (one each 8 s), and for a `browser_view` a small page that `browser_input` presses, scrolls and typing change.
// `have` naming the frame already sent gets null (unchanged). It needs nothing outside this part of the file, so
// tests/web/feed.check.ts runs it on its own to draw the gallery's blocks as the site does.

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
type DemoPage = { text: string; focused: boolean; query: string; scroll: number; click?: { x: number; y: number; at: number } }

const demoPages = new Map<string, DemoPage>()
const demoPage = (args: Record<string, unknown>) => {
  const key = String(args.session ?? "demo")
  let p = demoPages.get(key)
  if (!p) demoPages.set(key, (p = { text: "", focused: false, query: "", scroll: 0 }))
  return p
}

function demoCanvas(w: number, h: number): { g: Ctx2D; jpeg: () => Promise<Blob> } {
  if (typeof OffscreenCanvas !== "undefined") {
    const c = new OffscreenCanvas(w, h)
    return { g: c.getContext("2d")!, jpeg: () => c.convertToBlob({ type: "image/jpeg", quality: 0.82 }) }
  }
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  return { g: c.getContext("2d")!, jpeg: () => new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("no frame"))), "image/jpeg", 0.82)) }
}

const pad2 = (n: number) => String(n).padStart(2, "0")
/** A camera's time stamp in its top right corner. */
function demoStamp(g: Ctx2D, w: number, t: number) {
  const d = new Date(t)
  const s = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}  ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
  g.font = "600 17px ui-monospace, SFMono-Regular, Menlo, monospace"
  g.textAlign = "right"
  g.textBaseline = "top"
  g.fillStyle = "rgba(0,0,0,.55)"
  g.fillText(s, w - 21, 19)
  g.fillStyle = "rgba(255,255,255,.88)"
  g.fillText(s, w - 22, 18)
  g.textAlign = "left"
  g.textBaseline = "alphabetic"
}

/** The same speckle every frame (a textured plate), from a fixed seed. */
function demoSpeckle(g: Ctx2D, n: number, at: (u: number, v: number) => [number, number], color: string) {
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  g.fillStyle = color
  for (let i = 0; i < n; i++) {
    const [x, y] = at(rand(), rand())
    g.fillRect(x, y, 1.6, 1.6)
  }
}

/** A printer's chamber from its door camera: the bed sinks a layer at a time under a vase as the nozzle traces its rim. */
function drawPrinter(g: Ctx2D, w: number, h: number, t: number) {
  const s = t / 1000
  const wall = g.createLinearGradient(0, 0, 0, h)
  wall.addColorStop(0, "#30333a")
  wall.addColorStop(1, "#101114")
  g.fillStyle = wall
  g.fillRect(0, 0, w, h)
  g.fillStyle = "rgba(0,0,0,.32)"
  for (const side of [0, 1]) {
    const x0 = side ? w : 0
    const x1 = side ? w * 0.87 : w * 0.13
    g.beginPath()
    g.moveTo(x0, 0)
    g.lineTo(x1, h * 0.1)
    g.lineTo(x1, h * 0.58)
    g.lineTo(x0, h)
    g.fill()
  }
  const light = g.createRadialGradient(w * 0.5, -h * 0.2, 10, w * 0.5, -h * 0.2, w * 0.8)
  light.addColorStop(0, "rgba(255,224,178,.30)")
  light.addColorStop(1, "rgba(255,224,178,0)")
  g.fillStyle = light
  g.fillRect(0, 0, w, h)

  // the bed sinks as the vase grows: one layer each 1.5 s, starting over after 110
  const grown = ((s / 1.5) % 110) * 0.95
  const by = h * 0.48 + grown
  const bed = (u: number, v: number): [number, number] => {
    const y = by + v * h * 0.5
    const half = w * (0.3 + v * 0.18)
    return [w / 2 + (u - 0.5) * 2 * half, y]
  }
  const plate = g.createLinearGradient(0, by, 0, by + h * 0.5)
  plate.addColorStop(0, "#77623b")
  plate.addColorStop(1, "#a88c55")
  g.fillStyle = plate
  g.beginPath()
  g.moveTo(...bed(0, 0))
  g.lineTo(...bed(1, 0))
  g.lineTo(...bed(1, 1))
  g.lineTo(...bed(0, 1))
  g.fill()
  demoSpeckle(g, 900, bed, "rgba(40,30,12,.35)")
  g.strokeStyle = "rgba(255,240,200,.25)"
  g.lineWidth = 1
  g.beginPath()
  g.moveTo(...bed(0, 0))
  g.lineTo(...bed(1, 0))
  g.stroke()

  // the vase: a jade cylinder, its rim at the nozzle's height
  const cx = w * 0.5
  const top = h * 0.6
  const base = top + grown
  const rx = w * 0.085
  const ry = rx * 0.34
  const shadow = g.createRadialGradient(cx + 8, base + 6, 4, cx + 8, base + 6, rx * 1.5)
  shadow.addColorStop(0, "rgba(0,0,0,.45)")
  shadow.addColorStop(1, "rgba(0,0,0,0)")
  g.fillStyle = shadow
  g.beginPath()
  g.ellipse(cx + 8, base + 6, rx * 1.5, ry * 1.6, 0, 0, Math.PI * 2)
  g.fill()
  const body = g.createLinearGradient(cx - rx, 0, cx + rx, 0)
  body.addColorStop(0, "#0a4a3e")
  body.addColorStop(0.42, "#27b08d")
  body.addColorStop(0.58, "#3ccaa4")
  body.addColorStop(1, "#08413a")
  g.fillStyle = body
  g.beginPath()
  g.moveTo(cx + rx, top)
  g.lineTo(cx + rx, base)
  g.ellipse(cx, base, rx, ry, 0, 0, Math.PI)
  g.lineTo(cx - rx, top)
  g.ellipse(cx, top, rx, ry, 0, Math.PI, Math.PI * 2)
  g.fill()
  g.strokeStyle = "rgba(0,0,0,.13)"
  for (let y = top + 3; y < base; y += 3) {
    g.beginPath()
    g.ellipse(cx, y, rx, ry, 0, 0.05, Math.PI - 0.05)
    g.stroke()
  }
  g.fillStyle = "#34c29d"
  g.beginPath()
  g.ellipse(cx, top, rx, ry, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = "#0b3f35"
  g.beginPath()
  g.ellipse(cx, top + 1, rx - 5, ry - 2.5, 0, 0, Math.PI * 2)
  g.fill()

  // the nozzle traces the rim; the line it just laid shines
  const th = s * 2.4
  const nx = cx + rx * Math.cos(th)
  const ny = top + ry * Math.sin(th)
  g.strokeStyle = "rgba(150,255,220,.9)"
  g.lineWidth = 2.5
  g.beginPath()
  g.ellipse(cx, top, rx - 1, ry - 0.5, 0, th - 1.1, th)
  g.stroke()

  // the gantry and the toolhead over it
  const headTop = ny - h * 0.25
  const rail = g.createLinearGradient(0, headTop + 24, 0, headTop + 40)
  rail.addColorStop(0, "#9aa0a8")
  rail.addColorStop(0.5, "#5d636b")
  rail.addColorStop(1, "#2c3035")
  g.fillStyle = rail
  g.fillRect(w * 0.07, headTop + 24, w * 0.86, 15)
  const hw = w * 0.12
  const hh = h * 0.205
  g.fillStyle = "#1b1d21"
  g.beginPath()
  g.roundRect(nx - hw / 2, headTop, hw, hh, 12)
  g.fill()
  const face = g.createLinearGradient(0, headTop, 0, headTop + hh)
  face.addColorStop(0, "#3a3e45")
  face.addColorStop(1, "#24272c")
  g.fillStyle = face
  g.beginPath()
  g.roundRect(nx - hw / 2 + 5, headTop + 5, hw - 10, hh - 10, 9)
  g.fill()
  // its fan behind a round guard
  const fy = headTop + hh * 0.46
  const fr = hw * 0.28
  g.fillStyle = "#15171a"
  g.beginPath()
  g.arc(nx, fy, fr, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = "rgba(255,255,255,.16)"
  g.lineWidth = 1.5
  for (const k of [1, 0.68, 0.36]) {
    g.beginPath()
    g.arc(nx, fy, fr * k, 0, Math.PI * 2)
    g.stroke()
  }
  g.beginPath()
  g.moveTo(nx - fr, fy)
  g.lineTo(nx + fr, fy)
  g.moveTo(nx, fy - fr)
  g.lineTo(nx, fy + fr)
  g.stroke()
  g.fillStyle = "rgba(255,255,255,.55)"
  g.fillRect(nx - hw / 2 + 12, headTop + hh - 17, 14, 3)
  const glow = g.createRadialGradient(nx, ny, 1, nx, ny, 22)
  glow.addColorStop(0, "rgba(255,150,70,.6)")
  glow.addColorStop(1, "rgba(255,150,70,0)")
  g.fillStyle = glow
  g.beginPath()
  g.arc(nx, ny, 22, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = "#c9a24a"
  g.beginPath()
  g.moveTo(nx - 8, headTop + hh)
  g.lineTo(nx + 8, headTop + hh)
  g.lineTo(nx + 2.5, ny - 1)
  g.lineTo(nx - 2.5, ny - 1)
  g.fill()
  demoStamp(g, w, t)
}

/** A resin printer's vat from the camera under its lid: the plate parked over the resin, amber through the lid. */
function drawResin(g: Ctx2D, w: number, h: number, t: number) {
  const s = t / 1000
  const bg = g.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, "#3b2711")
  bg.addColorStop(1, "#120b04")
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  const cx = w * 0.5
  // the Z column at the back, and its lead screw
  g.fillStyle = "#1c150c"
  g.fillRect(cx - 34, 0, 68, h * 0.72)
  g.strokeStyle = "rgba(255,210,150,.25)"
  g.lineWidth = 2
  for (let y = 0; y < h * 0.72; y += 9) {
    g.beginPath()
    g.moveTo(cx - 6, y)
    g.lineTo(cx + 6, y + 5)
    g.stroke()
  }
  // the vat: a metal frame, the resin in it catching the amber of the lid
  const vy = h * 0.66
  const frame = g.createLinearGradient(0, vy, 0, h * 0.94)
  frame.addColorStop(0, "#5a5650")
  frame.addColorStop(1, "#2a2824")
  g.fillStyle = frame
  g.beginPath()
  g.moveTo(cx - w * 0.3, vy)
  g.lineTo(cx + w * 0.3, vy)
  g.lineTo(cx + w * 0.37, h * 0.94)
  g.lineTo(cx - w * 0.37, h * 0.94)
  g.fill()
  const resin = g.createLinearGradient(0, vy, 0, h * 0.92)
  resin.addColorStop(0, "#4a3418")
  resin.addColorStop(0.35, "#2b1f10")
  resin.addColorStop(1, "#120d07")
  g.fillStyle = resin
  g.beginPath()
  g.moveTo(cx - w * 0.28, vy + 8)
  g.lineTo(cx + w * 0.28, vy + 8)
  g.lineTo(cx + w * 0.345, h * 0.92)
  g.lineTo(cx - w * 0.345, h * 0.92)
  g.fill()
  g.strokeStyle = "rgba(255,230,190,.35)"
  g.lineWidth = 1.5
  g.beginPath()
  g.moveTo(cx - w * 0.3, vy)
  g.lineTo(cx + w * 0.3, vy)
  g.stroke()
  // the plate, slowly going up and down while idle, and its reflection in the resin
  const py = h * 0.2 + Math.sin(s / 24) * h * 0.06
  const mirror = g.createLinearGradient(0, vy + 10, 0, vy + 70)
  mirror.addColorStop(0, "rgba(230,215,190,.16)")
  mirror.addColorStop(1, "rgba(230,215,190,0)")
  g.fillStyle = mirror
  g.beginPath()
  g.moveTo(cx - w * 0.19, vy + 10)
  g.lineTo(cx + w * 0.19, vy + 10)
  g.lineTo(cx + w * 0.22, vy + 70)
  g.lineTo(cx - w * 0.22, vy + 70)
  g.fill()
  g.fillStyle = "#2a2620"
  g.fillRect(cx - 40, py - 46, 80, 50)
  const metal = g.createLinearGradient(0, py, 0, py + 52)
  metal.addColorStop(0, "#e2e2df")
  metal.addColorStop(1, "#8f8e89")
  g.fillStyle = metal
  g.beginPath()
  g.moveTo(cx - w * 0.17, py)
  g.lineTo(cx + w * 0.17, py)
  g.lineTo(cx + w * 0.21, py + 46)
  g.lineTo(cx - w * 0.21, py + 46)
  g.fill()
  g.fillStyle = "#5d5c58"
  g.fillRect(cx - w * 0.21, py + 46, w * 0.42, 10)
  const vignette = g.createRadialGradient(cx, h * 0.5, h * 0.3, cx, h * 0.5, w * 0.7)
  vignette.addColorStop(0, "rgba(0,0,0,0)")
  vignette.addColorStop(1, "rgba(0,0,0,.6)")
  g.fillStyle = vignette
  g.fillRect(0, 0, w, h)
  demoStamp(g, w, t)
}

const DEMO_BOX = { x: 96, y: 268, w: 780, h: 64 }
const DEMO_GO = { x: 896, y: 268, w: 168, h: 64 }
const DEMO_CHIPS = ["heron", "kingfisher", "osprey"]
const demoChip = (i: number) => ({ x: 214 + i * 150, y: 360, w: 136, h: 40 })
const inside = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h

/** A small search page, as a headless browser would screenshot it: presses, scrolls and typing change it. */
function drawPage(g: Ctx2D, w: number, h: number, p: DemoPage, t: number) {
  const sans = "system-ui, -apple-system, 'Segoe UI', sans-serif"
  g.fillStyle = "#ffffff"
  g.fillRect(0, 0, w, h)
  const y0 = -p.scroll
  g.fillStyle = "#14161a"
  g.font = `700 46px ${sans}`
  g.fillText("Search the field guide", 96, y0 + 186)
  g.fillStyle = "#5b616b"
  g.font = `400 21px ${sans}`
  g.fillText("1,248 birds of the Pacific coast, with their calls and range maps.", 96, y0 + 228)
  const box = DEMO_BOX
  g.fillStyle = "#fff"
  g.strokeStyle = p.focused ? "#3a63f0" : "#d4d7dd"
  g.lineWidth = p.focused ? 3 : 2
  g.beginPath()
  g.roundRect(box.x, y0 + box.y, box.w, box.h, 12)
  g.fill()
  g.stroke()
  g.font = `400 24px ${sans}`
  g.fillStyle = p.text ? "#14161a" : "#9aa0a8"
  g.fillText(p.text || "Try “heron”", box.x + 22, y0 + box.y + 41)
  if (p.focused && Math.floor(t / 500) % 2 === 0) {
    const x = box.x + 22 + (p.text ? g.measureText(p.text).width + 2 : 0)
    g.fillStyle = "#3a63f0"
    g.fillRect(x, y0 + box.y + 17, 2, 30)
  }
  const go = DEMO_GO
  g.fillStyle = "#3a63f0"
  g.beginPath()
  g.roundRect(go.x, y0 + go.y, go.w, go.h, 12)
  g.fill()
  g.fillStyle = "#fff"
  g.font = `600 22px ${sans}`
  g.textAlign = "center"
  g.fillText("Search", go.x + go.w / 2, y0 + go.y + 40)
  g.textAlign = "left"
  if (!p.query) {
    g.fillStyle = "#5b616b"
    g.font = `400 18px ${sans}`
    g.fillText("Popular:", 96, y0 + 386)
    DEMO_CHIPS.forEach((c, i) => {
      const r = demoChip(i)
      g.fillStyle = "#eef1fe"
      g.beginPath()
      g.roundRect(r.x, y0 + r.y, r.w, r.h, 20)
      g.fill()
      g.fillStyle = "#2747c4"
      g.textAlign = "center"
      g.fillText(c, r.x + r.w / 2, y0 + r.y + 26)
      g.textAlign = "left"
    })
  } else {
    g.fillStyle = "#5b616b"
    g.font = `400 18px ${sans}`
    g.fillText(`3 results for “${p.query}”`, 96, y0 + 384)
    const name = p.query.replace(/^\w/, (c) => c.toUpperCase())
    ;["field marks", "calls", "range and season"].forEach((what, i) => {
      const y = y0 + 408 + i * 128
      g.fillStyle = "#f6f7f9"
      g.strokeStyle = "#e6e8eb"
      g.lineWidth = 1.5
      g.beginPath()
      g.roundRect(96, y, 968, 110, 12)
      g.fill()
      g.stroke()
      g.fillStyle = "#14161a"
      g.font = `600 23px ${sans}`
      g.fillText(`${name}: ${what}`, 124, y + 42)
      g.fillStyle = "#d9dce1"
      g.fillRect(124, y + 62, 760 - i * 90, 12)
      g.fillRect(124, y + 84, 520 + i * 60, 12)
    })
  }
  g.fillStyle = "#9aa0a8"
  g.font = `400 16px ${sans}`
  g.fillText("Field Notes · a demo page drawn by the gallery", 96, y0 + 860)
  // the bar stays at the top
  g.fillStyle = "#fff"
  g.fillRect(0, 0, w, 76)
  g.fillStyle = "#eceef1"
  g.fillRect(0, 75, w, 1.5)
  g.fillStyle = "#3a63f0"
  g.beginPath()
  g.roundRect(96, 24, 28, 28, 8)
  g.fill()
  g.fillStyle = "#14161a"
  g.font = `650 23px ${sans}`
  g.fillText("Field Notes", 136, 46)
  g.fillStyle = "#5b616b"
  g.font = `500 19px ${sans}`
  g.textAlign = "right"
  g.fillText("Birds      Maps      Sign in", w - 96, 46)
  g.textAlign = "left"
  // where it was pressed, for a moment
  if (p.click && t - p.click.at < 1400) {
    const k = (t - p.click.at) / 1400
    g.strokeStyle = `rgba(58,99,240,${0.9 * (1 - k)})`
    g.fillStyle = `rgba(58,99,240,${0.16 * (1 - k)})`
    g.lineWidth = 3
    g.beginPath()
    g.arc(p.click.x, p.click.y, 12 + 26 * k, 0, Math.PI * 2)
    g.fill()
    g.stroke()
  }
}

/** The demo tool's picture: a frame now, or null when `have` names the one already sent. */
export async function demoPicture(req: { tool: string; args: Record<string, unknown>; have?: string }): Promise<FeedFrame | null> {
  const page = /browser|view|page|tab/i.test(req.tool)
  const resin = !page && /saturn|resin|mars|sonic|photon/i.test(String(req.args.printer ?? req.args.kind ?? ""))
  const period = page ? 250 : resin ? 8000 : 1000
  const at = Math.floor(Date.now() / period) * period
  if (req.have === String(at)) return null
  const [w, h] = page ? [1280, 720] : [960, 540]
  const { g, jpeg } = demoCanvas(w, h)
  if (page) drawPage(g, w, h, demoPage(req.args), Date.now())
  else if (resin) drawResin(g, w, h, at)
  else drawPrinter(g, w, h, at)
  return { blob: await jpeg(), at, ...(page ? { width: w, height: h } : {}) }
}

/** A `browser_input` (or any input a demo page's feed sends): the page changes as a real one would. */
export function demoInput(ev: AgentEvent) {
  const a = ev.args
  if (!a || !["click", "scroll", "type", "key"].includes(String(a.kind))) return
  const p = demoPage(a)
  const submit = () => {
    if (!p.text.trim()) return
    p.query = p.text.trim()
    p.focused = false
  }
  if (a.kind === "click") {
    const x = Number(a.x)
    const y = Number(a.y) + p.scroll
    p.click = { x, y: y - p.scroll, at: Date.now() }
    const chip = p.query ? -1 : DEMO_CHIPS.findIndex((_, i) => inside(demoChip(i), x, y))
    if (chip >= 0) {
      p.text = DEMO_CHIPS[chip]
      submit()
    } else if (inside(DEMO_GO, x, y)) submit()
    else p.focused = inside(DEMO_BOX, x, y)
    if (p.focused && p.query) p.query = ""
  } else if (a.kind === "type" && p.focused) p.text = (p.text + String(a.text ?? "")).slice(0, 36)
  else if (a.kind === "key") {
    const k = String(a.key ?? a.keys ?? "")
    if (k === "Backspace" && p.focused) p.text = p.text.slice(0, -1)
    else if (k === "Enter") submit()
    else if (k === "Escape") p.focused = false
  } else if (a.kind === "scroll") p.scroll = Math.max(0, Math.min(p.query ? 220 : 160, p.scroll + Number(a.dy || 0)))
}
// ------------------------------------------------------------------ (end of the demo picture source)

export type WidgetHooks = {
  onEvent?: (ev: AgentEvent) => void
  onApprove?: (ev: AgentEvent) => Promise<boolean>
  onEscapeError?: (e: EscapeError) => void
  /** drawn (or failed to): `error` when the renderer threw */
  onDrawn?: (error?: string) => void
  /** how long the source took to compile, in ms */
  onCompiled?: (ms: number) => void
}

// Draws are spread over frames, about 24 ms of work each, so a page of a hundred widgets stays responsive.
const queue: (() => void)[] = []
let raf = 0
function schedule(draw: () => void) {
  queue.push(draw)
  if (!raf)
    raf = requestAnimationFrame(function batch() {
      const t0 = performance.now()
      while (queue.length && performance.now() - t0 < 24) queue.shift()!()
      raf = queue.length ? requestAnimationFrame(batch) : 0
    })
  return () => {
    const i = queue.indexOf(draw)
    if (i >= 0) queue.splice(i, 1)
  }
}

let libs: Promise<[typeof import("../../../src/render/web"), typeof import("../../../src/lang/compile")]> | null = null
/** The renderer and the compiler (wasm: initialized once). */
export function loadLibs() {
  libs ??= Promise.all([import("../../../src/render/web"), import("../../../src/lang/compile")]).then(async (m) => {
    await m[1].init()
    return m
  })
  return libs
}

let warm: Promise<void> | null = null
/**
 * The js-block sandbox's script, loaded once before any widget draws. The renderer's watchdog starts its
 * clock when it creates a block's worker, so a worker still downloading its script (700 KB of QuickJS on a
 * slow connection, or a cold dev server) reads as an endless loop. One worker loads it first; every later
 * one comes from the cache. Resolves on the worker's first pong, or after 30s regardless.
 */
export function sandboxReady() {
  warm ??= import("../../../src/render/web/escapes/sandbox").then(
    (s) =>
      new Promise<void>((done) => {
        const workers = s.sandbox() === "worker" ? [s.logicWorker(), s.canvasWorker()] : [s.logicWorker()]
        let left = workers.length
        const finish = () => {
          clearTimeout(cap)
          for (const w of workers) w.terminate()
          done()
        }
        const cap = setTimeout(finish, 30000)
        for (const w of workers) {
          w.addEventListener("message", (e) => e.data?.t === "pong" && --left === 0 && finish())
          w.addEventListener("error", finish)
          w.postMessage({ t: "ping" })
        }
      }),
    () => {},
  )
  return warm
}

export function Widget({ source, data, final, className = "tile-widget", ...hooks }: WidgetHooks & { source: string; data?: Record<string, unknown[]>; final?: boolean; className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const latest = useRef(hooks)
  latest.current = hooks
  useEffect(() => {
    let renderer: WebRenderer | null = null
    let unschedule = () => {}
    let gone = false
    const theme = () => renderer?.onTheme()
    addEventListener("jot-theme", theme)
    void Promise.all([loadLibs(), sandboxReady()]).then(([[{ WebRenderer }, { compile }]]) => {
      if (gone) return
      unschedule = schedule(() => {
        const el = host.current
        if (!el || gone) return
        try {
          const { compiled: c, ms } = timedCompile(compile, source, { data, final })
          latest.current.onCompiled?.(ms)
          renderer = new WebRenderer(el, {
            emit: (ev) => {
              demoInput(ev)
              return latest.current.onEvent?.(ev)
            },
            approve: (ev) => latest.current.onApprove?.(ev) ?? Promise.resolve(true),
            escapeError: (e) => latest.current.onEscapeError?.(e),
            picture: demoPicture,
            // `widget src:gallery/<block>`: the site is the host, and draws that gallery block in place (the
            // gallery's sources load only when a page embeds one)
            widget: (box, req) => {
              // never a block inside itself
              if (req.app !== "gallery" || box.closest(`[data-embed="${CSS.escape(req.name)}"]`)) return false
              box.dataset.embed = req.name
              let inner: { destroy(): void } | null = null
              let off = false
              const draw = (blocks: () => { name: string; source: string }[]) => {
                if (off) return
                const block = blocks().find((b) => b.name === req.name)
                if (!block) return void (box.textContent = `No gallery block named ${req.name}`)
                const drawn = new WebRenderer(box, {
                  emit: (ev) => {
                    demoInput(ev)
                    return latest.current.onEvent?.(ev)
                  },
                  approve: (ev) => latest.current.onApprove?.(ev) ?? Promise.resolve(true),
                  escapeError: (e) => latest.current.onEscapeError?.(e),
                  picture: demoPicture,
                })
                drawn.render(compile(block.source, { final: true }).ir)
                inner = drawn
              }
              // drawn in the same frame where the page has the blocks already, so the tile doesn't grow as it lands
              if (loaded.blocks) draw(loaded.blocks)
              else void import("../lib/gallery").then(({ allBlocks }) => draw(allBlocks))
              return () => {
                off = true
                inner?.destroy()
                delete box.dataset.embed
              }
            },
          })
          renderer.render(c.ir)
          latest.current.onDrawn?.()
        } catch (e) {
          const error = String((e as Error)?.message ?? e)
          try {
            renderer?.destroy()
          } catch {}
          renderer = null
          el.replaceChildren()
          latest.current.onDrawn?.(error)
        }
      })
    })
    return () => {
      gone = true
      unschedule()
      removeEventListener("jot-theme", theme)
      try {
        renderer?.destroy()
      } catch {}
    }
    // a widget is drawn once per source and data
  }, [source, data, final])
  return <div ref={host} className={className} />
}

/** What a widget shows in its place when the renderer threw. */
export function WidgetError({ what, error }: { what: string; error: string }): ReactNode {
  return (
    <div className="err-card" role="alert">
      <span className="err-icon">
        <Icon name="alert" size={16} />
      </span>
      <div>
        <strong>This {what} threw while rendering</strong>
        <code>{error.slice(0, 300)}</code>
      </div>
    </div>
  )
}
