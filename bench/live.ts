// Live runs with real Claude in headless Chrome: a model writes Jot, it streams into the renderer, every
// escaped block runs for real, and failures go back for block-only repairs (capped). One run starts from a
// deliberately broken widget (four failing blocks) so the repair turns are the model's own.

import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { Driver } from "../scripts/drive"

const root = new URL("..", import.meta.url).pathname
const dir = join(root, "bench/results/live")

export const BROKEN = `card "Broken on purpose" w:[460px]
  shader h:[180px]
    \`\`\`wgsl
    fn frag(uv: vec2f) -> vec4f {
      let auto = 0.5;
      let p = centered(uv);
      return vec4f(palette(p), auto);
    }
    \`\`\`
  canvas h:[140px]
    \`\`\`js
    frame(t => {
      clear()
      ellipse(w / 2, h / 2, 40, 20, "accent")
    })
    \`\`\`
  data @rows
    \`\`\`json
    [{"m": "Jan", "v": 3}, {"m": "Feb", "v": 5}, {"m": "Mar", "v": 4}]
    \`\`\`
  chart @rows h:[140px]
    \`\`\`vega-lite
    {"mark": "bar", "encoding": {"x": {"field": "month", "type": "nominal"}, "y": {"field": "v", "type": "quantitative"},}}
    \`\`\`
  \`\`\`js
  every(500, () => set("n", state.n.toFixed(1) + 1))
  \`\`\`
`

export const RUNS = [
  { id: "broken", title: "Deliberately broken widget (4 failing blocks), repaired by the model", model: "anthropic/claude-sonnet-5.5", prompt: "A small widget with a shader, a canvas drawing, a bar chart of monthly values and a ticking counter.", first: BROKEN },
  { id: "complex", title: "\"The most complex widget you can make\"", model: "anthropic/claude-opus-5.5", prompt: "Make the most complex widget you can: a WGSL shader hero bound to sliders, a Vega-Lite chart over a data collection, a canvas you can draw on, logic that ticks state over time, a sortable typeahead list, tabs, a dialog, a toast, and an approval button. Use as much of the vocabulary as fits in one coherent mission-control style widget." },
  { id: "settings", title: "Settings panel", model: "anthropic/claude-sonnet-5.5", prompt: "A settings panel for a laptop: Wi-Fi, Bluetooth, appearance, text size, notifications per app, and a danger zone to erase everything that needs approval." },
  { id: "kanban", title: "Kanban board", model: "anthropic/claude-sonnet-5.5", prompt: "A kanban board with three columns where cards can be dragged between columns and reordered, with a way to add a card." },
  { id: "aurora", title: "Shader hero", model: "anthropic/claude-sonnet-5.5", prompt: "An animated aurora shader hero with speed and color sliders, and a title over it." },
]

export async function runLive() {
  mkdirSync(dir, { recursive: true })
  const out: any[] = []
  for (const run of RUNS) {
    if (process.env.LIVE && run.id !== process.env.LIVE) continue
    const d = await Driver.open({ width: 1280, height: 1000 })
    try {
      const r = await d.eval(`jot.live(${JSON.stringify(run.prompt)}, ${JSON.stringify({ model: run.model, first: run.first })})`)
      const retries = r.status.kind === "repaired" ? r.status.retries : r.status.kind === "failed" ? r.status.retries : 0
      const row = {
        id: run.id,
        title: run.title,
        prompt: run.prompt,
        model: run.model,
        outcome: r.status.kind,
        retries,
        attempts: r.attempts.map((a: any) => ({ errors: a.errors.map((e: any) => ({ block: e.block, line: e.line, nodeLine: e.nodeLine, message: e.message })), ms: a.ms })),
        errorsShown: r.errorsShown,
        ms: r.ms,
      }
      writeFileSync(join(dir, `${run.id}.jot`), r.source)
      writeFileSync(join(dir, `${run.id}.json`), JSON.stringify({ ...row, turns: r.attempts.map((a: any) => ({ text: a.text, errors: a.errors, ms: a.ms })) }, null, 1))
      await d.shot(join(dir, `${run.id}.png`), ".jot-root")
      console.log(`live ${run.id}: ${row.outcome} after ${retries} repairs (${(row.ms / 1000).toFixed(1)}s)`)
      out.push(row)
    } catch (e) {
      console.log(`live ${run.id}: error ${(e as Error).message}`)
      out.push({ id: run.id, title: run.title, model: run.model, outcome: "error", retries: 0, ms: 0, error: (e as Error).message })
    } finally {
      await d.close()
    }
  }
  return out
}
