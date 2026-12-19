// Sandboxed canvas: an OffscreenCanvas and a tiny draw API, in a Worker with no DOM and no network.
import { errorInfo, lockdown, makeScope, reportUncaught, runScript } from "./lockdown"

const post = lockdown()
reportUncaught(post)
let ctx: OffscreenCanvasRenderingContext2D | null = null
let canvas: OffscreenCanvas | null = null
let dpr = 1
let colors: Record<string, string> = {}
const state: Record<string, any> = {}
const mouse = { x: -100, y: -100, down: false }
const handlers = new Map<string, ((ev: any) => void)[]>()
let pointerFns: ((p: any) => void)[] = []
let frameFn: ((t: number) => void) | null = null
let size = { w: 0, h: 0 }
let running = false
const t0 = performance.now()

const col = (c: unknown) => (typeof c === "string" ? colors[c] ?? c : "#888")

const api: Record<string, unknown> = {
  state,
  mouse,
  get w() {
    return size.w
  },
  get h() {
    return size.h
  },
  set(id: string, v: unknown) {
    state[id] = v
    post({ t: "set", id, v })
  },
  on(action: string, fn: (ev: any) => void) {
    handlers.set(action, [...(handlers.get(action) ?? []), fn])
  },
  pointer(fn: (p: any) => void) {
    pointerFns.push(fn)
  },
  frame(fn: (t: number) => void) {
    frameFn = fn
  },
  clear(c: string = "surface") {
    if (!ctx) return
    ctx.fillStyle = col(c)
    ctx.fillRect(0, 0, size.w, size.h)
  },
  rect(x: number, y: number, w: number, h: number, c: string, r = 0) {
    if (!ctx) return
    ctx.fillStyle = col(c)
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fill()
  },
  circle(x: number, y: number, r: number, c: string, stroke?: number) {
    if (!ctx) return
    ctx.beginPath()
    ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2)
    if (stroke) {
      ctx.strokeStyle = col(c)
      ctx.lineWidth = stroke
      ctx.stroke()
    } else {
      ctx.fillStyle = col(c)
      ctx.fill()
    }
  },
  line(x1: number, y1: number, x2: number, y2: number, c: string, w = 1) {
    if (!ctx) return
    ctx.strokeStyle = col(c)
    ctx.lineWidth = w
    ctx.lineCap = "round"
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  },
  path(pts: [number, number][], c: string, w = 2) {
    if (!ctx || !pts.length) return
    ctx.strokeStyle = col(c)
    ctx.fillStyle = col(c)
    ctx.lineWidth = w
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    if (pts.length === 1) {
      ctx.beginPath()
      ctx.arc(pts[0][0], pts[0][1], w / 2, 0, Math.PI * 2)
      ctx.fill()
      return
    }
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
  },
  text(s: string, x: number, y: number, c = "fg", sizePx = 14, align: CanvasTextAlign = "center") {
    if (!ctx) return
    ctx.fillStyle = col(c)
    ctx.font = `500 ${sizePx}px ui-sans-serif, system-ui, -apple-system, sans-serif`
    ctx.textAlign = align
    ctx.textBaseline = "middle"
    ctx.fillText(String(s), x, y)
  },
  dots(gap = 20, c = "line", r = 1) {
    if (!ctx) return
    ctx.fillStyle = col(c)
    for (let x = gap / 2; x < size.w; x += gap) for (let y = gap / 2; y < size.h; y += gap) ctx.fillRect(x - r / 2, y - r / 2, r * 1.2, r * 1.2)
  },
  grid(gap = 24, c = "line") {
    if (!ctx) return
    ctx.strokeStyle = col(c)
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = gap; x < size.w; x += gap) {
      ctx.moveTo(Math.round(x) + 0.5, 0)
      ctx.lineTo(Math.round(x) + 0.5, size.h)
    }
    for (let y = gap; y < size.h; y += gap) {
      ctx.moveTo(0, Math.round(y) + 0.5)
      ctx.lineTo(size.w, Math.round(y) + 0.5)
    }
    ctx.stroke()
  },
  hsl: (h: number, s = 70, l = 55) => `hsl(${h} ${s}% ${l}%)`,
  console: { log: (...a: unknown[]) => post({ t: "log", a: a.map(String) }) },
}

const tick = () => {
  if (!running) return
  if (ctx && frameFn) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    try {
      frameFn((performance.now() - t0) / 1000)
    } catch (err) {
      post({ t: "error", ...errorInfo(err) })
      running = false
      return
    }
  }
  const raf = (self as any).requestAnimationFrame
  if (raf) raf(tick)
  else setTimeout(tick, 16)
}

self.addEventListener("message", (e: MessageEvent) => {
  const m = e.data
  if (m.t === "ping") return post({ t: "pong" })
  if (m.t === "init") {
    canvas = m.canvas
    ctx = canvas!.getContext("2d")
    dpr = m.dpr
    size = { w: m.w, h: m.h }
    canvas!.width = Math.round(m.w * dpr)
    canvas!.height = Math.round(m.h * dpr)
    colors = m.colors
    Object.assign(state, m.state)
    try {
      runScript(m.source, makeScope(api))
      running = true
      post({ t: "ready" })
      tick()
    } catch (err) {
      post({ t: "error", ...errorInfo(err) })
    }
  } else if (m.t === "resize" && canvas) {
    size = { w: m.w, h: m.h }
    dpr = m.dpr
    canvas.width = Math.round(m.w * dpr)
    canvas.height = Math.round(m.h * dpr)
  } else if (m.t === "colors") colors = m.colors
  else if (m.t === "state") Object.assign(state, m.state)
  else if (m.t === "pointer") {
    mouse.x = m.p.x
    mouse.y = m.p.y
    if (m.p.type === "down") mouse.down = true
    if (m.p.type === "up") mouse.down = false
    for (const fn of pointerFns) {
      try {
        fn(m.p)
      } catch (err) {
        post({ t: "error", ...errorInfo(err) })
      }
    }
  } else if (m.t === "event") {
    for (const fn of handlers.get(m.action) ?? []) {
      try {
        fn(m.event)
      } catch (err) {
        post({ t: "error", ...errorInfo(err) })
      }
    }
  } else if (m.t === "pause") running = false
  else if (m.t === "resume" && !running) {
    running = true
    tick()
  }
})
void pointerFns
