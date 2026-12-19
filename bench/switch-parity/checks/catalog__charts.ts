// Every chart (the catalog's nine charts and two Meters, wide data as Switch sends it: labels + series, slices,
// points, values). Switch charts only hover; what's checked is that each draws what its props say: stacked and
// horizontal bars, prefix/suffix units, a null breaking a line, x tick words, max and the red limit rule, axis
// titles, and the meters' figures.
import type { Driver } from "../../../scripts/drive"

const CHARTS = `[...document.querySelectorAll(".jot-dchart")].map(e => ({
  type: e.className.split(" ")[1].replace("jot-dchart-", ""), state: e.dataset.state, label: e.getAttribute("aria-label"),
  axis: [...e.querySelectorAll(".role-axis-label text")].map(t => t.textContent), legend: [...e.querySelectorAll(".role-legend-label text")].map(t => t.textContent),
  titles: [...e.querySelectorAll(".role-axis-title text")].map(t => t.textContent), h: Math.round(e.querySelector(".jot-dchart-host").getBoundingClientRect().height),
  bars: [...e.querySelectorAll("g.mark-rect.role-mark path")].map(p => { const b = p.getBBox(); return [Math.round(b.width), Math.round(b.height)] }),
  lines: [...e.querySelectorAll("g.mark-line.role-mark path")].map(p => (p.getAttribute("d").match(/M/g) || []).length),
  rule: !!e.querySelector("g.mark-rule.role-mark"), arcs: e.querySelectorAll("g.mark-arc path").length, points: e.querySelectorAll("g.mark-symbol.role-mark path").length,
}))`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  await d.waitFor(`[...document.querySelectorAll(".jot-dchart")].length === 9 && [...document.querySelectorAll(".jot-dchart")].every(c => c.dataset.state === "ok")`, 10000)
  const c = await d.eval<any[]>(CHARTS)
  const [bar, hbar, line, area, spark, donut, scatter, hist, heat] = c
  t("all nine charts draw", c.length === 9 && c.every((x) => x.state === "ok") && c.map((x) => x.type).join() === "bars,bars,lines,area,sparkline,donut,scatter,histogram,heatmap", c.map((x) => [x.type, x.state]))
  t("bars: /months by /revenue's Shop and Custom, stacked (2 per month), $ on the values, 180 px", bar.legend.join() === "Shop,Custom" && bar.axis.slice(0, 4).join() === "Sep,Oct,Nov,Dec" && bar.axis.includes("$8,000") && bar.bars.length === 8 && bar.h === 180, bar)
  t("horizontal bars: the filaments down the side, the bars run across, ' kg' on the values", hbar.axis.slice(-4).join() === "PLA,PETG,ASA,TPU" && hbar.axis.includes("12 kg") && hbar.bars.length === 4 && hbar.bars.every(([w, h]: number[]) => w > h || w < 40), hbar)
  t("lines: CPU and GPU over /hours, x words 12a 6a 12p 6p, % up to max 100, the red limit rule (90)", line.legend.join() === "CPU,GPU" && line.axis.slice(0, 4).join() === "12a,6a,12p,6p" && line.axis.at(-1) === "100%" && line.rule && /limit 90%/.test(line.label), line)
  t("lines: CPU's null breaks its line (two runs), GPU's is whole", line.lines[0] === 2 && line.lines[1] === 1, line.lines)
  t("area: one series up to 100%, 64 px tall", area.axis.at(-1) === "100%" && area.h === 64, area)
  t("sparkline: a line with no axes", spark.lines.length === 1 && spark.axis.length === 0, spark)
  t("donut: four slices named in its legend", donut.arcs === 4 && donut.legend.join() === "Rent,Food,Travel,Other", donut)
  t("scatter: PLA and PETG points, axes titled Nozzle °C and Strength MPa", scatter.points === 6 && scatter.legend.join() === "PLA,PETG" && scatter.titles.join() === "Nozzle °C,Strength MPa", scatter)
  t("histogram: the print hours binned, ' h' on the bins", hist.bars.length >= 3 && hist.axis.some((a: string) => /^2(\.0+)? h$/.test(a)), hist)
  t("heatmap: a square per day of /days (48)", heat.bars.length === 48, heat.bars.length)
  const meters = await d.eval<string[]>(`[...document.querySelectorAll(".jot-meter-field")].map(m => m.innerText.replace(/\\s+/g, " ").trim())`)
  t("meters: Disk with its share (90%), Budget with its $ figure", JSON.stringify(meters) === JSON.stringify(["Disk 90%", "Budget $1,240"]), meters)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
