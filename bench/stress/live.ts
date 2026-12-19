// The live parts at scale, in one widget: 60 status lines counting down, 24 running timers and moving progress
// rules, 20-cell meters, 8 camera feeds polled at the fastest rate a feed allows (every 250 ms) from a stand-in picture
// route that answers a new frame every time, 3 models (binary STL, GLB, ASCII STL) and a pick. Then the widget goes
// away and nothing of it keeps running: no picture calls, no frame URLs left unrevoked.
import type { Driver } from "../../scripts/drive"
import type { T } from "../run"

export const id = "live"
export const title = "Live parts at scale: 60 status lines, 24 timers, 8 feeds at 4 fps, 3 models"
export const notes =
  "The picture route is a stand-in that draws a new 160×90 JPEG for every call, so every poll is a frame to decode, show and revoke. Models load the site's demo files (/media)."

const LINES = Array.from({ length: 60 }, (_, i) => ({
  id: `l${i}`,
  label: `Job ${i + 1}`,
  mark: ["running", "needsYou", "done", "warn", ""][i % 5],
  detail: i % 7 === 0 ? "Needs a look" : `Step ${(i % 4) + 1} of 4`,
  alert: i % 7 === 0,
  values: [`${(i * 37) % 100}%`, `${i % 24}h`],
  progress: (i * 13) % 100,
  ends: new Date(Date.now() + (i + 1) * 61_000).toISOString(),
}))
const TIMERS = Array.from({ length: 24 }, (_, i) => ({ id: `t${i}`, label: `Timer ${i + 1}`, left: 600_000 + i * 7_000, elapsed: i * 5_000, at: i * 9_000, of: 400_000, running: true, down: i % 2 === 0 }))
const CAMS = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, printer: `cam${i}`, name: `Camera ${i + 1}` }))

export const SOURCE = `col gap:4 w:[1180px]
  grid min:360 gap:3
    card "Lines"
      col @lines gap:0 h:[360px] scroll
        status ^label mark:^mark detail:^detail alert:^alert values:^values progress:^progress ends:^ends
    card "Timers"
      col @timers gap:1 h:[360px] scroll
        row gap:2
          text ^label grow
          timer left:^left running:^running when:^down
          timer elapsed:^elapsed running:^running unless:^down
        progress at:^at of:^of running:^running
    card "Vitals"
      col gap:3
        meter 72 max:100 "CPU" segments:20 fmt:int suffix:"%"
        meter 31 max:100 "Memory" segments:20 fmt:int suffix:"%"
        meter 95 max:100 "Disk" segments:20 fmt:int suffix:"%" alert
        meter warn normal | warn | critical segments:3 "Pressure"
        pick "A1" swatch:3d7a5a title:"Slot A1" current:PLA args:slot=A1 !set_filament
          segmented #type PLA | PETG | ABS
  grid @cams min:260 gap:3
    feed tool:camera args:printer every:250 label:^name
      text ^name weight:600
  grid min:300 gap:3
    model src:"/media/bracket.stl" name:"Bracket" h:[240px]
    model src:"/media/mug.glb" name:"Mug" h:[240px]
    model src:"/media/nut-ascii.stl" name:"Nut" h:[240px]`

/** Instruments frame URLs and stands in for Switch's picture route: a new frame on every call, per feed in flight. */
const SETUP = `(() => {
  const made = new Set(), live = new Set()
  const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = (b) => { const u = create(b); made.add(u); live.add(u); return u }
  URL.revokeObjectURL = (u) => { live.delete(u); return revoke(u) }
  const cv = new OffscreenCanvas(160, 90), g = cv.getContext("2d")
  window.L = { calls: 0, byNode: {}, flying: {}, most: 0, made, live, n: 0 }
  jot.setPicture(async (req) => {
    const k = req.args?.printer ?? req.node // rows share their template node; the args tell the cameras apart
    L.calls++; L.byNode[k] = (L.byNode[k] ?? 0) + 1
    L.flying[k] = (L.flying[k] ?? 0) + 1; L.most = Math.max(L.most, L.flying[k])
    try {
      const n = L.n++
      g.fillStyle = "hsl(" + ((n * 47) % 360) + " 60% 40%)"; g.fillRect(0, 0, 160, 90)
      g.fillStyle = "#fff"; g.font = "20px sans-serif"; g.fillText(String(n), 10, 50)
      const blob = await cv.convertToBlob({ type: "image/jpeg", quality: 0.7 })
      return { blob, at: Date.now() }
    } finally { L.flying[k]-- }
  })
})()`

export async function run(d: Driver, t: T) {
  await d.eval(SETUP)
  const t0 = Date.now()
  const { report } = await d.render(SOURCE, { data: { lines: LINES, timers: TIMERS, cams: CAMS } })
  const ms = Date.now() - t0
  t("compiles with no warnings", (report.warnings ?? []).length === 0, JSON.stringify((report.warnings ?? []).slice(0, 2)))
  t("renders in under 3 s", ms < 3000, `${ms}ms`)
  t("60 status lines on screen", (await d.eval<number>(`jot.root().querySelectorAll(".jot-status").length`)) === 60)

  // the timers drawn (a timer hidden by when: has no box); the status lines' h:mm countdowns move once a minute, so not those
  const timers = () => d.eval<string[]>(`[...jot.root().querySelectorAll(".jot-timer:not(.jot-status-ends)")].filter(e => e.offsetParent !== null).map(e => e.textContent)`)
  const before = await timers()
  await Bun.sleep(2600)
  const after = await timers()
  const moved = before.filter((x, i) => x !== after[i]).length
  t("every running timer ticks (24 on screen)", before.length === 24 && moved === 24, `${moved} of ${before.length} moved`)

  const pics = await d.eval<number>(`jot.root().querySelectorAll(".jot-feed .jot-feed-picture > img").length`)
  t("all 8 feeds show a frame", pics === 8, `${pics} showing`)
  const by = await d.eval<Record<string, number>>(`L.byNode`)
  const counts = Object.values(by)
  t("each feed is asked at least 5 times in 2.6 s (every 250 ms, one call at a time)", counts.length === 8 && Math.min(...counts) >= 5, JSON.stringify(counts))
  t("never two calls in flight for one feed", (await d.eval<number>(`L.most`)) === 1)
  const live = await d.eval<number>(`L.live.size`)
  const made = await d.eval<number>(`L.made.size`)
  t("frame URLs are revoked as frames are replaced (at most 2 live per feed)", live <= 16, `${live} live of ${made} made`)

  const ready = await d.waitFor(`[...jot.root().querySelectorAll(".jot-model")].every(m => m.dataset.phase === "ready")`, 45000)
  const phases = await d.eval<string[]>(`[...jot.root().querySelectorAll(".jot-model")].map(m => m.dataset.phase)`)
  t("all 3 models load and draw", !!ready && phases.length === 3, JSON.stringify(phases))

  const errs = await d.settledErrors(8000, 1000)
  t("no errors reported", errs.length === 0, JSON.stringify(errs.slice(0, 2)))

  // the widget goes away: nothing of it keeps running
  await d.render(`text "gone"`)
  await Bun.sleep(400)
  const callsThen = await d.eval<number>(`L.calls`)
  await Bun.sleep(1200)
  t("after the widget goes, no feed polls again", (await d.eval<number>(`L.calls`)) === callsThen)
  t("after the widget goes, every frame URL is revoked", (await d.eval<number>(`L.live.size`)) === 0, `${await d.eval<number>(`L.live.size`)} left`)
  t("no console errors", d.logs().length === 0, d.logs().slice(0, 3).join(" | "))
}
