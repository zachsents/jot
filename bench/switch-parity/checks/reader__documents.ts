import type { Driver } from "../../../scripts/drive"

// Switch: pressing a Document line opens that document in the reader window (the host's own view, with doc as input).
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  const links = await d.eval<number>(`document.querySelectorAll("a.jot-link").length`)
  t("one opener line per document (22)", links === 22, links)
  await d.click(".jot-item:nth-child(4) a.jot-link")
  const ev = (await d.events()).filter((e) => e.action === "open")
  t("pressing a document fires !open once with that row (its doc id)", ev.length === 1 && (ev[0].item as any)?.doc === "a6ae54edf1e5b163", ev.map((e) => (e.item as any)?.doc))
}
