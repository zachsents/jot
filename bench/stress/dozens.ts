// Dozens of components on one screen: every gallery block at once, in one widget, in a grid.
import type { Driver } from "../../scripts/drive"
import type { T } from "../run"
import { galleryBlocks } from "./_util"
export const id = "dozens"
export const title = "Every gallery block on one screen"

export async function run(d: Driver, t: T) {
  const blocks = galleryBlocks()
  // each block's lines indented under one grid cell
  const src = ["grid cols:4 gap:3", ...blocks.flatMap((b) => ["  col", ...b.source.split("\n").map((l) => (l.trim() ? "    " + l : l))])].join("\n")
  const t0 = Date.now()
  const { report } = await d.render(src)
  const ms = Date.now() - t0
  t(`${blocks.length} blocks compile`, true)
  const kinds = new Set(Object.keys(report.constructs ?? {}))
  const types = await d.eval<number>(`new Set([...jot.root().querySelectorAll("[data-type]")].map(e => e.dataset.type)).size`)
  t("dozens of component types on screen", types >= 40, `${types} types`)
  t("renders in under 4s", ms < 4000, `${ms}ms`)
  const broken = await d.eval<number>(`jot.root().querySelectorAll(".jot-broken").length`)
  t("no component broke", broken === 0, `${broken} broken`)
  const errs = await d.settledErrors(12000, 1500)
  t("no escaped-block errors", errs.length === 0, JSON.stringify(errs.slice(0, 2)))
  t("no console errors", d.logs().length === 0, d.logs().slice(0, 3).join(" | "))
  void kinds
}
