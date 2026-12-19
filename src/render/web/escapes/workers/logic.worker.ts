// Sandboxed widget logic. It can only read and write the state of the widget that owns it.
// This is the interim worker sandbox (the script runs as JS in a locked-down Worker), kept as the
// `?sandbox=worker` fallback. The default is wasm.worker.ts: the same API, run in QuickJS compiled to wasm.
import { errorInfo, lockdown, makeScope, reportUncaught, runScript } from "./lockdown"

const post = lockdown()
reportUncaught(post)
const state: Record<string, any> = {}
const handlers = new Map<string, ((ev: any) => void)[]>()
const derived: [string, (s: any) => unknown][] = []
let started = false

// a derive that returns a new list (or object) with the same contents hasn't changed
const same = (a: unknown, b: unknown) => {
  if (Object.is(a, b)) return true
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}
const recompute = () => {
  for (const [id, fn] of derived) {
    try {
      const v = fn(state)
      if (!same(state[id], v)) {
        state[id] = v
        post({ t: "set", id, v })
      }
    } catch (e) {
      post({ t: "error", ...errorInfo(e) })
    }
  }
}

const api = {
  state,
  set(id: string, v: unknown) {
    state[id] = v
    post({ t: "set", id, v })
    recompute()
  },
  push(id: string, item: unknown) {
    const list = Array.isArray(state[id]) ? [...state[id]] : []
    const it = item && typeof item === "object" && !("id" in (item as object)) ? { id: `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, ...item } : item
    list.push(it)
    api.set(id, list)
  },
  on(action: string, fn: (ev: any) => void) {
    const l = handlers.get(action) ?? []
    l.push(fn)
    handlers.set(action, l)
  },
  derive(id: string, fn: (s: any) => unknown) {
    derived.push([id, fn])
    recompute()
  },
  every(ms: number, fn: () => void) {
    setInterval(() => {
      try {
        fn()
      } catch (e) {
        post({ t: "error", ...errorInfo(e) })
      }
    }, Math.max(50, ms))
  },
  after(ms: number, fn: () => void) {
    setTimeout(fn, Math.max(0, ms))
  },
  console: { log: (...a: unknown[]) => post({ t: "log", a: a.map(String) }) },
}

self.addEventListener("message", (e: MessageEvent) => {
  const m = e.data
  if (m.t === "ping") return post({ t: "pong" })
  if (m.t === "state") {
    for (const k of Object.keys(m.state)) state[k] = m.state[k]
    if (started) recompute()
  } else if (m.t === "start" && !started) {
    started = true
    Object.assign(state, m.state)
    try {
      runScript(m.source, makeScope(api))
      recompute()
      post({ t: "ready" })
    } catch (err) {
      post({ t: "error", ...errorInfo(err) })
    }
  } else if (m.t === "event") {
    for (const fn of handlers.get(m.action) ?? []) {
      try {
        fn(m.event)
      } catch (err) {
        post({ t: "error", ...errorInfo(err) })
      }
    }
  }
})
