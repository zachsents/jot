// Basic parts (an agent-made view, its data model at "/": when, nights, hotel, form {name, notes, pin, guests, room,
// extras, arrival, flexible}). Every input is bound ↔ to its path; Book is blocked while the name is empty (its
// required check) and sends book {form: /form, nights: /nights}; the slider drives "${/nights} nights at ${/hotel}";
// the Modal's trigger floats the policy over the widget and opens the policy page (its openUrl).
import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { data }: { data: any }) {
  const books = async () => (await d.events()).filter((e) => e.kind === "after" && e.action === "book")
  const form = async () => (await d.state()).form
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

  const md = await d.eval<any>(`(() => { const m = document.querySelector(".jot-markdown, [data-type=markdown]"); const a = m?.querySelector("a"); return { h: m?.querySelector("h1")?.textContent, strong: m?.querySelector("strong")?.textContent, link: a && [a.textContent, a.getAttribute("href")] } })()`)
  t("the Markdown text: a heading, bold dates and the itinerary link", same(md, { h: "Trip to Lisbon", strong: "Dec 28-30", link: ["Itinerary", "https://example.com/trip"] }), md)
  t("the envelope: the view's title for the host", (await d.eval<any[]>(`jot.metas`)).some((m) => m.title === "Basic parts"))
  const shown = await d.eval<any>(`({ when: [...document.querySelectorAll(".jot-text")].map(e => e.textContent).find(x => x === "Sun, Dec 28") ?? null,
    room: [...document.querySelectorAll(".jot-choice")].find(e => e.querySelector("[role=radio]")?.getAttribute("aria-checked") === "true")?.querySelector(".jot-choice-label")?.textContent,
    extras: [...document.querySelectorAll("ui-combobox-chip")].map(e => e.getAttribute("aria-label")),
    guests: document.querySelector("[data-type=number] input")?.value, flexible: document.querySelector("[data-type=checkbox] ui-checkbox")?.getAttribute("aria-checked") })`)
  t("the controls show the model: King, Breakfast, 2 guests, flexible, /when in the row", shown.when === "Sun, Dec 28" && shown.room === "King" && same(shown.extras, ["Breakfast"]) && shown.guests === "2" && shown.flexible === "true", shown)

  const book = async () => {
    await d.eval(`[...document.querySelectorAll("button")].find(x => x.textContent.trim() === "Book")?.setAttribute("data-t", "book")`)
    await d.click("[data-t=book]")
  }
  await book()
  t("Book with no name sends nothing (Switch: disabled while the required check fails)", (await books()).length === 0, await d.events())

  await d.focus("input[placeholder='Full name']")
  await d.type("Ana Ortiz")
  t("the name field writes /form/name", (await form())?.name === "Ana Ortiz", await form())
  await d.click(`ui-radio[value="suite"]`)
  t("the room picker writes /form/room, still a list (['suite'])", same((await form())?.room, ["suite"]), (await form())?.room)
  await d.focus("input.jot-cbx-input")
  await d.type("Park")
  await d.key("Enter")
  t("the extras picker writes /form/extras (Breakfast, then Parking)", same((await form())?.extras, ["breakfast", "parking"]), (await form())?.extras)
  await d.key("Escape")
  await d.click('[data-type="checkbox"] ui-checkbox')
  t("the checkbox writes /form/flexible", (await form())?.flexible === false, (await form())?.flexible)

  await d.focus('input[aria-label="Nights"], [data-type="slider"] [role="slider"]')
  await d.key("ArrowRight")
  const label = await d.eval<string>(`[...document.querySelectorAll(".jot-text")].map(e => e.textContent).find(x => /nights at/.test(x)) ?? ""`)
  t("the slider writes /nights and drives the card text (${/nights} nights at ${/hotel})", label === "3 nights at Casa Azul" && (await d.state()).nights === 3, label)

  await book()
  const b = (await books()).at(-1)
  const want = { form: { ...data.form, name: "Ana Ortiz", room: ["suite"], extras: ["breakfast", "parking"], flexible: false }, nights: 3 }
  t("Book sends book {form: /form, nights: /nights}, the form as edited", !!b && same(b.args, want), b?.args)

  await d.eval(`[...document.querySelectorAll("button")].find(x => x.textContent.trim() === "Cancellation policy").click()`)
  const open = await d.waitFor(`[...document.querySelectorAll("[role=dialog]")].some(x => /48 hours before arrival/.test(x.textContent) && x.checkVisibility())`, 3000)
  t("the Modal's trigger floats the policy", open)
  const urls = await d.eval<string[]>(`jot.opened.map((o) => o.url).filter(Boolean)`)
  t("the trigger opens the policy page too (openUrl)", JSON.stringify(urls) === '["https://example.com/policy"]', JSON.stringify(urls))
  await d.key("Escape")
  const closed = await d.waitFor(`![...document.querySelectorAll("[role=dialog]")].some(x => x.checkVisibility())`, 3000)
  t("Escape puts it away", closed)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
