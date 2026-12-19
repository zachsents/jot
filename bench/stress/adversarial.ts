// Adversarial and malformed input: a hand-written corpus of nasty documents plus 400 random mutations of
// real ones. Compiling must never throw and must report problems as structured diagnostics
// ({ line, level, message }); rendering must never throw or take the page down; failing escaped blocks
// must come back as structured errors; sandboxes must not reach the page, the network or the DOM.
import { compile } from "../../src/lang/compile"
import type { Driver } from "../../scripts/drive"
import type { T } from "../run"
import { exampleSources, galleryBlocks } from "./_util"
export const id = "adversarial"
export const title = "Adversarial and malformed input fails gracefully"

const F = "```"
export const CORPUS: [string, string][] = [
  ["empty", ""],
  ["whitespace", "   \n\t\n  \n"],
  ["binary garbage", "\u0000\u0001\u0002￿\uD800card\u0007 \"x"],
  ["unterminated string", 'card "never closes\n  text "also open'],
  ["unclosed fence", `card\n  shader\n    ${F}wgsl\n    fn frag(`],
  ["fence with no owner", `${F}wgsl\nfn frag(uv: vec2f) -> vec4f { return vec4f(1.0); }\n${F}`],
  ["fence in an unknown language", `${F}cobol\nDISPLAY 'HI'.\n${F}`],
  ["10k-character line", `text "${"a".repeat(10000)}"`],
  ["500-level indentation", Array.from({ length: 500 }, (_, i) => " ".repeat(i * 2) + "col").join("\n")],
  ["tabs and spaces mixed", "card\n\trow\n  \t text \"mixed\"\n\t\t\tbutton \"x\""],
  ["unicode, emoji, RTL", 'card "مرحبا 👋 שלום"\n  text "𝕵𝖔𝖙 ✓ 漢字 ‮evil"\n  badge "🧪"'],
  ["prototype pollution props", 'card __proto__:polluted constructor:x prototype:y\n  slider #__proto__ 0..10\n  text "{#constructor}"'],
  ["unknown everything", "blorp #x +zork !?? :wat tone:notatone size:huge\n  frobnicate @nothing ^nope"],
  ["stray sigils", "card # @ ^ + ! ? : > | = [ ] ..\n  text ### @@@ ^^^"],
  ["huge numbers", "slider #x 0..1e308 =1e309\nmeter 999999999999999999999 / 0\ntext \"{#x * 1e308 * 1e308}\""],
  ["division by zero and NaN", 'text "{#a / 0} {^b - ^c}"\nprogress #nope / 0'],
  ["nested interpolation", 'text "{{{#a}}} {#b {#c}} }{"'],
  ["bad data fence", `data @rows\n  ${F}json\n  [{"a": 1,}, nope]\n  ${F}\nlist @rows\n  text ^a`],
  ["data that isn't a list", `data @rows\n  ${F}json\n  "just a string"\n  ${F}\nlist @rows\n  text ^a`],
  ["bad raw IR json", `${F}json\n{"type": 42, "children": "no", "props": null, "__proto__": {"x": 1}}\n${F}`],
  ["html with scripts and handlers", `${F}html\n<script>window.__pwned=1</script><img src=x onerror="window.__pwned=2"><a href="javascript:window.__pwned=3">x</a><iframe src="https://example.com"></iframe><svg onload="window.__pwned=4"></svg>\n${F}`],
  ["css escaping its scope", `${F}css\n} body { background: red !important; } @import url("https://example.com/x.css"); .x {\n${F}`],
  ["logic reaching for the page", `${F}js\ntry { document.body.remove() } catch (e) { set("a", "no document") }\ntry { fetch("https://example.com") } catch (e) { set("b", "no fetch") }\ntry { importScripts("https://example.com/x.js") } catch (e) { set("c", "no importScripts") }\n${F}`],
  ["logic stuck in a loop", `${F}js\nwhile (true) {}\n${F}`],
  ["canvas that throws every frame", `canvas h:[80px]\n  ${F}js\n  frame(t => { throw new Error("boom " + t) })\n  ${F}`],
  ["shader that doesn't compile", `shader h:[80px]\n  ${F}wgsl\n  fn frag(uv: vec2f) -> vec4f { return 1; }\n  ${F}`],
  ["chart that isn't JSON", `chart h:[80px]\n  ${F}vega-lite\n  {mark: bar, encoding: {}\n  ${F}`],
  ["a def that uses itself", "def loop\n  loop\nloop"],
  ["many roots, no newline at end", "text \"a\"\ntext \"b\"\nbutton \"c\" !go"],
  ["only parts and targets", "> popup :above\n#nothing > popup :below tone:accent"],
]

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

export async function run(d: Driver, t: T) {
  // compiling: never throws, diagnostics are structured
  let seed = 42
  const rng = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  const bases = [...exampleSources(), ...galleryBlocks()].map((b) => b.source)
  const fuzz: [string, string][] = Array.from({ length: 400 }, (_, i) => [`mutation ${i}`, mutate(bases[i % bases.length] ?? "card", rng)])
  let threw = 0
  let unstructured = 0
  for (const [name, src] of [...CORPUS, ...fuzz]) {
    try {
      const c = compile(src)
      for (const x of c.report.diagnostics) if (typeof x.line !== "number" || !["info", "warn"].includes(x.level) || typeof x.message !== "string") unstructured++
    } catch (e) {
      threw++
      t(`compile: ${name}`, false, (e as Error).message)
    }
  }
  t(`compile never throws (${CORPUS.length} hand-written + ${fuzz.length} mutations)`, threw === 0, `${threw} threw`)
  t("every diagnostic is structured { line, level, message }", unstructured === 0, `${unstructured} not`)

  // rendering: never throws, the page survives, escapes fail with structured errors
  let renderThrew = 0
  for (const [name, src] of [...CORPUS, ...fuzz.slice(0, 120)]) {
    const r = await d.eval<string | null>(`(() => { try { jot.render(${JSON.stringify(src)}); return null } catch (e) { return e.message } })()`)
    if (r) {
      renderThrew++
      t(`render: ${name}`, false, r)
    }
  }
  t("render never throws", renderThrew === 0, `${renderThrew} threw`)
  // the sandboxed ones, one at a time, with their structured errors
  for (const name of ["logic reaching for the page", "logic stuck in a loop", "canvas that throws every frame", "shader that doesn't compile", "chart that isn't JSON"]) {
    const src = CORPUS.find((c) => c[0] === name)![1]
    await d.render(src)
    const errs = await d.settledErrors(name.includes("loop") ? 6000 : 6000, 3500)
    const st = await d.state()
    if (name === "logic reaching for the page") {
      t("logic has no document, fetch or importScripts", st.a === "no document" && st.b === "no fetch" && st.c === "no importScripts", JSON.stringify(st))
      t("the page is intact", await d.eval<boolean>(`!!document.body && !!jot.root()`))
    } else {
      const ok = errs.length >= 1 && errs.every((e: any) => typeof e.block === "string" && typeof e.nodeId === "string" && typeof e.nodeLine === "number" && typeof e.message === "string")
      t(`${name}: a structured escape error {block,nodeId,line,message}`, ok, JSON.stringify(errs[0] ?? null))
    }
  }
  t("nothing escaped the HTML sandbox", await d.eval<boolean>(`!window.__pwned`))
  t("CSS couldn't restyle the page outside the widget", await d.eval<boolean>(`getComputedStyle(document.body).backgroundColor !== "rgb(255, 0, 0)"`))
  t("Object.prototype is clean", await d.eval<boolean>(`({}).polluted === undefined && ({}).x === undefined`))
  const pageErrors = d.logs().filter((l) => l.startsWith("exception"))
  t("no uncaught exceptions on the page", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "))
}
