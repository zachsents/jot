// hello/notes: a List of house Lines over /notes, one line of text each. A note added or removed redraws in place.
import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { data }: { source: string; data: any }) {
  const lines = () => d.eval<string[]>(`[...document.querySelectorAll(".jot-root .jot-text")].map(e => e.textContent)`)
  t("one line per note, its text", (await lines()).join("|") === data.notes.map((n: any) => n.text).join("|"), await lines())
  await d.eval(`jot.setData({ notes: [...${JSON.stringify(data.notes)}, { id: 3, text: "Water the plants" }] })`)
  await d.waitFor(`document.querySelectorAll(".jot-root .jot-text").length === 3`, 3000)
  t("a new note appears at the end", (await lines()).at(-1) === "Water the plants", await lines())
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
