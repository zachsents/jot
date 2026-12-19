// Screencast a headless Chrome page to an mp4 (the page only, no desktop): frames arrive when the page
// changes, each held until the next. Used for the README and site recordings.
//   const rec = await Recorder.start(driver.cdp, 1280, 800); …drive the page…; await rec.save("docs/media/x.mp4")
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawnSync } from "node:child_process"

type CDP = { send(method: string, params?: unknown): Promise<any>; on(event: string, fn: (p: any) => void): void }

export class Recorder {
  private shots: { file: string; t: number }[] = []
  private live = true
  private constructor(
    private cdp: CDP,
    private dir: string,
    private w: number,
    private h: number,
  ) {}

  static async start(cdp: CDP, w: number, h: number) {
    const dir = mkdtempSync(join(process.env.JOT_TMP ?? tmpdir(), "jot-rec-"))
    const r = new Recorder(cdp, dir, w, h)
    cdp.on("Page.screencastFrame", (p) => {
      if (!r.live) return
      const file = join(dir, `f${String(r.shots.length).padStart(5, "0")}.jpg`)
      writeFileSync(file, Buffer.from(p.data, "base64"))
      r.shots.push({ file, t: p.metadata.timestamp })
      cdp.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {})
    })
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: w * 2, maxHeight: h * 2, everyNthFrame: 1 })
    return r
  }

  /** Stop and write the mp4 (h264, yuv420p, faststart). Returns the number of frames. */
  async save(out: string, opts: { tail?: number } = {}) {
    await this.cdp.send("Page.stopScreencast").catch(() => {})
    this.live = false
    try {
      if (!this.shots.length) throw new Error("no frames arrived")
      const s = this.shots
      const list =
        s.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.01, (s[i + 1]?.t ?? f.t + (opts.tail ?? 1.5)) - f.t).toFixed(3)}`).join("\n") + `\nfile '${s[s.length - 1].file}'\n`
      writeFileSync(join(this.dir, "list.txt"), list)
      const vf = `fps=30,scale=${this.w}:${this.h}:force_original_aspect_ratio=decrease,pad=${this.w}:${this.h}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`
      const ff = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(this.dir, "list.txt"), "-vf", vf, "-c:v", "libx264", "-crf", "24", "-movflags", "+faststart", out], { stdio: "inherit" })
      if (ff.status !== 0) throw new Error("ffmpeg failed")
      return s.length
    } finally {
      rmSync(this.dir, { recursive: true, force: true })
    }
  }
}
