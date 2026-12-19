import type { Driver } from "../../../scripts/drive"
import { keys, meta } from "./spotify__playing.playing"

// Nothing playing: /now is empty, so the list draws nothing and the host hides the cell (size.empty: hide, in
// `meta`). The live Switch picture (shots/spotify__playing.switch.png) is the same empty window.
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  const text = await d.eval<string>("jot.root().innerText.trim()")
  t("nothing playing: nothing drawn (no keys, no text)", (await keys(d)).length === 0 && text === "", { keys: await keys(d), text })
  await meta(d, t)
  await d.eval(`jot.setData([{ title: "Teardrop", by: "Massive Attack", art: "", playing: true, at: 0, length: 330000, asOf: Date.now() }], "now")`)
  await Bun.sleep(100)
  t("a track starting draws the playing row (no art square when it has no art)", JSON.stringify(await keys(d)) === '["Back","Pause","Next"]' && (await d.eval<boolean>(`!!jot.root().querySelector("img.jot-image")?.closest(".jot-off")`)), await keys(d))
}
