import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

export default async function (d: Driver, t: T) {
  const ids = (rows: any[]) => (rows ?? []).map((r: any) => r.id).join(",")
  const board = async () => {
    const s = await d.state()
    return `${ids(s.todo)}|${ids(s.doing)}|${ids(s.done)}`
  }
  const counts = () => d.eval<string>(`[...document.querySelectorAll(".jot-card > .jot-body > .jot-row .jot-badge, .jot-card > .jot-body > .jot-row [data-type=badge]")].map(b => b.textContent.trim()).join(",")`)
  const card = (list: string, id: string) => `jot-group[aria-label="${list}"] jot-item[value="${id}"]`
  const moves = async () => (await d.events()).filter((e) => e.action === "move")

  t("three named columns of cards", (await d.eval<string>(`[...document.querySelectorAll("jot-group")].map(g => g.getAttribute("aria-label")).join()`)) === "To do,Doing,Done" && (await board()) === "c1,c2,c3|c4,c5|c6,c7")
  t("each column shows its count", (await counts()) === "3,2,2", await counts())

  await d.drag(card("To do", "c1"), card("To do", "c3"), 16)
  t("a pointer drag reorders within a column", (await board()) === "c2,c1,c3|c4,c5|c6,c7", await board())

  await d.drag(card("To do", "c2"), card("Done", "c7"), 16)
  const b1 = (await board()).split("|")
  t("a pointer drag moves a card to another column", !b1[0].includes("c2") && b1[2].split(",").includes("c2"), b1.join("|"))
  t("the counts follow", (await counts()) === "2,2,3", await counts())
  t("!move tells the agent from and to", (await moves()).some((e) => e.value?.item?.id === "c2" && e.value?.from === "todo" && e.value?.to === "done"))

  await d.focus(card("Doing", "c4"))
  await d.key(" ")
  t("Space picks a card up", (await d.eval(`!!document.querySelector('jot-item[value="c4"][data-moving]')`)) === true)
  await d.key("ArrowRight")
  await d.key("ArrowDown")
  t("arrows carry it into the next column without committing", (await d.eval(`!!document.querySelector('${card("Done", "c4")}')`)) && (await board()).split("|")[1] === "c4,c5")
  await d.key("Escape")
  await d.frames(2)
  t("Escape puts it back", (await board()).split("|")[1] === "c4,c5" && !(await d.eval(`!!document.querySelector('${card("Done", "c4")}')`)))
  await d.focus(card("Doing", "c4"))
  await d.key(" ")
  await d.key("ArrowDown")
  await d.key(" ")
  await d.frames(2)
  t("Space, ArrowDown, Space reorders by keyboard, focus stays on the card", (await board()).split("|")[1] === "c5,c4" && (await d.active())?.value === "c4")
  await d.key("ArrowLeft", { alt: true })
  await d.frames(3)
  t("Alt+ArrowLeft moves it to To do at once, focus follows", (await board()).split("|")[0].split(",").includes("c4") && (await d.active())?.value === "c4" && (await d.eval(`document.activeElement.closest("jot-group").getAttribute("aria-label")`)) === "To do")

  await d.click("input.jot-input")
  await d.type("Ship it")
  await d.key("Enter")
  await d.frames(3)
  const todo = (await d.state()).todo
  t("Enter in the add field appends a card to To do and clears the field", todo.at(-1)?.title === "Ship it" && (await d.state()).draft === "" && (await d.eval(`document.querySelector('jot-group[aria-label="To do"]').textContent.includes("Ship it")`)))
  t("the new card counts", (await counts()).split(",")[0] === String(todo.length))
}
