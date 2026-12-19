import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  await d.click("a.jot-link")
  const ev = (await d.events()).filter((e) => e.action === "open")
  t("pressing the title fires !open with the diff row (diff id)", ev.length === 1 && (ev[0].item as any)?.diff === "d-7c1e", ev.map((e) => e.item))
  const before = (await d.state()).more
  await d.click('[data-type="collapsible"] button, [data-type="collapsible"] [aria-expanded]')
  const after = (await d.state()).more
  const shown = await d.eval<number>(`[...document.querySelectorAll('[data-type="badge"]')].filter(e => e.offsetParent).length`)
  t("Changes opens in place and shows the 7 rows", !before && after === true && shown === 7, { before, after, shown })
}
