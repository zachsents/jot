// Resin Saturn (one template, three states): idle, the camera asks the picture route every 8 s for camera with no args
// (Switch's Feed has none) and the status line lies on the picture; offline or printing, no camera at all (nothing
// polls) and the line stands alone. A data update from the host moves between the two.
import type { Driver } from "../../../scripts/drive"

type T = (name: string, ok: boolean, detail?: unknown) => void

const FRAME = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><rect width="16" height="9" fill="#333"/></svg>`)}`

export default async function (d: Driver, t: T, { source, data }: { source: string; data: any }) {
  const ev = <X = any>(js: string) => d.eval<X>(js)
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  /** what shows: the camera, and each visible line (on the picture or not) */
  const shown = () =>
    ev<{ feed: boolean; live: boolean; lines: { text: string; onPicture: boolean }[] }>(`(() => {
      const vis = (el) => !!el && el.getClientRects().length > 0
      const f = document.querySelector(".jot-feed")
      return { feed: vis(f), live: !!f?.hasAttribute("data-live"), lines: [...document.querySelectorAll(".jot-text")].filter(vis).map(e => ({ text: e.textContent, onPicture: !!e.closest(".jot-feed-plate") })) }
    })()`)
  const asks = () => ev<number>("window.asked.length")

  const idle = async (line: string, label: string) => {
    const ok = await d.waitFor("window.asked.length > 0", 6000)
    const asked = ok ? await ev("window.asked[0]") : null
    t(`${label}: the camera asks the picture route for camera, no args`, asked?.tool === "camera" && same(asked.args, {}), asked)
    await d.waitFor(`!!document.querySelector(".jot-feed[data-live]")`, 4000)
    const s = await shown()
    t(`${label}: the frame is drawn, the line on the picture (once)`, s.feed && s.live && same(s.lines, [{ text: line, onPicture: true }]), s)
    const n = await asks()
    await Bun.sleep(2500)
    t(`${label}: polled every 8 s (no second ask within 2.5 s)`, (await asks()) === n, await asks())
  }
  const quiet = async (line: string, label: string) => {
    const n = await asks()
    // past a whole poll (8 s) since the camera last asked, or a moment when it never did
    const since = await ev<number>("Date.now() - (window.asked.at(-1)?.at ?? 0)")
    await Bun.sleep(Math.max(1500, 9000 - since))
    const s = await shown()
    t(`${label}: no camera, nothing polls (${n ? "past a whole 8 s poll" : "nothing asked since it was drawn"})`, !s.feed && (await asks()) === n, { s, asks: await asks() })
    const top = await ev<number>(`(() => { const t = [...document.querySelectorAll(".jot-text")].find(e => e.getClientRects().length); return t ? Math.round(t.getBoundingClientRect().top - document.querySelector(".jot-root").getBoundingClientRect().top) : -1 })()`)
    t(`${label}: the line alone, at the top`, same(s.lines, [{ text: line, onPicture: false }]) && top === 0, { s, top })
  }

  try {
    await ev(`(window.asked = [], jot.setPicture((req) => { window.asked.push({ ...req, at: Date.now() }); return Promise.resolve({ url: ${JSON.stringify(FRAME)} }) }), 1)`)
    await d.render(source, { data })
    if (data.frames.length) {
      await idle(data.line, `"${data.line}"`)
      // a print starts: the extension sends no frames, so the camera goes and only the line is left
      await ev(`(jot.setData({ line: "Saturn · printing · 1/2400", frames: [] }), 1)`)
      await quiet("Saturn · printing · 1/2400", "then printing (data update)")
    } else {
      await quiet(data.line, `"${data.line}"`)
      // idle again: one frame item, so the camera comes back and the line moves onto it
      await ev(`(window.asked = [], jot.setData({ line: "Saturn · idle", frames: [{ id: "saturn" }] }), 1)`)
      await idle("Saturn · idle", "then idle (data update)")
    }
  } finally {
    await ev(`(jot.setTool(null), jot.setPicture(null), 1)`)
  }
}
