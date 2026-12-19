// Record live mode in headless Chrome (the page only, no desktop): the model writing a widget, any escaped
// block failing and going back to it, and the fixed render. Writes an mp4 of the run and a png of the end.
//
//   bun scripts/record-live.ts [url] [out-prefix]
//   PROMPT="…" MODEL=anthropic/claude-sonnet-5.5 REQUIRE_REPAIR=1 TRIES=6 bun scripts/record-live.ts
//
// REQUIRE_REPAIR keeps a run only if an escaped block failed and was fixed (up to TRIES runs).
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { launchChrome } from "./chrome"

const URL_ = process.argv[2] ?? "http://localhost:4795"
const OUT = process.argv[3] ?? "docs/media/live-repair"
const PROMPT = process.env.PROMPT ?? "make the most complex widget you can"
const MODEL = process.env.MODEL ?? "anthropic/claude-sonnet-5.5"
const REQUIRE = !!process.env.REQUIRE_REPAIR
const TRIES = Number(process.env.TRIES ?? (REQUIRE ? 6 : 1))
const W = 1440
const H = 900

for (let attempt = 1; attempt <= TRIES; attempt++) {
  const chrome = await launchChrome({ width: W, height: H })
  const frames = mkdtempSync(join(process.env.HOME!, "scratch", "record-live-"))
  const shots: { file: string; t: number }[] = []
  try {
    const cdp = chrome.cdp
    await cdp.send("Page.enable")
    await cdp.send("Runtime.enable")
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false })
    await cdp.send("Page.navigate", { url: `${URL_}/#live` })
    await cdp.waitFor(`!!window.__shorthand && document.readyState === "complete"`)
    await Bun.sleep(800)
    cdp.on("Page.screencastFrame", (p) => {
      const file = join(frames, `f${String(shots.length).padStart(5, "0")}.jpg`)
      writeFileSync(file, Buffer.from(p.data, "base64"))
      shots.push({ file, t: p.metadata.timestamp })
      cdp.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {})
    })
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 85, maxWidth: W, maxHeight: H, everyNthFrame: 1 })
    // type the prompt the way a visitor would, then press Write it
    await cdp.eval(`(() => { const p = document.querySelector("#prompt"); p.value = ""; p.focus(); document.querySelector("#model").value = ${JSON.stringify(MODEL)} })()`)
    for (const ch of PROMPT) {
      await cdp.send("Input.insertText", { text: ch })
      await Bun.sleep(35)
    }
    await Bun.sleep(500)
    await cdp.eval(`window.__shorthand.live(${JSON.stringify(PROMPT)}, ${JSON.stringify(MODEL)})`)
    await Bun.sleep(2500)
    await cdp.send("Page.stopScreencast")
    const run = await cdp.eval<any>(`window.__shorthand.liveRun`)
    const summary = run.attempts.map((a: any) => a.errors.map((e: any) => `${e.block} L${e.line ?? "?"}: ${e.message.slice(0, 100)}`))
    console.log(`run ${attempt}: ${run.outcome}, ${run.attempts.length - 1} repairs`, JSON.stringify(summary))
    if (REQUIRE && run.outcome !== "repaired") continue
    // the final widget, full page
    mkdirSync(join(OUT, ".."), { recursive: true })
    const png = await cdp.send("Page.captureScreenshot", { format: "png" })
    writeFileSync(`${OUT}-final.png`, Buffer.from(png.data, "base64"))
    // frames arrive when the page changes: hold each until the next one
    const list = shots.map((s, i) => `file '${s.file}'\nduration ${Math.max(0.01, ((shots[i + 1]?.t ?? s.t + 2) - s.t)).toFixed(3)}`).join("\n") + `\nfile '${shots[shots.length - 1].file}'\n`
    writeFileSync(join(frames, "list.txt"), list)
    const ff = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(frames, "list.txt"), "-vf", `fps=25,scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`, "-c:v", "libx264", "-crf", "26", "-movflags", "+faststart", `${OUT}.mp4`], { stdio: "inherit" })
    if (ff.status !== 0) throw new Error("ffmpeg failed")
    writeFileSync(`${OUT}.json`, JSON.stringify({ prompt: PROMPT, model: MODEL, outcome: run.outcome, attempts: run.attempts }, null, 2))
    console.log(`wrote ${OUT}.mp4, ${OUT}-final.png, ${OUT}.json`)
    process.exitCode = 0
    break
  } finally {
    await chrome.close()
    rmSync(frames, { recursive: true, force: true })
  }
}
