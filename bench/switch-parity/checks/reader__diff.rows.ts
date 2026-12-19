// Reader changes, a populated diff (one house Diff: diff, title, before, after, added, removed, prose, rows
// {k, t, p, s, a, b}). Switch: inline, the title opens the diff in the reader's own window (reader/diff with
// {diff}); the window has the versions and counts over the rows, word runs marked in a changed row, kept
// stretches folded (a press opens one), side by side when wide, prose in a reading measure.
import type { Driver } from "../../../scripts/drive"

const DIFF = `(() => {
  const el = document.querySelector(".jot-diff")
  return { mode: el.dataset.mode, wide: el.hasAttribute("data-wide"), head: el.querySelector(".jot-diff-head").hidden ? null : [".jot-diff-title", ".jot-diff-versions", ".jot-diff-added [aria-hidden]", ".jot-diff-removed [aria-hidden]"].map(s => el.querySelector(".jot-diff-head " + s)?.textContent).filter(Boolean).join(" "),
    rows: [...el.querySelectorAll(".jot-diff-body > .jot-diff-row:not(.jot-diff-foldrow)")].map(r => [r.dataset.k, r.dataset.s ?? "", r.querySelector(".jot-diff-text")?.textContent.replace(/^(Changed|Removed|Added): /, "")]),
    del: [...el.querySelectorAll("del")].map(x => x.textContent.replace(/^removed: /, "")), ins: [...el.querySelectorAll("ins")].map(x => x.textContent.replace(/^added: /, "")),
    sides: el.querySelectorAll(".jot-diff-side").length, folds: [...el.querySelectorAll(".jot-diff-fold")].map(b => b.textContent) }
})()`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  const opener = await d.eval<any>(`(() => { const a = document.querySelector("a.jot-link"); return a && !a.closest(".jot-off") ? a.textContent : null })()`)
  t("the opener line shows the title", opener === "Launch plan", opener)
  await d.click("a.jot-link")
  const opened = await d.eval<any[]>(`window.jot.opened`)
  t("pressing it opens reader/diff in its own window with {diff} (Switch: window::open)", opened.length === 1 && opened[0].widget === "reader/diff" && JSON.stringify(opened[0].input) === JSON.stringify({ diff: "d-7c1e" }), opened)

  let v = await d.eval<any>(DIFF)
  t("the versions and counts over the rows: v3 → v4, +14 −6", v.head === "v3 → v4 +14 −6", v.head)
  t("prose: a reading measure, headings and list items by s", v.mode === "prose" && JSON.stringify(v.rows.map((r: any) => r[1])) === JSON.stringify(["h1", "", "", "", "", "h2", "li"]), v.rows)
  t("every row by its kind: kept, changed, cut, added (7)", JSON.stringify(v.rows.map((r: any) => r[0])) === JSON.stringify(data.rows.map((r: any) => r.k)), v.rows.map((r: any) => r[0]))
  t("the changed row marks its word runs: Monday cut, Thursday… added", JSON.stringify(v.del) === JSON.stringify(["Monday"]) && JSON.stringify(v.ins) === JSON.stringify(["Thursday, after the load test"]), v)

  // a longer document: the kept stretch away from the change folds; a press opens it in place
  const rows = [{ k: "=", t: "Plan", s: "h1", a: 1, b: 1 }, ...Array.from({ length: 8 }, (_, i) => ({ k: "=", t: `Kept paragraph ${i + 1}.`, a: i + 2, b: i + 2 })), { k: "-", t: "Old line.", a: 10 }, { k: "+", t: "New line.", b: 10 }]
  await d.eval(`jot.setData(${JSON.stringify({ rows })})`)
  await d.waitFor(`!!document.querySelector(".jot-diff-fold")`, 3000)
  v = await d.eval<any>(DIFF)
  const folded = v.rows.length
  t("kept rows away from a change fold into one line that says how many", v.folds.length === 1 && /^\d+ unchanged lines$/.test(v.folds[0]) && folded < rows.length, v.folds)
  await d.click(".jot-diff-fold")
  v = await d.eval<any>(DIFF)
  t("a press on the fold shows those rows", v.folds.length === 0 && v.rows.length === rows.length, v.rows.length)

  // wide (the window is 1000+ px): before and after side by side
  await d.cdp.send("Emulation.setDeviceMetricsOverride", { width: 1240, height: 2400, deviceScaleFactor: 2, mobile: false })
  await d.eval(`document.querySelector(".jot-diff").style.minWidth = "760px"`)
  const wide = await d.waitFor(`document.querySelector(".jot-diff").hasAttribute("data-wide")`, 3000)
  v = await d.eval<any>(DIFF)
  t("wide: the versions side by side", wide && v.sides > 0, v.sides)
  await d.eval(`document.querySelector(".jot-diff").style.minWidth = ""`)
  await d.cdp.send("Emulation.setDeviceMetricsOverride", { width: 720, height: 2400, deviceScaleFactor: 2, mobile: false })
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
