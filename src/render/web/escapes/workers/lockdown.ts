// Runs first in every sandbox worker: no network, no storage, no nested workers,
// and no way to post messages except through the host's narrow API.
export function lockdown(): (msg: unknown) => void {
  const g = self as any
  const post = g.postMessage.bind(g)
  for (const k of [
    "fetch",
    "XMLHttpRequest",
    "WebSocket",
    "WebTransport",
    "EventSource",
    "importScripts",
    "indexedDB",
    "caches",
    "BroadcastChannel",
    "Worker",
    "SharedWorker",
    "navigator",
    "postMessage",
    "close",
  ]) {
    try {
      Object.defineProperty(g, k, { value: undefined, configurable: false, writable: false })
    } catch {
      try {
        g[k] = undefined
      } catch {}
    }
  }
  return post
}

/** Globals a script may see. Everything else resolves to undefined. */
export const SAFE_GLOBALS = new Set([
  "Math",
  "JSON",
  "Date",
  "Number",
  "String",
  "Boolean",
  "Array",
  "Object",
  "Map",
  "Set",
  "Symbol",
  "Infinity",
  "NaN",
  "undefined",
  "isFinite",
  "isNaN",
  "parseFloat",
  "parseInt",
  "console",
  "Error",
  "RegExp",
  "Promise",
  "Float32Array",
  "Uint8Array",
  "Int32Array",
])

/** A `with` scope: the script sees its API and safe globals, never `self`. */
export function makeScope(api: Record<string, unknown>): object {
  return new Proxy(api, {
    has: () => true,
    get: (t, k) => {
      if (k === Symbol.unscopables) return undefined
      if (k in t) return (t as any)[k]
      if (typeof k === "string" && SAFE_GLOBALS.has(k)) return (globalThis as any)[k]
      return undefined
    },
    set: (t, k, v) => {
      ;(t as any)[k] = v
      return true
    },
  })
}

export function runScript(source: string, scope: object) {
  // eslint-disable-next-line no-new-func
  let fn: Function
  try {
    fn = new Function("__scope", `with (__scope) {\n${source}\n}`)
  } catch (err) {
    if (err instanceof SyntaxError) (err as any).line = syntaxLine(source)
    throw err
  }
  fn(scope)
}

/**
 * V8 doesn't say where a SyntaxError in `new Function` is. Find it: the first prefix of lines that fails
 * with something other than running out of input holds the bad line.
 */
function syntaxLine(source: string): number | undefined {
  const lines = source.split("\n")
  for (let k = 1; k <= lines.length; k++) {
    try {
      new Function(lines.slice(0, k).join("\n"))
    } catch (e) {
      if (!/unexpected end of input|unterminated|missing \) after|missing } /i.test((e as Error).message)) return k
    }
  }
  return undefined
}

/** Lines `new Function` puts above the script: `function anonymous(__scope\n) {\nwith (__scope) {\n`. */
const SCRIPT_OFFSET = 3

/** An error from a script, as the host reports it: the message, and the line in the fence when the stack shows it. */
export function errorInfo(err: unknown): { message: string; line?: number } {
  const e = err as Error
  const message = e && typeof e === "object" && "message" in e ? `${e.name && e.name !== "Error" ? `${e.name}: ` : ""}${e.message}` : String(err)
  const m = /<anonymous>:(\d+):\d+/.exec(String(e?.stack ?? ""))
  const line = typeof (e as any)?.line === "number" ? (e as any).line : m ? Number(m[1]) - SCRIPT_OFFSET : undefined
  return { message, line: line && line > 0 ? line : undefined }
}

/** Anything a script throws later (a timer, a promise) still reaches the host as this block's error. */
export function reportUncaught(post: (msg: unknown) => void) {
  self.addEventListener("error", (e: ErrorEvent) => {
    e.preventDefault()
    post({ t: "error", ...errorInfo(e.error ?? e.message) })
  })
  self.addEventListener("unhandledrejection", (e: PromiseRejectionEvent) => {
    e.preventDefault()
    post({ t: "error", ...errorInfo(e.reason) })
  })
}
