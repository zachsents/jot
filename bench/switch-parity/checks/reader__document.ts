import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  await d.click("a.jot-link")
  const ev = (await d.events()).filter((e) => e.action === "open")
  t("pressing the opener fires !open with the document (doc id, title)", ev.length === 1 && (ev[0].item as any)?.doc === "a6ae54edf1e5b163", ev.map((e) => e.item))
}
