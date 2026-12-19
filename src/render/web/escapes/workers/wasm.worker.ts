// The wasm sandbox for js blocks (the default): a block's script runs in QuickJS compiled to wasm, inside
// this Worker so the page never blocks. The script's only capabilities are the host functions handed to
// it (read and write state, draw, actions, timers, log; see guest.ts): QuickJS has no network, files, DOM
// or timers of its own, and wasm can't reach memory outside its own. One worker file serves both kinds of
// block: the first message says which (`start` for logic, `init` for a canvas), in the same protocol as the
// interim worker sandbox (logic.worker.ts, canvas.worker.ts).
//
// Each call into QuickJS gets a 3s deadline: QuickJS's interrupt handler stops a runaway script with the
// watchdog's message, and the page's watchdog stays as a backstop for anything else that hangs.
import { QuickJSWASMModule, type QuickJSContext, type QuickJSHandle, type QuickJSRuntime } from "quickjs-emscripten-core"
import { QuickJSFFI } from "@jitl/quickjs-singlefile-browser-release-sync/ffi"
import QuickJSRaw from "@jitl/quickjs-singlefile-browser-release-sync/emscripten-module"
import { lockdown } from "./lockdown"
import { PRELUDE } from "./guest"
import { Board, problem } from "./paint"

/** How long one call into the script may run. */
const LIMIT_MS = 3000
const STUCK = `the script ran for over ${LIMIT_MS / 1000}s without yielding (an endless loop?), so it was stopped`
/** The file name QuickJS gives the block's script in stack traces; lines in it are lines in the fence. */
const FILE = "block.js"

const post = lockdown()

let rt: QuickJSRuntime | null = null
let vm: QuickJSContext | null = null
let entry: QuickJSHandle | null = null
const fns = new Map<string, QuickJSHandle>()
let deadline = 0
/** Stopped for good: the script hit its deadline, or never ran. Pings still get answered. */
let dead = false
/** An error was reported during the current call (a frame that throws stops the animation). */
let failed = false
let kind: "logic" | "canvas" | null = null
const timers = new Map<number, ReturnType<typeof setTimeout>>()

// canvas
const board = new Board()
let running = false
const t0 = performance.now()

/** Where a stack points in the block's script. An interrupt points at the start of the running function, not the loop: a top-level one says nothing useful. */
function lineOf(stack: string, interrupted = false): number | undefined {
  const m = new RegExp(`at (?:(\\S+) \\()?${FILE.replace(".", "\\.")}:(\\d+)`).exec(stack)
  if (!m || (interrupted && (!m[1] || m[1] === "<eval>"))) return undefined
  const n = Number(m[2])
  return n > 0 ? n : undefined
}

function report(name: string, message: string, stack: string) {
  failed = true
  const interrupted = name === "InternalError" && message === "interrupted"
  post({ t: "error", message: interrupted ? STUCK : `${name && name !== "Error" ? `${name}: ` : ""}${message}`, line: lineOf(stack, interrupted) })
  return interrupted
}

/** An error that came back out of QuickJS (a syntax error, an interrupt, anything the prelude didn't catch). */
function reportHandle(h: QuickJSHandle) {
  const e = vm!.dump(h) as any
  h.dispose()
  const o = e !== null && typeof e === "object"
  const interrupted = report(o && typeof e.name === "string" ? e.name : "", o && "message" in e ? String(e.message) : String(e), o && e.stack ? String(e.stack) : "")
  if (interrupted) stop()
}

function stop() {
  dead = true
  running = false
  for (const t of timers.values()) clearTimeout(t)
  timers.clear()
}

/** Call an entry point with a fresh deadline; returns its string result ("" when none). */
function call(name: string, ...args: (string | number)[]): string {
  if (dead || !vm) return ""
  const fn = fns.get(name)
  if (!fn) return ""
  deadline = Date.now() + LIMIT_MS
  const hs = args.map((a) => (typeof a === "number" ? vm!.newNumber(a) : vm!.newString(a)))
  const r = vm.callFunction(fn, vm.undefined, ...hs)
  hs.forEach((h) => h.dispose())
  let out = ""
  if (r.error) reportHandle(r.error)
  else {
    if (vm.typeof(r.value) === "string") out = vm.getString(r.value)
    r.value.dispose()
  }
  jobs()
  return out
}

/** Run promise callbacks the call queued, under the same deadline. */
function jobs() {
  if (dead || !rt || !rt.hasPendingJob()) return
  const r = rt.executePendingJobs()
  if (r.error) reportHandle(r.error)
}

function hostFns(vm: QuickJSContext) {
  const host = vm.newObject()
  const fn = (name: string, f: (...a: QuickJSHandle[]) => QuickJSHandle | void) => {
    const h = vm.newFunction(name, f)
    vm.setProp(host, name, h)
    h.dispose()
  }
  fn("set", (id, v) => {
    const s = vm.getString(v)
    post({ t: "set", id: vm.getString(id), v: s === "" ? undefined : JSON.parse(s) })
  })
  fn("log", (a) => post({ t: "log", a: JSON.parse(vm.getString(a)) }))
  fn("error", (name, message, stack) => {
    report(vm.getString(name), vm.getString(message), vm.getString(stack))
  })
  fn("timer", (id, ms, repeat) => {
    const n = vm.getNumber(id)
    const every = vm.dump(repeat) === true
    const t = (every ? setInterval : setTimeout)(() => {
      if (!every) timers.delete(n)
      call("fire", n)
    }, vm.getNumber(ms))
    timers.set(n, t)
  })
  // a canvas's gradients and SVG paths, checked where the script makes them (the same checks as the worker sandbox's)
  fn("check", (kind, value) => vm.newString(problem(vm.getString(kind), vm.getString(value), board.s.colors)))
  vm.setProp(vm.global, "__host", host)
  host.dispose()
}

let quickjs: Promise<QuickJSWASMModule> | null = null
function loadQuickJS() {
  quickjs ??= (QuickJSRaw as any)({}).then((mod: any) => {
    mod.type = "sync"
    return new QuickJSWASMModule(mod, new QuickJSFFI(mod))
  })
  return quickjs!
}

/** Set up QuickJS with the block's API, then run its script. */
async function boot(k: "logic" | "canvas", source: string, state: Record<string, unknown>) {
  kind = k
  let Q: QuickJSWASMModule
  try {
    Q = await loadQuickJS()
  } catch (err) {
    dead = true
    post({ t: "error", message: `the wasm sandbox didn't load: ${(err as Error)?.message ?? err}` })
    return false
  }
  rt = Q.newRuntime()
  rt.setMemoryLimit(64 * 1024 * 1024)
  rt.setMaxStackSize(512 * 1024)
  rt.setInterruptHandler(() => Date.now() > deadline)
  vm = rt.newContext()
  hostFns(vm)
  deadline = Date.now() + LIMIT_MS
  const p = vm.evalCode(PRELUDE[k], "prelude.js")
  if (p.error) {
    reportHandle(p.error)
    dead = true
    return false
  }
  entry = p.value
  for (const name of ["state", "start", "event", "fire", "flush", "resize", "frame", "pointer"]) {
    const h = vm.getProp(entry, name)
    if (vm.typeof(h) === "function") fns.set(name, h)
    else h.dispose()
  }
  call("state", JSON.stringify(state ?? {}))
  if (k === "canvas") call("resize", board.s.w, board.s.h)
  deadline = Date.now() + LIMIT_MS
  const r = vm.evalCode(source, FILE)
  if (r.error) {
    reportHandle(r.error)
    return false
  }
  r.value.dispose()
  jobs()
  return !dead
}

/** Paint the commands a call built; a command the host can't paint is the block's error, like a throw. */
function paintJSON(json: string) {
  if (!json || !board.ready) return
  try {
    board.replay(JSON.parse(json))
  } catch (err) {
    const e = err as Error
    report(e?.name === "Error" ? "" : (e?.name ?? ""), String(e?.message ?? err), "")
  }
}

/**
 * Frame timings (ms): the script building its commands in QuickJS, and painting them (ticks of the
 * animation loop, also those a throttled frame skips). `{ t: "stats" }` asks; it adds the board's counts:
 * frames drawn, draw calls in the last frame and in the still layer, and how often that layer was drawn.
 */
const stats = { ticks: 0, script: 0, paint: 0, worst: 0 }

const tick = () => {
  if (!running || dead) return
  if (board.ready && fns.has("frame")) {
    failed = false
    const a = performance.now()
    const json = call("frame", (a - t0) / 1000)
    const b = performance.now()
    paintJSON(json)
    const c = performance.now()
    stats.ticks++
    stats.script += b - a
    stats.paint += c - b
    stats.worst = Math.max(stats.worst, c - a)
    if (failed) {
      running = false
      return
    }
  }
  const raf = (self as any).requestAnimationFrame
  if (raf) raf(tick)
  else setTimeout(tick, 16)
}

/** Messages that arrive while QuickJS loads wait their turn. */
let booting: Promise<unknown> = Promise.resolve()

async function handle(m: any) {
  if (m.t === "start" && !kind) {
    if (await boot("logic", m.source, m.state)) {
      call("start")
      if (!dead) post({ t: "ready" })
    }
    return
  }
  if (m.t === "init" && !kind) {
    board.attach(m.canvas, m.w, m.h, m.dpr, m.colors)
    if (await boot("canvas", m.source, m.state)) {
      paintJSON(call("flush"))
      running = true
      post({ t: "ready" })
      tick()
    }
    return
  }
  if (!kind || dead) return
  if (m.t === "state") call("state", JSON.stringify(m.state ?? {}))
  else if (m.t === "event") {
    const out = call("event", String(m.action), JSON.stringify(m.event ?? null))
    if (kind === "canvas") paintJSON(out)
  } else if (kind !== "canvas") return
  else if (m.t === "pointer") paintJSON(call("pointer", JSON.stringify(m.p)))
  else if (m.t === "resize" && board.ready) {
    board.resize(m.w, m.h, m.dpr)
    call("resize", m.w, m.h)
  } else if (m.t === "colors") {
    // a new theme: the still layer and the frame draw again in its colors
    board.s.colors = m.colors
    call("resize", board.s.w, board.s.h)
  } else if (m.t === "pause") running = false
  else if (m.t === "resume" && !running) {
    running = true
    tick()
  }
}

self.addEventListener("message", (e: MessageEvent) => {
  const m = e.data
  if (m?.t === "ping") return post({ t: "pong" })
  if (m?.t === "stats") return post({ t: "stats", ...stats, ...board.stats })
  booting = booting.then(() => handle(m)).catch((err) => post({ t: "error", message: String((err as Error)?.message ?? err) }))
})
