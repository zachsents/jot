// The data family: table (grid focus, cell ranges + TSV copy, header sort by key and click, row selection
// with select-all, a filter bound to an input, 10,000 virtualized rows), the semantic charts, video, audio,
// empty, avatars and kv; every gallery block renders, and so does every prefix of it.
import { readFileSync } from "node:fs"
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

/** The harness, with Vite's HMR socket stubbed: other modules changing on disk must not reload the page mid-check. */
async function open(opts: { dark?: boolean } = {}) {
  const d = await Driver.open(opts)
  await d.cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => { const W = window.WebSocket; const S = function (url, p) { if (p === "vite-hmr" || p === "vite-ping") { const t = new EventTarget(); t.readyState = 0; t.send = () => {}; t.close = () => {}; return t } return new W(url, p) }; S.prototype = W.prototype; Object.assign(S, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = S })()`,
  })
  await d.eval("window.__stale = 1")
  await d.cdp.send("Page.reload", {})
  if (!(await (d.cdp as any).waitFor("!window.__stale && !!window.jot", 30000))) throw new Error("the harness didn't reload")
  return d
}

const SHOTS = process.env.JOT_SHOTS // a directory: screenshots of each gallery block, light and dark

const people = [
  { id: "u1", name: "Ana", age: 31, status: "Active", tone: "positive", done: true },
  { id: "u2", name: "Ben", age: 24, status: "Invited", tone: "info", done: false },
  { id: "u3", name: "Cy", age: 45, status: "Paused", tone: "warning", done: false },
  { id: "u4", name: "Dee", age: 28, status: "Active", tone: "positive", done: true },
  { id: "u5", name: "Eve", age: 37, status: "Removed", tone: "danger", done: false },
]
const TABLE = `input #q "Filter"
table @people #picked select sort:#by filter:#q !select !sort !activate !copy
  column "Name" ^name
  column "Age" ^age align:end mono w:[80px]
  column "Status"
    badge ^status tone:^tone
  column "Done" w:[72px]
    checkbox ^done`

const cell = (row: number, col: number) => `jot-table-cell[row="${row}"][col="${col}"]`
const at = async (d: Driver) =>
  d.eval<{ row: number; col: number; text: string } | null>(
    `(() => { const a = document.activeElement?.closest("jot-table-cell"); return a ? { row: +a.getAttribute("row"), col: +a.getAttribute("col"), text: a.textContent.trim() } : null })()`,
  )
const firstColumn = (d: Driver) => d.eval<string[]>(`[...document.querySelectorAll(".jot-tbody > .jot-tr")].map(r => r.querySelector('jot-table-cell[col="1"]').textContent.trim())`)

const d = await open()
try {
  // ------------------------------------------------------------------ table: roles and one tab stop
  await d.render(TABLE, { data: { people } })
  const roles = await d.roles()
  const count = (r: string) => roles.filter((x) => x.role === r).length
  check("table: role grid", count("grid") === 1)
  check("table: a header row and 5 rows", count("row") === 6, count("row"))
  check("table: columnheaders (select + 4)", count("columnheader") === 5, count("columnheader"))
  check("table: gridcells", count("gridcell") === 25, count("gridcell"))
  check("table: aria-rowcount / aria-colcount", (await d.eval(`[document.querySelector("jot-table-grid").getAttribute("aria-rowcount"), document.querySelector("jot-table-grid").getAttribute("aria-colcount")].join()`)) === "6,5")
  check("table: aria-colindex on cells", (await d.eval(`document.querySelector('${cell(2, 3)}').getAttribute("aria-colindex")`)) === "4")
  check("table: aria-rowindex on rows", (await d.eval(`document.querySelector(".jot-tbody > .jot-tr").getAttribute("aria-rowindex")`)) === "2")
  check("table: one tab stop in the grid", (await d.eval(`[...document.querySelectorAll("jot-table-grid [tabindex]")].filter(e => e.tabIndex >= 0 && e.getAttribute("tabindex") !== "-1").length`)) === 1)
  check("table: template controls leave the tab stop", (await d.eval(`[...document.querySelectorAll("jot-table-grid ui-checkbox")].every(e => e.getAttribute("tabindex") === "-1")`)) === true)
  check("table: cell template draws per row (badges)", (await d.eval(`document.querySelectorAll("jot-table-grid .jot-badge").length`)) === 5)
  check("table: header names", (await d.eval(`[...document.querySelectorAll('[role=columnheader]')].map(e => e.textContent.trim()).join("|")`)) === "|Name|Age|Status|Done")

  // ------------------------------------------------------------------ keyboard cell navigation
  await d.focus(`jot-table-grid [tabindex="0"]`)
  let a = await at(d)
  check("keys: Tab stop starts at the first cell", a?.row === 0 && a?.col === 0, JSON.stringify(a))
  await d.key("ArrowDown")
  await d.key("ArrowRight")
  a = await at(d)
  check("keys: arrows move by cell", a?.row === 1 && a?.col === 1 && a.text === "Ana", JSON.stringify(a))
  await d.key("End")
  a = await at(d)
  check("keys: End goes to the row's last cell", a?.row === 1 && a?.col === 4, JSON.stringify(a))
  await d.key("Home")
  a = await at(d)
  check("keys: Home goes to the row's first cell", a?.row === 1 && a?.col === 0, JSON.stringify(a))
  await d.key("PageDown")
  a = await at(d)
  check("keys: PageDown moves down a page", a?.row === 5, JSON.stringify(a))
  await d.key("PageUp")
  a = await at(d)
  check("keys: PageUp moves up a page", (a?.row ?? 9) <= 1, JSON.stringify(a))
  await d.key("End", { ctrl: true })
  a = await at(d)
  check("keys: Ctrl+End goes to the last cell", a?.row === 5 && a?.col === 4, JSON.stringify(a))
  check("keys: still one tab stop after moving", (await d.eval(`[...document.querySelectorAll("jot-table-cell")].filter(e => e.getAttribute("tabindex") === "0").length`)) === 1)

  // ------------------------------------------------------------------ header sort: keyboard, then click
  await d.key("Home", { ctrl: true })
  await d.key("ArrowRight")
  a = await at(d)
  check("sort: focus reaches the Name header", a?.row === 0 && a?.text === "Name", JSON.stringify(a))
  await d.key("Enter")
  let s = await d.state()
  check("sort: Enter sorts ascending (sort:#by)", s.by === "name", s.by)
  check("sort: aria-sort ascending", (await d.eval(`document.querySelector('${cell(0, 1)}').getAttribute("aria-sort")`)) === "ascending")
  await d.key("Enter")
  s = await d.state()
  check("sort: Enter again sorts descending", s.by === "-name", s.by)
  check("sort: rows follow (descending)", (await firstColumn(d)).join() === "Eve,Dee,Cy,Ben,Ana", (await firstColumn(d)).join())
  check("sort: aria-sort descending", (await d.eval(`document.querySelector('${cell(0, 1)}').getAttribute("aria-sort")`)) === "descending")
  a = await at(d)
  check("sort: focus stays on the header", a?.row === 0 && a?.col === 1, JSON.stringify(a))
  await d.click(cell(0, 2))
  s = await d.state()
  check("sort: a click on Age sorts by age", s.by === "age", s.by)
  check("sort: numeric order", (await firstColumn(d)).join() === "Ben,Dee,Ana,Eve,Cy", (await firstColumn(d)).join())
  check("sort: only the sorted header has aria-sort", (await d.eval(`document.querySelectorAll("[aria-sort]").length`)) === 1)
  await d.click(cell(0, 2))
  check("sort: a second click flips it", (await d.state()).by === "-age")
  const sortEvents = (await d.events()).filter((e) => e.action === "sort")
  check("sort: !sort fired with the value", sortEvents.length === 4 && sortEvents[3].value === "-age", JSON.stringify(sortEvents.map((e) => e.value)))
  await d.eval(`jot.renderer.setState("by", "")`)
  await d.frames(2)

  // ------------------------------------------------------------------ cell range: Shift+arrows, drag, copy as TSV
  await d.click(cell(1, 1))
  await d.key("ArrowRight", { shift: true })
  await d.key("ArrowDown", { shift: true })
  check("range: Shift+arrows select a block", (await d.eval(`document.querySelectorAll("jot-table-cell[data-selected]").length`)) === 4)
  check("range: aria-selected on the block's cells", (await d.eval(`document.querySelectorAll('jot-table-cell[aria-selected="true"]').length`)) === 4)
  check("range: edges are marked", (await d.eval(`document.querySelector('${cell(1, 1)}').getAttribute("data-range-edge")`))?.includes("top") === true)
  const copied = await d.eval<string>(
    `(() => { const dt = new DataTransfer(); const ev = new ClipboardEvent("copy", { clipboardData: dt, bubbles: true, cancelable: true }); document.activeElement.dispatchEvent(ev); return dt.getData("text/plain") })()`,
  )
  check("range: copy gives TSV", copied === "Ana\t31\nBen\t24", JSON.stringify(copied))
  const copyEv = (await d.events()).find((e) => e.action === "copy")
  check("range: !copy fired with the text", copyEv?.value === "Ana\t31\nBen\t24")
  // the real shortcut: ⌘C runs the browser's copy command on the focused cell
  await d.eval(`window.__copied = null; document.addEventListener("copy", e => { window.__copied = e.clipboardData.getData("text/plain") }, { once: true })`)
  await d.cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "c", code: "KeyC", windowsVirtualKeyCode: 67, modifiers: 4, commands: ["copy"] })
  await d.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "c", code: "KeyC", windowsVirtualKeyCode: 67, modifiers: 4 })
  await d.frames()
  check("range: ⌘C copies the same TSV", (await d.eval("window.__copied")) === "Ana\t31\nBen\t24", await d.eval("window.__copied"))
  await d.key("Escape")
  check("range: Escape clears it", (await d.eval(`document.querySelectorAll("jot-table-cell[data-selected]").length`)) === 0)
  await d.drag(cell(2, 1), cell(4, 2))
  check("range: a pointer drag selects a block", (await d.eval(`document.querySelectorAll("jot-table-cell[data-selected]").length`)) === 6, await d.eval(`document.querySelectorAll("jot-table-cell[data-selected]").length`))
  await d.key("a", { ctrl: true })
  check("range: Ctrl+A selects every cell", (await d.eval(`document.querySelectorAll("jot-table-cell[data-selected]").length`)) === 30)
  const all = await d.eval<string>(
    `(() => { const dt = new DataTransfer(); document.activeElement.dispatchEvent(new ClipboardEvent("copy", { clipboardData: dt, bubbles: true, cancelable: true })); return dt.getData("text/plain") })()`,
  )
  check("range: copying everything includes the header row", all.split("\n")[0] === "Name\tAge\tStatus\tDone" && all.split("\n").length === 6, JSON.stringify(all.split("\n")[0]))
  await d.key("Escape")

  // ------------------------------------------------------------------ row selection: Space, click, Shift-click, select-all
  await d.click(cell(1, 1))
  await d.key(" ")
  s = await d.state()
  check("select: Space selects the row", JSON.stringify(s.picked) === '["u1"]', JSON.stringify(s.picked))
  check("select: the row is aria-selected", (await d.eval(`document.querySelector('.jot-tbody > .jot-tr[data-key="u1"]').getAttribute("aria-selected")`)) === "true")
  check("select: its checkbox is checked", (await d.eval(`document.querySelector('${cell(1, 0)} [role=checkbox]').getAttribute("aria-checked")`)) === "true")
  check("select: the header checkbox is mixed", (await d.eval(`document.querySelector('${cell(0, 0)} [role=checkbox]').getAttribute("aria-checked")`)) === "mixed")
  await d.click(cell(3, 0))
  check("select: a click on a row's checkbox adds it", JSON.stringify((await d.state()).picked) === '["u1","u3"]', JSON.stringify((await d.state()).picked))
  await d.eval(`(() => { const el = document.querySelector('${cell(5, 0)}'); const b = el.getBoundingClientRect(); window.__shift = [b.left + b.width / 2, b.top + b.height / 2] })()`)
  const [sx, sy] = await d.eval<number[]>("window.__shift")
  await d.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: sx, y: sy, button: "left", buttons: 1, clickCount: 1, modifiers: 8 })
  await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: sx, y: sy, button: "left", buttons: 0, clickCount: 1, modifiers: 8 })
  await d.frames(2)
  check("select: Shift-click extends a range", JSON.stringify([...(await d.state()).picked].sort()) === '["u1","u3","u4","u5"]', JSON.stringify((await d.state()).picked))
  await d.click(cell(0, 0))
  check("select: the header checkbox selects all", (await d.state()).picked.length === 5)
  check("select: header checkbox checked", (await d.eval(`document.querySelector('${cell(0, 0)} [role=checkbox]').getAttribute("aria-checked")`)) === "true")
  await d.focus(cell(0, 0))
  await d.key(" ")
  check("select: Space on the header checkbox clears all", (await d.state()).picked.length === 0, JSON.stringify((await d.state()).picked))
  check("select: !select fired", (await d.events()).filter((e) => e.action === "select").length >= 5)
  check("select: footer counts the selection", (await d.eval(`document.querySelector(".jot-table-foot").textContent`)) === "5 rows")
  await d.eval(`jot.renderer.setState("picked", ["u2"])`)
  await d.frames(2)
  check("select: a value set from outside shows", (await d.eval(`document.querySelector('.jot-tbody > .jot-tr[data-key="u2"]').hasAttribute("data-selected")`)) === true)

  // ------------------------------------------------------------------ controls in cells, Enter activates
  await d.click(cell(2, 1))
  await d.key("End")
  await d.key(" ")
  check("cells: Space on a checkbox cell toggles the row's field", (await d.state()).people.find((p: any) => p.id === "u2").done === true)
  a = await at(d)
  check("cells: focus stays on the cell", a?.row === 2 && a?.col === 4, JSON.stringify(a))
  await d.click(`${cell(3, 4)} ui-checkbox`)
  check("cells: a click on a cell's checkbox toggles it", (await d.state()).people.find((p: any) => p.id === "u3").done === true)
  await d.key("ArrowLeft")
  a = await at(d)
  check("cells: arrows still move after a click on a control", a?.row === 3 && a?.col === 3, JSON.stringify(a))
  await d.key("Enter")
  const act = (await d.events()).find((e) => e.action === "activate")
  check("cells: Enter fires !activate with the row", act?.item?.id === "u3" || act?.value?.id === "u3", JSON.stringify(act?.value))

  // ------------------------------------------------------------------ filter bound to an input
  await d.focus("input.jot-input")
  await d.type("ev")
  check("filter: typing filters the rows", (await firstColumn(d)).join() === "Eve", (await firstColumn(d)).join())
  check("filter: aria-rowcount follows", (await d.eval(`document.querySelector("jot-table-grid").getAttribute("aria-rowcount")`)) === "2")
  check("filter: footer says how many match", (await d.eval(`document.querySelector(".jot-table-foot").textContent`)).startsWith("1 of 5 rows"))
  await d.type("zz")
  check("filter: no match shows the empty row", (await d.eval(`(() => { const e = document.querySelector(".jot-table-empty"); return !e.hidden && e.textContent })()`)) === "No rows match “evzz”")
  await d.eval(`jot.renderer.setState("q", "")`)
  await d.frames(2)
  check("filter: clearing it brings every row back", (await firstColumn(d)).length === 5)

  // ------------------------------------------------------------------ 10,000 rows, virtualized
  const ms = await d.eval<number>(`(async () => {
    const rows = Array.from({ length: 10000 }, (_, i) => ({ id: "r" + i, name: "Row " + i, n: (i * 7919) % 10007, city: ["Lisbon", "Oslo", "Kyoto", "Lima"][i % 4] }))
    const t = performance.now()
    jot.render('table @rows sort:#s h:[420px]\\n  column "Name" ^name\\n  column "N" ^n align:end mono w:[90px]\\n  column "City" ^city', { data: { rows } })
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
    return performance.now() - t
  })()`)
  check("10k: renders in under 1s", ms < 1000, `${Math.round(ms)}ms`)
  console.log(`      10,000 rows rendered in ${Math.round(ms)}ms`)
  const drawn = await d.eval<number>(`document.querySelectorAll(".jot-tbody > .jot-tr").length`)
  check("10k: only the rows in view are in the DOM", drawn > 5 && drawn < 80, drawn)
  check("10k: aria-rowcount counts every row", (await d.eval(`document.querySelector("jot-table-grid").getAttribute("aria-rowcount")`)) === "10001")
  check("10k: the scroller is as tall as every row", (await d.eval(`document.querySelector(".jot-tbody").offsetHeight`)) === 360000)
  await d.focus(`jot-table-grid [tabindex="0"]`)
  await d.key("ArrowDown")
  await d.key("PageDown")
  a = await at(d)
  check("10k: PageDown moves a page", (a?.row ?? 0) > 5, JSON.stringify(a))
  await d.key("End", { ctrl: true })
  await d.frames(3)
  a = await at(d)
  check("10k: Ctrl+End reaches row 10,000 (rendered on demand)", a?.row === 10000 && a?.text === "Lima", JSON.stringify(a))
  check("10k: the last row has aria-rowindex 10001", (await d.eval(`document.activeElement.closest("[role=row]").getAttribute("aria-rowindex")`)) === "10001")
  await d.key("ArrowUp", { shift: true })
  await d.key("ArrowLeft", { shift: true })
  const tail = await d.eval<string>(`(() => { const dt = new DataTransfer(); document.activeElement.dispatchEvent(new ClipboardEvent("copy", { clipboardData: dt, bubbles: true, cancelable: true })); return dt.getData("text/plain") })()`)
  check("10k: copy from far down the list", tail === `${(9998 * 7919) % 10007}\tKyoto\n${(9999 * 7919) % 10007}\tLima`, JSON.stringify(tail))
  await d.key("Home", { ctrl: true })
  await d.key("ArrowRight")
  const t0 = Date.now()
  await d.key("Enter")
  const sortMs = Date.now() - t0
  await d.eval(`document.querySelector("jot-table-grid").scrollTop = 0`)
  await d.frames(3)
  const top = await d.eval<string>(`document.querySelector('.jot-tbody > .jot-tr[aria-rowindex="2"] [col="1"]')?.textContent.trim()`)
  check("10k: sorting by keyboard works", (await d.state()).s === "n" && top === "0", top)
  check("10k: a sort stays fast", sortMs < 1000, `${sortMs}ms`)
  await d.eval(`document.querySelector("jot-table-grid").scrollTop = 180000`)
  await d.frames(3)
  const mid = await d.eval<string[]>(`[...document.querySelectorAll(".jot-tbody > .jot-tr")].map(r => r.getAttribute("aria-rowindex"))`)
  check("10k: scrolling draws the rows there", mid.some((x) => Number(x) > 4900 && Number(x) < 5100) && mid.length < 80, mid.slice(0, 3).join())

  // ------------------------------------------------------------------ auto columns, empty collection, streaming
  await d.render(`table @files`, { data: { files: [{ id: "f1", file: "a.pdf", size: 2 }, { id: "f2", file: "b.key", size: 9 }] } })
  check("table: no columns means one per field", (await d.eval(`[...document.querySelectorAll('[role=columnheader]')].map(e => e.textContent.trim()).join("|")`)) === "File|Size")
  await d.render(`table @spent\n  column "Name" ^name\n  column "Cost" ^cost fmt:usd or:free\n  column "Used" ^used suffix:" g" prefix:"~"`, {
    data: { spent: [{ id: "a", name: "Clips", cost: 4.5, used: 128 }, { id: "b", name: "Hooks", used: 12.5 }] },
  })
  const said = await d.eval<string>(`[...document.querySelectorAll(".jot-tbody > .jot-tr")].map(r => [...r.querySelectorAll("jot-table-cell")].map(c => c.textContent.trim()).join("|")).join(" / ")`)
  check("table: a column's `fmt:`, `prefix:`, `suffix:` and `or:`", said === "Clips|$4.50|~128 g / Hooks|free|~12.5 g", said)
  await d.render(`table @nothing\n  column "Name" ^name`)
  check("table: an empty collection says so", (await d.eval(`(() => { const e = document.querySelector(".jot-table-empty"); return !e.hidden && e.textContent })()`)) === "No rows yet")

  // ------------------------------------------------------------------ charts
  const sales = [
    { month: "Jan", region: "N", sales: 120 },
    { month: "Jan", region: "S", sales: 80 },
    { month: "Feb", region: "N", sales: 132 },
    { month: "Feb", region: "S", sales: 95 },
  ]
  const charts: [string, Record<string, unknown[]>][] = [
    [`bars "Revenue" @sales x:month y:sales color:region h:[200px]`, { sales }],
    [`bars @sales x:month y:sales color:region stack horizontal`, { sales }],
    [`lines @v x:day y:n color:src`, { v: [{ day: "2025-03-01", n: 3, src: "a" }, { day: "2025-03-02", n: 5, src: "a" }, { day: "2025-03-01", n: 2, src: "b" }, { day: "2025-03-02", n: 4, src: "b" }] }],
    [`area @v x:day y:n color:src stack`, { v: [{ day: "2025-03-01", n: 3, src: "a" }, { day: "2025-03-02", n: 5, src: "a" }, { day: "2025-03-01", n: 2, src: "b" }, { day: "2025-03-02", n: 4, src: "b" }] }],
    [`scatter @c x:hp y:mpg color:o size:w`, { c: [{ hp: 90, mpg: 30, o: "J", w: 2 }, { hp: 150, mpg: 20, o: "U", w: 3 }] }],
    [`donut @s theta:value color:b`, { s: [{ b: "A", value: 60 }, { b: "B", value: 40 }] }],
    [`histogram @o x:total bins:10`, { o: Array.from({ length: 50 }, (_, i) => ({ total: (i * 37) % 100 })) }],
    [`sparkline @t y:v`, { t: Array.from({ length: 20 }, (_, i) => ({ v: Math.sin(i / 3) })) }],
    [`heatmap @days x:date y:count tone:positive`, { days: Array.from({ length: 60 }, (_, i) => ({ date: new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), count: i % 7 })) }],
  ]
  for (const [src, data] of charts) {
    const type = src.split(" ")[0]
    await d.render(src, { data })
    const errs = await d.settledErrors(8000, 400)
    const svg = await d.eval<number>(`document.querySelectorAll(".jot-dchart svg .mark-${type === "donut" ? "arc" : type === "heatmap" ? "rect" : type === "scatter" ? "symbol" : type === "lines" || type === "sparkline" ? "line" : type === "area" ? "area" : "rect"} path").length`)
    check(`${type}: draws through Vega-Lite (${src.split(" ").slice(1).join(" ").slice(0, 40)})`, errs.length === 0 && svg > 0, JSON.stringify(errs) + ` marks:${svg}`)
    const label = await d.eval<string>(`document.querySelector(".jot-dchart").getAttribute("role") + ":" + document.querySelector(".jot-dchart").getAttribute("aria-label")`)
    check(`${type}: role img with a description`, label.startsWith("img:") && label.length > 12, label)
  }
  await d.render(`bars @sales x:month y:revenue\n`, { data: { sales } })
  const bad = await d.settledErrors(3000, 300)
  check("charts: a missing field is reported to the agent", bad.length === 1 && /no field "revenue"/.test(bad[0].message) && /month, region, sales/.test(bad[0].message), JSON.stringify(bad))
  check("charts: and shown in the box", /no field "revenue"/.test(await d.eval(`document.querySelector(".jot-dchart-msg")?.textContent ?? ""`)))
  await d.render(`lines @nothing x:a y:b`)
  check("charts: an empty collection is a quiet placeholder", (await d.settledErrors(2000, 200)).length === 0 && (await d.eval(`document.querySelector(".jot-dchart-msg").textContent`)) === "No data yet")
  // live data: pushing a row redraws
  await d.render(`bars @sales x:month y:sales`, { data: { sales } })
  await d.settledErrors(6000, 300)
  await d.eval(`jot.renderer.store.set("sales", [...jot.renderer.store.get("sales"), { month: "Mar", region: "N", sales: 150 }])`)
  await d.eval(`new Promise(r => setTimeout(r, 900))`)
  check("charts: new rows redraw the chart", (await d.eval(`document.querySelectorAll(".jot-dchart svg .mark-rect path").length`)) === 5)

  // ------------------------------------------------------------------ media
  const wav = (() => {
    const n = 8000
    const b = Buffer.alloc(44 + n * 2)
    b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
    b.writeUInt32LE(4000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40)
    return `data:audio/wav;base64,${b.toString("base64")}`
  })()
  await d.render(`audio "Episode 12" "The data issue" src:"${wav}" !play !pause\n`)
  await d.eval(`new Promise(r => setTimeout(r, 400))`)
  check("audio: a labelled group", (await d.eval(`document.querySelector(".jot-audio").getAttribute("role") + "|" + document.querySelector(".jot-audio").getAttribute("aria-label")`)) === "group|Episode 12")
  check("audio: duration shows", /\/ 0:02$/.test(await d.eval(`document.querySelector(".jot-audio-time").textContent`)), await d.eval(`document.querySelector(".jot-audio-time").textContent`))
  await d.click(".jot-audio-play")
  await d.eval(`new Promise(r => setTimeout(r, 300))`)
  check("audio: the play button plays", (await d.eval(`!document.querySelector(".jot-audio audio").paused`)) === true)
  check("audio: and becomes Pause", (await d.eval(`document.querySelector(".jot-audio-play").getAttribute("aria-label")`)) === "Pause")
  check("audio: !play fired", (await d.events()).some((e) => e.action === "play"))
  await d.focus(".jot-audio-play")
  await d.key(" ")
  await d.frames(2)
  check("audio: Space on it pauses", (await d.eval(`document.querySelector(".jot-audio audio").paused`)) === true && (await d.events()).some((e) => e.action === "pause"))
  await d.focus(".jot-audio-seek input[role=slider]")
  await d.key("End")
  await d.frames(2)
  check("audio: the seek slider moves the playhead by key", (await d.eval(`document.querySelector(".jot-audio audio").currentTime`)) > 1.5, await d.eval(`document.querySelector(".jot-audio audio").currentTime`))
  const vt = await d.eval<string>(`document.querySelector(".jot-audio-seek [role=slider]").getAttribute("aria-label") + ": " + document.querySelector(".jot-audio-seek [role=slider]").getAttribute("aria-valuetext")`)
  check("audio: the seek slider is named and announces time", vt === "Seek: 0:02 of 0:02", vt)
  await d.click(".jot-audio-mute")
  check("audio: mute toggles (aria-pressed)", (await d.eval(`document.querySelector(".jot-audio-mute").getAttribute("aria-pressed") + "|" + document.querySelector(".jot-audio audio").muted`)) === "true|true")
  check("audio: icon buttons have tooltips", (await d.eval(`document.querySelectorAll(".jot-audio ui-tooltip").length`)) === 2)

  await d.render(`video "Flower" src:"/nope.mp4" poster:"/poster.jpg" captions:"/c.vtt" !play`)
  await d.eval(`new Promise(r => setTimeout(r, 900))`) // the last line is still "streaming": its url loads once it settles
  check("video: native controls, poster, label", (await d.eval(`(() => { const v = document.querySelector(".jot-video video"); return [v.controls, v.getAttribute("poster"), v.getAttribute("aria-label"), v.querySelector("track")?.kind].join("|") })()`)) === "true|/poster.jpg|Flower|captions")
  await d.eval(`new Promise(r => setTimeout(r, 600))`)
  check("video: a file that can't play says so", (await d.eval(`!document.querySelector(".jot-media-fail").hidden`)) === true)

  // ------------------------------------------------------------------ empty, avatars, kv
  await d.render(`empty "No results" "Try another search" icon:search\n  button "Clear"`)
  check("empty: status with title, text and action", (await d.eval(`(() => { const e = document.querySelector(".jot-empty"); return [e.getAttribute("role"), e.querySelector(".jot-empty-title").textContent, e.querySelector(".jot-empty-sub").textContent, e.querySelectorAll("button").length].join("|") })()`)) === "status|No results|Try another search|1")
  const team = ["Ana Ortiz", "Ben Okafor", "Cy Twombly", "Dee Dee", "Eve Arden", "Fay Wray", "Gus Van"].map((name, i) => ({ name, photo: i === 1 ? "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==" : "" }))
  await d.render(`avatars "Reviewers" @team max:4`, { data: { team } })
  const av = await d.eval<string>(`[...document.querySelectorAll(".jot-avatars > *")].map(e => e.querySelector("img") ? "img" : e.textContent).join("|")`)
  check("avatars: max-1 avatars (initials or photo) then +N", av === "AO|img|CT|+4", av)
  check("avatars: the group is named", (await d.eval(`document.querySelector(".jot-avatars").getAttribute("aria-label")`)) === "Reviewers: Ana Ortiz, Ben Okafor, Cy Twombly and 4 more")
  await d.eval(`jot.renderer.store.set("team", jot.renderer.store.get("team").slice(0, 2))`)
  await d.frames(2)
  check("avatars: follows the collection", (await d.eval(`document.querySelectorAll(".jot-avatars > *").length`)) === 2)
  await d.render(`kv\n  item "Plan" "Pro"\n  item "Seats" #seats mono\n  item "Status"\n    badge "Active" tone:positive`)
  await d.eval(`jot.renderer.setState("seats", 12)`)
  await d.frames(2)
  const kv = await d.eval<string>(`[...document.querySelectorAll(".jot-kv dt")].map(e => e.textContent).join("|") + "=" + [...document.querySelectorAll(".jot-kv dd")].map(e => e.textContent).join("|")`)
  check("kv: a definition list (strings, #state, child nodes)", kv === "Plan|Seats|Status=Pro|12|Active", kv)
  check("kv: dt/dd pairs in a dl", (await d.eval(`document.querySelector(".jot-kv").tagName + document.querySelectorAll(".jot-kv > div > dt + dd").length`)) === "DL3")

  // ------------------------------------------------------------------ the gallery: every block, every prefix
  const gallery = readFileSync(new URL("../../src/gallery/data.jot", import.meta.url), "utf8")
  const blocks = gallery.split(/^(?=\/\/ --- )/m).filter((b) => b.startsWith("// --- "))
  const names = blocks.map((b) => /^\/\/ --- (\w+)/.exec(b)![1])
  for (const c of ["table", "column", "bars", "lines", "area", "scatter", "donut", "histogram", "sparkline", "heatmap", "video", "audio", "empty", "avatars", "kv"])
    check(`gallery: has ${c}`, names.includes(c))
  for (const [i, b] of blocks.entries()) {
    await d.render(b)
    const errs = (await d.settledErrors(8000, 300)).filter((e: any) => !/load|network|fetch/i.test(e.message))
    const broken = await d.eval<number>(`document.querySelectorAll(".jot-broken").length`)
    check(`gallery ${names[i]}: renders clean`, errs.length === 0 && broken === 0, JSON.stringify(errs))
    const lines = b.split("\n")
    let thrown = 0
    let brokenAt = ""
    for (let k = 1; k <= lines.length; k++) {
      const head = lines.slice(0, k - 1).join("\n")
      const line = lines[k - 1]
      // the whole line, and the line cut halfway (a token still streaming)
      for (const cut of [line, line.slice(0, Math.ceil(line.length / 2))]) {
        const prefix = head ? `${head}\n${cut}` : cut
        const r = await d.eval(`(() => { try { jot.render(${JSON.stringify(prefix)}, { keep: true, final: false }); return document.querySelectorAll(".jot-broken").length } catch (e) { return "throw: " + e.message } })()`)
        if (r !== 0) {
          thrown++
          brokenAt ||= `line ${k}: ${String(r)}`
        }
      }
    }
    check(`gallery ${names[i]}: every prefix renders`, thrown === 0, brokenAt)
  }
  const logs = d.logs()
  const pageErrors = logs.filter((l) => /^(exception|console\.error)/.test(l) && !/Failed to load resource|net::|MEDIA_ERR|NotSupportedError|404|play\(\)/i.test(l))
  check("no uncaught page errors", pageErrors.length === 0, JSON.stringify(pageErrors.slice(0, 3)))
  const sdkWarnings = logs.filter((l) => /jot-table/.test(l))
  check("no UI SDK warnings about the table primitive", sdkWarnings.length === 0, JSON.stringify(sdkWarnings.slice(0, 3)))
} finally {
  await d.close()
}

// screenshots of each gallery block, light and dark (JOT_SHOTS=<dir>)
if (SHOTS) {
  const gallery = readFileSync(new URL("../../src/gallery/data.jot", import.meta.url), "utf8")
  const blocks = gallery.split(/^(?=\/\/ --- )/m).filter((b) => b.startsWith("// --- "))
  for (const dark of [false, true]) {
    const s = await open({ dark })
    try {
      for (const b of blocks) {
        const name = /^\/\/ --- (\w+)/.exec(b)![1]
        await s.render(b)
        await s.settledErrors(8000, 600)
        await s.shot(`${SHOTS}/${name}-${dark ? "dark" : "light"}.png`, ".jot-root > *:not([hidden])")
      }
    } finally {
      await s.close()
    }
  }
}
done()
