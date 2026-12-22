(() => {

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

const OPTS = {"rect":["fill","stroke","width","radius","join","alpha"],"circle":["fill","stroke","width","alpha"],"shape":["fill","stroke","width","join","cap","close","alpha"],"line":["color","width","cap","alpha"],"path":["color","width","cap","join","alpha"],"text":["color","size","weight","family","align","baseline","width","rotate","alpha"]}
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
  if (++count > 100000) throw new RangeError("over 100000 draw calls at once: put what doesn't move in still(fn), or draw less")
  const c = [i]
  for (let k = 0; k < arguments.length; k++) c.push(arguments[k])
  const o = arguments[at]
  if (at >= 0 && isOpts(o)) for (const k in o) if (!OPTS[name].includes(k)) throw new TypeError(name + ': unknown option "' + k + '" (it takes ' + OPTS[name].join(", ") + ")")
  cmds.push(c)
}
const draw = {}
draw.clear = op(0, "clear", -1)
draw.rect = op(1, "rect", 4)
draw.circle = op(2, "circle", 3)
draw.line = op(3, "line", 4)
draw.path = op(4, "path", 1)
draw.text = op(5, "text", 3)
draw.dots = op(6, "dots", -1)
draw.grid = op(7, "grid", -1)
draw.shape = op(8, "shape", 1)
draw.save = op(9, "save", -1)
draw.restore = op(10, "restore", -1)
draw.translate = op(11, "translate", -1)
draw.rotate = op(12, "rotate", -1)
draw.scale = op(13, "scale", -1)
draw.alpha = op(14, "alpha", -1)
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
        out.push([15, cmds])
      } else out.push([15, null])
      cmds = []
    }
    const now = Date.now()
    if (frameFn && (!period || Math.floor(now / period) !== slot)) {
      if (period) slot = Math.floor(now / period)
      count = 0
      try { frameFn(t) } catch (e) { report(e) }
      out.push([16])
    } else if (out.length && stillFn) out.push([16])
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
})()