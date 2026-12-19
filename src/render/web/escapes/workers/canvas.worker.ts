// Sandboxed canvas: an OffscreenCanvas and a tiny draw API, in a Worker with no DOM and no network.
// This is the interim worker sandbox (the script runs as JS in a locked-down Worker), kept as the
// `?sandbox=worker` fallback. The default is wasm.worker.ts: the same API, run in QuickJS compiled to wasm.
import { errorInfo, lockdown, makeScope, reportUncaught, runScript } from "./lockdown"
import { painter, type Surface } from "./paint"

const post = lockdown()
reportUncaught(post)
let ctx: OffscreenCanvasRenderingContext2D | null = null
let canvas: OffscreenCanvas | null = null
let dpr = 1
const state: Record<string, any> = {}
const mouse = { x: -100, y: -100, down: false }
const handlers = new Map<string, ((ev: any) => void)[]>()
let pointerFns: ((p: any) => void)[] = []
let frameFn: ((t: number) => void) | null = null
const surface: Surface = { ctx: null, w: 0, h: 0, colors: {} }
const draw = painter(surface)
let running = false
const t0 = performance.now()

const api: Record<string, unknown> = {
  state,
  mouse,
  get w() {
    return surface.w
  },
  get h() {
    return surface.h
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
  ...draw,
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
    ctx = surface.ctx = canvas!.getContext("2d")
    dpr = m.dpr
    surface.w = m.w
    surface.h = m.h
    canvas!.width = Math.round(m.w * dpr)
    canvas!.height = Math.round(m.h * dpr)
    surface.colors = m.colors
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
    surface.w = m.w
    surface.h = m.h
    dpr = m.dpr
    canvas.width = Math.round(m.w * dpr)
    canvas.height = Math.round(m.h * dpr)
  } else if (m.t === "colors") surface.colors = m.colors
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
