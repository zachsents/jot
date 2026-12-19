// northwind.example production (a legacy Lines of the house Row): one status line per reading, its figures at the end.
// A reading that's wrong (health.ts: an account that's down, a slow API, a blind source) gets the warn mark and its
// detail inked; the rest show no mark and take no room for one. A refresh (updateDataModel) redraws in place.
import type { Driver } from "../../../scripts/drive"

const LINES = `[...document.querySelectorAll(".jot-status")].map(s => ({
  label: s.querySelector(".jot-status-label").textContent, detail: s.querySelector(".jot-status-detail").textContent,
  marks: [...s.querySelectorAll(".jot-status-mark .jot-glyph")].map(g => g.dataset.glyph).join(), markW: s.querySelector(".jot-status-mark").getBoundingClientRect().width,
  values: [...s.querySelectorAll(".jot-status-value")].map(v => v.textContent), alert: s.hasAttribute("data-alert"),
  detailColor: getComputedStyle(s.querySelector(".jot-status-detail")).color }))`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  const lines = () => d.eval<any[]>(LINES)
  let ls = await lines()
  t("one line per reading: its label, and its figures at the end", ls.length === 5 && ls.every((l, i) => l.label === data.rows[i].label && l.values.join("|") === data.rows[i].values.join("|")), ls)
  t("nothing wrong: no mark (and no room for one), no detail, no alert", ls.every((l) => l.marks === "" && l.markW === 0 && l.detail === "" && !l.alert), ls)

  // an account that's down, a slow API and a blind source, as health.ts sends them
  const rows = [
    { label: "acme", mark: "warn", detail: "", alert: true, values: [] },
    { label: "API", mark: "warn", detail: "", alert: true, values: ["timeout"] },
    { label: "Stuck", mark: "", detail: "", alert: false, values: ["1"] },
    { label: "Blind", mark: "warn", detail: "Can't read the database", alert: true, values: [] },
  ]
  await d.render(source, { data: { down: true, rows } as any })
  ls = await lines()
  const danger = await d.eval<string>(`(() => { const s = document.createElement("span"); s.style.color = "var(--c-danger-ink)"; jot.root().append(s); const c = getComputedStyle(s).color; s.remove(); return c })()`)
  t("a wrong reading gets the warn mark; a right one none", ls.map((l) => l.marks).join("|") === "warn|warn||warn" && ls[2]?.markW === 0, ls.map((l) => l.marks))
  t("alert inks the detail (the blind source's reason in red)", ls[3]?.alert && ls[3]?.detail === "Can't read the database" && ls[3]?.detailColor === danger && !ls[2]?.alert, [ls[3], danger])
  t("figures stay at the end ('timeout'), none when the list is empty", ls[1]?.values.join() === "timeout" && ls[0]?.values.length === 0, ls.map((l) => l.values))

  // the next refresh: the same rows as the payload, in place
  await d.eval(`jot.setData(${JSON.stringify({ down: false, rows: data.rows })})`)
  await d.waitFor(`document.querySelectorAll(".jot-status").length === 5`, 3000)
  ls = await lines()
  t("a data update redraws the lines (marks gone, five readings)", ls.length === 5 && ls.every((l) => l.marks === "" && !l.alert) && ls[4]?.values.join() === "Api 1/1 · Worker 1/1", ls)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
