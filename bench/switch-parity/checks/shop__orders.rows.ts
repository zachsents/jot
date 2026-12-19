// Northwind orders (legacy Stack > Lines of the house Row + Empty), both payloads, one template. widgets.py `orders`: a line
// per order, warn and its detail inked when late, the hand when it's paid (needs you), total and due at the end, a
// progress rule (northwind sends 0..1: Switch's 0..100 Row draws it under 1%, Jot as meant), and the whole line opens the
// order's admin page in a new tab (pointer, or Tab to it and Enter: one stop per line). No orders: only "No orders".
import type { Driver } from "../../../scripts/drive"
import withRows from "../jot/shop__orders.rows.data.json"
import empty from "../jot/shop__orders.data.json"

const LINES = `[...document.querySelectorAll(".jot-status")].map(s => { const line = s.querySelector(".jot-status-line"), rule = s.querySelector(".jot-status-rule"); return {
  label: s.querySelector(".jot-status-label").textContent, detail: s.querySelector(".jot-status-detail").textContent,
  marks: [...s.querySelectorAll(".jot-status-mark .jot-glyph")].map(g => g.dataset.glyph).join(), markW: s.querySelector(".jot-status-mark").getBoundingClientRect().width,
  values: [...s.querySelectorAll(".jot-status-value")].map(v => v.textContent), alert: s.hasAttribute("data-alert"),
  detailColor: getComputedStyle(s.querySelector(".jot-status-detail")).color,
  rule: rule.hidden ? null : +(rule.getBoundingClientRect().width / line.getBoundingClientRect().width).toFixed(2),
  tag: line.tagName, href: line.getAttribute("href"), target: line.getAttribute("target"), rel: line.getAttribute("rel"),
  stops: [s, ...s.querySelectorAll("*")].filter(e => e.tabIndex >= 0 && (e.matches("a[href],button,input,[tabindex]"))).length } })`
const CAPTION = `(() => { const c = document.querySelector(".jot-caption"); return c ? { text: c.textContent, h: c.getBoundingClientRect().height } : null })()`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source }: { source: string }) {
  const lines = () => d.eval<any[]>(LINES)
  const rows = withRows.rows as any[]
  await d.render(source, { data: withRows as any })
  let ls = await lines()
  t("one line per order: label, detail, total and due at the end", ls.length === 3 && ls.every((l, i) => l.label === rows[i].label && l.detail === rows[i].detail && l.values.join("|") === rows[i].values.join("|")), ls)
  t("marks only when set: warn (late), the hand (paid: needs you), none (no room taken)", ls.map((l) => l.marks).join("|") === "warn|needs|" && ls[2]?.markW === 0, ls.map((l) => l.marks))
  const danger = await d.eval<string>(`(() => { const s = document.createElement("span"); s.style.color = "var(--c-danger-ink)"; jot.root().append(s); const c = getComputedStyle(s).color; s.remove(); return c })()`)
  t("late: alert inks its detail; the others plain", ls[0]?.alert && ls[0]?.detailColor === danger && !ls[1]?.alert && ls[1]?.detailColor !== danger, [ls[0]?.detailColor, ls[1]?.detailColor, danger])
  t("progress rule as northwind means it (0.4, 0, 0.6 of the line)", ls[0]?.rule === 0.4 && ls[1]?.rule === 0 && ls[2]?.rule === 0.6, ls.map((l) => l.rule))
  t("the whole line is the link to its order, in a new tab", ls.every((l, i) => l.tag === "A" && l.href === rows[i].url && l.target === "_blank" && /noopener/.test(l.rel ?? "")), ls.map((l) => [l.href, l.target]))
  t("one tab stop per line", ls.every((l) => l.stops === 1), ls.map((l) => l.stops))
  let cap = await d.eval<any>(CAPTION)
  t("the empty word says nothing while there are orders", cap && cap.text === "" && cap.h === 0, cap)

  // opening: a press anywhere on the line (here its detail), or Tab to it and Enter; the page records instead of navigating
  await d.eval(`(() => { window.__opened = []; if (window.__hooked) return; window.__hooked = 1; document.addEventListener("click", (e) => { const a = e.target.closest("a"); if (a) { window.__opened.push(a.getAttribute("href") + "|" + a.target); e.preventDefault() } }, true) })()`)
  const at = await d.eval<{ x: number; y: number } | null>(`(() => { const r = document.querySelectorAll(".jot-status-detail")[2]?.getBoundingClientRect(); return r ? { x: r.left + 8, y: r.top + r.height / 2 } : null })()`)
  if (at) await d.clickAt(at.x, at.y)
  t("a press on the line's detail opens that order", (await d.eval<string[]>("window.__opened")).join() === `${rows[2].url}|_blank`, await d.eval("window.__opened"))
  await d.focus("a.jot-status-line")
  await d.key("Enter")
  await d.key("Tab")
  const next = await d.eval<string | null>(`document.activeElement?.getAttribute("href")`)
  t("keys: Enter opens the focused line, Tab goes to the next line", (await d.eval<string[]>("window.__opened"))[1] === `${rows[0].url}|_blank` && next === rows[1].url, [await d.eval("window.__opened"), next])

  // no orders (the live payload): only the empty word
  await d.render(source, { data: empty as any })
  cap = await d.eval<any>(CAPTION)
  t("no orders: no lines, the caption 'No orders'", (await lines()).length === 0 && cap?.text === "No orders" && cap.h > 0, cap)
  // a shop.orders.order refresh brings orders in
  await d.eval(`jot.setData(${JSON.stringify(withRows)})`)
  await d.waitFor(`document.querySelectorAll(".jot-status").length === 3`, 3000)
  cap = await d.eval<any>(CAPTION)
  t("a data update brings the lines in and empties the caption", (await lines()).length === 3 && cap?.text === "", cap)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
