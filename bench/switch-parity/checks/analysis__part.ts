import type { Driver } from "../../../scripts/drive"

// Switch: the part widget opened with no script: no model, no controls, nothing to call. Jot: the same template
// over an empty data model draws the empty model box and no controls, and calls nothing.
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  await Bun.sleep(300)
  const st = await d.eval<any>(`({ model: !!document.querySelector(".jot-model"), controls: document.querySelectorAll("ui-slider, ui-checkbox, ui-segmented-control").length, text: document.querySelector(".jot-model")?.innerText ?? "" })`)
  t("the model box draws empty, with no controls", st.model && st.controls === 0, st)
  t("nothing is called without a script", (await d.events()).length === 0, await d.events())
}
