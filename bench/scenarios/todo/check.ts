import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

export default async function (d: Driver, t: T) {
  const st = () => d.state()
  const ids = async () => ((await st()).todos as any[]).map((x) => x.id)
  const shown = () => d.eval<string[]>(`[...jot.root().querySelectorAll("jot-item")].map(e => e.getAttribute("value"))`)
  const counts = () => d.eval<string>(`[...jot.root().querySelectorAll(".jot-text")].map(e => e.textContent).find(s => s.includes("left"))`)
  const ev = async (action: string) => (await d.events()).filter((e) => e.action === action)
  const item = (id: string) => `jot-item[value="${id}"]`
  const hold = () =>
    d.eval(`(() => { const h = jot.renderer.hooks; window.__approve ??= h.approve; h.approve = (e) => { jot.events.push(e); return new Promise(r => (window.__release = r)) } })()`)
  const release = (ok: boolean) => d.eval(`(() => { window.__release(${ok}); jot.renderer.hooks.approve = window.__approve })()`)
  await d.eval(`(() => { const b = [...jot.root().querySelectorAll("button")]; b.find(x => x.getAttribute("aria-label") === "Add todo").id = "add"; b.find(x => x.textContent.trim() === "Clear done").id = "clear" })()`)

  const roles = await d.roles()
  // rows that hold controls of their own (a checkbox) aren't options: the group is a list of listitems
  // (src/render/web/traits/group.ts)
  t(
    "roles: a sortable list of rows, each with a named checkbox; a radiogroup filter",
    (await d.eval<string>(`jot.root().querySelector("[role=list]")?.getAttribute("aria-roledescription")`)) === "sortable list" &&
      roles.filter((r) => r.role === "listitem").length === 4 &&
      roles.some((r) => r.role === "checkbox" && r.name === "done: Book the venue") &&
      roles.filter((r) => r.role === "radio").length === 3,
  )

  await d.focus("input.jot-input")
  await d.type("Buy balloons")
  await d.key("Enter")
  let s = await st()
  const viaEnter = (s.todos as any[]).at(-1)
  t("add: typing and Enter appends a todo, clears the field and keeps focus there", viaEnter?.title === "Buy balloons" && viaEnter.done === false && s.draft === "" && (await d.active())?.tag === "input", JSON.stringify({ viaEnter, draft: s.draft }))
  await d.key("Enter")
  await d.type("Hire a DJ")
  await d.click("#add")
  s = await st()
  t("add: blank Enter adds nothing; the + button adds the typed todo", (s.todos as any[]).length === 6 && (s.todos as any[]).at(-1).title === "Hire a DJ" && (await ev("add")).length === 3, (s.todos as any[]).map((x) => x.title).join(","))
  t("counts: 5 left, 1 done", (await counts()) === "5 left · 1 done", await counts())

  await d.click(`${item("t1")} ui-checkbox`)
  await d.focus(`${item("t3")} ui-checkbox`)
  await d.key(" ")
  s = await st()
  const done = (s.todos as any[]).filter((x) => x.done).map((x) => x.id)
  t(
    "check off: a click and Space both check, the row turns :checked and the counts follow",
    done.join() === "t1,t2,t3" && (await d.eval<boolean>(`document.querySelector('${item("t1")}').hasAttribute("data-checked")`)) && (await counts()) === "3 left · 3 done",
    `${done} ${await counts()}`,
  )

  await d.focus(item("t1"))
  await d.key(" ")
  await d.key("ArrowDown")
  await d.key("ArrowDown")
  await d.key(" ")
  await d.frames(3)
  const kb = await ids()
  const re = (await ev("reorder")).at(-1)
  t("reorder by keyboard: Space, ArrowDown twice, Space moves the first todo to third and reports !reorder", kb.slice(0, 3).join() === "t2,t3,t1" && Array.isArray(re?.value) && re.value[2] === "t1", kb.join())
  t("reorder by keyboard: focus stays on the moved todo", (await d.active())?.value === "t1", JSON.stringify(await d.active()))
  await d.key(" ")
  await d.key("ArrowUp")
  await d.key("Escape")
  await d.frames(2)
  t("reorder by keyboard: Escape cancels a move", (await ids()).slice(0, 3).join() === "t2,t3,t1", (await ids()).join())

  const from = await d.center(`${item("t4")} .jot-icon-wrap`)
  const top = await d.center(item("t2"))
  await d.drag(`${item("t4")} .jot-icon-wrap`, { dx: 0, dy: top.y - top.h * 0.4 - from.y }, 16)
  await d.frames(4)
  const dragged = await ids()
  t("reorder by drag: dragging the fourth row onto the first moves it to the top", dragged[0] === "t4", dragged.join())

  await d.click(`[role=radio]:nth-of-type(2)`)
  const active = await shown()
  await d.key("ArrowRight")
  const doneOnly = await shown()
  await d.key("ArrowLeft")
  await d.key("ArrowLeft")
  const all = await shown()
  t(
    "filter: active (click) shows only open todos, done (ArrowRight) only finished ones, all (arrows) everything",
    active.length === 3 && !active.some((k) => ["t1", "t2", "t3"].includes(k)) && doneOnly.sort().join() === "t1,t2,t3" && all.length === 6,
    `${active} | ${doneOnly} | ${all}`,
  )

  await hold()
  await d.click("#clear")
  const asked = (await ev("clear")).at(-1)
  t("?clear waits for approval: the request goes out and nothing is removed yet", asked?.kind === "before" && (await ids()).length === 6 && (await d.eval<boolean>(`document.querySelector("#clear").hasAttribute("data-pending")`)), asked?.kind)
  await release(false)
  await d.frames(3)
  t("?clear refused: every todo stays", (await ids()).length === 6)
  await d.eval("jot.setApprove(true)")
  await d.focus("#clear")
  await d.key("Enter")
  await d.frames(6)
  s = await st()
  t(
    "?clear approved: the done todos are gone, counts read 3 left · 0 done, the button disables",
    (s.todos as any[]).length === 3 && !(s.todos as any[]).some((x) => x.done) && (await counts()) === "3 left · 0 done" && (await d.eval<boolean>(`document.querySelector("#clear").disabled`)),
    `${(await ids()).join()} ${await counts()}`,
  )
}
