// Business identity (a Column: the house Title over `title`, a List of Fields over /fields with `alert`, a List of Rows
// over /due with a detail, a List of Rows over /warnings with `alert`, a caption over `none`). identity.py `card`: the
// EIN field alerts while the number isn't on file; an unknown business answers no lists and none "No business".
import type { Driver } from "../../../scripts/drive"

const CARD = `(() => ({
  title: document.querySelector(".jot-title")?.textContent ?? null,
  fields: [...document.querySelectorAll(".jot-kv-row")].map(r => [r.querySelector(".jot-kv-label")?.textContent.trim(), r.querySelector(".jot-kv-text")?.textContent.trim(), r.hasAttribute("data-alert") && !!r.querySelector(".jot-kv-alert svg")]),
  rows: [...document.querySelectorAll(".jot-status")].map(s => [s.querySelector(".jot-status-label").textContent, s.querySelector(".jot-status-detail").textContent, s.classList.contains("jot-status-alerting")]),
  caption: (() => { const c = document.querySelector(".jot-caption"); return c ? { text: c.textContent, h: c.getBoundingClientRect().height } : null })(),
}))()`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  let c = await d.eval<any>(CARD)
  t("the title reads `title`", c.title === "Example Studio LLC", c.title)
  t("a Field per fact, label and value, none alerting (the EIN is on file)", JSON.stringify(c.fields) === JSON.stringify(data.fields.map((f: any) => [f.label, f.value, false])), c.fields)
  t("a Row per due date: what, and when as its detail", JSON.stringify(c.rows.slice(0, 3)) === JSON.stringify(data.due.map((r: any) => [r.label, r.detail, false])), c.rows.slice(0, 3))
  t("the warning is a Row with its alert on", JSON.stringify(c.rows[3]) === JSON.stringify([data.warnings[0].label, "", true]), c.rows[3])
  t("an empty `none` caption draws nothing", !c.caption || (c.caption.text === "" && c.caption.h === 0), c.caption)

  // the EIN off file: card() sends alert true on that field; the value is inked and marked
  await d.eval(`jot.setData(${JSON.stringify({ fields: data.fields.map((f: any) => (f.label === "EIN" ? { ...f, alert: true } : f)) })})`)
  await d.waitFor(`!!document.querySelector(".jot-kv-row[data-alert]")`, 3000)
  c = await d.eval<any>(CARD)
  t("EIN not on file: its value alerts (a warning mark, inked), the others don't", c.fields.filter((f: any) => f[2]).map((f: any) => f[0]).join() === "EIN", c.fields.map((f: any) => [f[0], f[2]]))

  // no such business: card() answers empty lists and none "No business"
  await d.render(source, { data: { title: "", fields: [], due: [], warnings: [], none: "No business" } as any })
  c = await d.eval<any>(CARD)
  t("no business: no fields or rows, the caption says so", c.fields.length === 0 && c.rows.length === 0 && c.caption?.text === "No business" && c.caption.h > 0, c)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
