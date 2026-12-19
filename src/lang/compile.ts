// The Jot compiler: source → widget IR (docs/IR.md) and a report of constructs, escapes, platform support
// and diagnostics. It is written once, in Rust (compiler/): this module loads it as wasm (src/lang/wasm.ts)
// and gives it a TypeScript face. gpui uses the same crate natively, and Swift through its C ABI.
//
//   await init()                       load the compiler once (safe to call again; compile() loads it too)
//   compile(source, { data, final })   → { ir, report }, synchronous: a stream calls it with every prefix
//   toWire(ir)                         the IR as an agent would write it
import type { IR, Report } from "./ir"
import { call, compilerInfo, loadAsync } from "./wasm"

export interface Compiled {
  ir: IR
  report: Report
}

export interface CompileOptions {
  /** the host's data model: rows for each @collection, or any JSON value (a ```data fence of the same name wins) */
  data?: Record<string, unknown>
  /**
   * The source is complete (not a prefix of a stream): its last line is whole even with no trailing
   * newline, so nothing is left partial (a chart reports, a video loads at once).
   */
  final?: boolean
}

/**
 * Loads the compiler. Await it once before the first compile(); after that compile() is synchronous.
 * Safe to call any number of times. (compile() without it loads the compiler synchronously, on first use.)
 */
export async function init(): Promise<void> {
  await loadAsync()
}

export { compilerInfo }

export function compile(source: string, opts: CompileOptions = {}): Compiled {
  const data = opts.data ?? {}
  // the host's rows stay here: the compiler gets their names, and they go back into the IR as they were
  const keys = Object.keys(data)
  const r = call<{ ir: IR; report: Report; host: string[] }>("jot_compile", source, JSON.stringify({ final: !!opts.final, dataKeys: keys }))
  for (const k of r.host) r.ir.data[k] = data[k]
  return { ir: r.ir, report: r.report }
}

/** The IR as an agent would have to write it: no keys, lines or streaming flags, no empty fields. */
export function toWire(ir: IR): unknown {
  return call("jot_to_wire", JSON.stringify({ nodes: ir.nodes }))
}
