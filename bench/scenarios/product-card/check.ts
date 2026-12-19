import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

export default async function (d: Driver, t: T) {
  const st = () => d.state()
  const q = (s: string) => JSON.stringify(s)
  const attr = (s: string, a: string) => d.eval<string | null>(`document.querySelector(${q(s)})?.getAttribute(${q(a)}) ?? null`)
  const cartLabel = () => d.eval<string>(`[...document.querySelectorAll(".jot-btn-label")].find(e => e.textContent.startsWith("Add to cart"))?.textContent ?? ""`)

  t("photo has its alt text", (await attr("img.jot-image", "alt")) === "Ridgeline trail runner")
  t("the rating shows 4.6 stars, read-only", (await attr("ui-rating", "default-value")) === "4.6" && (await attr("ui-rating", "read-only")) === "" && (await d.eval<number>(`document.querySelectorAll("ui-rating-item[data-filled]").length`)) >= 4)
  const s0 = await st()
  t("defaults: first color, size 9, one pair", s0.color === "danger" && String(s0.size) === "9" && s0.qty === 1 && (await cartLabel()) === "Add to cart · $128")

  await d.click('ui-segmented-control-item[value="info"]')
  t("a click on a swatch picks the color", (await st()).color === "info")
  await d.key("ArrowRight")
  await d.key(" ")
  t("arrow keys move along the swatches and Space picks", (await st()).color === "positive", (await st()).color)

  await d.click("ui-select-trigger button")
  await d.frames(2)
  t("the size select opens a listbox", (await attr("ui-select-trigger button", "aria-expanded")) === "true")
  await d.key("ArrowDown")
  await d.key("Enter")
  await d.frames(2)
  t("ArrowDown + Enter picks size 10 and closes", String((await st()).size) === "10" && (await attr("ui-select-trigger button", "aria-expanded")) === "false", JSON.stringify(await st()))

  await d.click("ui-number-input-increment button")
  t("+ steps the quantity and the button price follows", (await st()).qty === 2 && (await cartLabel()) === "Add to cart · $256", await cartLabel())
  await d.click("ui-number-input-input input, input.jot-number-input, ui-number-input input")
  await d.key("ArrowUp")
  await d.key("ArrowUp")
  t("ArrowUp in the field steps it too", (await st()).qty === 4, (await st()).qty)
  for (let i = 0; i < 9; i++) await d.key("ArrowUp")
  t("the stepper clamps at 10", (await st()).qty === 10)
  await d.key("Home")
  t("Home goes to the minimum", (await st()).qty === 1)

  await d.click(".jot-btn:has(.jot-btn-label)")
  const ev = (await d.events()).filter((e) => e.action === "add_to_cart").at(-1)
  t("Add to cart fires !add_to_cart with the picks", ev?.kind === "after" && ev.state.color === "positive" && String(ev.state.size) === "10" && ev.state.qty === 1, JSON.stringify(ev?.state))

  await d.click(".jot-coll-trigger")
  await Bun.sleep(300)
  t("Details opens on click and shows the specs", (await st()).details === true && (await attr(".jot-coll-trigger", "aria-expanded")) === "true" && (await d.eval(`document.querySelector("ui-collapsible-panel").checkVisibility()`)))
  await d.key("Enter")
  await Bun.sleep(300)
  t("Enter on its trigger closes it again", (await st()).details === false && (await attr(".jot-coll-trigger", "aria-expanded")) === "false")
  await d.key("Enter")
  await Bun.sleep(300)
}
