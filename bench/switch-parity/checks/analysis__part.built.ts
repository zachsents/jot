import type { Driver } from "../../../scripts/drive"

// Switch: the house Model over a part's params: each control writes its value back into /sliders /toggles
// /choices, and 80 ms later the Model calls part_build with {script, params, sliders, toggles, choices}, one call
// at a time, taking the answer's src, name and error. Jot: `model … live !part_build args:script,params,…` over
// controls bound to each row (`slider ^value min:^min max:^max steps:^steps unit:^unit`).
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  await d.eval(`(() => { window.builds = []; jot.setTool((e) => { if (e.action !== "part_build") return undefined; window.builds.push(e.args); return { src: "/blobs/next?type=model%2Fstl", name: "Bracket (" + e.args.sliders[0].value + " mm).stl", error: "" } }) })()`)
  const range = await d.eval<string>(`(() => { const s = document.querySelector("ui-slider"); return s.getAttribute("min") + ".." + s.getAttribute("max") + " step " + s.getAttribute("step") })()`)
  t("each slider's range and step come from its row (Width 20..80 in 60 steps)", range === "20..80 step 1", range)
  t("its unit shows by the value (40 mm)", /40\s*mm/.test(await d.eval<string>(`document.querySelector(".jot-slider-field, .jot-labelled")?.innerText ?? document.body.innerText`)))
  await d.click("ui-slider-thumb")
  await d.key("ArrowRight")
  await Bun.sleep(300)
  let s = await d.state()
  t("a slider step writes the row's value back (Width 40 → 41)", s.sliders?.[0]?.value === 41, s.sliders?.[0])
  const b = await d.eval<any[]>(`window.builds`)
  t("80 ms later the model calls part_build once, with script, params and every control's rows", b.length === 1 && b[0].script === "/Users/me/parts/bracket.py" && b[0].params?.endsWith("bracket.params.json") && b[0].sliders?.[0]?.value === 41 && b[0].toggles?.[0]?.value === true && Array.isArray(b[0].choices?.[0]?.value), b)
  t("the answer's name comes back into the data (write-back)", (await d.state()).name === "Bracket (41 mm).stl", (await d.state()).name)
  await d.click("ui-checkbox")
  await d.click('ui-segmented-control-item[value="silk"]')
  await Bun.sleep(300)
  s = await d.state()
  t("the Fillet checkbox and the Finish choice write back", s.toggles?.[0]?.value === false && JSON.stringify(s.choices?.[0]?.value) === '["silk"]', { toggle: s.toggles?.[0]?.value, choice: s.choices?.[0]?.value })
  const last = (await d.eval<any[]>(`window.builds`)).at(-1)
  t("the newest call carries the newest values (fillet off, silk)", last?.toggles?.[0]?.value === false && JSON.stringify(last?.choices?.[0]?.value) === '["silk"]', last && { t: last.toggles, c: last.choices })
  const view = await d.eval<any>(`(() => { const m = document.querySelector(".jot-model"); return { role: m?.querySelector("[role=img]")?.getAttribute("aria-roledescription"), canvas: !!m?.querySelector("canvas") } })()`)
  t("the part draws in a 3D view you can turn (role img, 3D model)", view.role === "3D model" && view.canvas, view)
  await d.eval(`jot.setTool(() => { throw new Error("build.py: hole_mm must be under the width") })`)
  await d.click("ui-slider-thumb")
  await d.key("ArrowLeft")
  await Bun.sleep(400)
  t("a failed build shows its error on the model and keeps the last good part", /hole_mm must be under the width/.test(await d.eval<string>(`document.querySelector(".jot-model")?.innerText ?? ""`)), await d.eval<string>(`document.querySelector(".jot-model")?.innerText ?? ""`))
  await d.eval(`jot.setTool(null)`)
}
