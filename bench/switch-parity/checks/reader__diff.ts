// Reader changes with no input (the live payload: one house Diff over an empty model). Switch draws its inline line
// with no title and +0 −0; the Jot has no head and says "No changes" until the model comes, then the diff.
import type { Driver } from "../../../scripts/drive"

const READ = `(() => {
  const el = document.querySelector(".jot-diff")
  return { empty: !el.querySelector(".jot-diff-empty").hidden ? el.querySelector(".jot-diff-empty").textContent : null,
    head: el.querySelector(".jot-diff-head").hidden ? null : [".jot-diff-title", ".jot-diff-versions", ".jot-diff-added [aria-hidden]", ".jot-diff-removed [aria-hidden]"].map(s => el.querySelector(".jot-diff-head " + s)?.textContent).filter(Boolean).join(" "),
    rows: el.querySelectorAll(".jot-diff-body > .jot-diff-row").length }
})()`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  let v = await d.eval<any>(READ)
  t("no diff yet: no head, 'No changes'", v.head === null && v.empty === "No changes" && v.rows === 0, v)

  // the changes tool answers (reader__diff.rows's model): the title, the versions and counts, the rows
  const model = { diff: "d-1a2b", title: "Pricing page", before: "v1", after: "v2", prose: true, added: 3, removed: 1, rows: [{ k: "=", t: "Pricing", s: "h1", a: 1, b: 1 }, { k: "~", p: [["Plans start at ", 0], ["$8", -1], ["$10", 1], [" a seat.", 0]], m: true, a: 2, b: 2 }, { k: "+", t: "Annual plans save 20%.", b: 3 }] }
  await d.eval(`jot.setData(${JSON.stringify(model)})`)
  await d.waitFor(`document.querySelectorAll(".jot-diff-body > .jot-diff-row").length === 3`, 3000)
  v = await d.eval<any>(READ)
  t("the model arrives: the title, v1 → v2 +3 −1 over 3 rows", v.head === "Pricing page v1 → v2 +3 −1" && v.rows === 3 && v.empty === null, v)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
