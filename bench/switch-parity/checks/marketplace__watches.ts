// Marketplace watches (a Column of a List of the house Row and an empty caption). search.py `watches_view`: a line
// per saved search, what it describes, "N new" / "N cheaper" at the end; a failing one gets warn and its error inked.
// The live payload has none: only "No watches".
import type { Driver } from "../../../scripts/drive"

const LINES = `[...document.querySelectorAll(".jot-status")].map(s => ({
  label: s.querySelector(".jot-status-label").textContent, detail: s.querySelector(".jot-status-detail").textContent,
  marks: [...s.querySelectorAll(".jot-status-mark .jot-glyph")].map(g => g.dataset.glyph).join(), markW: s.querySelector(".jot-status-mark").getBoundingClientRect().width,
  values: [...s.querySelectorAll(".jot-status-value")].map(v => v.textContent), alert: s.hasAttribute("data-alert"),
  detailColor: getComputedStyle(s.querySelector(".jot-status-detail")).color }))`
const CAPTION = `(() => { const c = document.querySelector(".jot-caption"); return c ? { text: c.textContent, h: c.getBoundingClientRect().height } : null })()`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source }: { source: string }) {
  const lines = () => d.eval<any[]>(LINES)
  let cap = await d.eval<any>(CAPTION)
  t("no watches (the payload): no lines, the caption 'No watches'", (await lines()).length === 0 && cap?.text === "No watches" && cap.h > 0, cap)

  // a scan finds some: the same template with rows, as watches_view sends them
  const rows = [
    { label: "Cedar canoes", detail: "Under $900 within 40 mi", alert: false, mark: "", values: ["2 new", "1 cheaper"] },
    { label: "Espresso grinder", detail: "Session expired: sign in again", alert: true, mark: "warn", values: [] },
  ]
  await d.eval(`jot.setData(${JSON.stringify({ rows, empty: "" })})`)
  await d.waitFor(`document.querySelectorAll(".jot-status").length === 2`, 3000)
  const ls = await lines()
  const danger = await d.eval<string>(`(() => { const s = document.createElement("span"); s.style.color = "var(--c-danger-ink)"; jot.root().append(s); const c = getComputedStyle(s).color; s.remove(); return c })()`)
  t("a line per watch: its title and what it looks for", ls.length === 2 && ls[0]?.label === "Cedar canoes" && ls[0]?.detail === "Under $900 within 40 mi", ls)
  t("what it found: 'N new' and 'N cheaper', each a figure at the end", ls[0]?.values.join("|") === "2 new|1 cheaper" && ls[1]?.values.length === 0, ls.map((l) => l.values))
  t("a failing watch: the warn mark and its error inked; a good one no mark", ls[1]?.marks === "warn" && ls[1]?.alert && ls[1]?.detailColor === danger && ls[0]?.marks === "" && ls[0]?.markW === 0 && !ls[0]?.alert, [ls[1], danger])
  cap = await d.eval<any>(CAPTION)
  t("with watches the caption says nothing", cap?.text === "" && cap.h === 0, cap)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
