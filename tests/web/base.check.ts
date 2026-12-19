// Base behaviors on the group primitive: +roving, +typeahead, +sortable (keyboard and pointer), !action on reorder.
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

const d = await Driver.open()
try {
  const rows = [{ id: "a", name: "Apple" }, { id: "b", name: "Banana" }, { id: "c", name: "Cherry" }, { id: "d", name: "Date" }]
  await d.render(`list @rows +roving +typeahead +sortable !reorder\n  text ^name`, { data: { rows } })
  check("items render", (await d.eval(`document.querySelectorAll("jot-item").length`)) === 4)
  check("one tab stop", (await d.eval(`[...document.querySelectorAll("jot-item")].filter(e => e.tabIndex === 0).length`)) === 1)
  await d.focus("jot-item")
  await d.key("ArrowDown")
  check("arrow moves focus", (await d.active())?.label === "Banana")
  await d.key("End")
  check("End goes last", (await d.active())?.label === "Date")
  await d.key("c")
  check("typeahead jumps", (await d.active())?.label === "Cherry")
  await Bun.sleep(1100) // the typeahead query lapses (a live query owns Space)
  await d.key("Home")
  await d.key(" ")
  await d.key("ArrowDown")
  await d.key(" ")
  const s = await d.state()
  check("keyboard reorder", s.rows.map((r: any) => r.id).join("") === "bacd", s.rows.map((r: any) => r.id).join(""))
  const ev = await d.events()
  check("!reorder fired", ev.some((e) => e.action === "reorder"))
  await d.drag("jot-item:nth-child(1)", "jot-item:nth-child(4)")
  const s2 = await d.state()
  check("pointer drag reorders", s2.rows[0].id !== "b" || s2.rows[3].id === "b", s2.rows.map((r: any) => r.id).join(""))
} finally {
  await d.close()
}
done()
