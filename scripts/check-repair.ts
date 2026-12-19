// Headless check of the escape error channel and live mode's self-repair loop, in a real Chrome with WebGPU.
// The model is swapped for a scripted one (window.__shorthand.setGenerator), so it's deterministic:
//
//   1. a widget whose shader, canvas script, logic script and chart all fail: each failure must come back
//      as a structured { block, nodeId, line, message } with the right line in its fence, go into the
//      agent outbox as ui.escape_error, and be sent back in the next turn with the failing source
//   2. the loop keeps going while blocks fail (a second, different shader error, a chart field that isn't
//      in the data) and stops on the first clean render
//   3. a model that never fixes it: the loop stops at the cap (1 + 3 turns) and leaves the error showing
//
//   bun scripts/check-repair.ts [url]          (default http://localhost:4795)
import { launchChrome, type CDP } from "./chrome"

const URL_ = process.argv[2] ?? "http://localhost:4795"
let failed = 0
const fail = (m: string) => {
  failed++
  console.log(`  FAIL ${m}`)
}
const pass = (m: string) => console.log(`  ok   ${m}`)
const check = (cond: unknown, m: string, detail?: unknown) => (cond ? pass(m) : fail(`${m}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`))

const fence = (lang: string, body: string, indent: string) => [`${indent}\`\`\`${lang}`, ...body.split("\n").map((l) => indent + l), `${indent}\`\`\``].join("\n")

// attempt 1: every escaped block broken
const BROKEN = [
  `card "Broken on purpose" w:[480px]`,
  `  shader h:[140px]`,
  fence("wgsl", `fn frag(uv: vec2f) -> vec4f {\n  let p = centered(uv);\n  let auto = 0.5;\n  return vec4f(palette(p) * auto, 1.0);\n}`, "    "),
  `  canvas h:[120px]`,
  fence("js", `frame(t => {\n  clear("surface")\n  fill(10, 10)\n})`, "    "),
  `  chart h:[140px]`,
  fence("vega-lite", `{\n  "data": {"values": [{"day": "Mon", "n": 3}]},\n  "mark": "bar",\n}`, "    "),
  `  text "{#count}"`,
  fence("js", `set("count", 1)\nconst x = missing.value`, "  "),
].join("\n")

// attempt 2: the reserved word is gone but palette still gets a vec2; the chart parses but reads a field the rows don't have
const HALF = [
  `card "Half fixed" w:[480px]`,
  `  shader h:[140px]`,
  fence("wgsl", `fn frag(uv: vec2f) -> vec4f {\n  let p = centered(uv);\n  let amt = 0.5;\n  return vec4f(palette(p) * amt, 1.0);\n}`, "    "),
  `  canvas h:[120px]`,
  fence("js", `frame(t => {\n  clear("surface")\n  circle(w / 2, h / 2, 20 + 10 * Math.sin(t), "accent")\n})`, "    "),
  `  chart h:[140px]`,
  fence("vega-lite", `{\n  "data": {"values": [{"day": "Mon", "n": 3}, {"day": "Tue", "n": 5}]},\n  "mark": "bar",\n  "encoding": {"x": {"field": "day", "type": "nominal"}, "y": {"field": "count", "type": "quantitative"}}\n}`, "    "),
  `  text "{#count}"`,
  fence("js", `set("count", 1)`, "  "),
].join("\n")

// attempt 3: clean
const FIXED = HALF.replace(`"Half fixed"`, `"Fixed"`).replace("palette(p)", "palette(length(p))").replace(`"field": "count"`, `"field": "n"`)

/** Install a scripted model: turn i streams texts[min(i, last)] in small chunks, and every request is kept. */
async function script(cdp: CDP, texts: string[]) {
  await cdp.eval(`(() => {
    const texts = ${JSON.stringify(texts)}
    window.__reqs = []
    window.__shorthand.setGenerator(async function* (req) {
      const text = texts[Math.min(window.__reqs.length, texts.length - 1)]
      window.__reqs.push(JSON.parse(JSON.stringify(req)))
      for (let i = 0; i < text.length; i += 24) {
        await new Promise((r) => setTimeout(r, 4))
        yield text.slice(i, i + 24)
      }
    })
  })()`)
}

async function run(cdp: CDP, prompt: string) {
  await cdp.eval(`window.__shorthand.live(${JSON.stringify(prompt)})`)
  return cdp.eval<any>(`({ run: window.__shorthand.liveRun, reqs: window.__reqs, errors: window.__shorthand.escapeErrors(),
    outbox: [...document.querySelectorAll("#outbox .ev-error pre")].map((p) => JSON.parse(p.textContent)),
    boxes: [...document.querySelectorAll(".sh-escape-error")].map((b) => ({ text: b.textContent, shown: getComputedStyle(b).fontSize !== "0px" })),
    repairing: document.querySelector("#stage").classList.contains("repairing"),
    chip: document.querySelector("#repair .chip-repair")?.dataset.kind ?? null,
    chipText: document.querySelector("#repair")?.textContent ?? "",
    retry: !!document.querySelector("#repair-again") })`)
}

const chrome = await launchChrome()
try {
  const cdp = chrome.cdp
  await cdp.send("Runtime.enable")
  await cdp.send("Page.enable")
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })
  await cdp.send("Page.navigate", { url: `${URL_}/#live` })
  await cdp.waitFor(`!!window.__shorthand && document.readyState === "complete"`)
  const gpu = await cdp.eval(`(async () => !!(navigator.gpu && await navigator.gpu.requestAdapter()))()`)
  if (!gpu) fail("this Chrome has no WebGPU adapter, so shader errors can't be checked")

  console.log("every block broken, then half fixed, then fixed")
  await script(cdp, [BROKEN, HALF, FIXED])
  const a = await run(cdp, "a widget with every kind of escape")
  const first = a.run.attempts[0]?.errors ?? []
  const by = (b: string, errs = first) => errs.find((e: any) => e.block === b)
  check(first.length === 4, "attempt 1: four structured errors, one per block", first)
  for (const e of first) check(typeof e.nodeId === "string" && typeof e.message === "string" && e.message && typeof e.nodeLine === "number", `${e.block}: { block, nodeId, line, nodeLine, message }`, e)
  const sh = by("shader")
  check(sh && sh.line === 3 && /reserved/i.test(sh.message), "shader: WGSL compile error, reserved word, at its line in the fence (3)", sh)
  const cv = by("canvas")
  check(cv && cv.line === 3 && /fill is not a function/.test(cv.message), "canvas: the thrown TypeError, at line 3", cv)
  const lg = by("logic")
  check(lg && lg.line === 2 && /undefined/.test(lg.message), "logic: the thrown error, at line 2", lg)
  const ch = by("chart")
  check(ch && ch.line === 4 && /JSON/.test(ch.message), "chart: the JSON parse error, at line 4", ch)
  const r1 = a.reqs[1]
  check(r1 && r1.previous && r1.previous.includes("Broken on purpose") && r1.errors?.length === 4, "turn 2 carries the widget it wrote and all four errors", r1 && { previous: !!r1.previous, n: r1.errors?.length })
  check(r1?.errors?.every((e: any) => typeof e.source === "string" && e.source.length > 0), "each error goes back with its block's source")
  check(a.outbox.some((o: any) => o.event === "ui.escape_error" && o.block === "shader"), "errors land in the agent outbox as ui.escape_error", a.outbox.slice(0, 2))
  const second = a.run.attempts[1]?.errors ?? []
  check(by("shader", second) && /palette|f32|vec2/.test(by("shader", second).message), "attempt 2: the new shader error (palette's argument type) is caught", second)
  check(by("chart", second) && /count/.test(by("chart", second).message), "attempt 2: a chart field the data doesn't have is an error", by("chart", second))
  check(second.length === 2, "attempt 2: only those two fail", second.map((e: any) => e.block))
  check(a.run.attempts.length === 3 && a.run.outcome === "repaired", "loop stops on the first clean render (3 turns, 2 repairs)", { n: a.run.attempts.length, outcome: a.run.outcome })
  check(a.errors.length === 0 && a.boxes.length === 0, "final render has no escape errors", a.errors)
  check(a.chip === "fixed" && !a.repairing, `UI says it fixed itself ("${a.chipText.trim()}")`, a.chip)

  console.log("a model that never fixes it")
  await script(cdp, [BROKEN])
  const b = await run(cdp, "never fixed")
  check(b.reqs.length === 4, "stops at the cap: 1 turn + 3 repairs", b.reqs.length)
  check(b.run.outcome === "failed", "outcome is failed", b.run.outcome)
  check(b.errors.length === 4, "the final errors stay available to the agent", b.errors.length)
  check(!b.repairing && b.boxes.length >= 3 && b.boxes.every((x: any) => x.shown), "the final errors show in the render (not the quiet repairing note)", b.boxes)
  check(b.chip === "failed" && b.retry, `UI says it gave up, with a retry ("${b.chipText.trim()}")`, b.chip)
} catch (e) {
  fail(String(e))
} finally {
  await chrome.close()
}
console.log(failed ? `\n${failed} failed` : "\nescape errors round-trip and the repair loop works")
process.exit(failed ? 1 : 0)
