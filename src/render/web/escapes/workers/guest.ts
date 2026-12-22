// The guest side of the wasm sandbox: JS that runs inside QuickJS before a block's script and defines the
// block's whole API (the contracts in docs/ESCAPES.md) on top of a few raw host functions. The raw ones
// arrive on `globalThis.__host` and are taken off the global before the script runs, so a script sees only
// this API. Everything crosses the boundary as strings (JSON) or numbers: no host object enters QuickJS.
//
// Host functions (both kinds): set(id, json), log(json), error(name, message, stack); logic adds
// timer(id, ms, repeat), a canvas check(kind, value) (a gradient as JSON, or an SVG path string: "" when
// it paints, else what's wrong). The prelude returns the entry points the host calls (state, event,
// frame, ...). A canvas never draws: its draw calls append commands `[op, ...args]` (op indexes OPS in
// paint.ts), and each entry point returns the commands made during the call as JSON, which the host paints.
//
// The native crate (blocks/) runs these same preludes: after a change, `bun scripts/blocks.ts` writes them there.

import { CAP, CAPPED, DRAW, OPS, OPTS, OPT_AT } from "./paint"

const COMMON = `
const host = globalThis.__host
delete globalThis.__host
const g = globalThis
const report = (e) => {
  const o = e !== null && typeof e === "object"
  host.error(o && typeof e.name === "string" ? e.name : "", o && "message" in e ? String(e.message) : String(e), o && e.stack ? String(e.stack) : "")
}
const enc = (v) => (v === undefined ? "" : JSON.stringify(v))
// a callback's error is the block's error, also when it's async and rejects
const invoke = (fn, a) => {
  try {
    const r = fn(a)
    if (r && typeof r.then === "function") r.then(undefined, report)
  } catch (e) { report(e) }
}
const state = {}
const handlers = new Map()
const on = (action, fn) => {
  const l = handlers.get(action) || []
  l.push(fn)
  handlers.set(action, l)
}
const hears = (action) => (handlers.has(action) ? "1" : "")
const fireEvent = (action, json) => {
  const ev = JSON.parse(json)
  for (const fn of handlers.get(action) || []) invoke(fn, ev)
}
const define = (api) => {
  for (const k of Object.keys(api)) Object.defineProperty(g, k, { value: api[k], writable: true, configurable: true, enumerable: false })
}
const console = { log: (...a) => host.log(JSON.stringify(a.map(String))) }
`

const LOGIC = `(() => {
${COMMON}
const derived = []
const timers = new Map()
let nextTimer = 1
let started = false
// a derive that returns a new list (or object) with the same contents hasn't changed
const same = (a, b) => Object.is(a, b) || (a !== null && b !== null && typeof a === "object" && typeof b === "object" && enc(a) === enc(b))
const recompute = () => {
  for (const [id, fn] of derived) {
    try {
      const v = fn(state)
      if (!same(state[id], v)) {
        state[id] = v
        host.set(id, enc(v))
      }
    } catch (e) { report(e) }
  }
}
const set = (id, v) => {
  id = String(id)
  state[id] = v
  host.set(id, enc(v))
  recompute()
}
define({
  state, set, on, console,
  push(id, item) {
    const list = Array.isArray(state[id]) ? [...state[id]] : []
    const it = item && typeof item === "object" && !("id" in item) ? { id: "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...item } : item
    list.push(it)
    set(id, list)
  },
  derive(id, fn) {
    derived.push([String(id), fn])
    recompute()
  },
  every(ms, fn) {
    const id = nextTimer++
    timers.set(id, [fn, true])
    host.timer(id, Math.max(50, Number(ms) || 0), true)
  },
  after(ms, fn) {
    const id = nextTimer++
    timers.set(id, [fn, false])
    host.timer(id, Math.max(0, Number(ms) || 0), false)
  },
})
return {
  state(json) {
    const s = JSON.parse(json)
    for (const k of Object.keys(s)) state[k] = s[k]
    if (started) recompute()
  },
  start() {
    started = true
    recompute()
  },
  event: fireEvent,
  fire(id) {
    const t = timers.get(id)
    if (!t) return
    if (!t[1]) timers.delete(id)
    invoke(t[0])
  },
  // whether it has a handler for an action, for a host that asks (blocks/)
  wants: hears,
}
})()`

const LAYER = OPS.indexOf("layer")
const BEGIN = OPS.indexOf("begin")

// The canvas: each draw call appends `[op, ...args]` (an options object is checked here, gradients and
// path strings by the host's `check`, once per distinct value, so a mistake fails at the line that made
// it). `frame(fn, { fps })` runs at most fps times a second, on the wall clock's beat (4 fps: on each
// quarter second). `still(fn)` is drawn into the host's still layer when it's new or the surface changed
// (resize, theme): a frame's commands then start with `[layer, [...]]`, and `[begin]` marks where a frame
// starts over that layer.
const CANVAS = `(() => {
${COMMON}
const OPTS = ${JSON.stringify(OPTS)}
const size = { w: 0, h: 0 }
const mouse = { x: -100, y: -100, down: false }
const pointerFns = []
let frameFn = null
let period = 0
let slot = -1
let stillFn = null
let dirty = false
let cmds = []
let count = 0
const isPaint = (v) => v !== null && typeof v === "object" && (Array.isArray(v.linear) || Array.isArray(v.radial) || Array.isArray(v.conic))
const isOpts = (v) => v !== null && typeof v === "object" && !Array.isArray(v) && !isPaint(v)
const seen = new Map()
const check = (kind, v, prefix) => {
  const key = kind + v
  let m = seen.get(key)
  if (m === undefined) {
    m = host.check(kind, v)
    if (seen.size > 999) seen.clear()
    seen.set(key, m)
  }
  if (m) throw new TypeError(prefix + m)
}
const op = (i, name, at) => function () {
  if (++count > ${CAP}) throw new RangeError(${JSON.stringify(CAPPED)})
  const c = [i]
  for (let k = 0; k < arguments.length; k++) c.push(arguments[k])
  const o = arguments[at]
  if (at >= 0 && isOpts(o)) for (const k in o) if (!OPTS[name].includes(k)) throw new TypeError(name + ': unknown option "' + k + '" (it takes ' + OPTS[name].join(", ") + ")")
  cmds.push(c)
}
const draw = {}
${DRAW.map((name, i) => `draw.${name} = op(${i}, "${name}", ${OPT_AT[name] ?? -1})`).join("\n")}
const shapeOp = draw.shape
draw.shape = function (pts) {
  if (typeof pts === "string") check("path", pts, "shape: ")
  else if (!Array.isArray(pts)) throw new TypeError("shape: give it [x, y] points, a list of point lists, or an SVG path string (got " + (pts === null ? "null" : typeof pts) + ")")
  return shapeOp.apply(null, arguments)
}
const paint = (v) => {
  check("paint", JSON.stringify(v), "")
  return v
}
const encode = (list) => {
  if (!list.length) return ""
  try { return JSON.stringify(list) } catch (e) { report(e); return "" }
}
const flush = () => {
  const list = cmds
  cmds = []
  count = 0
  return encode(list)
}
define({
  state, mouse, on, console,
  set(id, v) {
    id = String(id)
    state[id] = v
    host.set(id, enc(v))
  },
  pointer(fn) { pointerFns.push(fn) },
  frame(fn, o) {
    frameFn = fn
    const fps = o !== null && typeof o === "object" ? Number(o.fps) : 0
    period = fps > 0 ? 1000 / Math.min(fps, 120) : 0
    slot = -1
  },
  still(fn) {
    stillFn = typeof fn === "function" ? fn : null
    dirty = true
    slot = -1
  },
  linear: (x0, y0, x1, y1, stops) => paint({ linear: [x0, y0, x1, y1], stops }),
  radial: (cx, cy, r, stops, fx, fy, fr) => paint({ radial: [cx, cy, r, fx === undefined ? cx : fx, fy === undefined ? cy : fy, fr === undefined ? 0 : fr], stops }),
  conic: (cx, cy, angle, stops) => paint({ conic: [cx, cy, angle === undefined ? 0 : angle], stops }),
  ...draw,
  hsl: (h, s = 70, l = 55) => "hsl(" + h + " " + s + "% " + l + "%)",
})
Object.defineProperty(g, "w", { get: () => size.w, configurable: true, enumerable: false })
Object.defineProperty(g, "h", { get: () => size.h, configurable: true, enumerable: false })
return {
  flush,
  state(json) { Object.assign(state, JSON.parse(json)) },
  // the surface changed (a new size, or the theme): the still layer and the frame draw again now
  resize(w, h) {
    size.w = w
    size.h = h
    if (stillFn) dirty = true
    slot = -1
  },
  frame(t) {
    const pending = cmds
    const out = []
    cmds = []
    if (dirty) {
      dirty = false
      count = 0
      if (stillFn) {
        try { stillFn() } catch (e) { report(e) }
        out.push([${LAYER}, cmds])
      } else out.push([${LAYER}, null])
      cmds = []
    }
    const now = Date.now()
    if (frameFn && (!period || Math.floor(now / period) !== slot)) {
      if (period) slot = Math.floor(now / period)
      count = 0
      try { frameFn(t) } catch (e) { report(e) }
      out.push([${BEGIN}])
    } else if (out.length && stillFn) out.push([${BEGIN}])
    for (const c of pending) out.push(c)
    for (const c of cmds) out.push(c)
    cmds = []
    count = 0
    return encode(out)
  },
  pointer(json) {
    const p = JSON.parse(json)
    mouse.x = p.x
    mouse.y = p.y
    if (p.type === "down") mouse.down = true
    if (p.type === "up") mouse.down = false
    count = 0
    for (const fn of pointerFns) invoke(fn, p)
    return flush()
  },
  event(action, json) {
    count = 0
    fireEvent(action, json)
    return flush()
  },
  // how soon it wants its next frame, for a host that draws only when asked (blocks/): 0 now or on every
  // screen frame, else the ms of its beat, or -1 when nothing in it moves. With an action, whether it hears it
  wants: (action) => action !== undefined ? hears(action) : String(dirty || (frameFn && slot === -1) ? 0 : frameFn ? period : -1),
}
})()`

export const PRELUDE = { logic: LOGIC, canvas: CANVAS }
