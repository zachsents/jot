import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

export default async function (d: Driver, t: T) {
  const q = JSON.stringify
  const st = () => d.state()
  const ev = async (action: string) => (await d.events()).filter((e) => e.action === action)
  const lines = () => d.eval<string[]>(`[...jot.root().querySelectorAll("[role=listitem]")].map(li => [...li.querySelectorAll(".jot-text")].at(-1).textContent)`)
  const sum = (label: string) => d.eval<string>(`(() => { const l = [...jot.root().querySelectorAll(".jot-text")].find(e => e.textContent === ${q(label)}); return l?.parentElement.lastElementChild.textContent })()`)
  const totals = async () => [await sum("Subtotal"), await sum("Delivery"), await sum("Total")].join(" ")
  const qty = (id: string) => `[role=listitem]:has(input[aria-label=${q(id)}])`
  const invalid = (sel: string) => d.eval<boolean>(`document.querySelector(${q(sel)})?.getAttribute("aria-invalid") === "true"`)
  const insert = async (text: string) => {
    await d.cdp.send("Input.insertText", { text })
    await d.frames(2)
  }
  const fieldInput = (label: string) => `#${label.replace(/\W/g, "")}`
  const hold = () =>
    d.eval(`(() => { const h = jot.renderer.hooks; window.__approve ??= h.approve; h.approve = (e) => { jot.events.push(e); return new Promise(r => (window.__release = r)) } })()`)
  const release = (ok: boolean) => d.eval(`(() => { window.__release(${ok}); jot.renderer.hooks.approve = window.__approve })()`)
  const labels = ["Full name", "Street", "City", "Postal code", "Card number", "Expiry", "CVC"]
  await d.eval(`(() => {
    for (const f of jot.root().querySelectorAll("ui-field")) { const l = f.querySelector(".jot-flabel")?.textContent.replace(/\\W/g, ""); const i = f.querySelector("input"); if (l && i) i.id = l }
    [...jot.root().querySelectorAll("button")].find(b => b.textContent.trim() === "Place order").id = "place"
  })()`)

  const legends = await d.eval<string[]>(`[...jot.root().querySelectorAll("fieldset legend")].map(l => l.textContent)`)
  const named = await d.eval<string[]>(`${q(labels)}.map(l => { const i = document.getElementById(l.replace(/\\W/g, "")); return i?.labels?.[0]?.textContent ?? (i?.getAttribute("aria-labelledby") || "").split(" ").map(x => document.getElementById(x)?.textContent ?? "").join("") })`)
  const qtyNames = await d.eval<string[]>(`[...jot.root().querySelectorAll("ui-number-input input")].map(i => i.getAttribute("aria-label"))`)
  t(
    "structure: Shipping and Payment fieldsets, every field labelled, a Delivery radiogroup, a named quantity per cart row",
    legends.join() === "Shipping address,Payment" &&
      named.every((n, i) => n.replace(/\W/g, "").startsWith(labels[i].replace(/\W/g, ""))) &&
      (await d.eval<string>(`(() => { const g = jot.root().querySelector("[role=radiogroup]"); return (g.getAttribute("aria-labelledby") || "").split(" ").map(x => document.getElementById(x)?.textContent).join("") })()`)) === "Delivery" &&
      qtyNames.join() === "Stoneware mug,Pour-over kettle,Single-origin beans",
    JSON.stringify({ legends, named, qtyNames }),
  )
  t("^price * ^qty per row and the summary: $48 $68 $54, subtotal $170, total $170", (await lines()).join(" ") === "$48 $68 $54" && (await totals()) === "$170 $0 $170", `${await lines()} | ${await totals()}`)

  await d.click(`${qty("Stoneware mug")} button[aria-label=Increase]`)
  await d.focus(`input[aria-label="Single-origin beans"]`)
  await d.key("ArrowDown")
  let s = await st()
  t(
    "quantities: + (pointer) and ArrowDown (keyboard) write the rows; line totals and the summary follow",
    (s.items as any[]).map((i) => i.qty).join() === "3,1,2" && (await lines()).join(" ") === "$72 $68 $36" && (await totals()) === "$176 $0 $176",
    `${(s.items as any[]).map((i) => i.qty)} | ${await lines()} | ${await totals()}`,
  )
  await d.focus(`input[aria-label="Pour-over kettle"]`)
  await d.key("ArrowDown")
  t("quantities: the range clamps at 1", (await d.eval<boolean>(`${q(qty("Pour-over kettle"))} && document.querySelector(${q(`${qty("Pour-over kettle")} button[aria-label=Decrease]`)}).disabled`)) && ((await st()).items as any[])[1].qty === 1)

  await d.click(`ui-radio[value="express"]`)
  const express = await totals()
  await d.key("ArrowUp")
  t("delivery: Express (click) adds $9 to the total, ArrowUp back to Standard removes it", express === "$176 $9 $185" && (await totals()) === "$176 $0 $176" && (await st()).delivery === "standard", `${express} | ${await totals()}`)

  await d.click("#place")
  await d.frames(3)
  t(
    "Place order on an empty form: nothing is sent, the fields turn invalid, focus goes to Full name",
    (await ev("place_order")).length === 0 && (await invalid(fieldInput("Full name"))) && (await invalid(fieldInput("CVC"))) && (await d.eval<string>(`document.activeElement.id`)) === "Fullname",
    await d.eval<string>(`document.activeElement.id`),
  )

  await d.type("Ada Lovelace")
  await d.key("Tab")
  await insert("12 Rua das Flores")
  for (const [label, value] of [["City", "Lisbon"], ["Postal code", "1200-195"], ["Card number", "4242"]]) {
    await d.focus(fieldInput(label))
    await insert(value)
  }
  await d.key("Tab")
  await d.frames(2)
  t("card number: leaving a short number shows its pattern error", await invalid(fieldInput("Card number")))
  await d.focus(fieldInput("Card number"))
  await insert(" 4242 4242 4242")
  await d.focus(fieldInput("Expiry"))
  await insert("12/29")
  await d.key("Tab")
  await insert("123")
  t("card fields: valid values clear every error", !(await invalid(fieldInput("Card number"))) && !(await invalid(fieldInput("Expiry"))) && (await st()).cvc === "123", JSON.stringify(await st()))

  await hold()
  await d.focus("#place")
  await d.key("Enter")
  await d.frames(3)
  const asked = (await ev("place_order")).at(-1)
  t(
    "?place_order waits for approval with the address, delivery, card and cart (button pending)",
    asked?.kind === "before" &&
      asked.state.city === "Lisbon" &&
      asked.state.delivery === "standard" &&
      asked.state.card === "4242 4242 4242 4242" &&
      asked.state.subtotal === 176 &&
      (asked.state.items as any[]).map((i: any) => i.qty).join() === "3,1,2" &&
      (await d.eval<boolean>(`document.querySelector("#place").hasAttribute("data-pending")`)),
    JSON.stringify(asked?.state).slice(0, 300),
  )
  await release(false)
  await d.frames(3)
  t("?place_order refused: the button is ready again, nothing else is sent", !(await d.eval<boolean>(`document.querySelector("#place").hasAttribute("data-pending")`)) && (await d.events()).every((e) => e.kind !== "after"))
  await d.eval("jot.setApprove(true)")
  await d.click("#place")
  await d.frames(3)
  t("?place_order approved: a second request goes out and completes", (await ev("place_order")).length === 2 && !(await d.eval<boolean>(`document.querySelector("#place").hasAttribute("data-pending")`)))
}
