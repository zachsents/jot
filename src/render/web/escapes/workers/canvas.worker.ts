// Sandboxed canvas: an OffscreenCanvas and a tiny draw API, in a Worker with no DOM and no network.
// This is the interim worker sandbox (the script runs as JS in a locked-down Worker), kept as the
// `?sandbox=worker` fallback. The default is wasm.worker.ts: the same API, run in QuickJS compiled to wasm.
import { errorInfo, lockdown, makeScope, reportUncaught, runScript } from "./lockdown"
import { Board, conic, linear, radial } from "./paint"

const post = lockdown()
reportUncaught(post)
const state: Record<string, any> = {}
const mouse = { x: -100, y: -100, down: false }
const handlers = new Map<string, ((ev: any) => void)[]>()
const pointerFns: ((p: any) => void)[] = []
let frameFn: ((t: number) => void) | null = null
/** a throttled frame (`frame(fn, { fps })`) runs once per `period` ms, on the wall clock's beat */
let period = 0
let slot = -1
let stillFn: (() => void) | null = null
/** the still layer needs drawing: it's new, or the surface changed (size, theme) */
let dirty = false
const board = new Board()
let running = false
const t0 = performance.now()

const api: Record<string, unknown> = {
  state,
  mouse,
  get w() {
    return board.s.w
  },
  get h() {
    return board.s.h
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
  frame(fn: (t: number) => void, o?: { fps?: number }) {
    frameFn = fn
    const fps = o !== null && typeof o === "object" ? Number(o.fps) : 0
    period = fps > 0 ? 1000 / Math.min(fps, 120) : 0
    slot = -1
  },
  still(fn: () => void) {
    stillFn = typeof fn === "function" ? fn : null
    dirty = true
    slot = -1
  },
  linear: (x0: number, y0: number, x1: number, y1: number, stops: unknown) => linear(board.s.colors, x0, y0, x1, y1, stops),
  radial: (cx: number, cy: number, r: number, stops: unknown, fx?: number, fy?: number, fr?: number) => radial(board.s.colors, cx, cy, r, stops, fx, fy, fr),
  conic: (cx: number, cy: number, angle: number, stops: unknown) => conic(board.s.colors, cx, cy, angle, stops),
  ...board.api(),
  hsl: (h: number, s = 70, l = 55) => `hsl(${h} ${s}% ${l}%)`,
  console: { log: (...a: unknown[]) => post({ t: "log", a: a.map(String) }) },
}

/** The surface changed: the still layer and the frame draw again on the next tick. */
function redraw() {
  if (stillFn) dirty = true
  slot = -1
}

const tick = () => {
  if (!running) return
  if (board.ready) {
    try {
      let layered = false
      if (dirty) {
        dirty = false
        if (stillFn) {
          board.still(stillFn)
          layered = true
        } else board.layered = false
      }
      const now = Date.now()
      if (frameFn && (!period || Math.floor(now / period) !== slot)) {
        if (period) slot = Math.floor(now / period)
        const t = (performance.now() - t0) / 1000
        board.frame(() => frameFn!(t))
      } else if (layered) board.frame()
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

/** A handler's drawing goes straight onto the canvas; its error is the block's. */
function handle(fn: () => void) {
  try {
    board.on(fn)
  } catch (err) {
    post({ t: "error", ...errorInfo(err) })
  }
}

self.addEventListener("message", (e: MessageEvent) => {
  const m = e.data
  if (m.t === "ping") return post({ t: "pong" })
  if (m.t === "stats") return post({ t: "stats", ...board.stats })
  if (m.t === "init") {
    board.attach(m.canvas, m.w, m.h, m.dpr, m.colors)
    Object.assign(state, m.state)
    try {
      board.on(() => runScript(m.source, makeScope(api)))
      running = true
      post({ t: "ready" })
      tick()
    } catch (err) {
      post({ t: "error", ...errorInfo(err) })
    }
  } else if (m.t === "resize" && board.ready) {
    board.resize(m.w, m.h, m.dpr)
    redraw()
  } else if (m.t === "colors") {
    board.s.colors = m.colors
    redraw()
  } else if (m.t === "state") Object.assign(state, m.state)
  else if (m.t === "pointer") {
    mouse.x = m.p.x
    mouse.y = m.p.y
    if (m.p.type === "down") mouse.down = true
    if (m.p.type === "up") mouse.down = false
    for (const fn of pointerFns) handle(() => fn(m.p))
  } else if (m.t === "event") {
    for (const fn of handlers.get(m.action) ?? []) handle(() => fn(m.event))
  } else if (m.t === "pause") running = false
  else if (m.t === "resume" && !running) {
    running = true
    tick()
  }
})
