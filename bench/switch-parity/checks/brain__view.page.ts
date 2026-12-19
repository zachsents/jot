import type { Driver } from "../../../scripts/drive"

// Switch: show_widget's page form, an agent-written HTML page in an McpApp titled "Print bed heat map" (the payload
// keeps only a placeholder for the page). Jot: the agent writes the heat map natively (a Vega-Lite fence over @mesh)
// and the title goes in `meta`.
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  await d.eval(`window.jot.renderer?.settled?.(3000)`)
  await Bun.sleep(800)
  const cells = await d.eval<number>(`document.querySelectorAll(".jot-root svg .mark-rect.role-mark path").length`)
  const labels = await d.eval<number>(`document.querySelectorAll(".jot-root svg .mark-text.role-mark text").length`)
  t("the heat map draws 25 cells, each with its value", cells === 25 && labels === 25, { cells, labels })
  const metas = await d.eval<any[]>(`window.jot.metas`)
  t("the host hears the title: Print bed heat map", metas.at(-1)?.title === "Print bed heat map", metas.at(-1))
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
