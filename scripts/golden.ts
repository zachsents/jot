// The golden corpus: every Jot source in the repo, compiled by the reference compiler, so a new compiler can
// prove it writes the same bytes. Sources: the examples, every gallery block, the 15 gauntlet scenarios, the
// Switch and OpenAI parity widgets, recorded model output, the stress and adversarial inputs, and the Jot in
// the docs and the vocabulary's own usage lines. Each is compiled finished and streaming, with and without
// its host data; for a representative set, every prefix a stream can stop at (each code point) is hashed.
//
//   bun scripts/golden.ts          check the current compiler against compiler/tests/golden
//   bun scripts/golden.ts write    rewrite it (only for a deliberate change to the IR)
//
// Files (read by `cargo test` too, see compiler/tests/golden.rs):
//   cases.jsonl     one case per line: {"name", "source", "opts"}
//   extra/*.jot     sources kept only for the corpus: model output the site no longer shows, and fixed bugs' cases
//   expected.txt    four lines per case: its name, then compile(source, opts) as JSON ({ir, report}),
//                   toWire(ir) and toA2UI(ir), each exactly as JSON.stringify writes it; a streaming or
//                   no-data variant, a mutation or a case over 100 KB keeps "fnv32:" and the hash instead
//   prefixes.jsonl  one source per line: {"name", "source", "opts", "hashes"}: hashes holds 8 hex digits
//                   (FNV-1a 32 of the compile JSON) per prefix of 1, 2, … n code points
// A JSON parse error's message is the JS engine's own wording, so diagnostics that carry one
// (`data @x: …`, `json: …`) are compared up to that colon.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { compile, init, toWire } from "../src/lang/compile"
import { toA2UI } from "../src/lang/a2ui"
import { COMPONENTS, TRAITS } from "../src/lang/vocab"
import { CORPUS } from "../bench/stress/adversarial"
import { SOURCE as ALL_BEHAVIORS } from "../bench/stress/all-behaviors"
import { SOURCE as ESCAPES_ALL } from "../bench/stress/escapes-all"
import { exampleSources, galleryBlocks, scenarioSources } from "../bench/stress/_util"
import { DATA } from "../src/examples/data"

type Opts = { data?: Record<string, unknown[]>; final?: boolean }
interface Case {
  name: string
  source: string
  opts: Opts
}

const root = new URL("..", import.meta.url).pathname
const dir = join(root, "compiler/tests/golden")
const read = (p: string) => readFileSync(join(root, p), "utf8")

/** Messages that quote a JSON parse error differ by JS engine: keep what precedes the engine's words. */
export const normalize = (json: string) => json.replace(/"message":"(json: |data @[A-Za-z0-9_\-.]*: )(?:[^"\\]|\\.)*"/g, '"message":"$1*"')

const enc = new TextEncoder()
/** What a stream can deliver: well-formed text (a lone surrogate arrives as U+FFFD). */
const wellFormed = (s: string) => s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD")
export function fnv32(s: string): string {
  let h = 0x811c9dc5
  for (const b of enc.encode(s)) h = Math.imul(h ^ b, 0x01000193) >>> 0
  return h.toString(16).padStart(8, "0")
}

// ------------------------------------------------------------------ sources

function sources(): { cases: Case[]; prefixes: Case[] } {
  const cases: Case[] = []
  const prefixes: Case[] = []
  const seen = new Set<string>()
  const add = (name: string, source: string, opts: Opts = {}) => {
    source = wellFormed(source)
    const key = JSON.stringify([source, opts])
    if (seen.has(key)) return
    seen.add(key)
    cases.push({ name, source, opts })
  }
  const both = (name: string, source: string, data?: Record<string, unknown[]>) => {
    const d = data && Object.keys(data).length ? { data } : {}
    add(`${name} [final]`, source, { ...d, final: true })
    add(`${name} [stream]`, source, { ...d })
    if (d.data) add(`${name} [no data]`, source, { final: true })
  }
  const prefixSet = (name: string, source: string, data?: Record<string, unknown[]>) =>
    prefixes.push({ name, source: wellFormed(source), opts: data && Object.keys(data).length ? { data } : {} })

  // the examples, with the data the site hands them
  const exData: Record<string, Record<string, unknown[]>> = { stays: { stays: DATA.stays }, todo: { todos: DATA.todos }, print: { temps: DATA.temps } }
  for (const e of exampleSources()) {
    const id = e.name.replace(/\.(ui|jot)$/, "")
    both(`example ${id}`, e.source, exData[id])
    prefixSet(`example ${id}`, e.source, exData[id])
  }
  // every gallery block
  for (const b of galleryBlocks()) {
    both(`gallery ${b.name}`, b.source)
    prefixSet(`gallery ${b.name}`, b.source)
  }
  // the gauntlet's scenarios
  for (const s of scenarioSources()) {
    both(`scenario ${s.name}`, s.source, s.data)
    prefixSet(`scenario ${s.name}`, s.source, s.data)
  }
  // Switch and OpenAI parity
  for (const [label, d] of [["switch-parity", "bench/switch-parity/jot"], ["openai-parity", "bench/openai-parity/jot"]] as const) {
    for (const f of readdirSync(join(root, d)).filter((f) => f.endsWith(".jot")).sort()) {
      const id = f.slice(0, -4)
      const dp = join(root, d, `${id}.data.json`)
      const data = existsSync(dp) ? JSON.parse(readFileSync(dp, "utf8")) : undefined
      both(`${label} ${id}`, read(`${d}/${f}`), data)
      if (label === "openai-parity") prefixSet(`${label} ${id}`, read(`${d}/${f}`), data)
    }
  }
  // what a model actually wrote: recorded live runs and the site's replay
  for (const f of readdirSync(join(root, "bench/results/live")).filter((f) => f.endsWith(".jot")).sort()) {
    both(`live ${f}`, read(`bench/results/live/${f}`))
    prefixSet(`live ${f}`, read(`bench/results/live/${f}`))
  }
  // kept for the corpus alone: the site's old replay of a live run, and the cases of bugs since fixed
  for (const f of readdirSync(join(dir, "extra")).filter((f) => f.endsWith(".jot")).sort()) {
    both(`extra ${f}`, readFileSync(join(dir, "extra", f), "utf8"))
    prefixSet(`extra ${f}`, readFileSync(join(dir, "extra", f), "utf8"))
  }
  // stress inputs
  const kinds = ["col", "row", "card", "section", "stack", "grid cols:1"]
  const deep: string[] = []
  for (let i = 0; i < 120; i++) deep.push(`${"  ".repeat(i)}${kinds[i % kinds.length]}${i % 10 === 0 ? ` "level ${i}"` : ""}`)
  deep.push(`${"  ".repeat(120)}text "the bottom" #bottom`)
  both("stress deep", deep.join("\n") + "\n")
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: `Row ${String(i).padStart(5, "0")}`, price: (i * 37) % 500, done: i % 3 === 0 }))
  both("stress large list", 'list @rows +roving +typeahead\n  row\n    checkbox ^done\n    text ^name grow\n    text "${^price}" mono', { rows: rows(60) })
  both("stress large virtual", "list @rows +virtual +roving h:[400px]\n  text ^name", { rows: rows(60) })
  both("stress large table", 'table @rows\n  column "Name" ^name\n  column "Price" ^price align:end mono\n  column "Done" ^done', { rows: rows(60) })
  const blocks = galleryBlocks()
  both("stress dozens", ["grid cols:4 gap:3", ...blocks.flatMap((b) => ["  col", ...b.source.split("\n").map((l) => (l.trim() ? "    " + l : l))])].join("\n"))
  const WORDS = ["Apricot", "Blueberry", "Cantaloupe", "Date", "Elderberry", "Fig", "Grape", "Honeydew", "Iceberg", "Jackfruit", "Kiwi", "Lime", "Mango", "Nectarine", "Olive", "Papaya", "Quince", "Raspberry", "Satsuma", "Tangerine", "Ugli", "Vanilla", "Watermelon", "Ximenia", "Yuzu", "Zucchini"]
  const all = Array.from({ length: 40 }, (_, i) => ({ id: `r${i}`, name: `${WORDS[i % 26]} ${i + 1}` }))
  both("stress all-behaviors", ALL_BEHAVIORS, { all, other: [{ id: "o1", name: "Oat" }, { id: "o2", name: "Pear" }, { id: "o3", name: "Rye" }] })
  prefixSet("stress all-behaviors", ALL_BEHAVIORS)
  both("stress escapes", ESCAPES_ALL)
  prefixSet("stress escapes", ESCAPES_ALL)
  // adversarial: the hand-written corpus and the same 400 seeded mutations the gauntlet runs
  for (const [name, src] of CORPUS) {
    both(`adversarial ${name}`, src)
    if (src.length < 3000) prefixSet(`adversarial ${name}`, src)
  }
  let seed = 42
  const rng = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  const bases = [...exampleSources(), ...galleryBlocks()].map((b) => b.source)
  for (let i = 0; i < 400; i++) add(`mutation ${i}`, mutate(bases[i % bases.length] ?? "card", rng))
  // Jot in the docs: fenced blocks with no language (or jot), in the spec, the skill, the README, the IR doc
  for (const p of ["docs/SPEC.md", "docs/IR.md", "docs/ESCAPES.md", "README.md", "skills/jot/SKILL.md"]) {
    fences(read(p)).forEach((src, i) => both(`doc ${p} #${i}`, src))
  }
  // the vocabulary's own usage lines (every `code span` in a doc)
  for (const [name, d] of [...Object.entries(COMPONENTS), ...Object.entries(TRAITS).map(([k, t]) => [`+${k}`, t] as const)]) {
    ;[...d.doc.matchAll(/`([^`]+)`/g)].forEach((m, i) => add(`vocab ${name} #${i}`, m[1], { final: true }))
  }
  // the compiler's own unit tests
  add("unit def", "def plan price:0 per:\"mo\"\n  card ^text\n    stat \"{^price}\" \"per {^per}\"\n    slot\nplan \"Pro\" price:20 tone:accent\n  button \"Choose\"\nplan \"Team\" #team price:50\n", { final: true })
  add("unit def locals", "def counter\n  row\n    slider #n 0..10\n    text \"{#n}\"\ncounter\ncounter #b\ncounter\n", { final: true })
  add("unit def roots", "def two\n  text \"a\"\n  text \"b\"\ntwo tone:accent +roving !go\n> popup :above\n", { final: true })
  add("unit a2ui basic", `card "Hi"\n  text "Hello {#name}"\n  slider #n 1..10 =3 "Count"\n  button "Go" tone:accent !go\n`)
  add("unit partial", 'card "x"\n  bar @rows x:month y:sales')
  add("unit partial final", 'card "x"\n  bar @rows x:month y:sales', { final: true })
  add("unit fence final", "chart @rows\n  ```vega-lite\n  {}\n", { final: true })
  add("unit fence open", "chart @rows\n  ```vega-lite\n  {}\n")
  add("unit astral", 'text "hi" 😀 x\nbutton 🎉')
  add("unit numbers", 'slider #a 0..1e3 =7\nmeter 999999999999999999999 / 3\nrow 1 | 2.50 | -3 | 0.0000001\ntext "{#a * 0.1 + 1e2}"\nnumber #b =12.30 0.5..99.95')
  add("unit index keys", 'slider #2 =1\nslider #1 =2\nslider #10\nslider #01\ndata @7\n  ```json\n  [{"2":1,"b":2,"1":3,"a":4,"01":5}]\n  ```\nlist @7\n  text ^b')
  add("unit proto", 'card __proto__:x constructor:y\n  slider #__proto__ 0..10\n  text "{#constructor}" toString:1')
  return { cases, prefixes }
}

function mutate(src: string, rng: () => number): string {
  const ops = [
    (s: string) => s.slice(0, Math.floor(rng() * s.length)),
    (s: string) => { const i = Math.floor(rng() * s.length); return s.slice(0, i) + s.slice(i + 1 + Math.floor(rng() * 8)) },
    (s: string) => { const i = Math.floor(rng() * s.length); return s.slice(0, i) + "\"#@^+!?:>|=[]{}`".charAt(Math.floor(rng() * 16)) + s.slice(i) },
    (s: string) => s.split("\n").map((l) => (rng() < 0.2 ? " ".repeat(Math.floor(rng() * 9)) + l.trimStart() : l)).join("\n"),
    (s: string) => { const L = s.split("\n"); const i = Math.floor(rng() * L.length); L.splice(i, 0, L[Math.floor(rng() * L.length)] ?? ""); return L.join("\n") },
    (s: string) => s.replace(/```/g, () => (rng() < 0.5 ? "``" : "```")),
  ]
  let out = src
  const n = 1 + Math.floor(rng() * 3)
  for (let i = 0; i < n; i++) out = ops[Math.floor(rng() * ops.length)](out)
  return out
}

/** Fenced blocks with no language or `jot` in a Markdown file (3 or 4 backticks). */
function fences(md: string): string[] {
  const out: string[] = []
  const lines = md.split("\n")
  for (let i = 0; i < lines.length; i++) {
    const m = /^(`{3,})\s*(\w*)\s*$/.exec(lines[i])
    if (!m) continue
    const close = lines.findIndex((l, j) => j > i && l.trim() === m[1])
    if (close < 0) break
    if (!m[2] || m[2] === "jot") out.push(lines.slice(i + 1, close).join("\n") + "\n")
    i = close
  }
  return out
}

// ------------------------------------------------------------------ run

const outputs = (c: Case) => {
  const compiled = compile(c.source, c.opts)
  return [normalize(JSON.stringify(compiled)), JSON.stringify(toWire(compiled.ir)), JSON.stringify(toA2UI(compiled.ir))]
}

/** Kept whole, or as a hash: the finished variant of a document is kept whole to diff against. */
function stored(c: Case, out: string[]): string[] {
  const whole = !/\[(stream|no data)\]$/.test(c.name) && !c.name.startsWith("mutation ") && out.join("").length < 100_000
  return whole ? out : out.map((o) => `fnv32:${fnv32(o)}`)
}

const same = (got: string, want: string) => (want.startsWith("fnv32:") ? fnv32(got) === want.slice(6) : got === want)

function prefixHashes(c: Case): string {
  const cps = Array.from(c.source)
  let h = ""
  let p = ""
  for (const cp of cps) {
    p += cp
    h += fnv32(normalize(JSON.stringify(compile(p, c.opts))))
  }
  return h
}

/** The current compiler against the corpus files. */
export function check(): { pass: number; total: number; ppass: number; ptotal: number; fails: string[] } {
  const cases = readFileSync(join(dir, "cases.jsonl"), "utf8").trimEnd().split("\n").map((l) => JSON.parse(l) as Case)
  const exp = readFileSync(join(dir, "expected.txt"), "utf8").trimEnd().split("\n")
  let pass = 0
  const fails: string[] = []
  cases.forEach((c, i) => {
    const want = exp.slice(i * 4 + 1, i * 4 + 4)
    const got = outputs(c)
    const bad = ["compile", "toWire", "toA2UI"].filter((_, k) => !same(got[k], want[k]))
    if (bad.length) fails.push(`${c.name}: ${bad.join(", ")} differ${want[0].startsWith("fnv32:") ? "" : firstDiff(got[0], want[0])}`)
    else pass++
  })
  let ppass = 0
  let ptotal = 0
  let pfails = 0
  for (const line of readFileSync(join(dir, "prefixes.jsonl"), "utf8").trimEnd().split("\n")) {
    const c = JSON.parse(line) as Case & { hashes: string }
    const got = prefixHashes(c)
    for (let k = 0; k < c.hashes.length; k += 8) {
      ptotal++
      if (got.slice(k, k + 8) === c.hashes.slice(k, k + 8)) ppass++
      else if (pfails++ < 20) fails.push(`${c.name}: the prefix of ${k / 8 + 1} code points differs`)
    }
  }
  return { pass, total: cases.length, ppass, ptotal, fails }
}

async function main() {
  await init()
  if (process.argv[2] === "write") {
    const { cases, prefixes } = sources()
    mkdirSync(dir, { recursive: true })
    const t0 = performance.now()
    writeFileSync(join(dir, "cases.jsonl"), cases.map((c) => JSON.stringify(c)).join("\n") + "\n")
    writeFileSync(join(dir, "expected.txt"), cases.map((c) => [c.name, ...stored(c, outputs(c))].join("\n")).join("\n") + "\n")
    let n = 0
    const lines = prefixes.map((c) => {
      const hashes = prefixHashes(c)
      n += hashes.length / 8
      return JSON.stringify({ ...c, hashes })
    })
    writeFileSync(join(dir, "prefixes.jsonl"), lines.join("\n") + "\n")
    console.log(`wrote ${cases.length} cases and ${prefixes.length} prefix sets (${n} prefixes) in ${((performance.now() - t0) / 1000).toFixed(1)}s`)
    return
  }
  const r = check()
  for (const f of r.fails.slice(0, 40)) console.log("FAIL", f)
  console.log(`golden: ${r.pass}/${r.total} cases, ${r.ppass}/${r.ptotal} prefixes match`)
  if (r.pass !== r.total || r.ppass !== r.ptotal) process.exit(1)
}

function firstDiff(a: string, b: string): string {
  if (a === b) return ""
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return ` (compile JSON at ${i}: got …${a.slice(Math.max(0, i - 40), i + 40)}… want …${b.slice(Math.max(0, i - 40), i + 40)}…)`
}

if (import.meta.main) await main()
