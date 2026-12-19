// The guest side of the wasm sandbox: JS that runs inside QuickJS before a block's script and defines the
// block's whole API (the contracts in docs/ESCAPES.md) on top of a few raw host functions. The raw ones
// arrive on `globalThis.__host` and are taken off the global before the script runs, so a script sees only
// this API. Everything crosses the boundary as strings (JSON) or numbers: no host object enters QuickJS.
//
// Host functions (both kinds): set(id, json), log(json), error(name, message, stack); logic adds
// timer(id, ms, repeat). The prelude returns the entry points the host calls (state, event, frame, ...).
// A canvas never draws: its draw calls append commands `[op, ...args]` (op indexes OPS in paint.ts), and
// each entry point returns the commands made during the call as JSON, which the host paints.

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
const recompute = () => {
  for (const [id, fn] of derived) {
    try {
      const v = fn(state)
      if (!Object.is(state[id], v)) {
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
}
})()`

const CANVAS = `(() => {
${COMMON}
const size = { w: 0, h: 0 }
const mouse = { x: -100, y: -100, down: false }
const pointerFns = []
let frameFn = null
let cmds = []
const op = (i) => function () {
  const c = [i]
  for (let k = 0; k < arguments.length; k++) c.push(arguments[k])
  cmds.push(c)
}
const flush = () => {
  if (!cmds.length) return ""
  const list = cmds
  cmds = []
  try { return JSON.stringify(list) } catch (e) { report(e); return "" }
}
define({
  state, mouse, on, console,
  set(id, v) {
    id = String(id)
    state[id] = v
    host.set(id, enc(v))
  },
  pointer(fn) { pointerFns.push(fn) },
  frame(fn) { frameFn = fn },
  clear: op(0), rect: op(1), circle: op(2), line: op(3), path: op(4), text: op(5), dots: op(6), grid: op(7),
  hsl: (h, s = 70, l = 55) => "hsl(" + h + " " + s + "% " + l + "%)",
})
Object.defineProperty(g, "w", { get: () => size.w, configurable: true, enumerable: false })
Object.defineProperty(g, "h", { get: () => size.h, configurable: true, enumerable: false })
return {
  flush,
  state(json) { Object.assign(state, JSON.parse(json)) },
  resize(w, h) { size.w = w; size.h = h },
  frame(t) {
    if (frameFn) {
      try { frameFn(t) } catch (e) { report(e) }
    }
    return flush()
  },
  pointer(json) {
    const p = JSON.parse(json)
    mouse.x = p.x
    mouse.y = p.y
    if (p.type === "down") mouse.down = true
    if (p.type === "up") mouse.down = false
    for (const fn of pointerFns) invoke(fn, p)
    return flush()
  },
  event(action, json) {
    fireEvent(action, json)
    return flush()
  },
}
})()`

export const PRELUDE = { logic: LOGIC, canvas: CANVAS }
