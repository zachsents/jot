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
})()