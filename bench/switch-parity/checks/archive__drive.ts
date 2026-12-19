// Archive drive (a Column of a List of the house Row and an empty caption). main.py `rows_of`: the drive (free space,
// or the stop mark and "Unplugged" inked), each backup (running while copying, warn when stale, "Missing" inked), each
// job under way (running, a 0..100 progress rule, an h:mm ETA to endsAt); with no drive set up, only the empty word.
import type { Driver } from "../../../scripts/drive"

const LINES = `[...document.querySelectorAll(".jot-status")].map(s => { const line = s.querySelector(".jot-status-line"), rule = s.querySelector(".jot-status-rule"), ends = s.querySelector(".jot-status-ends"); return {
  label: s.querySelector(".jot-status-label").textContent, detail: s.querySelector(".jot-status-detail").textContent,
  marks: [...s.querySelectorAll(".jot-status-mark .jot-glyph")].map(g => g.dataset.glyph).join(), markW: s.querySelector(".jot-status-mark").getBoundingClientRect().width,
  values: [...s.querySelectorAll(".jot-status-value")].map(v => v.textContent), ends: ends.hidden ? "" : ends.textContent, alert: s.hasAttribute("data-alert"),
  detailColor: getComputedStyle(s.querySelector(".jot-status-detail")).color,
  rule: rule.hidden ? null : +(rule.getBoundingClientRect().width / line.getBoundingClientRect().width).toFixed(2) } })`
const CAPTION = `(() => { const c = document.querySelector(".jot-caption"); return c ? { text: c.textContent, h: c.getBoundingClientRect().height } : null })()`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  const lines = () => d.eval<any[]>(LINES)
  let ls = await lines()
  t("the drive's line: name, where it's plugged in, free space at the end", ls.length === 1 && ls[0]?.label === "Archive SSD" && ls[0]?.detail === "mac-a" && ls[0]?.values.join() === "12.5 GB free", ls)
  t("a healthy drive: no mark, no alert, no rule, no countdown", ls[0]?.marks === "" && ls[0]?.markW === 0 && !ls[0]?.alert && ls[0]?.rule === null && ls[0]?.ends === "", ls[0])
  let cap = await d.eval<any>(CAPTION)
  t("the empty caption says nothing while there are lines", cap && cap.text === "" && cap.h === 0, cap)

  const now = await d.eval<number>("Date.now()")
  const rows = [
    { label: "Archive SSD", mark: "stop", detail: "Unplugged", alert: true, values: [], progress: null, endsAt: null },
    { label: "Photos library", mark: "running", detail: "", alert: false, values: ["2 h"], progress: null, endsAt: null },
    { label: "Mail", mark: "warn", detail: "Missing", alert: true, values: [], progress: null, endsAt: null },
    { label: "Move ~/Movies", mark: "running", detail: "", alert: false, values: [], progress: 42, endsAt: now + 38 * 60_000 + 10_000 },
  ]
  await d.render(source, { data: { ...data, rows } })
  ls = await lines()
  const danger = await d.eval<string>(`(() => { const s = document.createElement("span"); s.style.color = "var(--c-danger-ink)"; jot.root().append(s); const c = getComputedStyle(s).color; s.remove(); return c })()`)
  t("unplugged: the stop mark and 'Unplugged' inked", ls[0]?.marks === "stop" && ls[0]?.alert && ls[0]?.detailColor === danger, [ls[0], danger])
  t("a backup copying: the runner; a stale one: warn with 'Missing' inked", ls[1]?.marks === "running" && !ls[1]?.alert && ls[2]?.marks === "warn" && ls[2]?.alert && ls[2]?.detailColor === danger, [ls[1], ls[2]])
  t("a job under way: its 0..100 progress as the rule (42%) and an h:mm ETA", Math.abs(ls[3]?.rule - 0.42) < 0.02 && ls[3]?.ends === "0:38" && ls[0]?.rule === null, ls[3])

  // nothing set up: only the empty word
  await d.render(source, { data: { ...data, rows: [], empty: "Not set up" } })
  cap = await d.eval<any>(CAPTION)
  t("not set up: no lines, the caption 'Not set up'", (await lines()).length === 0 && cap?.text === "Not set up" && cap.h > 0, cap)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
