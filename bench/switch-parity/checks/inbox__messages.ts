// inbox/messages: a List of house Slots over /messages: the time in a 68 px column, then the line on one line.
import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { data }: { source: string; data: any }) {
  const rows = () => d.eval<any[]>(`[...document.querySelectorAll(".jot-root .jot-row")].filter(r => r.children.length === 2).map(r => { const [a, b] = r.children; return { time: a.textContent, line: b.textContent, timeW: Math.round(a.getBoundingClientRect().width), oneLine: getComputedStyle(b).whiteSpace === "nowrap" && getComputedStyle(b).textOverflow === "ellipsis" } })`)
  const rs = await rows()
  t("one slot per message: its time, then its line", rs.length === data.messages.length && rs.every((r, i) => r.time === data.messages[i].time && r.line === data.messages[i].line), rs)
  t("the times share one 68 px column", rs.every((r) => r.timeW >= 67 && r.timeW <= 69), rs.map((r) => r.timeW))
  t("each line is kept to one line, ending in an ellipsis (Switch's Slot)", rs.every((r) => r.oneLine), rs.map((r) => r.oneLine))
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
