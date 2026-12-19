// FEA/CFD studies (a List of the house Row): label, "done/total" at the end; a running study (main.py `line`) has the
// running mark, its box state as the detail, a 2px progress rule (0..100) and an h:mm countdown to `endsAt`; a failed
// one the stop mark and its reason inked; an ended one none of them.
import type { Driver } from "../../../scripts/drive"

const LINES = `[...document.querySelectorAll(".jot-status")].map(s => { const line = s.querySelector(".jot-status-line"), rule = s.querySelector(".jot-status-rule"), ends = s.querySelector(".jot-status-ends"); return {
  label: s.querySelector(".jot-status-label").textContent, detail: s.querySelector(".jot-status-detail").textContent,
  marks: [...s.querySelectorAll(".jot-status-mark .jot-glyph")].map(g => g.dataset.glyph).join(), markW: s.querySelector(".jot-status-mark").getBoundingClientRect().width,
  values: [...s.querySelectorAll(".jot-status-value")].map(v => v.textContent), ends: ends.hidden ? "" : ends.textContent, alert: s.hasAttribute("data-alert"),
  detailColor: getComputedStyle(s.querySelector(".jot-status-detail")).color,
  rule: rule.hidden ? null : +(rule.getBoundingClientRect().width / line.getBoundingClientRect().width).toFixed(2), ruleH: rule.getBoundingClientRect().height } })`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  const lines = () => d.eval<any[]>(LINES)
  let ls = await lines()
  t("one line per study: its label and done/total", ls.length === 3 && ls.every((l, i) => l.label === data.studies[i].label && l.values.join() === data.studies[i].values.join()), ls)
  t("ended studies: no mark, no rule (progress null), no countdown (endsAt null)", ls.every((l) => l.marks === "" && l.markW === 0 && l.rule === null && l.ends === "" && !l.alert), ls)

  const now = await d.eval<number>("Date.now()")
  const studies = [
    { id: "a", label: "FEA bracket v3", mark: "running", detail: "meshing", alert: false, values: ["4/22"], progress: 18, endsAt: now + 135 * 60_000 + 20_000 },
    { id: "b", label: "CFD duct v2", mark: "stop", detail: "Solver diverged", alert: true, values: ["3/10"], progress: null, endsAt: null },
    data.studies[0],
  ]
  await d.render(source, { data: { studies } })
  ls = await lines()
  const danger = await d.eval<string>(`(() => { const s = document.createElement("span"); s.style.color = "var(--c-danger-ink)"; jot.root().append(s); const c = getComputedStyle(s).color; s.remove(); return c })()`)
  t("running: the runner mark (moving), its detail plain", ls[0]?.marks === "running" && ls[0]?.detail === "meshing" && !ls[0]?.alert && (await d.eval(`getComputedStyle(document.querySelector(".jot-glyph-running svg g[data-k]")).animationName`)) === "jot-run", ls[0])
  t("running: a 2px rule as wide as its progress (18 of 100)", Math.abs(ls[0]?.rule - 0.18) < 0.02 && ls[0]?.ruleH === 2, ls[0])
  t("running: an h:mm countdown to endsAt after its figures", ls[0]?.ends === "2:15" && ls[0]?.values.join() === "4/22", ls[0])
  t("failed: the stop mark and its reason inked", ls[1]?.marks === "stop" && ls[1]?.alert && ls[1]?.detailColor === danger && ls[1]?.rule === null && ls[1]?.ends === "", [ls[1], danger])
  t("ended: still no mark, rule or countdown", ls[2]?.marks === "" && ls[2]?.rule === null && ls[2]?.ends === "", ls[2])
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
