// An agent-made brain view (components form): a heading, a Grid of two house Fields (hours printing; grams used,
// inked as an alert when /low), and a BarChart of the week from wide data (/days and /series), " g" after each value.
import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { data }: { source: string; data: any }) {
  const v = await d.eval<any>(`(() => ({
    title: document.querySelector(".jot-title, h2, h3")?.textContent ?? "",
    fields: [...document.querySelectorAll(".jot-kv-row")].map(r => ({ k: r.querySelector(".jot-kv-label").textContent, v: r.querySelector(".jot-kv-text").textContent, alert: r.hasAttribute("data-alert") })),
    cols: getComputedStyle(document.querySelector(".jot-grid")).gridTemplateColumns.split(" ").length,
    bars: document.querySelectorAll(".jot-dchart svg .mark-rect.role-mark path").length,
    yAxis: [...document.querySelectorAll(".jot-dchart svg g[aria-roledescription=axis]")].filter(g => (g.getAttribute("aria-label") || "").startsWith("Y-axis")).map(g => [...g.querySelectorAll("text")].map(x => x.textContent).join("|")).join(),
    h: Math.round(document.querySelector(".jot-dchart").getBoundingClientRect().height) }))()`)
  t("the heading", v.title === "Filament use this week", v.title)
  t("two fields side by side, values from data", v.cols === 2 && v.fields.map((f: any) => `${f.k}=${f.v}`).join() === `Hours printing=${data.hours},Grams used=${data.grams}`, v.fields)
  t("grams used is inked as an alert while /low; hours isn't", v.fields[1]?.alert === true && v.fields[0]?.alert === false, v.fields)
  t("a bar per day from wide data, the axis in grams", v.bars === 7 && /\d g/.test(v.yAxis), { bars: v.bars, y: v.yAxis })
  t("the chart is about 120 px tall", v.h >= 110 && v.h <= 135, v.h)
  await d.eval(`jot.setData({ low: false })`)
  await d.frames(3)
  t("not low: no alert", !(await d.eval<boolean>(`[...document.querySelectorAll(".jot-kv-row")].some(r => r.hasAttribute("data-alert"))`)))
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
