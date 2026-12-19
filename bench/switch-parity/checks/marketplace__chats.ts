// Marketplace chats (a Column of a List of the house Row and an empty caption). chats.py `chats_view`: a line per open
// chat, the person and the listing, the hand when it's your turn to reply (mark "needsYou"); none open: "Nothing new".
import type { Driver } from "../../../scripts/drive"

const LINES = `[...document.querySelectorAll(".jot-status")].map(s => ({
  label: s.querySelector(".jot-status-label").textContent, detail: s.querySelector(".jot-status-detail").textContent,
  marks: [...s.querySelectorAll(".jot-status-mark .jot-glyph")].map(g => g.dataset.glyph).join(), markW: s.querySelector(".jot-status-mark").getBoundingClientRect().width,
  tip: s.querySelector(".jot-status-mark ui-tooltip-content")?.textContent ?? "" }))`
const CAPTION = `(() => { const c = document.querySelector(".jot-caption"); return c ? { text: c.textContent, h: c.getBoundingClientRect().height } : null })()`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  const lines = () => d.eval<any[]>(LINES)
  let ls = await lines()
  t("one line per chat: the person, then the listing", ls.length === 4 && ls.every((l, i) => l.label === data.rows[i].label && l.detail === data.rows[i].detail), ls)
  t("nobody waiting on you: no marks, and no room taken for them", ls.every((l) => l.marks === "" && l.markW === 0), ls)
  t("the empty caption says nothing while there are chats", (await d.eval<any>(CAPTION))?.text === "", await d.eval(CAPTION))

  // your turn on the first chat
  await d.eval(`jot.setData(${JSON.stringify({ rows: data.rows.map((r: any, i: number) => (i === 0 ? { ...r, mark: "needsYou" } : r)) })})`)
  await d.waitFor(`document.querySelector(".jot-status .jot-glyph")?.dataset.glyph === "needs"`, 3000)
  ls = await lines()
  t("your turn: the hand on that chat only, named 'Needs you'", ls.map((l) => l.marks).join("|") === "needs|||" && ls[0]?.tip === "Needs you", ls.map((l) => [l.marks, l.tip]))

  await d.render(source, { data: { rows: [], empty: "Nothing new" } as any })
  const cap = await d.eval<any>(CAPTION)
  t("none open: no lines, the caption 'Nothing new'", (await lines()).length === 0 && cap?.text === "Nothing new" && cap.h > 0, cap)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
