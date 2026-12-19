import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

const agenda = (d: Driver) => d.eval<string[]>(`[...document.querySelectorAll(".jot-list .jot-item")].map(i => i.innerText.replace(/\\s+/g, " ").trim())`)
const day = (iso: string) => `ui-calendar-day[value="${iso}"]`
const dialogOpen = (d: Driver) => d.eval<boolean>(`(() => { const p = document.querySelector("[role=dialog]"); return !!p && p.getBoundingClientRect().height > 0 && getComputedStyle(p).visibility !== "hidden" })()`)
const trigger = `.jot-root button[aria-haspopup="dialog"]`
const adds = async (d: Driver) => (await d.events()).filter((e) => e.action === "add")

export default async function (d: Driver, t: T) {
  const grid = await d.eval<{ cells: number; label: string }>(`({ cells: document.querySelectorAll("ui-calendar [role=gridcell]").length, label: document.querySelector('${day("2026-12-18")}').getAttribute("aria-label") + "|" + document.querySelector('${day("2026-12-18")}').getAttribute("aria-selected") })`)
  t("a month grid of named days with the 18th selected", grid.cells === 42 && grid.label === "Friday, December 18, 2026|true", JSON.stringify(grid))
  let a = await agenda(d)
  t("the selected day lists its 3 events", (await d.state()).day === "2026-12-18" && a.length === 3 && a[0].startsWith("09:30 Standup"), a.join(" | "))

  await d.click(day("2026-12-22"))
  a = await agenda(d)
  t("a click on the 22nd shows that day's event", (await d.state()).day === "2026-12-22" && a.join() === "11:00 1:1 with Ben Room 1", a.join(" | "))

  await d.focus(`${day("2026-12-22")}`)
  await d.key("ArrowUp")
  await d.key("ArrowRight")
  await d.key("Enter")
  a = await agenda(d)
  t("arrows move by day and week, Enter picks the 16th", (await d.state()).day === "2026-12-16" && a.length === 0 && (await d.active())?.label === "Wednesday, December 16, 2026", `${(await d.state()).day} ${a.length}`)
  await d.key("ArrowLeft")
  await d.key(" ")
  a = await agenda(d)
  t("Space picks the 15th: the sprint demo", (await d.state()).day === "2026-12-15" && a.join() === "09:00 Sprint demo Main hall", a.join(" | "))

  // the add-event dialog: opens with focus inside, Escape closes it back to its trigger
  await d.click(trigger)
  const focus = await d.active()
  t("Add event opens a modal dialog with focus on the title field", (await dialogOpen(d)) && focus?.tag === "input" && focus.label === "Title" && (await d.eval(`document.querySelector("[role=dialog]").getAttribute("aria-modal")`)) === "true", JSON.stringify(focus))
  t("the dialog says which day", (await d.eval<string>(`document.querySelector("[role=dialog]").textContent`)).includes("On 2026-12-15"))
  await d.key("Escape")
  await d.eval("new Promise(r => setTimeout(r, 400))")
  t("Escape closes it and focus returns to Add event", !(await dialogOpen(d)) && (await d.active())?.label === "Add event", JSON.stringify(await d.active()))

  // ?add: refused keeps the dialog and adds nothing; waiting holds; approved adds and closes
  await d.key("Enter")
  await d.type("Offsite prep")
  await d.eval("jot.setApprove(false)")
  await d.click(`[role=dialog] button[data-approval]`)
  let ev = await adds(d)
  t("refused: the agent was asked with the draft, nothing is added, the dialog stays", ev.length === 1 && ev[0].kind === "before" && ev[0].state.name === "Offsite prep" && ev[0].state.day === "2026-12-15" && (await agenda(d)).length === 1 && (await dialogOpen(d)), JSON.stringify(ev.map((e) => e.state.name)))
  await d.eval(`(() => { const h = jot.renderer.hooks; window.__orig = h.approve; h.approve = (e) => { jot.events.push(e); return new Promise(r => { window.__release = r }) } })()`)
  await d.click(`[role=dialog] button[data-approval]`)
  t("waiting: the Add button shows it's pending and the dialog stays open", (await d.exists(`[role=dialog] button[data-approval][data-pending]`)) && (await dialogOpen(d)) && (await agenda(d)).length === 1)
  await d.eval("window.__release(true); jot.renderer.hooks.approve = window.__orig; jot.setApprove(true)")
  await d.eval("new Promise(r => setTimeout(r, 400))")
  await d.frames(2)
  a = await agenda(d)
  ev = await adds(d)
  t("approved: the event lands on the 15th and the dialog closes", ev.length === 2 && a.length === 2 && a.some((x) => x.startsWith("09:00 Offsite prep")) && !(await dialogOpen(d)), a.join(" | "))
  t("the new event is in the collection with its day and time", (await d.state()).events.some((e: any) => e.title === "Offsite prep" && e.date === "2026-12-15" && e.time === "09:00"))
}
