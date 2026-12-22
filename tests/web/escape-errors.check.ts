// Every kind of block reports its own failure, with the line in its fence: CSS the browser would drop,
// HTML it would patch up, JSON that doesn't parse, a shader that compiles but paints one flat color, a
// chart that draws nothing. A chart redraws when logic adds rows. An error after the live loop ended
// (a click handler that throws) starts another repair.
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

const d = await Driver.open()
const errs = async (src: string, data?: Record<string, unknown[]>) => {
  await d.render(src, { data })
  return (await d.settledErrors(9000, 3200)) as { block: string; line?: number; message: string }[]
}
try {
  // CSS
  let e = await errs("card \"x\"\n  text \"hi\"\n```css\n.jot-card { colr: red; }\n.jot-text { padding: 4 px; }\n:::bad { color: red }\n```")
  const css = e.find((x) => x.block === "style")
  check("css: an unknown property is an error with its line", !!css && /colr/.test(css.message) && css.line === 1, JSON.stringify(e))
  check("css: a bad value names the property", !!css && /padding/.test(css.message), css?.message)
  check("css: a bad selector is caught", !!css && /selector/.test(css.message), css?.message)
  e = await errs("card\n```css\n.a { color: red;\n```")
  check("css: an unclosed brace is an error", e.some((x) => x.block === "style" && /never closes/.test(x.message)), JSON.stringify(e))
  e = await errs("card \"x\"\n```css\n.jot-card { color: var(--c-accent); border: 1px solid red; }\n@media (max-width: 600px) { .jot-card { padding: 2px } }\n```")
  check("css: valid CSS (vars, @media) is clean", !e.some((x) => x.block === "style"), JSON.stringify(e))
  // HTML
  e = await errs("```html\n<div>\n  <p>hi <b>there</p>\n  <script>alert(1)</script>\n```")
  const html = e.find((x) => x.block === "html")
  check("html: a script is reported", !!html && /script/.test(html.message), JSON.stringify(e))
  check("html: an unclosed tag is reported", !!html && /<div> is never closed|<b>/.test(html.message), html?.message)
  e = await errs("```html\n<p>fine <em>text</em></p><ul><li>a<li>b</ul>\n```")
  check("html: good HTML (optional end tags) is clean", !e.some((x) => x.block === "html"), JSON.stringify(e))
  // JSON and data
  e = await errs('```json\n{ "type": "text",\n  "text": "a" "b" }\n```')
  check("json: a parse error has its line", e.some((x) => x.block === "json" && x.line === 2), JSON.stringify(e))
  e = await errs('```json\n{ "type": "blorp", "text": "a" }\n```')
  check("json: an unknown component type is an error", e.some((x) => x.block === "json" && /blorp/.test(x.message)), JSON.stringify(e))
  e = await errs('data @rows\n  ```json\n  [{ "a": 1 },\n   { "a": 2 ]\n  ```\nlist @rows\n  text ^a')
  check("data: a parse error is the data block's error", e.some((x) => x.block === "data" && x.line === 2), JSON.stringify(e))
  // shaders that paint one flat color
  e = await errs("shader h:[120px]\n  ```wgsl\n  fn frag(uv: vec2f) -> vec4f {\n    return vec4f(0.0, 0.0, 0.0, 1.0);\n  }\n  ```")
  check("shader: solid black is an error", e.some((x) => x.block === "shader" && /solid black/.test(x.message)), JSON.stringify(e))
  e = await errs("shader h:[120px]\n  ```wgsl\n  fn frag(uv: vec2f) -> vec4f {\n    let z = 0.0;\n    return vec4f(uv.x / z * 0.0, 0.2, 0.3, 1.0);\n  }\n  ```")
  check("shader: a NaN or constant color is an error", e.some((x) => x.block === "shader" && /flat color|solid black|nothing/.test(x.message)), JSON.stringify(e))
  e = await errs("shader h:[120px]\n  ```wgsl\n  fn frag(uv: vec2f) -> vec4f {\n    return vec4f(palette(uv.x + u.time * 0.1), 1.0);\n  }\n  ```")
  check("shader: a real gradient is clean", !e.some((x) => x.block === "shader"), JSON.stringify(e))
  // charts
  const spec = '{ "mark": "line", "encoding": { "x": { "field": "t", "type": "quantitative" }, "y": { "field": "kw", "type": "quantitative" } } }'
  e = await errs(`data @energy\n  \`\`\`json\n  []\n  \`\`\`\nchart @energy h:[140px]\n  \`\`\`vega-lite\n  ${spec}\n  \`\`\``)
  check("chart: one that stays empty is an error", e.some((x) => x.block === "chart" && /drew nothing|no rows/.test(x.message)), JSON.stringify(e))
  e = await errs(`data @energy\n  \`\`\`json\n  [{ "t": 1, "watts": 3 }, { "t": 2, "watts": 5 }]\n  \`\`\`\nchart @energy h:[140px]\n  \`\`\`vega-lite\n  ${spec}\n  \`\`\``)
  check("chart: a field the data lacks is an error naming the fields", e.some((x) => x.block === "chart" && /watts/.test(x.message)), JSON.stringify(e))
  e = await errs(`data @energy\n  \`\`\`json\n  []\n  \`\`\`\nchart @energy h:[140px]\n  \`\`\`vega-lite\n  ${spec}\n  \`\`\`\n\`\`\`js\nlet t = 0\nevery(100, () => { t++; push("energy", { t, kw: Math.sin(t / 3) * 4 + 5 }) })\n\`\`\``)
  check("chart: logic filling the rows is clean", !e.some((x) => x.block === "chart"), JSON.stringify(e))
  const marks = await d.eval(`document.querySelectorAll(".jot-chart-host svg path[aria-roledescription='line mark'], .jot-chart-host svg .mark-line path").length`)
  const pts = await d.eval(`(() => { const p = document.querySelector(".jot-chart-host svg .mark-line path"); return p ? p.getAttribute("d").split(/[LM]/).length : 0 })()`)
  const svgHeight = await d.eval(`document.querySelector(".jot-chart-host svg")?.getBoundingClientRect().height`)
  check("chart: the whole requested height includes the axes", svgHeight === 140, svgHeight)
  check("chart: rows pushed by logic redraw the line (not flat)", marks > 0 && pts > 10, `${marks} marks, ${pts} points`)
  // an error after the loop: a click handler that throws starts a repair
  const broken = 'card "Boom"\n  button #go "Go" !boom\n```js\non("boom", () => { throw new Error("handler blew up") })\n```'
  const fixed = 'fix 3\n```js\non("boom", () => set("ok", true))\n```'
  const run = await d.eval(`window.jot.liveScripted(${JSON.stringify([broken, fixed])}).then((r) => r.status.kind)`)
  check("late: the widget starts clean", run === "clean", run)
  await d.click("button")
  await d.waitFor(`window.jot.session.status.kind === "repaired"`, 15000)
  const st = await d.eval(`({ kind: window.jot.session.status.kind, asked: window.jot.scripted.asked.length, err: window.jot.scripted.asked[1]?.errors?.[0]?.message })`)
  check("late: a click handler that throws starts a repair turn", st.asked === 2 && /handler blew up/.test(st.err ?? ""), JSON.stringify(st))
  check("late: the repair lands (status repaired)", st.kind === "repaired", st.kind)
} finally {
  await d.close()
}
done()
