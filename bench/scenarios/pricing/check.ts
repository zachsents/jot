import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

const prices = (d: Driver) => d.eval<string[]>(`[...document.querySelectorAll('.jot-item [data-size="2xl"]')].map(e => e.textContent)`)
const plans = (d: Driver) => d.eval<string[]>(`[...document.querySelectorAll(".jot-item button.jot-btn")].map(b => b.textContent.trim())`)
const triggers = `button.jot-acc-trigger`
const expanded = (d: Driver) => d.eval<string[]>(`[...document.querySelectorAll("${triggers}")].map(b => b.getAttribute("aria-expanded"))`)

export default async function (d: Driver, t: T) {
  t("three plan cards in a row, each with 4 features", (await plans(d)).join() === "Choose Starter,Choose Pro,Choose Team" && (await d.eval(`document.querySelectorAll(".jot-item .jot-icon-wrap").length`)) === 12, (await plans(d)).join())
  t("monthly prices to start", (await prices(d)).join() === "$15,$30,$60", (await prices(d)).join())
  const look = await d.eval<{ border: string[]; tag: string[]; cta: string[] }>(`(() => { const cards = [...document.querySelectorAll(".jot-item > .jot-item-body > .jot-card")]; return { border: cards.map(c => getComputedStyle(c).borderTopColor), tag: cards.map(c => c.querySelector('[data-tone="accent"]')?.textContent ?? ""), cta: cards.map(c => c.querySelector("button").dataset.variant) } })()`)
  t("the Pro card is highlighted: its own border, the tag and a solid button", look.border[1] !== look.border[0] && look.border[0] === look.border[2] && look.tag[1] === "Most popular" && !look.tag[0] && look.cta.join() === "outline,solid,outline", JSON.stringify(look))

  // the billing switch: a click, then Space
  await d.click("ui-switch")
  t("a click on Bill yearly takes 20% off every price", (await d.state()).yearly === true && (await prices(d)).join() === "$12,$24,$48" && (await d.eval(`document.querySelector("ui-switch").getAttribute("aria-checked")`)) === "true", (await prices(d)).join())
  await d.key(" ")
  t("Space on the switch goes back to monthly", (await d.state()).yearly === false && (await prices(d)).join() === "$15,$30,$60", (await prices(d)).join())
  await d.key(" ")

  // choosing a plan: a click, and Tab + Enter
  await d.click(".jot-item:nth-child(2) button.jot-btn")
  let ev = (await d.events()).filter((e) => e.action === "choose")
  t("Choose Pro tells the agent the plan and the billing", ev.length === 1 && ev[0].kind === "after" && ev[0].item?.id === "pro" && ev[0].state.yearly === true, JSON.stringify(ev.map((e) => [e.item?.id, e.state.yearly])))
  await d.key("Tab")
  t("Tab moves to the next plan's button", (await d.active())?.label === "Choose Team", JSON.stringify(await d.active()))
  await d.key("Enter")
  ev = (await d.events()).filter((e) => e.action === "choose")
  t("Enter chooses Team", ev.length === 2 && ev[1].item?.id === "team")

  // the FAQ accordion
  await d.click(`.jot-acc-item:nth-child(2) ${triggers}`)
  t("a click opens a question", (await expanded(d)).join() === "false,true,false" && (await d.eval<boolean>(`!!document.querySelector(".jot-acc-item:nth-child(2) [role=region]")?.checkVisibility()`)), (await expanded(d)).join())
  await d.key("Tab")
  t("Tab moves to the next question", (await d.active())?.label === "Do you offer refunds?", JSON.stringify(await d.active()))
  await d.key("Enter")
  t("Enter opens it and the other one closes", (await expanded(d)).join() === "false,false,true" && JSON.stringify((await d.state()).faq).includes("refunds"), `${(await expanded(d)).join()} ${JSON.stringify((await d.state()).faq)}`)
  await d.key("Tab", { shift: true })
  await d.key("Tab", { shift: true })
  await d.key(" ")
  t("Shift+Tab back to the first and Space opens it", (await expanded(d))[0] === "true" && (await d.active())?.label === "Can I switch plans later?", (await expanded(d)).join())
}
