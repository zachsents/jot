// Calendar agenda (Column: a "# {day}" heading, a List of the house Slot, an empty caption). app.ts `agenda`: today's
// events (or "Next" when today is done), each a line in time: the time column, then a mark per flag in Switch's order
// (the hand for an invite you haven't answered, the runner while it's on, the triangle for a conflict), then the
// title; nothing at all: no heading, only "Clear".
import type { Driver } from "../../../scripts/drive"

const SLOTS = `[...document.querySelectorAll(".jot-row")].map(r => { const m = r.querySelector(".jot-mark"), c = r.querySelector(".jot-caption"); return {
  time: c?.textContent, title: r.querySelector(".jot-text")?.textContent,
  marks: m ? [...m.querySelectorAll(".jot-glyph")].map(g => g.dataset.glyph).join() : "", markW: m ? m.getBoundingClientRect().width : -1,
  timeW: c ? Math.round(c.getBoundingClientRect().width) : 0, timeH: c ? Math.round(c.getBoundingClientRect().height) : 0,
  order: [...r.children].map(c => c.className.split(" ")[0]).join(",") } })`
const HEAD = `(() => { const h = document.querySelector(".jot-heading"); return h ? { text: h.textContent, h: h.getBoundingClientRect().height } : null })()`
const EMPTY = `(() => { const c = [...document.querySelectorAll(".jot-caption")].filter(c => !c.closest(".jot-row"))[0]; return c ? { text: c.textContent, h: c.getBoundingClientRect().height } : null })()`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  const slots = () => d.eval<any[]>(SLOTS)
  let s = await slots()
  t("the heading reads the day ('Next')", (await d.eval<any>(HEAD))?.text === "Next", await d.eval(HEAD))
  t("a line per event: time column, mark, title", s.length === 1 && s[0]?.time === data.rows[0].time && s[0]?.title === data.rows[0].title && s[0]?.order === "jot-caption,jot-mark,jot-text", s)
  t("only the flags that are set draw a mark (conflict: the triangle; no hand, no runner)", s[0]?.marks === "conflict", s)
  t("the time column is 68px and the time stays on one line", s[0]?.timeW === 68 && s[0]?.timeH < 20, s)
  t("the empty caption says nothing", (await d.eval<any>(EMPTY))?.text === "", await d.eval(EMPTY))

  // a day with a running event, an unanswered invite that conflicts, and a plain one
  const rows = [
    { id: "1", time: "9:00 AM", title: "Standup", running: true, needsYou: false, conflict: false },
    { id: "2", time: "11:30 AM", title: "Design review", running: false, needsYou: true, conflict: true },
    { id: "3", time: "Wed 11:30 AM", title: "Dentist", running: false, needsYou: false, conflict: false },
  ]
  await d.render(source, { data: { day: "Today", rows, empty: "", id: "x" } as any })
  s = await slots()
  t("running: the runner; invite + conflict: the hand, then the triangle (Switch's order); none: no mark and no room", s.map((x) => x.marks).join("|") === "running|needs,conflict|" && s[2]?.markW === 0, s.map((x) => x.marks))
  t("a long time widens its column instead of wrapping", s[2]?.timeH < 20 && s[2]?.timeW >= 68 && s[0]?.timeW === 68, s.map((x) => [x.timeW, x.timeH]))
  // the flags follow the data: the meeting starts, the invite is answered
  await d.eval(`jot.setData(${JSON.stringify({ rows: rows.map((r) => (r.id === "2" ? { ...r, running: true, needsYou: false } : r)) })})`)
  await d.waitFor(`[...(document.querySelectorAll(".jot-row")[1]?.querySelectorAll(".jot-glyph") ?? [])].map(g => g.dataset.glyph).join() === "running,conflict"`, 3000)
  s = await slots()
  t("a data update redraws the marks (answered, now on: runner and triangle)", s[1]?.marks === "running,conflict", s.map((x) => x.marks))

  // nothing at all
  await d.render(source, { data: { day: "", rows: [], empty: "Clear", id: "" } as any })
  const head = await d.eval<any>(HEAD)
  t("clear: no heading, no lines, the caption 'Clear'", (!head || (head.text === "" && head.h === 0)) && (await slots()).length === 0 && (await d.eval<any>(EMPTY))?.text === "Clear", [head, await d.eval(EMPTY)])
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
