import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

const cell = (row: number, col: number) => `jot-table-cell[row="${row}"][col="${col}"]`
const ids = (d: Driver) => d.eval<string[]>(`[...document.querySelectorAll(".jot-tbody > .jot-tr")].map(r => r.querySelector('jot-table-cell[col="1"]').textContent.trim())`)
const at = (d: Driver) => d.eval<{ row: number; col: number } | null>(`(() => { const a = document.activeElement?.closest("jot-table-cell"); return a ? { row: +a.getAttribute("row"), col: +a.getAttribute("col") } : null })()`)
const refunds = async (d: Driver) => (await d.events()).filter((e) => e.action === "refund")

export default async function (d: Driver, t: T) {
  const roles = await d.roles()
  const count = (r: string) => roles.filter((x) => x.role === r).length
  t("a grid with a header row, 8 orders and 6 column headers", count("grid") === 1 && count("row") === 9 && count("columnheader") === 6, `${count("row")} rows, ${count("columnheader")} headers`)
  const badges = await d.eval<string[]>(`[...document.querySelectorAll("jot-table-grid .jot-badge")].map(b => b.textContent.trim() + ":" + b.closest("[data-tone]")?.dataset.tone)`)
  t("status badges take their tone", badges.length === 8 && badges.includes("Failed:danger") && badges.includes("Pending:warning") && badges.includes("Paid:positive"), badges.join())

  // sorting: a click on a header, again to flip it, then Enter on another header from the keyboard
  await d.click(cell(0, 4))
  t("a click on Total sorts ascending", (await d.state()).by === "total" && (await ids(d)).join() === "1045,1048,1043,1042,1047,1046,1049,1044", (await ids(d)).join())
  await d.click(cell(0, 4))
  t("a second click sorts descending", (await d.state()).by === "-total" && (await ids(d))[0] === "1044", (await d.state()).by)
  await d.focus(`jot-table-grid [tabindex="0"]`)
  await d.key("Home", { ctrl: true })
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  await d.key("Enter")
  const pos = await at(d)
  t("Enter on the Customer header sorts by name and keeps focus there", (await d.state()).by === "customer" && (await ids(d))[0] === "1042" && pos?.row === 0 && pos?.col === 2, JSON.stringify(pos))

  // search
  await d.focus("input.jot-input")
  await d.type("shipped")
  t("typing in search filters the rows", (await ids(d)).join() === "1046,1049", (await ids(d)).join())
  t("the footer says how many match", (await d.eval<string>(`document.querySelector(".jot-table-foot").textContent`)).startsWith("2 of 8 rows"))
  for (let i = 0; i < 7; i++) await d.key("Backspace")
  t("clearing the search brings every order back", (await ids(d)).length === 8 && (await d.state()).q === "")

  // selection: Space on a row, a click on another row's checkbox
  await d.click(cell(1, 2))
  await d.key(" ")
  await d.click(cell(3, 0))
  const picked = (await d.state()).picked
  t("Space and a checkbox click select two rows", JSON.stringify(picked) === '["1042","1044"]', JSON.stringify(picked))
  t("selected rows are aria-selected and counted", (await d.eval(`document.querySelectorAll('.jot-tbody [aria-selected="true"][role=row]').length`)) === 2 && (await d.eval<string>(`document.querySelector(".jot-table-foot").textContent`)).includes("2 selected"))

  // Tab order: search, the bulk action, then one stop in the grid
  await d.focus("input.jot-input")
  await d.key("Tab")
  const btn = await d.active()
  t("Tab from search reaches the bulk action", btn?.label === "Refund selected", JSON.stringify(btn))

  // ?refund: refused, waiting, approved
  await d.eval("jot.setApprove(false)")
  await d.key("Enter")
  let ev = await refunds(d)
  t("a refused refund asks first, with the selection, and does nothing else", ev.length === 1 && ev[0].kind === "before" && JSON.stringify(ev[0].state.picked) === '["1042","1044"]' && !(await d.exists("[data-pending]")), JSON.stringify(ev.map((e) => e.kind)))
  await d.eval(`(() => { const h = jot.renderer.hooks; window.__orig = h.approve; h.approve = (e) => { jot.events.push(e); return new Promise(r => { window.__release = r }) } })()`)
  await d.click("button[data-approval]")
  const waiting = await d.exists("button[data-approval][data-pending]")
  await d.click("button[data-approval]")
  t("while the agent decides, the button waits and a second press doesn't ask again", waiting && (await refunds(d)).length === 2, `${waiting} ${(await refunds(d)).length}`)
  await d.eval("window.__release(true); jot.renderer.hooks.approve = window.__orig")
  await d.frames(2)
  await d.eval("jot.setApprove(true)")
  await d.click("button[data-approval]")
  ev = await refunds(d)
  t("approved, the refund resolves and the button is ready again", ev.length === 3 && !(await d.exists("[data-pending]")), `${ev.length}`)
}
