import type { Driver } from "../../../scripts/drive"

// Switch: each control writes its value back into /sliders /toggles /choices (two-way), and the Model calls
// part_build with that context 80 ms later. Jot: the control writes the row's field in the host collection and
// fires !part_build with the row and the value.
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  const last = async () => (await d.events()).filter((e) => e.action === "part_build").at(-1) as any
  const range = await d.eval<string>(`(() => { const s = document.querySelector("ui-slider"); return s.getAttribute("min") + ".." + s.getAttribute("max") })()`)
  t("the slider's range follows the row's min/max (20..80)", range === "20..80", range)
  await d.click("ui-slider-thumb")
  await d.key("ArrowRight")
  let s = await d.state()
  let e = await last()
  t("a slider step writes the row's value back (Width 40 -> 41)", s.sliders?.[0]?.value === 41, s.sliders?.[0])
  t("and fires !part_build with the row (key width_mm) and the value", e?.item?.key === "width_mm" && e?.value === 41, e && { item: e.item, value: e.value })
  await d.click("ui-checkbox")
  s = await d.state()
  e = await last()
  t("the Fillet checkbox writes false back and fires !part_build", s.toggles?.[0]?.value === false && e?.item?.key === "fillet" && e?.value === false, { row: s.toggles?.[0], value: e?.value })
  await d.click('ui-segmented-control-item[value="silk"]')
  s = await d.state()
  e = await last()
  t("choosing silk writes it back and fires !part_build", s.choices?.[0]?.value === "silk" && e?.item?.key === "finish" && e?.value === "silk", { row: s.choices?.[0], value: e?.value })
  t("the value stays ChoicePicker's string array shape ([\"silk\"])", Array.isArray(s.choices?.[0]?.value), s.choices?.[0]?.value)
}
