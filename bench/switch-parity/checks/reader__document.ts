import type { Driver } from "../../../scripts/drive"

// Switch: the Document line (title, then its size) opens the document in the reader's own window: the extension's
// `document` widget with `{ doc }` as its input. Jot: `link open:reader/document args:doc`.
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  const line = await d.eval<string>(`document.querySelector(".jot-link")?.innerText?.replace(/\\s+/g, " ").trim() ?? ""`)
  t("the line shows the title, then its size", /starter and oven plan.*4,550 words/.test(line), line)
  await d.click(".jot-link")
  const opened = await d.eval<any[]>(`window.jot.opened`)
  t("a press opens reader/document in its own window with { doc }", opened.length === 1 && opened[0].widget === "reader/document" && opened[0].input?.doc === "a6ae54edf1e5b163", opened)
  const ev = (await d.events()).filter((e) => e.action === "open")
  t("nothing goes to the agent (the host opens it)", ev.length === 0, ev)
}
