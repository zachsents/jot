// How long the compiler takes, measured where it runs: in this browser, on the Rust compiler's wasm.
import type { CompileOptions, Compiled } from "../../../src/lang/compile"

type CompileFn = (source: string, opts?: CompileOptions) => Compiled

/**
 * Compile, and time it. The compile that's returned goes first, untimed: it also warms the compiler's code for
 * this source (the browser compiles the wasm's functions as they're first called). Then the compile runs
 * again until `budget` ms have passed (25 runs at most) and the time is their mean, so a widget that takes a
 * tenth of a millisecond still reads true on a browser's coarse clock. A budget of 0 times the one compile.
 */
export function timedCompile(compile: CompileFn, source: string, opts: CompileOptions, budget = 2): { compiled: Compiled; ms: number } {
  if (budget <= 0) {
    const t0 = performance.now()
    const compiled = compile(source, opts)
    return { compiled, ms: performance.now() - t0 }
  }
  const compiled = compile(source, opts)
  const t0 = performance.now()
  let runs = 0
  do {
    compile(source, opts)
    runs++
  } while (runs < 25 && performance.now() - t0 < budget)
  return { compiled, ms: (performance.now() - t0) / runs }
}

export function formatMs(ms: number): string {
  if (ms < 1) return `${ms.toFixed(2)} ms`
  if (ms < 10) return `${ms.toFixed(1)} ms`
  return `${Math.round(ms)} ms`
}

/** What a compile time's tooltip says. */
export const COMPILE_TIME_TIP = "The Rust compiler runs as wasm in this browser. This time covers compilation from Jot to IR."
