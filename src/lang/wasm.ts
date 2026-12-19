// The compiler's wasm (compiler/, Rust; built by CI into src/lang/jot.wasm and inlined in jot-wasm.ts), loaded
// once and called through its C ABI: UTF-8 JSON in, UTF-8 JSON out. It's inlined, so there's nothing to fetch:
// loadAsync() compiles it off the main thread (what init() does), and load() compiles it synchronously for a
// caller that never awaited init (a script, a test). The same in browsers, node and bun.
import { JOT_WASM, JOT_WASM_BYTES } from "./jot-wasm"

interface Exports {
  memory: WebAssembly.Memory
  jot_alloc(len: number): number
  jot_free(ptr: number, len: number): void
  jot_compile(src: number, srcLen: number, opts: number, optsLen: number): number
  jot_to_wire(ir: number, irLen: number): number
  jot_to_surface(ir: number, irLen: number, opts: number, optsLen: number): number
  jot_to_a2ui(ir: number, irLen: number, opts: number, optsLen: number): number
  jot_version(): number
}

let exports: Exports | null = null
const enc = new TextEncoder()
const dec = new TextDecoder()

function decode(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** Instantiate the compiler (once). Synchronous: safe to call from anywhere, any number of times. */
export function load(): Exports {
  if (exports) return exports
  const mod = new WebAssembly.Module(decode(JOT_WASM))
  exports = new WebAssembly.Instance(mod, {}).exports as unknown as Exports
  return exports
}

let pending: Promise<Exports> | null = null

/** Instantiate the compiler (once) without blocking: the browser compiles it in the background. */
export function loadAsync(): Promise<Exports> {
  if (exports) return Promise.resolve(exports)
  pending ??= WebAssembly.instantiate(decode(JOT_WASM), {})
    .then((r) => (exports ??= r.instance.exports as unknown as Exports))
    .finally(() => {
      pending = null
    })
  return pending
}

function put(e: Exports, s: string): [number, number] {
  const bytes = enc.encode(s)
  const ptr = e.jot_alloc(bytes.length)
  new Uint8Array(e.memory.buffer, ptr, bytes.length).set(bytes)
  return [ptr, bytes.length]
}

function take(e: Exports, ptr: number): string {
  const head = new DataView(e.memory.buffer, ptr, 4)
  const len = head.getUint32(0, true)
  const s = dec.decode(new Uint8Array(e.memory.buffer, ptr + 4, len))
  e.jot_free(ptr, 4 + len)
  return s
}

type Fn = "jot_compile" | "jot_to_wire" | "jot_to_surface" | "jot_to_a2ui"

/** Call one of the compiler's entry points with its JSON arguments; its JSON answer, parsed. */
export function call<T = any>(fn: Fn, a: string, b?: string): T {
  const e = load()
  const out = run(e, fn, a, b)
  const r = JSON.parse(take(e, out))
  if (r && typeof r === "object" && !Array.isArray(r) && typeof r.error === "string" && Object.keys(r).length === 1) throw new Error(`jot compiler: ${r.error}`)
  return r as T
}

/**
 * As call(), but `use` is handed the answer as the compiler wrote it: the UTF-8 bytes of its JSON, neither decoded
 * nor parsed nor checked for an error. The bytes are a view into the compiler's memory, valid only during `use`.
 */
export function callBytes<T>(fn: Fn, a: string, b: string | undefined, use: (json: Uint8Array) => T): T {
  const e = load()
  const out = run(e, fn, a, b)
  const len = new DataView(e.memory.buffer, out, 4).getUint32(0, true)
  try {
    return use(new Uint8Array(e.memory.buffer, out + 4, len))
  } finally {
    e.jot_free(out, 4 + len)
  }
}

function run(e: Exports, fn: Fn, a: string, b?: string): number {
  const [pa, la] = put(e, a)
  const [pb, lb] = b === undefined ? [0, 0] : put(e, b)
  let out: number
  try {
    out = fn === "jot_to_wire" ? e.jot_to_wire(pa, la) : e[fn](pa, la, pb, lb)
  } catch (err) {
    // a trap leaves the instance in an unknown state: the next call starts a fresh one
    exports = null
    throw err
  }
  e.jot_free(pa, la)
  if (b !== undefined) e.jot_free(pb, lb)
  return out
}

/** The compiler's version and the size of its wasm. */
export function compilerInfo(): { version: string; wasmBytes: number } {
  const e = load()
  return { version: JSON.parse(take(e, e.jot_version())), wasmBytes: JOT_WASM_BYTES }
}
