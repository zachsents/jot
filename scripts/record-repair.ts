// A recording of live self-repair, with real Claude: a deliberately broken widget (four failing blocks)
// streams into the harness, the failing blocks show a quiet "fixing" state, and the model's block-only
// repairs land. Needs the dev server with /api live (bun server/serve.ts behind vite).
//   JOT_URL=http://127.0.0.1:5179 bun scripts/record-repair.ts      writes docs/media/repair.mp4
import { join } from "node:path"
import { BROKEN, RUNS } from "../bench/live"
import { Driver } from "./drive"
import { Recorder } from "./record"

const out = join(new URL("..", import.meta.url).pathname, "docs/media/repair.mp4")
const run = RUNS.find((r) => r.id === "broken")!
const d = await Driver.open({ width: 640, height: 720 })
try {
  const rec = await Recorder.start(d.cdp, 1280, 1440)
  await Bun.sleep(500)
  const res = await d.eval<any>(`jot.live(${JSON.stringify(run.prompt)}, ${JSON.stringify({ model: run.model, first: BROKEN })}).then(r => ({ status: r.status?.phase ?? r.status, attempts: r.attempts.length, ms: r.ms }))`)
  await Bun.sleep(2500)
  console.log(`repair.mp4 ${JSON.stringify(res)}: ${await rec.save(out)} frames`)
} finally {
  await d.close()
}
