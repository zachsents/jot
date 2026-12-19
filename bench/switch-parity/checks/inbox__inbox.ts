// Inbox (a List of the house Slot). app.ts: a line per conversation, unread first: when, a hand while it's unread
// (needsYou = unread > 0), who and what. The hand follows the data as conversations are read.
import type { Driver } from "../../../scripts/drive"

const SLOTS = `[...document.querySelectorAll(".jot-row")].map(r => { const m = r.querySelector(".jot-mark"), c = r.querySelector(".jot-caption"); return {
  time: c?.textContent, line: r.querySelector(".jot-text")?.textContent,
  marks: m ? [...m.querySelectorAll(".jot-glyph")].map(g => g.dataset.glyph).join() : "", markW: m ? m.getBoundingClientRect().width : -1,
  timeW: c ? Math.round(c.getBoundingClientRect().width) : 0 } })`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { data }: { data: any }) {
  const slots = () => d.eval<any[]>(SLOTS)
  const convs = data.conversations as any[]
  let s = await slots()
  t("a line per conversation: the time column (68px), then who and what", s.length === convs.length && s.every((x, i) => x.time === convs[i].time && x.line === convs[i].line && x.timeW === 68), s)
  t("the hand exactly on the unread ones (5 of 8), no room taken on the rest", s.every((x, i) => (convs[i].needsYou ? x.marks === "needs" : x.marks === "" && x.markW === 0)) && s.filter((x) => x.marks).length === 5, s.map((x) => x.marks))
  const want = convs.map((c, i) => ({ ...c, needsYou: i === 0 ? false : i === 5 ? true : c.needsYou }))
  await d.eval(`jot.setData(${JSON.stringify({ conversations: want })})`)
  await d.waitFor(`document.querySelectorAll(".jot-row")[0]?.querySelectorAll(".jot-glyph").length === 0`, 3000)
  s = await slots()
  t("read one, a new message on another: the hands follow the data", s[0]?.marks === "" && s[5]?.marks === "needs" && s[1]?.marks === "needs", s.map((x) => x.marks))
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
