// Large @data collections: 2,000 rows in a plain list, 20,000 in a +virtual list, 10,000 in a table.
import type { Driver } from "../../scripts/drive"
import type { T } from "../run"
export const id = "large"
export const title = "Large @data collections (2k list, 20k virtual list, 10k table)"

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: `Row ${String(i).padStart(5, "0")}`, price: (i * 37) % 500, done: i % 3 === 0 }))

export async function run(d: Driver, t: T) {
  let t0 = Date.now()
  await d.render(`list @rows +roving +typeahead\n  row\n    checkbox ^done\n    text ^name grow\n    text "\${^price}" mono`, { data: { rows: rows(2000) } })
  let ms = Date.now() - t0
  const n = await d.eval<number>(`document.querySelectorAll("jot-item").length`)
  t("2,000-row list renders every row", n === 2000, n)
  t("2,000-row list renders in under 3s", ms < 3000, `${ms}ms`)
  await d.focus("jot-item")
  await d.key("End")
  t("End reaches the last of 2,000", (await d.active())?.label?.includes("Row 01999"), (await d.active())?.label)

  t0 = Date.now()
  await d.render(`list @rows +virtual +roving h:[400px]\n  text ^name`, { data: { rows: rows(20000) } })
  ms = Date.now() - t0
  const drawn = await d.eval<number>(`document.querySelectorAll("jot-item").length`)
  t("20,000-row +virtual list draws only what's visible", drawn > 0 && drawn < 200, `${drawn} items in the DOM`)
  t("20,000-row +virtual list renders in under 1.5s", ms < 1500, `${ms}ms`)

  const hasTable = await d.eval<boolean>(`!!jot.compile("table").report && !jot.compile("table @r").report.diagnostics.some(x => /unknown component/.test(x.message))`)
  if (hasTable) {
    t0 = Date.now()
    await d.render(`table @rows\n  column "Name" ^name\n  column "Price" ^price align:end mono\n  column "Done" ^done`, { data: { rows: rows(10000) } })
    ms = Date.now() - t0
    t("10,000-row table renders in under 1.5s", ms < 1500, `${ms}ms`)
    const cells = await d.eval<number>(`jot.root().querySelectorAll("[role=gridcell]").length`)
    t("10,000-row table virtualizes its cells", cells > 0 && cells < 3000, `${cells} cells in the DOM`)
  } else t("table component exists", false, "no table yet")
  t("no console errors", d.logs().length === 0, d.logs().slice(0, 2).join(" | "))
}
