// How long the compiler takes per widget: every example, gallery block, bench scenario and parity widget,
// compiled finished with its host data, in bun and (with --chrome) in headless Chrome on the harness.
// Each time is the mean of repeated compiles after one warm-up (the same measure the site shows), taken in two
// passes over every widget; the faster pass counts, so the engine's tier-up and a stray GC don't.
//
//   bun scripts/compile-times.ts            bun only
//   bun scripts/compile-times.ts --chrome   bun, then Chrome (the harness: JOT_URL, default :5179)
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { compile, compilerInfo, init } from "../src/lang/compile"
import { exampleSources, galleryBlocks, scenarioSources } from "../bench/stress/_util"
import { DATA } from "../src/examples/data"

type Src = { group: string; name: string; source: string; data?: Record<string, unknown[]> }

const root = new URL("..", import.meta.url).pathname
const exData: Record<string, Record<string, unknown[]>> = { stays: { stays: DATA.stays }, todo: { todos: DATA.todos }, print: { temps: DATA.temps } }

function sources(): Src[] {
  const out: Src[] = []
  for (const e of exampleSources()) out.push({ group: "examples", name: e.name, source: e.source, data: exData[e.name.replace(/\.(ui|jot)$/, "")] })
  for (const b of galleryBlocks()) out.push({ group: "gallery", name: b.name, source: b.source })
  for (const s of scenarioSources()) out.push({ group: "bench", name: s.name, source: s.source, data: s.data })
  for (const [group, d] of [["switch-parity", "bench/switch-parity/jot"], ["openai-parity", "bench/openai-parity/jot"]]) {
    for (const f of readdirSync(join(root, d)).filter((f) => f.endsWith(".jot")).sort()) {
      const dp = join(root, d, f.replace(/\.jot$/, ".data.json"))
      out.push({ group, name: f.slice(0, -4), source: readFileSync(join(root, d, f), "utf8"), data: existsSync(dp) ? JSON.parse(readFileSync(dp, "utf8")) : undefined })
    }
  }
  return out
}

// one warm-up compile, then compiles until 20 ms have passed (at least 3, at most 500): their mean, in ms
const TIMER = `(compile, source, opts) => {
  compile(source, opts)
  const t0 = performance.now()
  let runs = 0
  do { compile(source, opts); runs++ } while (runs < 500 && (runs < 3 || performance.now() - t0 < 20))
  return (performance.now() - t0) / runs
}`
const time: (compile: unknown, source: string, opts: unknown) => number = (0, eval)(TIMER)

function report(where: string, srcs: Src[], ms: number[]) {
  const row = (label: string, xs: { s: Src; ms: number }[]) => {
    const t = xs.map((x) => x.ms).sort((a, b) => a - b)
    const q = (p: number) => t[Math.min(t.length - 1, Math.floor(p * t.length))]
    const big = xs.reduce((a, b) => (b.s.source.length > a.s.source.length ? b : a))
    const slow = xs.reduce((a, b) => (b.ms > a.ms ? b : a))
    console.log(`  ${label.padEnd(14)} ${String(xs.length).padStart(4)}   median ${q(0.5).toFixed(3)}   p90 ${q(0.9).toFixed(3)}   slowest ${slow.ms.toFixed(3)} (${slow.s.name}, ${slow.s.source.length} chars)   biggest ${big.s.name} (${big.s.source.length} chars) ${big.ms.toFixed(3)}`)
  }
  const all = srcs.map((s, i) => ({ s, ms: ms[i] }))
  console.log(`${where}: compile time per widget (ms)`)
  for (const g of [...new Set(srcs.map((s) => s.group))]) row(g, all.filter((x) => x.s.group === g))
  row("all", all)
}

const srcs = sources()
const t0 = performance.now()
await init()
console.log(`bun: the compiler loads in ${(performance.now() - t0).toFixed(1)} ms (${compilerInfo().wasmBytes} bytes of wasm, version ${compilerInfo().version})`)
const twice = (f: (s: Src) => number) => {
  const first = srcs.map(f)
  return srcs.map((s, i) => Math.min(first[i], f(s)))
}
report("bun", srcs, twice((s) => time(compile, s.source, { data: s.data, final: true })))

if (process.argv.includes("--chrome")) {
  const { Driver } = await import("./drive")
  const d = await Driver.open()
  try {
    const pass = async () => {
      const ms: number[] = []
      for (const s of srcs) ms.push(await d.eval(`(${TIMER})(jot.compile, ${JSON.stringify(s.source)}, ${JSON.stringify({ data: s.data, final: true })})`))
      return ms
    }
    const [a, b] = [await pass(), await pass()]
    report("chrome", srcs, a.map((x, i) => Math.min(x, b[i])))
  } finally {
    await d.close()
  }
}
