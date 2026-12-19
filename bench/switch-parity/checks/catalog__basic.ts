import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  const books = async () => (await d.events()).filter((e) => e.action === "book")
  await d.click('button:is([data-type="button"], .jot-button)')
  t("Book with no name sends nothing (Switch: disabled while the required check fails)", (await books()).length === 0, await d.events())
  await d.focus("input[placeholder='Full name']")
  await d.type("Ana Ortiz")
  const s = await d.state()
  t("the name field writes its state", s.name === "Ana Ortiz", s)
  await d.focus('input[aria-label="Nights"]')
  await d.key("ArrowRight")
  const label = await d.eval<string>(`[...document.querySelectorAll(".jot-text")].map(e => e.textContent).find(x => /nights at/.test(x)) ?? ""`)
  t("the slider drives the card text (Switch: ${/nights} in formatString)", label === "3 nights at Casa Azul", label)
  await d.click('button:is([data-type="button"], .jot-button)')
  const b = (await books()).at(-1)
  t("Book fires !book with the form state (name, nights, room, extras, arrival, flexible)", !!b && b.state.name === "Ana Ortiz" && b.state.nights === 3 && b.state.room === "king" && [b.state.extras].flat().join() === "breakfast" && String(b.state.arrival).startsWith("2026-12-28T15:00") && b.state.flexible === true, b?.state)
}
