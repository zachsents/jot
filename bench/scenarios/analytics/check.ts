import { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

const arr = (d: Driver) => d.eval<string>(`document.querySelector(".jot-stat-value").textContent`)
const chart = (d: Driver) => d.eval<{ lines: number; points: number; d: string }>(`({ lines: document.querySelectorAll(".jot-chart svg .mark-line.role-mark path").length, points: document.querySelectorAll(".jot-chart svg .mark-symbol.role-mark path").length, d: [...document.querySelectorAll(".jot-chart svg .mark-line.role-mark path")].map(p => p.getAttribute("d")).join() })`)
const brightness = async (d: Driver) => {
  await Bun.sleep(400)
  await d.eval(`document.querySelector(".jot-shader").id = "hero"`)
  return (await d.pixels("#hero")).mean
}
const settle = async (d: Driver) => {
  await d.eval("new Promise(r => setTimeout(r, 500))")
  await d.frames(2)
}

export default async function (d: Driver, t: T) {
  await settle(d)
  const s0 = await d.state()
  t("logic derives a 24-month forecast (12 actual, 12 projected)", s0.forecast?.length === 24 && s0.forecast[23].kind === "Projected" && s0.forecast[23].revenue === Math.round(32400 * 1.04 ** 12), JSON.stringify(s0.forecast?.at(-1)))
  t("the derived run rate shows in the stat", (await arr(d)) === "$0.51M", await arr(d))
  const c0 = await chart(d)
  t("the Vega-Lite chart draws two series and 24 points", c0.lines === 2 && c0.points === 24, JSON.stringify({ lines: c0.lines, points: c0.points }))
  t("the table lists every month", (await d.eval(`document.querySelectorAll(".jot-tbody > .jot-tr").length`)) === 24 && (await d.eval(`document.querySelectorAll('jot-table-grid .jot-badge').length`)) === 24)

  // the slider from the keyboard
  const lit = await brightness(d)
  await d.focus('input[role="slider"]')
  await d.key("Home")
  await settle(d)
  t("Home sets growth to 0 and the projection goes flat", (await d.state()).growth === 0 && (await arr(d)) === "$0.39M" && (await d.state()).forecast[23].revenue === 32400, `${(await d.state()).growth} ${await arr(d)}`)
  const dim = await brightness(d)
  t("the shader is bound to the slider: 0% growth dims the hero", dim < lit - 4, `${lit.toFixed(1)} -> ${dim.toFixed(1)}`)
  const c1 = await chart(d)
  t("the chart redraws the projection", c1.d !== c0.d && c1.points === 24)
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  t("arrows step by 0.5", (await d.state()).growth === 1, (await d.state()).growth)
  await d.key("End")
  await settle(d)
  const bright = await brightness(d)
  t("End sets 15%: the run rate and the hero climb", (await d.state()).growth === 15 && (await arr(d)) === "$1.08M" && bright > dim + 4, `${await arr(d)} ${bright.toFixed(1)}`)

  // the slider with the pointer: press on the track a quarter of the way along
  const box = await d.center("ui-slider-track")
  await d.clickAt(box.x - box.w / 4, box.y)
  await settle(d)
  const g = (await d.state()).growth
  t("a press on the track sets the growth there", g > 3 && g < 4.5, g)

  // the table sorts by projected revenue
  await d.click('jot-table-cell[row="0"][col="1"]')
  await d.click('jot-table-cell[row="0"][col="1"]')
  const top = await d.eval<string>(`document.querySelector('.jot-tbody > .jot-tr jot-table-cell[col="0"]').textContent.trim()`)
  t("sorting Revenue descending puts the last projected month first", (await d.state()).by === "-revenue" && top === "2027-12", `${(await d.state()).by} ${top}`)
}
