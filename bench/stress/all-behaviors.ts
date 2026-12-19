// Every group behavior stacked on one 200-row list (+roving +typeahead +sortable +multiselect +transfer +editable
// +swipe +virtual +recover +autoscroll +stick), with element traits on its rows (+hold on a row button, +announce on
// the row text) and a second list on the same transfer board. Driven by keyboard and pointer: type-to-jump,
// Alt+Arrow and Space reorder, Shift ranges, F2/Enter edit, swipe, a drag to the other list, End and Home over the
// virtual rows. +grid, +spatial and +wheel are left out on purpose: all three claim the arrow keys (see
// src/gallery/group-traits.jot and tests/web/group-traits.check.ts), so they can't share a list with +roving.
import { Driver } from "../../scripts/drive"
import type { T } from "../run"

export const id = "all-behaviors"
export const title = "Every group behavior on one 200-row list"
export const notes =
  "11 group traits plus +hold and +announce on the rows, and a second list on the same board. With +multiselect stacked, Space selects (it doesn't pick up), so Space-carry reorder is driven on the second list and the big list reorders with Alt+Arrow and the pointer."

const WORDS = ["Apricot", "Blueberry", "Cantaloupe", "Date", "Elderberry", "Fig", "Grape", "Honeydew", "Iceberg", "Jackfruit", "Kiwi", "Lime", "Mango", "Nectarine", "Olive", "Papaya", "Quince", "Raspberry", "Satsuma", "Tangerine", "Ugli", "Vanilla", "Watermelon", "Ximenia", "Yuzu", "Zucchini"]
const ROWS = Array.from({ length: 200 }, (_, i) => ({ id: `r${i}`, name: `${WORDS[i % 26]} ${i + 1}` }))
const OTHER = [
  { id: "o1", name: "Oat" },
  { id: "o2", name: "Pear" },
  { id: "o3", name: "Rye" },
]

export const SOURCE = `col gap:3 w:[460px]
  card "Everything" w:[460px]
    list #picked @all +roving +typeahead +sortable +multiselect +transfer +editable +swipe +virtual +recover +autoscroll +stick group:board label:"Everything" field:name h:[320px] !change
      row gap:2
        text ^name grow +announce
        button icon:trash label:"Delete" variant:ghost size:sm +hold delay:500 !remove
        button "Archive" swipe tone:accent !archive
  card "Elsewhere" w:[460px]
    list @other +transfer +sortable group:board label:"Elsewhere" h:[200px] !move
      text ^name
  \`\`\`js
  on("remove", (e) => set("all", state.all.filter((t) => t.id !== e.item.id)))
  on("archive", (e) => set("all", state.all.filter((t) => t.id !== e.item.id)))
  \`\`\`
`

export async function run(d: Driver, t: T) {
  const ids = (rows: any[]) => (rows ?? []).map((r: any) => r.id)
  const all = async () => ids((await d.state()).all)
  const other = async () => ids((await d.state()).other)
  const picked = async () => [...((await d.state()).picked ?? [])].map(String).sort()
  const A = `jot-group[aria-label="Everything"]`
  const B = `jot-group[aria-label="Elsewhere"]`
  const item = (k: string) => `jot-item[value="${k}"]`
  const active = () => d.active()
  const rendered = () => d.eval<number>(`document.querySelectorAll('${A} jot-item').length`)
  const scroll = () => d.eval<{ top: number; height: number; client: number }>(`(() => { const g = document.querySelector('${A}'); return { top: g.scrollTop, height: g.scrollHeight, client: g.clientHeight } })()`)
  const atBottom = async () => {
    const s = await scroll()
    return s.top + s.client >= s.height - 4
  }
  const lastEvent = async (action: string) => [...(await d.events())].reverse().find((e) => e.action === action)
  /** both ends measured before moving (d.drag scrolls each end into view, which shifts a scrolling list) */
  const dragBetween = async (from: string, to: string, steps = 16, holdMs = 0) => {
    const [a, b] = await d.eval<{ x: number; y: number }[]>(
      `[${JSON.stringify(from)}, ${JSON.stringify(to)}].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })`,
    )
    await d.mouse("mouseMoved", a.x, a.y)
    await d.mouse("mousePressed", a.x, a.y, 1)
    for (let i = 1; i <= steps; i++) {
      await d.mouse("mouseMoved", a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, 1)
      await Bun.sleep(16)
    }
    if (holdMs) await Bun.sleep(holdMs)
    await d.mouse("mouseReleased", b.x, b.y)
    await d.frames(3)
  }

  const { report } = await d.render(SOURCE, { data: { all: ROWS, other: OTHER } })
  t("compiles without warnings", !report.diagnostics.some((x: any) => x.level === "warn"), JSON.stringify(report.diagnostics.slice(0, 3)))
  await Bun.sleep(500)

  // ------------------------------------------------ +virtual, +stick (a fresh log starts at its latest row)
  t("virtual: 200 rows in the collection, a window in the page", (await all()).length === 200 && (await rendered()) < 60, `${(await all()).length} rows, ${await rendered()} rendered`)
  // rows with their own controls in a selecting list make a grid of rows: the grid says aria-rowcount, a row its
  // aria-rowindex (a listbox's options would say aria-setsize and aria-posinset)
  t("virtual: rows say where they sit (a grid's aria-rowcount, a row's aria-rowindex)", (await d.eval(`document.querySelector('${A}').getAttribute("role")`)) === "grid" && (await d.eval(`document.querySelector('${A}').getAttribute("aria-rowcount")`)) === "200" && !!(await d.eval(`document.querySelector('${A} jot-item').getAttribute("aria-rowindex")`)))
  t("stick: the list opens at its latest row", await atBottom(), JSON.stringify(await scroll()))
  await d.eval(`jot.renderer.store.set("all", [...jot.renderer.store.get("all"), { id: "new1", name: "Zest 201" }])`)
  await Bun.sleep(400)
  t("stick: a new row while at the bottom is followed", (await atBottom()) && (await d.exists(item("new1"))), JSON.stringify(await scroll()))

  // ------------------------------------------------ End / Home over the virtual rows (the list starts at its end)
  await d.focus(`${A} jot-item`)
  await d.key("Home")
  await Bun.sleep(300)
  t("virtual: Home reaches the first row (unrendered a moment ago)", (await active())?.value === "r0", JSON.stringify(await active()))
  t("virtual: still only a window rendered after Home", (await rendered()) < 60, await rendered())
  // the reader scrolls up with the wheel (whatever Home did), then a row arrives
  {
    const c = await d.center(A)
    for (let i = 0; i < 6; i++) {
      await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: c.x, y: c.y, deltaX: 0, deltaY: -4000 })
      await Bun.sleep(60)
    }
    await Bun.sleep(300)
  }
  await d.eval(`jot.renderer.store.set("all", [...jot.renderer.store.get("all"), { id: "new2", name: "Zest 202" }])`)
  await Bun.sleep(400)
  const sc = await scroll()
  t("stick: scrolled up, a new row doesn't pull the list down", sc.top < 100 && !(await atBottom()), JSON.stringify(sc))
  t("stick: a jump-to-latest button shows", await d.eval<boolean>(`(() => { const b = document.querySelector('${A} .jot-stick-jump'); return !!b && !b.hidden && b.checkVisibility() })()`))
  // put the collection back to the 200 rows
  await d.eval(`jot.renderer.store.set("all", jot.renderer.store.get("all").filter(r => !r.id.startsWith("new")))`)
  await Bun.sleep(300)
  await d.focus(`${A} ${item("r0")}`)
  t("virtual: after a wheel scroll to the top the first row is rendered and takes focus", (await active())?.value === "r0", JSON.stringify(await active()))

  // ------------------------------------------------ +roving, +typeahead
  await d.key("ArrowDown")
  t("roving: ArrowDown moves focus", (await active())?.value === "r1", JSON.stringify(await active()))
  await d.key("g")
  t("typeahead: a letter jumps to the matching row", (await active())?.value === "r6", JSON.stringify(await active()))
  await Bun.sleep(1100)

  // ------------------------------------------------ +multiselect: Space, Shift+Arrow, Shift-click, Ctrl+A, Escape
  await d.key(" ")
  t("multiselect: Space selects the focused row (Space is the selection's, not a pick-up)", (await picked()).join() === "r6" && (await all())[6] === "r6", JSON.stringify(await picked()))
  await d.key("ArrowDown", { shift: true })
  await d.key("ArrowDown", { shift: true })
  t("multiselect: Shift+Down twice extends the range", (await picked()).join() === "r6,r7,r8", JSON.stringify(await picked()))
  await d.click(`${A} ${item("r2")} .jot-text`)
  {
    const c = await d.center(`${A} ${item("r5")} .jot-text`)
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: c.x, y: c.y, button: "left", buttons: 1, clickCount: 1, modifiers: 8 })
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: c.x, y: c.y, button: "left", clickCount: 1, modifiers: 8 })
    await d.frames(2)
  }
  t("multiselect: click then Shift-click selects the range", (await picked()).join() === "r2,r3,r4,r5", JSON.stringify(await picked()))
  await d.key("a", { ctrl: true })
  t("multiselect: Ctrl+A selects all 200 (rendered or not)", (await picked()).length === 200, (await picked()).length)
  await d.key("Escape")
  t("multiselect: Escape clears", (await picked()).length === 0, (await picked()).length)

  // ------------------------------------------------ keyboard reorder: Alt+Arrow here, Space carry on the other list
  await d.focus(`${A} ${item("r3")}`)
  await d.key("ArrowDown", { alt: true })
  await d.frames(3)
  t("sortable/transfer: Alt+Down moves the row one place", (await all()).slice(0, 6).join() === "r0,r1,r2,r4,r3,r5", (await all()).slice(0, 6).join())
  t("sortable/transfer: focus stays on the moved row", (await active())?.value === "r3", JSON.stringify(await active()))
  await d.focus(`${B} ${item("o1")}`)
  await d.key(" ")
  t("sortable (other list): Space picks the row up", await d.exists(`${B} ${item("o1")}[data-moving]`))
  await d.key("ArrowDown")
  await d.key(" ")
  await d.frames(3)
  t("sortable (other list): Down then Space drops it one lower", (await other()).join() === "o2,o1,o3", (await other()).join())

  // ------------------------------------------------ +editable (F2 and Enter), +announce on the row text
  await d.focus(`${A} ${item("r4")}`)
  // what screen readers hear: everything written to the shared live regions from here on
  await d.eval(`(() => { window.__said = []; new MutationObserver(() => { for (const a of document.querySelectorAll("[data-ui-sdk-announcer], [aria-live]")) if (a.textContent.trim()) window.__said.push(a.textContent.trim()) }).observe(document.body, { subtree: true, childList: true, characterData: true }); return 1 })()`)
  await d.key("F2")
  await d.frames(2)
  t("editable: F2 opens an input with the row's text", (await d.eval(`document.activeElement.matches("input.jot-inline-input") && document.activeElement.value`)) === "Elderberry 5")
  await d.eval(`document.activeElement.select()`)
  await d.type("Plum")
  await d.key("Enter")
  await d.frames(3)
  const r4 = (await d.state()).all.find((r: any) => r.id === "r4")
  t("editable: Enter saves to the row's field", r4?.name === "Plum", JSON.stringify(r4))
  t("editable: focus goes back to the row", (await active())?.value === "r4", JSON.stringify(await active()))
  await Bun.sleep(400)
  const said = await d.eval<string[]>(`window.__said`)
  t("announce: the edited row text is read out", said.some((x) => x.includes("Plum")), JSON.stringify([...new Set(said)].slice(-4)))
  await d.key("Enter")
  await d.frames(2)
  t("editable: Enter opens it too (Enter is the editor's, not the selection's)", (await d.eval(`document.activeElement.matches("input.jot-inline-input")`)) === true)
  await d.type("zzz")
  await d.key("Escape")
  await d.frames(2)
  t("editable: Escape cancels", (await d.state()).all.find((r: any) => r.id === "r4")?.name === "Plum" && (await active())?.value === "r4")

  // ------------------------------------------------ +swipe (keys and pointer), then +recover through an action
  await d.key("ArrowLeft")
  await Bun.sleep(300)
  t("swipe: Left opens the row's actions and focuses the first", (await active())?.label === "Archive", JSON.stringify(await active()))
  await d.key("Escape")
  await Bun.sleep(250)
  t("swipe: Escape closes them, focus back on the row", (await active())?.value === "r4", JSON.stringify(await active()))
  await d.drag(`${A} ${item("r1")}`, { dx: -120, dy: 0 }, 10)
  await Bun.sleep(300)
  t("swipe: a horizontal pointer drag opens the tray", await d.eval<boolean>(`!document.querySelector('${A} ${item("r1")} .jot-swipe-tray[data-side="end"]').inert`))
  await d.clickAt(5, 5)
  await Bun.sleep(300)
  await d.focus(`${A} ${item("r2")}`)
  await d.key("ArrowLeft")
  await Bun.sleep(300)
  await d.key("Enter")
  await Bun.sleep(400)
  t("swipe: Enter on Archive runs the action with its row", (await lastEvent("archive"))?.item?.id === "r2" && !(await all()).includes("r2"), JSON.stringify((await lastEvent("archive"))?.item))
  t("recover: focus lands on a neighbor of the removed row", ["r1", "r4"].includes((await active())?.value ?? ""), JSON.stringify(await active()))

  // ------------------------------------------------ +hold on a row button (an element trait inside the list)
  {
    const before = (await all()).length
    await d.click(`${A} ${item("r5")} button[aria-label="Delete"]`)
    await Bun.sleep(300)
    t("hold: a short press doesn't fire", (await all()).includes("r5") && (await all()).length === before)
    const c = await d.center(`${A} ${item("r5")} button[aria-label="Delete"]`)
    await d.mouse("mouseMoved", c.x, c.y)
    await d.mouse("mousePressed", c.x, c.y, 1)
    await Bun.sleep(900)
    await d.mouse("mouseReleased", c.x, c.y)
    await Bun.sleep(400)
    t("hold: a long press fires !remove for its row", (await lastEvent("remove"))?.item?.id === "r5" && !(await all()).includes("r5"), JSON.stringify((await lastEvent("remove"))?.item))
  }

  // ------------------------------------------------ pointer: a drag to the other list
  await d.eval(`document.querySelector('${A}').scrollTop = 0`)
  await d.frames(2)
  await dragBetween(`${A} ${item("r0")} .jot-text`, `${B} ${item("o3")}`, 20)
  await Bun.sleep(300)
  t("transfer: a pointer drag moves the row into the other list", (await other()).includes("r0") && !(await all()).includes("r0"), `${(await other()).join()} | ${(await all()).slice(0, 3).join()}`)
  const mv = await lastEvent("move")
  const ch = await lastEvent("change")
  t("transfer: the move is reported to the agent", !!(mv || ch), JSON.stringify(mv ?? ch ?? null))
  t("transfer: the drag preview is gone", !(await d.exists("[data-drag-preview]")))

  // ------------------------------------------------ +autoscroll: hold a drag near the bottom edge
  {
    await d.eval(`document.querySelector('${A}').scrollTop = 0`)
    await d.frames(2)
    const first = (await all())[0]
    const g = await d.eval<{ bottom: number }>(`(() => { const b = document.querySelector('${A}').getBoundingClientRect(); return { bottom: b.bottom } })()`)
    const a = await d.eval<{ x: number; y: number }>(`(() => { const b = document.querySelector('${A} ${item(first)} .jot-text').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })()`)
    await d.mouse("mouseMoved", a.x, a.y)
    await d.mouse("mousePressed", a.x, a.y, 1)
    for (let i = 1; i <= 10; i++) {
      await d.mouse("mouseMoved", a.x, a.y + ((g.bottom - 6 - a.y) * i) / 10, 1)
      await Bun.sleep(16)
    }
    await Bun.sleep(800)
    const top = (await scroll()).top
    await d.mouse("mouseReleased", a.x, g.bottom - 6)
    await d.frames(3)
    t("autoscroll: holding a drag at the bottom edge scrolls the virtual list", top > 60, `scrollTop ${top}`)
    const at = (await all()).indexOf(first)
    t("autoscroll: the drop lands past the first screen", at > 8, `index ${at}`)
  }

  // ------------------------------------------------ End / Home again, after all that
  await d.focus(`${A} jot-item`)
  await d.key("End")
  await Bun.sleep(200)
  const rows = await all()
  t("virtual: End reaches the last row", (await active())?.value === rows.at(-1), `${JSON.stringify(await active())} vs ${rows.at(-1)}`)
  t("virtual: it says it's n of n", (await d.eval(`document.activeElement.getAttribute("aria-rowindex")`)) === String(rows.length) && (await d.eval(`document.querySelector('${A}').getAttribute("aria-rowcount")`)) === String(rows.length))
  t("virtual: still a window after End", (await rendered()) < 60, await rendered())
  await d.key("Home")
  await Bun.sleep(200)
  t("virtual: Home goes back to the first", (await active())?.value === rows[0], JSON.stringify(await active()))

  // ------------------------------------------------ errors
  const errs = await d.settledErrors(4000, 400)
  t("no escaped-block errors", errs.length === 0, JSON.stringify(errs.slice(0, 2)))
  const logs = d.logs().filter((l) => !/favicon|DevTools/.test(l))
  t("no console errors", logs.length === 0, logs.slice(0, 3).join(" | "))
}
