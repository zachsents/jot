// A deeply nested tree: 120 levels of alternating containers, then streamed in line by line.
import type { Driver } from "../../scripts/drive"
import type { T } from "../run"
export const id = "deep"
export const title = "Deeply nested tree (120 levels)"

export async function run(d: Driver, t: T) {
  const kinds = ["col", "row", "card", "section", "stack", "grid cols:1"]
  const lines: string[] = []
  for (let i = 0; i < 120; i++) lines.push(`${"  ".repeat(i)}${kinds[i % kinds.length]}${i % 10 === 0 ? ` "level ${i}"` : ""}`)
  lines.push(`${"  ".repeat(120)}text "the bottom" #bottom`)
  const src = lines.join("\n") + "\n"
  const t0 = Date.now()
  const { report } = await d.render(src)
  const ms = Date.now() - t0
  t("compiles with no warnings", !report.diagnostics.some((x: any) => x.level === "warn"))
  const depth = await d.eval<number>(`(() => { let el = [...jot.root().querySelectorAll("*")].find(e => e.textContent === "the bottom" && !e.children.length); let n = 0; while (el && el !== jot.root()) { n++; el = el.parentElement } return n })()`)
  t("the bottom renders at full depth", depth >= 120, `DOM depth ${depth}`)
  t("renders in under 1.5s", ms < 1500, `${ms}ms`)
  // stream it in line by line on one renderer
  const ok = await d.eval<boolean>(`(() => { const L = ${JSON.stringify(lines)}; for (let i = 1; i <= L.length; i++) jot.render(L.slice(0, i).join("\\n"), { keep: true }); return true })()`)
  t("streams in line by line without throwing", ok)
  t("no console errors", d.logs().length === 0, d.logs().slice(0, 2).join(" | "))
}
