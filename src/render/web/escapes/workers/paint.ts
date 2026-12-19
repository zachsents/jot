// The canvas draw API, painted on a worker's OffscreenCanvas. Both sandboxes use it: the interim worker
// sandbox calls these functions directly, the wasm sandbox replays the draw commands a script built
// inside QuickJS (`OPS` names the opcodes the guest uses; guest.ts takes its list from here).
//
// A `Board` holds the canvas and, once a script calls `still(fn)`, a second canvas of the same size for
// what doesn't move: drawn once (again on resize or a theme change), then put under every frame, so a
// frame only draws the moving parts. Paint values (gradients from `linear`/`radial`) are plain objects,
// so they cross the wasm boundary as JSON; the host turns them into CanvasGradients when it paints.

export type Ctx2D = OffscreenCanvasRenderingContext2D

export interface Surface {
  ctx: Ctx2D | null
  w: number
  h: number
  colors: Record<string, string>
  /** device pixels per CSS pixel: the transform every batch starts from */
  dpr: number
  /** the still layer, under a frame drawn on the main canvas (clear() puts it back) */
  under: OffscreenCanvas | null
  /** save() nesting in the current batch, and saves past the cap (ignored, with their restores) */
  depth: number
  extra: number
}

/** Opcode i in a draw command `[i, ...args]` is OPS[i]. The last two are the host's own (never a script's). */
export const OPS = ["clear", "rect", "circle", "line", "path", "text", "dots", "grid", "shape", "save", "restore", "translate", "rotate", "scale", "alpha", "layer", "begin"] as const
/** What a script can call: every opcode but `layer` (repaint the still layer) and `begin` (a frame starts). */
export const DRAW = OPS.slice(0, OPS.indexOf("layer")) as readonly (typeof OPS)[number][]

/** The options object each call takes in place of its color (`circle(x, y, r, { fill, stroke })`). */
export const OPTS: Record<string, readonly string[]> = {
  rect: ["fill", "stroke", "width", "radius", "join", "alpha"],
  circle: ["fill", "stroke", "width", "alpha"],
  shape: ["fill", "stroke", "width", "join", "cap", "close", "alpha"],
  line: ["color", "width", "cap", "alpha"],
  path: ["color", "width", "cap", "join", "alpha"],
  text: ["color", "size", "weight", "family", "align", "baseline", "width", "rotate", "alpha"],
}
/** Where the options object goes in each call (argument index). */
export const OPT_AT: Record<string, number> = { rect: 4, circle: 3, shape: 1, line: 4, path: 1, text: 3 }

/** Draw calls one call into a script may make (a frame, the still layer, a handler). */
export const CAP = 100_000
export const CAPPED = `over ${CAP} draw calls at once: put what doesn't move in still(fn), or draw less`
const MAX_SAVES = 256

type Paint = { linear?: number[]; radial?: (number | null)[]; conic?: number[]; stops: (string | [number, string])[] }
type Pt = [number, number]
type Opts = Record<string, any>

export const isPaint = (v: unknown): v is Paint => v !== null && typeof v === "object" && (Array.isArray((v as Paint).linear) || Array.isArray((v as Paint).radial) || Array.isArray((v as Paint).conic))
export const isOpts = (v: unknown): v is Opts => v !== null && typeof v === "object" && !Array.isArray(v) && !isPaint(v)

/** An options object with a key the call doesn't take: the message, or "". */
export function optsProblem(name: string, o: unknown): string {
  const ok = OPTS[name]
  if (!ok || !isOpts(o)) return ""
  for (const k of Object.keys(o)) if (!ok.includes(k)) return `${name}: unknown option "${k}" (it takes ${ok.join(", ")})`
  return ""
}

const show = (v: unknown) => {
  let s: string
  try {
    s = v === undefined ? "undefined" : (JSON.stringify(v) ?? String(v))
  } catch {
    s = String(v)
  }
  return s.length > 40 ? `${s.slice(0, 40)}…` : s
}

let probe: Ctx2D | null | undefined
/** A CSS color the canvas understands (theme names resolve first). */
function isColor(c: string, colors: Record<string, string>) {
  if (probe === undefined) probe = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1, 1).getContext("2d")
  if (!probe) return true
  try {
    probe.createLinearGradient(0, 0, 1, 0).addColorStop(0, colors[c] || c)
    return true
  } catch {
    return false
  }
}

const stopAt = (stops: unknown[], i: number): [unknown, unknown] => {
  const st = stops[i]
  if (typeof st === "string") return [stops.length > 1 ? i / (stops.length - 1) : 0, st]
  return Array.isArray(st) && st.length === 2 ? [st[0], st[1]] : [undefined, undefined]
}

/** What's wrong with a paint value (from `linear` or `radial`), or "" when it paints. */
export function paintProblem(v: unknown, colors: Record<string, string>): string {
  if (!isPaint(v)) return `not a paint (${show(v)}): make one with linear(...), radial(...) or conic(...)`
  const kind = v.linear ? "linear" : v.radial ? "radial" : "conic"
  const a = (v.linear ?? v.radial ?? v.conic) as unknown[]
  const names = kind === "linear" ? ["x0", "y0", "x1", "y1"] : kind === "radial" ? ["cx", "cy", "r", "fx", "fy", "fr"] : ["cx", "cy", "angle"]
  for (let i = 0; i < names.length; i++) {
    if (kind === "radial" && i > 2 && a[i] == null) continue
    if (typeof a[i] !== "number" || !Number.isFinite(a[i])) return `${kind}: ${names[i]} must be a number (got ${show(a[i])})`
  }
  if (kind === "radial" && ((a[2] as number) < 0 || ((a[5] as number) ?? 0) < 0)) return "radial: a radius can't be negative"
  const stops = v.stops as unknown
  if (!Array.isArray(stops) || !stops.length) return `${kind}: stops must be a list like [[0, "#fff"], [1, "#000"]] or ["#fff", "#000"] (got ${show(stops)})`
  if (stops.length > 64) return `${kind}: at most 64 stops (got ${stops.length})`
  for (let i = 0; i < stops.length; i++) {
    const [o, c] = stopAt(stops, i)
    if (o === undefined) return `${kind}: stop ${i} must be [offset, color] or a color (got ${show(stops[i])})`
    if (typeof o !== "number" || !(o >= 0 && o <= 1)) return `${kind}: stop ${i}'s offset must be a number from 0 to 1 (got ${show(o)})`
    if (typeof c !== "string" || !isColor(c, colors)) return `${kind}: stop ${i}'s color ${show(c)} isn't a color`
  }
  return ""
}

/** How many numbers each SVG path command takes. */
const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 }
const NUM = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y
const isWsp = (c: string) => c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f"

/** What's wrong with SVG path data (`M0 0 L10 0 A5 5 0 0 1 20 0 Z`), or "" when it's whole. */
export function pathProblem(d: string): string {
  if (typeof d !== "string") return `a path is a string (got ${show(d)})`
  if (d.length > 1_000_000) return "the path is over a million characters"
  const n = d.length
  let i = 0
  const wsp = () => {
    while (i < n && isWsp(d[i])) i++
  }
  const sep = () => {
    wsp()
    if (d[i] !== ",") return false
    i++
    wsp()
    return true
  }
  const at = () => (i < n ? `"${d.slice(i, i + 12)}"` : "the end")
  wsp()
  if (i >= n) return "the path is empty"
  if (d[i] !== "M" && d[i] !== "m") return `a path starts with M (it starts with ${at()})`
  for (;;) {
    wsp()
    if (i >= n) return ""
    const c = d[i]
    const k = ARGS[c.toLowerCase()]
    if (k === undefined) return `expected a command (M L H V C S Q T A Z) at ${at()}`
    i++
    if (k === 0) continue
    wsp()
    for (let group = 0; ; group++) {
      for (let j = 0; j < k; j++) {
        if (j > 0) sep()
        if ((c === "a" || c === "A") && (j === 3 || j === 4)) {
          if (d[i] !== "0" && d[i] !== "1") return `${c}'s ${j === 3 ? "large-arc" : "sweep"} flag must be 0 or 1, at ${at()}`
          i++
          continue
        }
        NUM.lastIndex = i
        const m = NUM.exec(d)
        if (!m) return `${c} takes ${k} number${k > 1 ? "s" : ""}${group ? " per repeat" : ""}: expected a number at ${at()}`
        i += m[0].length
      }
      // the same command again (implicit repeat) if a number follows
      const back = i
      const comma = sep()
      const ch = d[i]
      if (i < n && ((ch >= "0" && ch <= "9") || ch === "-" || ch === "+" || ch === ".")) continue
      if (comma) return `a stray comma before ${at()}`
      i = back
      break
    }
  }
}

/** The host side of the guest's checks: "paint" takes a paint value as JSON, "path" a path string. */
export function problem(kind: string, value: string, colors: Record<string, string>): string {
  if (kind === "path") return pathProblem(value)
  if (value.length > 20_000) return "that gradient is too big: at most 64 stops"
  try {
    return paintProblem(JSON.parse(value), colors)
  } catch {
    return "not a paint: make one with linear(...), radial(...) or conic(...)"
  }
}

/** A gradient from `linear(x0, y0, x1, y1, stops)`, checked now so a bad one fails where it's written. */
export function linear(colors: Record<string, string>, x0: number, y0: number, x1: number, y1: number, stops: unknown): Paint {
  const v = { linear: [x0, y0, x1, y1], stops } as Paint
  const m = paintProblem(v, colors)
  if (m) throw new TypeError(m)
  return v
}

/** A gradient from `radial(cx, cy, r, stops, fx = cx, fy = cy, fr = 0)`: the focus circle (fx, fy, fr) to the circle (cx, cy, r). */
export function radial(colors: Record<string, string>, cx: number, cy: number, r: number, stops: unknown, fx?: number, fy?: number, fr?: number): Paint {
  const v = { radial: [cx, cy, r, fx ?? cx, fy ?? cy, fr ?? 0], stops } as Paint
  const m = paintProblem(v, colors)
  if (m) throw new TypeError(m)
  return v
}

/** A gradient from `conic(cx, cy, angle, stops)`: around (cx, cy), starting at `angle` (radians, 0 is 3 o'clock) and going clockwise. */
export function conic(colors: Record<string, string>, cx: number, cy: number, angle: number, stops: unknown): Paint {
  const v = { conic: [cx, cy, angle ?? 0], stops } as Paint
  const m = paintProblem(v, colors)
  if (m) throw new TypeError(m)
  return v
}

const FONT = "ui-sans-serif, system-ui, -apple-system, sans-serif"
const FAMILIES: Record<string, string> = {
  sans: FONT,
  serif: "ui-serif, Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  rounded: "ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold', 'Nunito', system-ui, sans-serif",
}
const ALIGN: Record<string, CanvasTextAlign> = { left: "left", center: "center", middle: "center", right: "right", start: "start", end: "end" }
const BASELINE: Record<string, CanvasTextBaseline> = { middle: "middle", center: "middle", central: "middle", alphabetic: "alphabetic", baseline: "alphabetic", top: "top", bottom: "bottom", hanging: "hanging", ideographic: "ideographic" }
const CAPS: Record<string, CanvasLineCap> = { butt: "butt", round: "round", square: "square" }
const JOINS: Record<string, CanvasLineJoin> = { miter: "miter", round: "round", bevel: "bevel" }

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d)
const unit = (v: unknown) => Math.max(0, Math.min(1, num(v, 1)))
const weightOf = (v: unknown) => {
  if (typeof v === "number" && v >= 1 && v <= 1000) return String(Math.round(v))
  if (typeof v === "string" && /^(normal|bold|bolder|lighter|[1-9]\d{0,2})$/.test(v)) return v
  return "500"
}
const familyOf = (v: unknown) => (typeof v === "string" ? (FAMILIES[v] ?? (/^[\w\s,'"-]{1,200}$/.test(v) ? v : FONT)) : FONT)
const none = (v: unknown) => v === undefined || v === null || v === false || v === "none"
/** A shape's fill: its `fill`, or the ink color when it has neither a fill nor a stroke. */
const fillOf = (o: Opts) => (o.fill === undefined && none(o.stroke) ? "fg" : o.fill)

/** The draw API on a surface (the script's calls, or the commands it built, land here). */
export function painter(s: Surface) {
  const style = (c: unknown, ctx: Ctx2D): string | CanvasGradient => {
    if (typeof c === "string") return s.colors[c] ?? c
    if (isPaint(c)) {
      const a = (c.linear ?? c.radial ?? c.conic)!
      const g = c.linear
        ? ctx.createLinearGradient(a[0]!, a[1]!, a[2]!, a[3]!)
        : c.radial
          ? ctx.createRadialGradient(a[3] ?? a[0]!, a[4] ?? a[1]!, a[5] ?? 0, a[0]!, a[1]!, a[2]!)
          : ctx.createConicGradient(a[2]!, a[0]!, a[1]!)
      const stops = c.stops as unknown[]
      for (let i = 0; i < stops.length; i++) {
        const [o, col] = stopAt(stops, i)
        g.addColorStop(o as number, s.colors[col as string] || (col as string))
      }
      return g
    }
    return "#888"
  }
  /** Fill and stroke the current path (or a Path2D) as the options say; a per-shape alpha multiplies the global one. */
  const finish = (ctx: Ctx2D, o: Opts, p?: Path2D, join: CanvasLineJoin = "miter", cap: CanvasLineCap = "butt") => {
    const a = unit(o.alpha)
    if (a <= 0) return
    const ga = ctx.globalAlpha
    if (a < 1) ctx.globalAlpha = ga * a
    const fill = fillOf(o)
    if (!none(fill)) {
      ctx.fillStyle = style(fill, ctx)
      if (p) ctx.fill(p)
      else ctx.fill()
    }
    if (!none(o.stroke)) {
      ctx.strokeStyle = style(o.stroke, ctx)
      ctx.lineWidth = num(o.width, 1)
      ctx.lineJoin = JOINS[o.join] ?? join
      ctx.lineCap = CAPS[o.cap] ?? cap
      if (p) ctx.stroke(p)
      else ctx.stroke()
    }
    if (a < 1) ctx.globalAlpha = ga
  }
  // parsed paths, kept while they're short (a long one is checked and parsed each time it's drawn)
  const paths = new Map<string, Path2D>()
  const path2d = (d: string) => {
    let p = paths.get(d)
    if (!p) {
      const m = pathProblem(d)
      if (m) throw new TypeError(`shape: ${m}`)
      p = new Path2D(d)
      if (d.length > 8000) return p
      if (paths.size >= 256) paths.clear()
      paths.set(d, p)
    }
    return p
  }
  /** Points, or a list of point lists (one path of many pieces: a single stroke where they cross). */
  const trace = (ctx: Ctx2D, pts: unknown[], close: boolean) => {
    const lists = (Array.isArray(pts[0]) && Array.isArray((pts[0] as unknown[])[0]) ? pts : [pts]) as Pt[][]
    for (const l of lists) {
      if (!Array.isArray(l) || !l.length) continue
      for (let i = 0; i < l.length; i++) {
        const q = l[i]
        if (!Array.isArray(q)) continue
        if (i === 0) ctx.moveTo(q[0], q[1])
        else ctx.lineTo(q[0], q[1])
      }
      if (close) ctx.closePath()
    }
  }
  const col = (c: unknown) => style(c, s.ctx!)
  return {
    clear(c: unknown = "surface") {
      const ctx = s.ctx
      if (!ctx) return
      ctx.save()
      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0)
      if (c === "transparent" || c === "none") ctx.clearRect(0, 0, s.w, s.h)
      else {
        ctx.fillStyle = col(c)
        ctx.fillRect(0, 0, s.w, s.h)
      }
      // in a frame over a still layer, the layer stays: it goes back on top of the fill
      if (s.under) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 1
        ctx.drawImage(s.under, 0, 0)
      }
      ctx.restore()
    },
    rect(x: number, y: number, w: number, h: number, c: unknown, r: unknown = 0) {
      const ctx = s.ctx
      if (!ctx) return
      if (isOpts(c)) {
        ctx.beginPath()
        ctx.roundRect(x, y, w, h, Math.max(0, num(c.radius, 0)))
        return finish(ctx, c, undefined, "miter")
      }
      ctx.fillStyle = col(c)
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r as number)
      ctx.fill()
    },
    circle(x: number, y: number, r: number, c: unknown, stroke?: number) {
      const ctx = s.ctx
      if (!ctx) return
      ctx.beginPath()
      ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2)
      if (isOpts(c)) return finish(ctx, c)
      if (stroke) {
        ctx.strokeStyle = col(c)
        ctx.lineWidth = stroke
        ctx.stroke()
      } else {
        ctx.fillStyle = col(c)
        ctx.fill()
      }
    },
    line(x1: number, y1: number, x2: number, y2: number, c: unknown, w = 1) {
      const ctx = s.ctx
      if (!ctx) return
      let a = 1
      let cap: CanvasLineCap = "round"
      if (isOpts(c)) {
        a = unit(c.alpha)
        w = num(c.width, 1)
        cap = CAPS[c.cap] ?? "round"
        c = c.color ?? "fg"
      }
      if (a <= 0) return
      const ga = ctx.globalAlpha
      if (a < 1) ctx.globalAlpha = ga * a
      ctx.strokeStyle = col(c)
      ctx.lineWidth = w
      ctx.lineCap = cap
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
      if (a < 1) ctx.globalAlpha = ga
    },
    path(pts: [number, number][], c: unknown, w = 2) {
      const ctx = s.ctx
      if (!ctx || !Array.isArray(pts) || !pts.length) return
      let a = 1
      let cap: CanvasLineCap = "round"
      let join: CanvasLineJoin = "round"
      if (isOpts(c)) {
        a = unit(c.alpha)
        w = num(c.width, 2)
        cap = CAPS[c.cap] ?? "round"
        join = JOINS[c.join] ?? "round"
        c = c.color ?? "fg"
      }
      if (a <= 0) return
      const ga = ctx.globalAlpha
      if (a < 1) ctx.globalAlpha = ga * a
      ctx.strokeStyle = col(c)
      ctx.fillStyle = col(c)
      ctx.lineWidth = w
      ctx.lineCap = cap
      ctx.lineJoin = join
      if (pts.length === 1) {
        ctx.beginPath()
        ctx.arc(pts[0][0], pts[0][1], w / 2, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.beginPath()
        ctx.moveTo(pts[0][0], pts[0][1])
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i][0] + pts[i + 1][0]) / 2
          const my = (pts[i][1] + pts[i + 1][1]) / 2
          ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my)
        }
        const last = pts[pts.length - 1]
        ctx.lineTo(last[0], last[1])
        ctx.stroke()
      }
      if (a < 1) ctx.globalAlpha = ga
    },
    text(str: unknown, x: number, y: number, c: unknown = "fg", sizePx = 14, align: CanvasTextAlign = "center") {
      const ctx = s.ctx
      if (!ctx) return
      if (!isOpts(c)) {
        ctx.fillStyle = col(c)
        ctx.font = `500 ${sizePx}px ${FONT}`
        ctx.textAlign = align
        ctx.textBaseline = "middle"
        ctx.fillText(String(str), x, y)
        return
      }
      const a = unit(c.alpha)
      if (a <= 0) return
      const size = num(c.size, 14)
      ctx.font = `500 ${size}px ${FONT}`
      ctx.font = `${weightOf(c.weight)} ${size}px ${familyOf(c.family)}`
      ctx.textAlign = ALIGN[c.align] ?? "center"
      ctx.textBaseline = BASELINE[c.baseline] ?? "middle"
      ctx.fillStyle = col(c.color ?? "fg")
      const t = String(str)
      const rot = num(c.rotate, 0)
      const natural = typeof c.width === "number" && c.width > 0 ? ctx.measureText(t).width : 0
      const sx = natural > 0 ? c.width / natural : 1
      if (!rot && sx === 1 && a === 1) return ctx.fillText(t, x, y)
      ctx.save()
      ctx.translate(x, y)
      if (rot) ctx.rotate(rot)
      if (sx !== 1) ctx.scale(sx, 1)
      ctx.globalAlpha *= a
      ctx.fillText(t, 0, 0)
      ctx.restore()
    },
    dots(gap = 20, c: unknown = "line", r = 1) {
      const ctx = s.ctx
      if (!ctx) return
      gap = Math.max(2, Number(gap) || 20) // a gap near 0 would hang the painter, which no deadline covers
      ctx.fillStyle = col(c)
      for (let x = gap / 2; x < s.w; x += gap) for (let y = gap / 2; y < s.h; y += gap) ctx.fillRect(x - r / 2, y - r / 2, r * 1.2, r * 1.2)
    },
    grid(gap = 24, c: unknown = "line") {
      const ctx = s.ctx
      if (!ctx) return
      gap = Math.max(2, Number(gap) || 24)
      ctx.strokeStyle = col(c)
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let x = gap; x < s.w; x += gap) {
        ctx.moveTo(Math.round(x) + 0.5, 0)
        ctx.lineTo(Math.round(x) + 0.5, s.h)
      }
      for (let y = gap; y < s.h; y += gap) {
        ctx.moveTo(0, Math.round(y) + 0.5)
        ctx.lineTo(s.w, Math.round(y) + 0.5)
      }
      ctx.stroke()
    },
    /** A polygon, polyline, several of them, or SVG path data; filled, stroked or both. */
    shape(pts: unknown, o: unknown) {
      const ctx = s.ctx
      if (!ctx) return
      const opts: Opts = isOpts(o) ? o : { fill: o ?? "fg" }
      if (typeof pts === "string") return finish(ctx, opts, path2d(pts))
      if (!Array.isArray(pts)) throw new TypeError(`shape: give it [x, y] points, a list of point lists, or an SVG path string (got ${show(pts)})`)
      ctx.beginPath()
      // filled, it closes; only stroked, it stays open unless `close: true`
      trace(ctx, pts, opts.close ?? !none(fillOf(opts)))
      finish(ctx, opts)
    },
    save() {
      const ctx = s.ctx
      if (!ctx) return
      if (s.depth >= MAX_SAVES) s.extra++
      else {
        ctx.save()
        s.depth++
      }
    },
    restore() {
      const ctx = s.ctx
      if (!ctx) return
      if (s.extra) s.extra--
      else if (s.depth) {
        ctx.restore()
        s.depth--
      }
    },
    translate(x: number, y: number) {
      s.ctx?.translate(num(x, 0), num(y, 0))
    },
    /** Radians, like Math.sin. */
    rotate(a: number) {
      s.ctx?.rotate(num(a, 0))
    },
    scale(x: number, y?: number) {
      s.ctx?.scale(num(x, 1), num(y, num(x, 1)))
    },
    /** The alpha of everything drawn after it (until restore, or the end of the frame). */
    alpha(a: number) {
      if (s.ctx) s.ctx.globalAlpha = unit(a)
    },
  }
}

export type Painter = ReturnType<typeof painter>

/**
 * The canvas a script draws on, its still layer, and the bookkeeping both sandboxes share: every batch of
 * drawing (a frame, the still layer, a handler) starts from the same transform and alpha and ends with its
 * saves restored, and counts its draw calls.
 */
export class Board {
  readonly s: Surface = { ctx: null, w: 0, h: 0, colors: {}, dpr: 1, under: null, depth: 0, extra: 0 }
  readonly draw: Painter = painter(this.s)
  private canvas: OffscreenCanvas | null = null
  private main: Ctx2D | null = null
  private layer: OffscreenCanvas | null = null
  private lctx: Ctx2D | null = null
  /** the still layer holds a drawing (frames start from it) */
  layered = false
  /** draw calls in the current batch */
  n = 0
  readonly stats = { frames: 0, cmds: 0, still: 0, layers: 0 }

  get ready() {
    return !!this.main
  }

  attach(canvas: OffscreenCanvas, w: number, h: number, dpr: number, colors: Record<string, string>) {
    this.canvas = canvas
    this.main = this.s.ctx = canvas.getContext("2d")
    this.s.colors = colors
    this.resize(w, h, dpr)
  }

  /** New size: both canvases are cleared (the caller redraws the still layer and the frame). */
  resize(w: number, h: number, dpr: number) {
    this.s.w = w
    this.s.h = h
    this.s.dpr = dpr
    if (this.canvas) {
      this.canvas.width = Math.round(w * dpr)
      this.canvas.height = Math.round(h * dpr)
    }
    if (this.layer) {
      this.layer.width = Math.round(w * dpr)
      this.layer.height = Math.round(h * dpr)
    }
    this.layered = false
  }

  /** Run `fn` as one batch on a canvas: from the base transform and full alpha, its saves restored after. */
  private batch(ctx: Ctx2D | null, fn: () => void) {
    if (!ctx) return
    const s = this.s
    s.ctx = ctx
    s.depth = s.extra = 0
    this.n = 0
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0)
    ctx.globalAlpha = 1
    try {
      fn()
    } finally {
      while (s.depth > 0) {
        ctx.restore()
        s.depth--
      }
      s.extra = 0
      s.ctx = this.main
    }
  }

  /** Drawing outside a frame (the script's first run, a pointer or action handler): straight onto the canvas. */
  on(fn: () => void) {
    this.s.under = null
    this.batch(this.main, fn)
  }

  /** Repaint the still layer with what `fn` draws. */
  still(fn: () => void) {
    if (!this.main || !this.canvas) return
    if (!this.layer) {
      this.layer = new OffscreenCanvas(this.canvas.width, this.canvas.height)
      this.lctx = this.layer.getContext("2d")
    }
    this.lctx?.setTransform(1, 0, 0, 1, 0, 0)
    this.lctx?.clearRect(0, 0, this.layer.width, this.layer.height)
    this.s.under = null
    try {
      this.batch(this.lctx, fn)
    } finally {
      this.layered = true
      this.stats.layers++
      this.stats.still = this.n
    }
  }

  /** A frame: it starts from the still layer (when there is one), then `fn` draws the moving parts on top. */
  frame(fn?: () => void) {
    const ctx = this.main
    if (!ctx) return
    if (this.layered && this.layer) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = 1
      ctx.clearRect(0, 0, this.canvas!.width, this.canvas!.height)
      ctx.drawImage(this.layer, 0, 0)
    }
    if (!fn) return
    this.s.under = this.layered ? this.layer : null
    try {
      this.batch(ctx, fn)
    } finally {
      this.s.under = null
      this.stats.frames++
      this.stats.cmds = this.n
    }
  }

  /** Replay commands from the wasm guest: a leading `layer` repaints the still layer (`null` drops it), `begin` starts a frame. */
  replay(cmds: unknown[][]) {
    let i = 0
    let frame = false
    for (; i < cmds.length; i++) {
      const name = OPS[cmds[i][0] as number]
      if (name === "layer") {
        const list = cmds[i][1] as unknown[][] | null
        if (list === null) this.layered = false // still(null): no layer any more
        else this.still(() => this.run(Array.isArray(list) ? list : [], 0))
      } else if (name === "begin") frame = true
      else break
    }
    if (frame) this.frame(() => this.run(cmds, i))
    else if (i < cmds.length) this.on(() => this.run(cmds, i))
  }

  /** Commands from `from` on. JSON turned missing arguments into null: they get their defaults back. */
  private run(cmds: unknown[][], from: number) {
    const d = this.draw as unknown as Record<string, (...a: unknown[]) => void>
    for (let k = from; k < cmds.length; k++) {
      const c = cmds[k]
      const name = Array.isArray(c) ? OPS[c[0] as number] : undefined
      if (!name || name === "layer" || name === "begin") continue
      for (let j = 1; j < c.length; j++) if (c[j] === null) c[j] = undefined
      // The guest counts each call's draws (an error at the script's line); this holds when a script gets
      // around that count. A frame can carry the commands of one other call (the script's first run), so twice.
      if (++this.n > 2 * CAP) throw new RangeError(CAPPED)
      d[name](c[1], c[2], c[3], c[4], c[5], c[6])
    }
  }

  /**
   * The draw API as a script calls it in the worker sandbox: each call counted (a call past CAP is an
   * error), options checked, so a mistake fails at the line that made it.
   */
  api(): Record<string, (...a: unknown[]) => void> {
    const out: Record<string, (...a: unknown[]) => void> = {}
    const d = this.draw as unknown as Record<string, (...a: unknown[]) => void>
    for (const name of DRAW) {
      const at = OPT_AT[name]
      out[name] = (...a: unknown[]) => {
        if (++this.n > CAP) throw new RangeError(CAPPED)
        if (at !== undefined) {
          const m = optsProblem(name, a[at])
          if (m) throw new TypeError(m)
        }
        d[name](...a)
      }
    }
    return out
  }
}
