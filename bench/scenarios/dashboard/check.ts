import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

const tiles = (d: Driver) => d.eval<string[]>(`[...document.querySelectorAll(".jot-stat")].map(s => s.querySelector(".jot-stat-label").textContent + "=" + s.querySelector(".jot-stat-value").textContent + " " + s.querySelector(".jot-stat-delta").textContent)`)
const charts = (d: Driver) => d.eval<string[]>(`[...document.querySelectorAll(".jot-dchart")].map(e => e.getAttribute("aria-label"))`)
const marks = (d: Driver) => d.eval<{ area: number; bars: number; d: string; h: string }>(`({ area: document.querySelectorAll(".jot-dchart svg .mark-area path").length, bars: document.querySelectorAll(".jot-dchart svg .mark-rect path").length, d: document.querySelector(".jot-dchart svg .mark-area path")?.getAttribute("d") ?? "", h: [...document.querySelectorAll(".jot-dchart svg .mark-rect path")].map(p => p.getAttribute("d")).join() })`)
const settle = async (d: Driver) => {
  await d.settledErrors(6000, 400)
  await Bun.sleep(300)
}

export default async function (d: Driver, t: T) {
  let tl = await tiles(d)
  t("four stat tiles for the default 30d range", tl.length === 4 && tl[0] === "Revenue=$48.2k +12.4%" && (await d.state()).range === "30d", tl.join(" | "))
  const tones = await d.eval<string[]>(`[...document.querySelectorAll(".jot-stat-delta")].map(e => e.dataset.tone)`)
  t("deltas carry a tone", tones.every((x) => x === "positive"), tones.join())
  const m0 = await marks(d)
  t("the area chart and the bar chart draw marks", m0.area === 1 && m0.d.length > 50 && m0.bars === 5, JSON.stringify({ area: m0.area, bars: m0.bars }))
  t("charts are described images (30 days, 5 channels)", (await charts(d)).join() === "Area chart of revenue by day, 30 points,Bar chart of signups by channel, 5 points", (await charts(d)).join())

  // the range control: a click on 7d
  await d.click('ui-segmented-control-item[value="7d"]')
  await settle(d)
  tl = await tiles(d)
  const m1 = await marks(d)
  t("a click on 7d switches the range", (await d.state()).range === "7d" && (await d.eval(`document.querySelector('ui-segmented-control-item[value="7d"]').getAttribute("aria-checked")`)) === "true")
  t("7d: the tiles filter to that range", tl.length === 4 && tl[0] === "Revenue=$12.4k +8.1%" && tl[2] === "Conversion=3.2% -0.4%", tl.join(" | "))
  t("7d: a falling metric turns its delta danger", (await d.eval(`document.querySelectorAll(".jot-stat-delta")[2].dataset.tone`)) === "danger")
  t("7d: both charts redraw with the filtered rows", (await charts(d))[0].endsWith("7 points") && m1.d !== m0.d && m1.h !== m0.h && m1.bars === 5, (await charts(d)).join())

  // the range control from the keyboard: one tab stop, arrows move and select
  await d.focus('ui-segmented-control-item[tabindex="0"]')
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  await settle(d)
  const a = await d.active()
  t("arrow keys move to 90d and select it", (await d.state()).range === "90d" && a?.role === "radio" && a.value === "90d", JSON.stringify(a))
  tl = await tiles(d)
  t("90d: tiles and the revenue chart follow", tl[0] === "Revenue=$131k +21.7%" && (await charts(d))[0].endsWith("13 points"), tl[0] + " " + (await charts(d))[0])

  const feed = await d.eval<{ role: string; items: string[] }>(`({ role: document.querySelector("ui-timeline").getAttribute("role"), items: [...document.querySelectorAll("ui-timeline-item")].map(i => i.querySelector(".jot-tl-title").textContent + ":" + (i.getAttribute("status") ?? i.dataset.tone)) })`)
  t("recent activity is a list of 4 events with their status", feed.role === "list" && feed.items.length === 4 && feed.items[2] === "Payout scheduled:current" && feed.items[3] === "Payment failed:danger", JSON.stringify(feed))
}
