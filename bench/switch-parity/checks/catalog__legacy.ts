// The legacy names (Stack, Head, Picture, Lines, Row, Empty), as Switch's a2ui/mod.rs maps them to the current parts:
// a heading from /title, the picture, one status line per row with its figures at the end, the empty caption only
// when there's something to say. A data update redraws in place.
import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { data }: { source: string; data: any }) {
  const view = () =>
    d.eval<any>(`(() => ({ title: document.querySelector(".jot-title, h2, h3")?.textContent ?? "", img: (() => { const i = document.querySelector("img.jot-image"); return i ? i.dataset.failed || i.getAttribute("src") : "" })(),
      lines: [...document.querySelectorAll(".jot-status")].map(s => s.querySelector(".jot-status-label").textContent + "=" + [...s.querySelectorAll(".jot-status-value")].map(v => v.textContent).join("|")),
      caption: [...document.querySelectorAll(".jot-caption")].filter(c => c.getClientRects().length && c.textContent.trim()).map(c => c.textContent) }))()`)
  let v = await view()
  t("the heading reads /title, the picture is the plate", v.title === data.title && v.img === "https://example.com/plate.jpg", v)
  t("one status line per row, its figures at the end", v.lines.join() === "Plate 1=2h 10m", v.lines)
  t("an empty /empty draws no caption", v.caption.length === 0, v.caption)
  await d.eval(`jot.setData({ title: "Plates", rows: [], empty: "No plates yet" })`)
  await d.waitFor(`!document.querySelector(".jot-status")`, 3000)
  v = await view()
  t("no rows: no lines, the empty caption says so", v.lines.length === 0 && v.caption.join() === "No plates yet", v)
  t("no escape errors", (await d.errors()).filter((e: any) => !/image/.test(e.message)).length === 0, await d.errors())
}
