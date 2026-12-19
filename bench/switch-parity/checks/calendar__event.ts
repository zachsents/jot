// Calendar event (Column: the house Title with its needs-you hand, a List of Fields for when/where/call/calendar, a
// List of Fields for the people and their answers). app.ts `get`: the hand only while the invite awaits your answer;
// a guest who hasn't answered shows a label with no value; no guests, no people list.
import type { Driver } from "../../../scripts/drive"

const CARD = `(() => {
  const kvs = [...document.querySelectorAll(".jot-kv")]
  const rows = (kv) => kv ? [...kv.querySelectorAll(".jot-kv-row")].map(r => [r.querySelector(".jot-kv-key")?.textContent.trim(), r.querySelector(".jot-kv-value")?.textContent.trim()]) : []
  const title = document.querySelector(".jot-title"), mark = document.querySelector(".jot-mark")
  return { title: title?.textContent, marks: mark ? [...mark.querySelectorAll(".jot-glyph")].map(g => g.dataset.glyph).join() : "", markW: mark ? mark.getBoundingClientRect().width : -1,
    markLeft: !!mark && !!title && mark.getBoundingClientRect().right <= title.getBoundingClientRect().left, tip: mark?.querySelector("ui-tooltip-content")?.textContent ?? "",
    fields: rows(kvs[0]), people: rows(kvs[1]), peopleShown: !!kvs[1] && getComputedStyle(kvs[1]).display !== "none" }
})()`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  let c = await d.eval<any>(CARD)
  t("the title reads the event's", c.title === "Pottery", c)
  t("accepted (needsYou false): no hand, no room taken", c.marks === "" && c.markW === 0, c)
  t("a field per fact, label and value", JSON.stringify(c.fields) === JSON.stringify(data.fields.map((f: any) => [f.label, f.value])), c.fields)
  t("no guests: the people list draws nothing", !c.peopleShown && c.people.length === 0, c)

  // an invite you haven't answered, with guests (one hasn't answered either)
  const people = [{ label: "Dana Whitfield", value: "Yes" }, { label: "sam@example.com", value: "" }, { label: "Riley Chen", value: "Maybe" }]
  await d.render(source, { data: { ...data, title: "Design review", needsYou: true, people } })
  c = await d.eval<any>(CARD)
  t("awaiting your answer: the hand before the title, named 'Needs you'", c.marks === "needs" && c.markLeft && c.tip === "Needs you", c)
  t("the guests: a field each, an unanswered one with no value", c.peopleShown && JSON.stringify(c.people) === JSON.stringify(people.map((p) => [p.label, p.value])), c.people)
  // answered: the hand goes
  await d.eval(`jot.setData({ needsYou: false })`)
  await d.waitFor(`!document.querySelector(".jot-mark .jot-glyph")`, 3000)
  t("a data update takes the hand away", (await d.eval<any>(CARD)).marks === "", await d.eval(CARD))

  // nothing next (get's answer with no event)
  await d.render(source, { data: { title: "Nothing next", fields: [], people: [] } as any })
  c = await d.eval<any>(CARD)
  t("nothing next: the title alone", c.title === "Nothing next" && c.fields.length === 0 && !c.peopleShown && c.marks === "", c)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
