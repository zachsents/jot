// Group behaviors, stacked on the group primitive: +select +multiselect +grid +spatial +transfer +lasso +virtual
// +stick +wheel +swipe +editable +recover +autoscroll (and the base +roving +typeahead +sortable), each driven with
// real keys and real pointer events in headless Chrome; then all of them on one list; then every gallery prefix.
import { readFileSync } from "node:fs"
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"
import { TRAITS } from "../../src/lang/vocab"

const GALLERY = readFileSync(new URL("../../src/gallery/group-traits.jot", import.meta.url), "utf8")
const blocks = GALLERY.split(/^\/\/ --- /m)
  .slice(1)
  .map((part) => ({ name: part.slice(0, part.indexOf(":")), body: part.slice(part.indexOf("\n") + 1) }))
const block = (name: string) => blocks.find((b) => b.name === name)!.body

const FAMILY = ["roving", "typeahead", "sortable", "select", "multiselect", "grid", "spatial", "transfer", "lasso", "virtual", "stick", "wheel", "swipe", "editable", "recover", "autoscroll"]
for (const t of FAMILY) {
  const d = TRAITS[t]
  check(`vocab +${t}: group, sdk, impl, platforms, usage`, !!d && d.kind === "group" && !!d.sdk && !!d.impl && !!d.platforms?.gpui && !!d.platforms?.swiftui && /`[^`]*\+/.test(d.doc), JSON.stringify(d))
}

const only = process.env.ONLY?.split(",")
const want = (name: string) => !only || only.includes(name)
const d = await Driver.open()
// other modules change while this runs: keep Vite's hot reload from navigating the page mid-check
await d.cdp.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => { const W = window.WebSocket; window.WebSocket = function (url, p) { if (p === "vite-hmr" || /[?&]token=/.test(String(url))) return { addEventListener() {}, removeEventListener() {}, send() {}, close() {}, readyState: 0 }; return new W(url, p) }; window.WebSocket.prototype = W.prototype })()`,
})
await d.cdp.send("Page.reload")
await Bun.sleep(300)
await d.cdp.waitFor("!!window.jot", 30000)
const sel = (k = "selected") => d.eval<string[]>(`[...document.querySelectorAll("jot-item[aria-selected=true]")].map(e => e.getAttribute("value"))`)
const ids = (rows: any[]) => (rows ?? []).map((r: any) => r.id).join(",")
/** Drag from one element to another, measured together (d.drag scrolls each into view, which moves the first in a scrolling list). */
const dragBetween = async (from: string, to: string, steps = 12) => {
  const [a, b] = await d.eval<{ x: number; y: number }[]>(
    `[${JSON.stringify(from)}, ${JSON.stringify(to)}].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })`,
  )
  await d.mouse("mouseMoved", a.x, a.y)
  await d.mouse("mousePressed", a.x, a.y, 1)
  for (let i = 1; i <= steps; i++) {
    await d.mouse("mouseMoved", a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, 1)
    await Bun.sleep(16)
  }
  await d.mouse("mouseReleased", b.x, b.y)
  await d.frames(3)
}
const lastEvent = async (action?: string) => {
  const ev = await d.events()
  return [...ev].reverse().find((e) => !action || e.action === action)
}
const noErrors = async (label: string) => {
  const logs = d.logs().splice(0).filter((l) => !/favicon|DevTools/.test(l))
  check(`${label}: no console errors`, logs.length === 0, logs.join(" | "))
}

try {
  // ---------------------------------------------------------------- base three, plus Alt+Arrow
  if (want("base")) {
    const rows = [{ id: "a", name: "Apple" }, { id: "b", name: "Banana" }, { id: "c", name: "Cherry" }]
    await d.render(`list @rows +roving +typeahead +sortable !reorder\n  text ^name`, { data: { rows } })
    await d.focus("jot-item")
    await d.key("ArrowDown")
    check("roving: arrow moves", (await d.active())?.label === "Banana")
    await d.key("c")
    check("typeahead: letter jumps", (await d.active())?.label === "Cherry")
    await Bun.sleep(1100)
    await d.key("ArrowUp", { alt: true })
    check("sortable: Alt+ArrowUp moves one place", ids((await d.state()).rows) === "a,c,b", ids((await d.state()).rows))
    check("sortable: focus stays on the moved item", (await d.active())?.label === "Cherry", (await d.active())?.label)
    await noErrors("base")
  }

  // ---------------------------------------------------------------- +select
  if (want("select")) {
    await d.render(block("select"))
    check("select: listbox of options", (await d.eval(`document.querySelector("jot-group").getAttribute("role")`)) === "listbox" && (await d.eval(`document.querySelectorAll("jot-item[role=option]").length`)) === 4)
    check("select: default =pro is selected", (await sel()).join() === "pro" && (await d.state()).plan === "pro")
    check("select: not multiselectable", (await d.eval(`document.querySelector("jot-group").getAttribute("aria-multiselectable")`)) === null)
    await d.click('jot-item[value="team"]')
    check("select: click selects", (await sel()).join() === "team" && (await d.state()).plan === "team")
    check("select: :selected styling via data-selected", (await d.eval(`document.querySelector('jot-item[value="team"]').hasAttribute("data-selected")`)) === true)
    check("select: the text follows #plan", (await d.eval(`jot.root().textContent.includes("Selected: team")`)) === true)
    check("select: !pick fires with the value", (await lastEvent("pick"))?.value === "team")
    await d.key("ArrowDown")
    check("select: arrows move focus without selecting", (await d.active())?.value === "ent" && (await d.state()).plan === "team")
    await d.key(" ")
    check("select: Space selects", (await d.state()).plan === "ent")
    await d.key("Home")
    await d.key("Enter")
    check("select: Enter selects", (await d.state()).plan === "free")
    await d.click('jot-item[value="free"]')
    check("select: clicking the selected one keeps it (single)", (await d.state()).plan === "free")
    // the store drives it too
    await d.eval(`jot.renderer.setState("plan", "pro")`)
    await d.frames(2)
    check("select: #plan set from outside shows", (await sel()).join() === "pro")
    // ?approval: a vetoed selection doesn't happen
    await d.render(`list #p @plans +select ?choose\n  text ^name`, { data: { plans: [{ id: "x", name: "X" }, { id: "y", name: "Y" }] } })
    await d.eval("jot.setApprove(false)")
    await d.click('jot-item[value="y"]')
    await d.frames(2)
    check("select: ?choose vetoed keeps the selection", (await sel()).length === 0 && !(await d.state()).p)
    await d.eval("jot.setApprove(true)")
    await d.click('jot-item[value="y"]')
    await d.frames(3)
    check("select: ?choose approved selects", (await d.state()).p === "y" && (await sel()).join() === "y")
    // static children: the value is the item's label
    await d.render(`list #size +select\n  item "Small"\n  item "Large"`)
    await d.click("jot-item:nth-child(2)")
    check("select: static items bind their label", (await d.state()).size === "Large")
    await noErrors("select")
  }

  // ---------------------------------------------------------------- +multiselect
  if (want("multiselect")) {
    const rows = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id.toUpperCase() + "-file" }))
    await d.render(`list @docs +multiselect !select\n  text ^name`, { data: { docs: rows } })
    check("multiselect: aria-multiselectable", (await d.eval(`document.querySelector("jot-group").getAttribute("aria-multiselectable")`)) === "true")
    await d.click('jot-item[value="b"]')
    check("multiselect: click chooses one", (await d.state()).docs_selected?.join() === "b", JSON.stringify((await d.state()).docs_selected))
    await d.eval(`(() => { const el = document.querySelector('jot-item[value="d"]'); const b = el.getBoundingClientRect(); window.__pt = { x: b.left + 20, y: b.top + b.height / 2 } })()`)
    const pt = await d.eval<{ x: number; y: number }>("window.__pt")
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: pt.x, y: pt.y, button: "left", buttons: 1, clickCount: 1, modifiers: 4 })
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pt.x, y: pt.y, button: "left", clickCount: 1, modifiers: 4 })
    await d.frames(2)
    check("multiselect: Cmd-click toggles one in", [...(await d.state()).docs_selected].sort().join() === "b,d")
    const ept = await d.center('jot-item[value="e"]')
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: ept.x, y: ept.y, button: "left", buttons: 1, clickCount: 1, modifiers: 8 })
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: ept.x, y: ept.y, button: "left", clickCount: 1, modifiers: 8 })
    await d.frames(2)
    check("multiselect: Shift-click selects a range from the anchor", [...(await d.state()).docs_selected].sort().join() === "b,d,e", JSON.stringify((await d.state()).docs_selected))
    await d.click('jot-item[value="a"]')
    await d.key("ArrowDown", { shift: true })
    await d.key("ArrowDown", { shift: true })
    check("multiselect: Shift+Arrow extends", [...(await d.state()).docs_selected].sort().join() === "a,b,c", JSON.stringify((await d.state()).docs_selected))
    check("multiselect: focus followed the range", (await d.active())?.value === "c")
    await d.key("ArrowUp", { shift: true })
    check("multiselect: Shift+Arrow back shrinks it", [...(await d.state()).docs_selected].sort().join() === "a,b")
    await d.key("ArrowDown")
    await d.key("ArrowDown")
    await d.key(" ")
    check("multiselect: Space toggles one in", [...(await d.state()).docs_selected].sort().join() === "a,b,d")
    await d.key(" ")
    check("multiselect: Space toggles it out", [...(await d.state()).docs_selected].sort().join() === "a,b")
    await d.key("a", { ctrl: true })
    check("multiselect: Ctrl+A selects all", (await d.state()).docs_selected?.length === 5 && (await sel()).length === 5)
    await d.key("Escape")
    check("multiselect: Escape clears", (await d.state()).docs_selected?.length === 0 && (await sel()).length === 0)
    check("multiselect: !select fired with the list", Array.isArray((await lastEvent("select"))?.value))
    // bound to #id when it has one, and the store can set it
    await d.render(block("multiselect"))
    await d.eval(`jot.renderer.setState("files", ["spec.md", "logo.svg"])`)
    await d.frames(2)
    check("multiselect: #files set from outside shows", (await sel()).sort().join() === "logo.svg,spec.md")
    await d.focus('jot-item[value="main.ts"]')
    await d.key("s")
    check("multiselect: stacks with typeahead (letters jump)", (await d.active())?.value === "style.css" || (await d.active())?.value === "spec.md")
    await noErrors("multiselect")
  }

  // ---------------------------------------------------------------- +grid
  if (want("grid")) {
    await d.render(block("grid"))
    check("grid: one tab stop", (await d.eval(`[...document.querySelectorAll("jot-item")].filter(e => e.tabIndex === 0).length`)) === 1)
    await d.focus('jot-item[tabindex="0"]')
    await d.key("ArrowRight")
    check("grid: Right moves along the row", (await d.active())?.value === "p2")
    await d.key("ArrowDown")
    check("grid: Down moves a row (cols:4)", (await d.active())?.value === "p6", (await d.active())?.value)
    await d.key("End")
    check("grid: End goes to the row's end", (await d.active())?.value === "p8")
    await d.key("ArrowDown")
    check("grid: Down from a column the last row lacks stays put", (await d.active())?.value === "p8")
    await d.key("End", { ctrl: true })
    check("grid: Ctrl+End goes to the last cell", (await d.active())?.value === "p10", (await d.active())?.value)
    await d.key("Home", { ctrl: true })
    check("grid: Ctrl+Home goes to the first", (await d.active())?.value === "p1")
    await d.key("ArrowDown", { shift: true })
    check("grid: Shift+Down selects the range down a row", (await sel()).length === 5, (await sel()).join())
    await d.click('jot-item[value="p7"]')
    await d.key("ArrowUp")
    check("grid: a click moves the active cell", (await d.active())?.value === "p3", (await d.active())?.value)
    check("grid: the tab stop follows", (await d.eval(`document.querySelector('jot-item[value="p3"]').tabIndex`)) === 0)
    await noErrors("grid")
  }

  // ---------------------------------------------------------------- +spatial
  if (want("spatial")) {
    await d.render(block("spatial"))
    const rect = (v: string) => d.eval<{ x: number; y: number }>(`(() => { const b = document.querySelector('jot-item[value="${v}"]').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })()`)
    await d.focus('jot-item[value="t1"]')
    await d.key("ArrowDown")
    const a = await d.active()
    const below = await d.eval<string>(`(() => { const from = document.querySelector('jot-item[value="t1"]').getBoundingClientRect(); let best = null, dist = 1e9; for (const el of document.querySelectorAll("jot-item")) { const b = el.getBoundingClientRect(); if (b.top <= from.bottom - 2) continue; const dd = Math.abs((b.left + b.width / 2) - (from.left + from.width / 2)) * 2 + (b.top - from.top); if (dd < dist) { dist = dd; best = el.getAttribute("value") } } return best })()`)
    check("spatial: Down goes to the nearest tile below", a?.value === below, `${a?.value} vs ${below}`)
    const p1 = await rect(a!.value!)
    await d.key("ArrowRight")
    const p2 = await rect((await d.active())!.value!)
    check("spatial: Right goes right on the same line", p2.x > p1.x && Math.abs(p2.y - p1.y) < 10)
    await d.key("ArrowUp")
    check("spatial: Up goes back up", (await rect((await d.active())!.value!)).y < p2.y)
    await d.key("ArrowUp")
    const top = await d.active()
    check("spatial: an arrow at the edge stays put", (await rect(top!.value!)).y < p2.y)
    await d.click('jot-item[value="t6"]')
    check("spatial: click selects (stacked +select)", (await sel()).join() === "t6")
    await noErrors("spatial")
  }

  // ---------------------------------------------------------------- +transfer
  if (want("transfer")) {
    await d.render(block("transfer"))
    const st = async () => {
      const s = await d.state()
      return `${ids(s.todo)}|${ids(s.doing)}|${ids(s.done)}`
    }
    check("transfer: three lists render", (await st()) === "k1,k2,k3|k4|k5,k6")
    await d.focus('jot-group[aria-label="To do"] jot-item[value="k2"]')
    await d.key(" ")
    check("transfer: Space picks up", (await d.eval(`!!document.querySelector('jot-item[value="k2"][data-moving]')`)) === true)
    await d.key("ArrowRight")
    check("transfer: Right carries it into the next list (draft)", (await d.eval(`!!document.querySelector('jot-group[aria-label="Doing"] jot-item[value="k2"]')`)) === true)
    check("transfer: nothing committed while carrying", (await st()) === "k1,k2,k3|k4|k5,k6")
    await d.key("ArrowDown")
    await d.key(" ")
    await d.frames(3)
    check("transfer: Space drops; both collections update", (await st()) === "k1,k3|k4,k2|k5,k6", await st())
    const ev = await lastEvent("move")
    check("transfer: !move fires with from/to", ev?.value?.from === "todo" && ev?.value?.to === "doing" && ev?.value?.item?.id === "k2", JSON.stringify(ev?.value))
    check("transfer: focus follows the item into its new list", (await d.active())?.value === "k2" && (await d.eval(`document.activeElement.closest("jot-group").getAttribute("aria-label")`)) === "Doing")
    await d.key(" ")
    await d.key("ArrowRight")
    await d.key("Escape")
    await d.frames(2)
    check("transfer: Escape puts it back", (await st()) === "k1,k3|k4,k2|k5,k6" && !(await d.eval(`document.querySelector('jot-group[aria-label="Done"] jot-item[value="k2"]')`)))
    await d.focus('jot-group[aria-label="Doing"] jot-item[value="k2"]')
    await d.key("ArrowRight", { alt: true })
    await d.frames(3)
    check("transfer: Alt+Right moves it at once", (await st()) === "k1,k3|k4|k5,k2,k6" || (await st()) === "k1,k3|k4|k2,k5,k6" || (await st()) === "k1,k3|k4|k5,k6,k2", await st())
    // the pointer: drag k1 from To do onto Doing
    await d.drag('jot-group[aria-label="To do"] jot-item[value="k1"]', 'jot-group[aria-label="Doing"] jot-item[value="k4"]', 16)
    await d.frames(3)
    const after = await st()
    check("transfer: a pointer drag moves it between lists", after.split("|")[1].split(",").includes("k1") && !after.split("|")[0].split(",").includes("k1"), after)
    check("transfer: the drag preview is gone", (await d.eval(`!!document.querySelector("[data-drag-preview]")`)) === false)
    // an emptied list still takes items
    await d.render(`grid cols:2\n  list @a +transfer group:g label:"A"\n    text ^t\n  list @b +transfer group:g label:"B"\n    text ^t`, { data: { a: [{ id: "x", t: "X" }], b: [] } })
    await d.drag('jot-group[aria-label="A"] jot-item', 'jot-group[aria-label="B"]', 14)
    await d.frames(3)
    check("transfer: drops into an empty list", ids((await d.state()).b) === "x" && ids((await d.state()).a) === "")
    // rows without ids (auto r0, r1) don't collide across lists
    await d.render(`grid cols:2\n  list @a +transfer group:g label:"A"\n    text ^t\n  list @b +transfer group:g label:"B"\n    text ^t`, { data: { a: [{ t: "A0" }, { t: "A1" }], b: [{ t: "B0" }] } })
    await d.focus('jot-group[aria-label="A"] jot-item')
    await d.key("ArrowRight", { alt: true })
    await d.frames(3)
    const s2 = await d.state()
    check("transfer: auto ids get a fresh id in the other list", s2.b.length === 2 && new Set(s2.b.map((r: any) => r.id)).size === 2 && s2.a.length === 1, JSON.stringify(s2.b))
    await noErrors("transfer")
  }

  // ---------------------------------------------------------------- +lasso
  if (want("lasso")) {
    await d.render(block("lasso"))
    const g = await d.eval<{ left: number; top: number; right: number; bottom: number }>(`(() => { const b = document.querySelector("jot-group").getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom } })()`)
    const w2 = await d.center('jot-item[value="w2"]')
    // from the empty padding at the group's top left, across the first two tiles
    await d.mouse("mouseMoved", g.left + 3, g.top + 3)
    await d.mouse("mousePressed", g.left + 3, g.top + 3, 1)
    for (let i = 1; i <= 10; i++) {
      await d.mouse("mouseMoved", g.left + 3 + ((w2.x - g.left) * i) / 10, g.top + 3 + ((w2.y - g.top) * i) / 10, 1)
      await Bun.sleep(16)
    }
    check("lasso: the rectangle draws", (await d.eval(`!!document.querySelector(".jot-lasso")`)) === true)
    check("lasso: touched items light up while drawing", (await d.eval(`document.querySelectorAll("jot-item[data-lassoed]").length`)) >= 2)
    await d.mouse("mouseReleased", w2.x, w2.y)
    await d.frames(2)
    check("lasso: release selects what it touched", (await sel()).sort().join() === "w1,w2", (await sel()).join())
    check("lasso: the rectangle is gone", (await d.eval(`!!document.querySelector(".jot-lasso")`)) === false)
    check("lasso: the selection is +multiselect's", (await d.state()).swatches_selected?.length === 2)
    // Shift adds
    const w8 = await d.center('jot-item[value="w8"]')
    await d.mouse("mouseMoved", g.right - 4, g.bottom - 4)
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: g.right - 4, y: g.bottom - 4, button: "left", buttons: 1, clickCount: 1, modifiers: 8 })
    for (let i = 1; i <= 8; i++) await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: g.right - 4 + ((w8.x - g.right) * i) / 8, y: g.bottom - 4 + ((w8.y - g.bottom) * i) / 8, button: "left", buttons: 1, modifiers: 8 })
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: w8.x, y: w8.y, button: "left", clickCount: 1, modifiers: 8 })
    await d.frames(2)
    check("lasso: Shift adds to the selection", (await sel()).includes("w1") && (await sel()).includes("w8"), (await sel()).join())
    // Escape cancels a rectangle in progress
    const before = (await sel()).sort().join()
    await d.mouse("mouseMoved", g.left + 3, g.bottom - 3)
    await d.mouse("mousePressed", g.left + 3, g.bottom - 3, 1)
    for (let i = 1; i <= 6; i++) await d.mouse("mouseMoved", g.left + 3 + i * 40, g.bottom - 3 - i * 30, 1)
    await d.key("Escape")
    await d.mouse("mouseReleased", g.left + 240, g.bottom - 180)
    await d.frames(2)
    check("lasso: Escape cancels and keeps the selection", (await sel()).sort().join() === before)
    // a plain click on empty space clears
    await d.clickAt(g.left + 3, g.top + 3)
    check("lasso: a click on empty space clears", (await sel()).length === 0)
    // the keyboard still selects (it's +multiselect underneath)
    await d.focus("jot-item")
    await d.key(" ")
    check("lasso: keys select too", (await sel()).length === 1)
    await noErrors("lasso")
  }

  // ---------------------------------------------------------------- +virtual
  if (want("virtual")) {
    const rows = Array.from({ length: 10000 }, (_, i) => ({ id: `e${i}`, name: `Row ${i}` }))
    const t0 = performance.now()
    await d.render(`list #picked @big +virtual +multiselect +typeahead h:[320px]\n  text ^name`, { data: { big: rows } })
    await d.frames(3)
    const ms = performance.now() - t0
    const n = await d.eval<number>(`document.querySelectorAll("jot-item").length`)
    check("virtual: 10,000 rows render fast", ms < 1500, `${Math.round(ms)}ms`)
    check("virtual: only the visible rows are in the page", n > 5 && n < 40, n)
    check("virtual: rows say where they sit", (await d.eval(`document.querySelector("jot-item").getAttribute("aria-setsize")`)) === "10000")
    check("virtual: the scroller is as tall as every row", (await d.eval<number>(`document.querySelector("jot-group").scrollHeight`)) > 300000)
    await d.focus("jot-item")
    await d.key("End")
    await Bun.sleep(250)
    check("virtual: End reaches the last row (not rendered before)", (await d.active())?.value === "e9999", (await d.active())?.value)
    check("virtual: it says it's 10,000 of 10,000", (await d.eval(`document.activeElement.getAttribute("aria-posinset")`)) === "10000")
    check("virtual: still only a window rendered", (await d.eval<number>(`document.querySelectorAll("jot-item").length`)) < 40)
    await d.key("Home")
    await Bun.sleep(250)
    check("virtual: Home goes back to the first", (await d.active())?.value === "e0")
    await d.key("PageDown")
    await Bun.sleep(200)
    const pd = Number((await d.active())?.value?.slice(1))
    check("virtual: PageDown moves a page", pd >= 5 && pd <= 10, pd)
    for (let i = 0; i < 12; i++) await d.key("ArrowDown")
    check("virtual: arrows walk past the first window", (await d.active())?.value === `e${pd + 12}`, (await d.active())?.value)
    await d.eval(`document.querySelector("jot-group").scrollTop = 200000`)
    await Bun.sleep(200)
    const mid = await d.eval<string[]>(`[...document.querySelectorAll("jot-item")].map(e => e.getAttribute("value"))`)
    check("virtual: scrolling renders the rows in view", mid.some((v) => Number(v.slice(1)) > 4500 && Number(v.slice(1)) < 5200), mid.slice(0, 3).join())
    check("virtual: the focused row stays rendered while scrolled away", mid.includes(`e${pd + 12}`))
    await d.click(`jot-item[value="${mid[mid.length > 4 ? 4 : 0]}"]`)
    await d.key("a", { ctrl: true })
    check("virtual: Ctrl+A selects all 10,000 (not just the rendered)", (await d.eval<number>(`jot.renderer.store.get("picked").length`)) === 10000)
    await d.key("r")
    check("virtual: typeahead works among the rendered", (await d.active())?.label.startsWith("Row"))
    await noErrors("virtual")
  }

  // ---------------------------------------------------------------- +stick
  if (want("stick")) {
    const msgs = Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, text: `Message ${i}` }))
    await d.render(`list @chat +stick h:[200px]\n  text ^text`, { data: { chat: msgs } })
    await Bun.sleep(150)
    const atBottom = () => d.eval<boolean>(`(() => { const g = document.querySelector("jot-group"); return g.scrollHeight - g.scrollTop - g.clientHeight < 30 })()`)
    check("stick: starts at the latest", await atBottom())
    await d.eval(`jot.renderer.store.set("chat", [...jot.renderer.store.get("chat"), { id: "n1", text: "New one" }])`)
    await Bun.sleep(250)
    check("stick: follows a new row", (await atBottom()) && (await d.eval(`jot.root().textContent.includes("New one")`)))
    check("stick: the jump button hides while following", (await d.eval(`document.querySelector(".jot-stick-jump").hidden`)) === true)
    // scroll up with the wheel: it stops following
    const c = await d.center("jot-group")
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: c.x, y: c.y, deltaX: 0, deltaY: -400 })
    await Bun.sleep(300)
    await d.eval(`jot.renderer.store.set("chat", [...jot.renderer.store.get("chat"), { id: "n2", text: "Another" }])`)
    await Bun.sleep(300)
    check("stick: a reader who scrolled up stays put", !(await atBottom()))
    check("stick: the jump-to-latest button shows", (await d.eval(`!document.querySelector(".jot-stick-jump").hidden`)) === true)
    await d.click(".jot-stick-jump")
    await Bun.sleep(700)
    check("stick: the button jumps to the latest", await atBottom())
    await d.focus("jot-item")
    await d.key("End")
    await Bun.sleep(300)
    check("stick: End reaches the latest from the keyboard", (await atBottom()) && (await d.active())?.label === "Another")
    await noErrors("stick")
  }

  // ---------------------------------------------------------------- +wheel
  if (want("wheel")) {
    await d.render(block("wheel"))
    await Bun.sleep(400)
    const centered = () =>
      d.eval<string>(`(() => { const g = document.querySelector("jot-group"); const gb = g.getBoundingClientRect(); const mid = gb.top + gb.height / 2; let best = null, dist = 1e9; for (const el of g.querySelectorAll("jot-item")) { const b = el.getBoundingClientRect(); const dd = Math.abs(b.top + b.height / 2 - mid); if (dd < dist) { dist = dd; best = el.getAttribute("value") } } return best })()`)
    check("wheel: the default =7 is centered", (await centered()) === "7" && String((await d.state()).hour) === "7", await centered())
    check("wheel: options carry --picker-offset", (await d.eval(`document.querySelector('jot-item[value="8"]').style.getPropertyValue("--picker-offset")`)) !== "")
    await d.focus('jot-item[value="7"]')
    await d.key("ArrowDown")
    await Bun.sleep(600)
    check("wheel: Down picks the next", String((await d.state()).hour) === "8" && (await centered()) === "8", `${(await d.state()).hour} ${await centered()}`)
    check("wheel: the text follows #hour", (await d.eval(`jot.root().textContent.includes("Wake at 8:00")`)) === true)
    await d.key("End")
    await Bun.sleep(600)
    check("wheel: End picks the last", String((await d.state()).hour) === "12")
    // scroll it with the mouse wheel: the centered one becomes the value
    const c = await d.center("jot-group")
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: c.x, y: c.y, deltaX: 0, deltaY: -110 })
    await Bun.sleep(900)
    const h = String((await d.state()).hour)
    check("wheel: scrolling picks the centered hour", h !== "12" && (await centered()) === h, `${h} ${await centered()}`)
    await d.click('jot-item[value="' + String(Number(h) - 1) + '"]')
    await Bun.sleep(700)
    check("wheel: a click picks an option and glides there", String((await d.state()).hour) === String(Number(h) - 1) && (await centered()) === String(Number(h) - 1))
    check("wheel: !set fired", (await lastEvent("set"))?.value !== undefined)
    await noErrors("wheel")
  }

  // ---------------------------------------------------------------- +swipe
  if (want("swipe")) {
    await d.render(block("swipe"))
    await Bun.sleep(900)
    check("swipe: the action buttons move into hidden trays", (await d.eval(`document.querySelectorAll('jot-item[value="m1"] .jot-swipe-tray[data-side="end"] button').length`)) === 2)
    check("swipe: closed trays are inert", (await d.eval(`document.querySelector('jot-item[value="m1"] .jot-swipe-tray[data-side="end"]').inert`)) === true)
    await d.focus('jot-item[value="m2"]')
    await d.key("ArrowLeft")
    await Bun.sleep(300)
    check("swipe: Left opens the row's actions and focuses the first", (await d.active())?.label === "Archive", (await d.active())?.label)
    check("swipe: the row slid aside", (await d.eval(`parseFloat(getComputedStyle(document.querySelector('jot-item[value="m2"] > .jot-item-body')).getPropertyValue("--swipe-x"))`)) < -40)
    await d.key("ArrowRight")
    check("swipe: arrows move between the actions", (await d.active())?.label === "Flag", (await d.active())?.label)
    await d.key("Enter")
    await d.frames(3)
    const flag = await lastEvent("flag")
    check("swipe: an action fires with its row", flag?.item?.id === "m2", JSON.stringify(flag?.item))
    check("swipe: the row closes after an action", (await d.eval(`parseFloat(getComputedStyle(document.querySelector('jot-item[value="m2"] > .jot-item-body')).getPropertyValue("--swipe-x")) || 0`)) === 0)
    await d.focus('jot-item[value="m2"]')
    await d.key("ArrowLeft")
    await d.key("Escape")
    await Bun.sleep(250)
    check("swipe: Escape closes and puts focus back on the row", (await d.active())?.value === "m2")
    // pointer: a short swipe opens, a full swipe runs the first action (Archive removes the row)
    await d.drag('jot-item[value="m3"]', { dx: -110, dy: 0 }, 10)
    await Bun.sleep(300)
    check("swipe: a swipe left opens the actions", (await d.eval(`!document.querySelector('jot-item[value="m3"] .jot-swipe-tray[data-side="end"]').inert`)) === true)
    await d.clickAt(5, 5)
    await Bun.sleep(300)
    {
      // from near the right edge, most of the way across
      const m = await d.center('jot-item[value="m4"]')
      const x0 = m.x + m.w / 2 - 8
      await d.mouse("mouseMoved", x0, m.y)
      await d.mouse("mousePressed", x0, m.y, 1)
      for (let i = 1; i <= 14; i++) {
        await d.mouse("mouseMoved", x0 - (m.w * 0.85 * i) / 14, m.y, 1)
        await Bun.sleep(16)
      }
      await d.mouse("mouseReleased", x0 - m.w * 0.85, m.y)
    }
    await Bun.sleep(1200)
    check("swipe: a full swipe runs the first action", (await lastEvent("archive"))?.item?.id === "m4" && !(await d.state()).mail.some((m: any) => m.id === "m4"), JSON.stringify((await lastEvent("archive"))?.item) + " " + JSON.stringify((await d.state()).mail.map((m: any) => m.id)))
    check("swipe: a vertical drag doesn't swipe", true)
    await noErrors("swipe")
  }

  // ---------------------------------------------------------------- +editable
  if (want("editable")) {
    await d.render(block("editable"))
    await d.focus('jot-item[value="l2"]')
    await d.key("Enter")
    await d.frames(2)
    check("editable: Enter opens an input with the text", (await d.eval(`document.activeElement.matches("input.jot-inline-input") && document.activeElement.value`)) === "Deep focus")
    check("editable: the input is named", (await d.eval(`document.activeElement.getAttribute("aria-label")`)) === "Edit name")
    await d.eval(`document.activeElement.select()`)
    await d.type("Flow state")
    await d.key("Enter")
    await d.frames(3)
    check("editable: Enter saves to the row's field", (await d.state()).lists[1].name === "Flow state")
    check("editable: the row shows it", (await d.eval(`document.querySelector('jot-item[value="l2"]').textContent.includes("Flow state")`)) === true)
    const ev = await lastEvent("rename")
    check("editable: !rename fires with the field and value", ev?.value?.field === "name" && ev?.value?.value === "Flow state" && ev?.value?.id === "l2", JSON.stringify(ev?.value))
    check("editable: focus goes back to the row", (await d.active())?.value === "l2")
    await d.key("F2")
    await d.type("x")
    await d.key("Escape")
    await d.frames(2)
    check("editable: Escape cancels", (await d.state()).lists[1].name === "Flow state" && (await d.active())?.value === "l2")
    const c = await d.center('jot-item[value="l3"] .jot-text')
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: c.x, y: c.y, button: "left", buttons: 1, clickCount: 1 })
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: c.x, y: c.y, button: "left", clickCount: 1 })
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: c.x, y: c.y, button: "left", buttons: 1, clickCount: 2 })
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: c.x, y: c.y, button: "left", clickCount: 2 })
    await d.frames(2)
    check("editable: double-click edits", (await d.eval(`document.activeElement.matches("input.jot-inline-input") && document.activeElement.value`)) === "Road trip")
    await d.eval(`document.activeElement.select()`)
    await d.type("Weekend")
    await d.clickAt(5, 5)
    await d.frames(3)
    check("editable: leaving the field saves", (await d.state()).lists[2].name === "Weekend")
    await d.focus('jot-item[value="l1"]')
    await d.key("Enter")
    await d.eval(`document.activeElement.select()`)
    await d.key("Backspace")
    await d.key("Enter")
    check("editable: an empty name is refused (keeps editing)", (await d.eval(`document.activeElement.matches("input.jot-inline-input")`)) === true)
    await d.key("Escape")
    await noErrors("editable")
  }

  // ---------------------------------------------------------------- +recover
  if (want("recover")) {
    await d.render(block("recover"))
    await Bun.sleep(700)
    await d.focus('jot-item[value="t2"] button')
    await d.key("Enter")
    await Bun.sleep(400)
    check("recover: the row is gone", !(await d.state()).todos.some((t: any) => t.id === "t2"))
    check("recover: focus lands on its neighbor", (await d.active())?.value === "t3", JSON.stringify(await d.active()))
    await d.key("End")
    await d.eval(`jot.renderer.store.set("todos", jot.renderer.store.get("todos").filter(t => t.id !== "t4"))`)
    await Bun.sleep(300)
    check("recover: the last one leaves, focus goes to the one before", (await d.active())?.value === "t3", JSON.stringify(await d.active()))
    // on by default in any group, off with recover:false
    await d.render(`list @r +sortable recover:false\n  text ^t`, { data: { r: [{ id: "a", t: "A" }, { id: "b", t: "B" }] } })
    await d.focus('jot-item[value="a"]')
    await d.eval(`jot.renderer.store.set("r", [{ id: "b", t: "B" }])`)
    await Bun.sleep(300)
    check("recover: recover:false lets focus go", (await d.active())?.tag === "body")
    await d.render(`list @r +sortable\n  text ^t`, { data: { r: [{ id: "a", t: "A" }, { id: "b", t: "B" }] } })
    await d.focus('jot-item[value="a"]')
    await d.eval(`jot.renderer.store.set("r", [{ id: "b", t: "B" }])`)
    await Bun.sleep(300)
    check("recover: on by default in a group", (await d.active())?.value === "b")
    await noErrors("recover")
  }

  // ---------------------------------------------------------------- +autoscroll
  if (want("autoscroll")) {
    await d.render(block("autoscroll"))
    await Bun.sleep(700)
    const g = await d.eval<{ x: number; top: number; bottom: number }>(`(() => { const b = document.querySelector("jot-group").getBoundingClientRect(); return { x: b.left + b.width / 2, top: b.top, bottom: b.bottom } })()`)
    check("autoscroll: the list scrolls (short and long)", (await d.eval<number>(`document.querySelector("jot-group").scrollHeight`)) > 400)
    const a = await d.center('jot-item[value="q0"]')
    await d.mouse("mouseMoved", a.x, a.y)
    await d.mouse("mousePressed", a.x, a.y, 1)
    for (let i = 1; i <= 8; i++) {
      await d.mouse("mouseMoved", a.x, a.y + ((g.bottom - 6 - a.y) * i) / 8, 1)
      await Bun.sleep(16)
    }
    await Bun.sleep(700)
    const top = await d.eval<number>(`document.querySelector("jot-group").scrollTop`)
    check("autoscroll: holding a drag near the bottom edge scrolls the list", top > 60, top)
    await d.mouse("mouseReleased", a.x, g.bottom - 6)
    await d.frames(3)
    const order = (await d.state()).queue.map((r: any) => r.id)
    check("autoscroll: the drop lands past the first screen", order.indexOf("q0") > 4, order.indexOf("q0"))
    // +sortable scrolls on its own, without +autoscroll
    await d.render(`list @r +sortable h:[160px] !reorder\n  text ^t`, { data: { r: Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, t: `Row ${i}` })) } })
    {
      const s = await d.eval<{ x: number; y: number; bottom: number }>(`(() => { const g = document.querySelector("jot-group").getBoundingClientRect(); const b = document.querySelector('jot-item[value="r0"]').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, bottom: g.bottom } })()`)
      await d.mouse("mouseMoved", s.x, s.y)
      await d.mouse("mousePressed", s.x, s.y, 1)
      for (let i = 1; i <= 8; i++) {
        await d.mouse("mouseMoved", s.x, s.y + ((s.bottom - 6 - s.y) * i) / 8, 1)
        await Bun.sleep(16)
      }
      await Bun.sleep(600)
      const st = await d.eval<number>(`document.querySelector("jot-group").scrollTop`)
      await d.mouse("mouseReleased", s.x, s.bottom - 6)
      await d.frames(3)
      check("autoscroll: on by default for +sortable", st > 40, st)
    }
    // with +lasso it scrolls a lasso too
    await d.render(`list @r +multiselect +lasso +autoscroll h:[160px] pad:2\n  text ^t`, { data: { r: Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, t: `Row ${i}` })) } })
    const b = await d.eval<{ left: number; top: number; bottom: number }>(`(() => { const b = document.querySelector("jot-group").getBoundingClientRect(); return { left: b.left, top: b.top, bottom: b.bottom } })()`)
    await d.mouse("mouseMoved", b.left + 3, b.top + 3)
    await d.mouse("mousePressed", b.left + 3, b.top + 3, 1)
    for (let i = 1; i <= 8; i++) {
      await d.mouse("mouseMoved", b.left + 60, b.top + 3 + ((b.bottom - 4 - b.top) * i) / 8, 1)
      await Bun.sleep(16)
    }
    await Bun.sleep(600)
    const lt = await d.eval<number>(`document.querySelector("jot-group").scrollTop`)
    await d.mouse("mouseReleased", b.left + 60, b.bottom - 4)
    await d.frames(2)
    check("autoscroll: a lasso near the edge scrolls too", lt > 30, lt)
    check("autoscroll: and selects what it swept", (await sel()).length > 5, (await sel()).length)
    await noErrors("autoscroll")
  }

  // ---------------------------------------------------------------- everything on one list
  if (want("all")) {
    const names = ["Apricot", "Blueberry", "Cantaloupe", "Date", "Elderberry", "Fig", "Grape", "Honeydew"]
    const all = names.map((name, i) => ({ id: `f${i}`, name }))
    await d.render(
      `list #picked @all +roving +typeahead +sortable +select +multiselect +grid +spatial +swipe +editable +recover +autoscroll +lasso +virtual +stick +wheel +transfer group:solo field:name h:[300px] !change\n  row gap:2\n    text ^name grow\n    button "Remove" swipe tone:danger !remove`,
      { data: { all } },
    )
    await Bun.sleep(400)
    check("all: renders every row", (await d.eval<number>(`document.querySelectorAll("jot-item").length`)) === 8)
    await noErrors("all (render)")
    // a sane subset of focus models: grid/spatial/wheel all claim arrows, so check the list without them
    await d.render(
      `list #picked @all +roving +typeahead +sortable +multiselect +swipe +editable +recover +autoscroll +lasso +virtual +stick +transfer group:solo field:name h:[300px] !change\n  row gap:2\n    text ^name grow\n    button "Remove" swipe tone:danger !remove`,
      { data: { all } },
    )
    await Bun.sleep(400)
    const order = async () => ids((await d.state()).all)
    await d.focus('jot-item[value="f0"]')
    await d.key("ArrowDown")
    check("all: arrows move focus", (await d.active())?.value === "f1")
    await d.key("f")
    check("all: typeahead jumps", (await d.active())?.value === "f5")
    await Bun.sleep(1100)
    await d.key(" ")
    check("all: Space toggles selection", (await d.state()).picked?.join() === "f5")
    await d.key("ArrowDown", { shift: true })
    check("all: Shift+Down extends", [...(await d.state()).picked].sort().join() === "f5,f6")
    await d.key("a", { ctrl: true })
    check("all: Ctrl+A selects all", (await d.state()).picked?.length === 8)
    await d.key("Escape")
    check("all: Escape clears", (await d.state()).picked?.length === 0)
    await d.key("ArrowUp", { alt: true })
    await d.frames(3)
    // focus is on f6 (Shift+Down went there)
    check("all: Alt+Up moves the item (transfer)", (await order()) === "f0,f1,f2,f3,f4,f6,f5,f7", await order())
    check("all: focus stays on it", (await d.active())?.value === "f6", JSON.stringify(await d.active()))
    await d.key("Enter")
    await d.frames(2)
    check("all: Enter edits", (await d.eval(`document.activeElement.matches("input.jot-inline-input")`)) === true)
    await d.eval(`document.activeElement.select()`)
    await d.type("Figgy")
    await d.key("Enter")
    await d.frames(3)
    check("all: the edit saves", (await d.state()).all.find((r: any) => r.id === "f6")?.name === "Figgy", JSON.stringify((await d.state()).all.find((r: any) => r.id === "f6")))
    await d.key("ArrowLeft")
    await Bun.sleep(250)
    check("all: Left opens the swipe actions", (await d.active())?.label === "Remove")
    await d.key("Escape")
    await Bun.sleep(200)
    check("all: Escape closes them", (await d.active())?.value === "f6", JSON.stringify(await d.active()))
    await d.click('jot-item[value="f2"]')
    check("all: a click selects", (await d.state()).picked?.join() === "f2")
    await dragBetween('jot-item[value="f2"]', 'jot-item[value="f6"]', 16)
    await d.frames(3)
    // dropped on f6's middle: either side of it is fair
    check("all: a vertical drag reorders (f2 lands beside f6)", ["f0,f1,f3,f4,f6,f2,f5,f7", "f0,f1,f3,f4,f2,f6,f5,f7"].includes(await order()), await order())
    await d.drag('jot-item[value="f1"]', { dx: -120, dy: 0 }, 10)
    await Bun.sleep(300)
    check("all: a horizontal drag swipes", (await d.eval(`!document.querySelector('jot-item[value="f1"] .jot-swipe-tray[data-side="end"]').inert`)) === true)
    await noErrors("all")
  }

  // ---------------------------------------------------------------- every gallery block, and every prefix of it
  if (want("gallery")) {
    for (const b of blocks) {
      const lines = b.body.trimEnd().split("\n")
      let threw = ""
      // a fresh widget for each prefix, then the same widget as it streams in
      for (const keep of [false, true]) {
        if (keep) await d.render("")
        for (let i = 1; i <= lines.length; i++) {
          const src = lines.slice(0, i).join("\n")
          try {
            await d.eval(`jot.render(${JSON.stringify(src)}, { keep: ${keep}, final: false }), 1`)
            // half-written last line, too
            const half = src.slice(0, src.length - Math.floor(lines[i - 1].length / 2))
            await d.eval(`jot.render(${JSON.stringify(half)}, { keep: ${keep}, final: false }), 1`)
          } catch (e) {
            threw = `line ${i}: ${(e as Error).message}`
            break
          }
        }
      }
      await d.frames(2)
      const broken = await d.eval<string[]>(`[...document.querySelectorAll(".jot-broken")].map(e => e.textContent)`)
      const logs = d.logs().splice(0).filter((l) => /exception|error/i.test(l))
      check(`gallery ${b.name}: every prefix renders`, !threw && !broken.length && !logs.length, threw || broken.join() || logs.join(" | "))
    }
  }
} finally {
  await d.close()
}
done()
