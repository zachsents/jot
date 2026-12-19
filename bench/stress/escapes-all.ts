// Every escape hatch in one widget: WGSL shader, canvas script, Vega-Lite chart, logic, scoped CSS,
// sanitized HTML, raw IR JSON and a data fence, all bound to the same state.
import { Driver } from "../../scripts/drive"
import type { T } from "../run"
export const id = "escapes"
export const title = "All escape hatches in one widget"

export const SOURCE = `card "Every escape" w:[520px]
  data @pts
    \`\`\`json
    [{"x": 1, "y": 3}, {"x": 2, "y": 5}, {"x": 3, "y": 2}, {"x": 4, "y": 6}, {"x": 5, "y": 4}]
    \`\`\`
  shader h:[160px]
    \`\`\`wgsl
    fn frag(uv: vec2f) -> vec4f {
      let p = centered(uv);
      let r = length(p);
      let a = atan2(p.y, p.x);
      let rings = sin(r * 18.0 - u.time * 2.0 * u.speed) * 0.5 + 0.5;
      let spokes = sin(a * 9.0 + u.time * u.speed) * 0.5 + 0.5;
      let col = palette(r * 0.8 + spokes * 0.3 + u.time * 0.2 * u.speed) * (0.35 + 0.65 * rings * spokes);
      return vec4f(col * smoothstep(1.4, 0.1, r), 1.0);
    }
    \`\`\`
  slider #speed 0..3 =1 step:0.1 "Speed"
  canvas h:[120px]
    \`\`\`js
    frame(t => {
      clear("surface")
      grid(20, "line")
      for (let i = 0; i < 12; i++) circle(20 + i * 38, h / 2 + Math.sin(t * state.speed + i) * 30, 8, hsl(i * 30))
    })
    \`\`\`
  chart @pts h:[140px]
    \`\`\`vega-lite
    {"mark": {"type": "line", "point": true}, "encoding": {"x": {"field": "x", "type": "quantitative"}, "y": {"field": "y", "type": "quantitative"}}}
    \`\`\`
  text "ticks: {#ticks}" #label
  \`\`\`js
  set("ticks", 0)
  every(200, () => set("ticks", state.ticks + 1))
  \`\`\`
  \`\`\`css
  .jot-card { outline: 3px solid rgb(255, 0, 128); }
  \`\`\`
  \`\`\`html
  <p class="raw">raw <b>html</b><script>window.__pwned = 1</script><img src=x onerror="window.__pwned = 2"></p>
  \`\`\`
  \`\`\`json
  {"type": "badge", "text": "from raw IR json", "style": {"base": {"tone": "positive"}}}
  \`\`\`
`

export async function run(d: Driver, t: T) {
  await d.render(SOURCE)
  const errs = await d.settledErrors(10000, 1500)
  // the html block carries a script and an onerror on purpose: it must be stripped AND reported back
  const others = errs.filter((e: any) => e.block !== "html")
  t("no escaped-block errors (besides the planted script)", others.length === 0, JSON.stringify(others))
  t("the planted <script> is reported back to the agent", errs.some((e: any) => e.block === "html" && /script/.test(e.message)), JSON.stringify(errs))
  const sh = await d.pixels(".jot-shader")
  t("shader draws a real frame", Driver.notFlat(sh), `${sh.colors} colors, spread ${sh.spread}`)
  const cv = await d.pixels(".jot-canvas")
  t("canvas draws", cv.colors >= 8, `${cv.colors} colors`)
  t("chart draws", await d.eval<boolean>(`!!jot.root().querySelector(".jot-chart svg, .jot-chart canvas")`))
  await Bun.sleep(800)
  const ticks = Number((await d.state()).ticks)
  t("logic ticks state", ticks >= 3, `ticks ${ticks}`)
  t("scoped CSS applies inside the widget", await d.eval<boolean>(`getComputedStyle(jot.root().querySelector(".jot-card")).outlineColor === "rgb(255, 0, 128)"`))
  t("scoped CSS stays inside the widget", await d.eval<boolean>(`(() => { const x = document.createElement("div"); x.className = "jot-card"; document.body.append(x); const ok = getComputedStyle(x).outlineColor !== "rgb(255, 0, 128)"; x.remove(); return ok })()`))
  t("HTML renders, sanitized (no script, no handlers)", await d.eval<boolean>(`!!jot.root().querySelector(".raw b") && !window.__pwned && !jot.root().querySelector(".jot-html script, [onerror]")`))
  t("raw IR JSON renders as a node", await d.eval<boolean>(`[...jot.root().querySelectorAll(".jot-badge")].some(b => b.textContent.includes("from raw IR json"))`))
  const s0 = await d.pixels(".jot-shader")
  await d.eval(`jot.renderer.store.set("speed", 3)`)
  await Bun.sleep(400)
  const s1 = await d.pixels(".jot-shader")
  t("shader keeps animating with its slider's state", s0.png !== s1.png)
  t("no console errors", d.logs().length === 0, d.logs().slice(0, 2).join(" | "))
}
