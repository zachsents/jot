import type { Driver } from "../../../scripts/drive"

// Switch: a list of Document lines (title; comments and threads when there are some; size), each opening its document
// in the reader's own window (the extension's `document` widget with `{ doc }`).
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  const lines = await d.eval<string[]>(`[...document.querySelectorAll(".jot-link")].map((a) => a.innerText.replace(/\\s+/g, " ").trim())`)
  t("one opener line per document (22)", lines.length === 22, lines.length)
  t("threads show only when there are some (\"2 threads\" on the sourdough plan, none on the first)", /2 threads/.test(lines[3] ?? "") && !/thread|comment/.test(lines[0] ?? ""), [lines[0], lines[3]])
  await d.click(".jot-item:nth-child(4) .jot-link")
  const opened = await d.eval<any[]>(`window.jot.opened`)
  t("a press opens that row's document: reader/document with its doc id", opened.length === 1 && opened[0].widget === "reader/document" && opened[0].input?.doc === "a6ae54edf1e5b163", opened)
}
