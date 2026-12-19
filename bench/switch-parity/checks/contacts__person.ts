// Contacts person (a Column of the house Title over /name and a List of Fields over /facts). app.ts `get`: the person's
// name, then one label/value line per fact; contacts.person_updated reloads it with the new facts.
import type { Driver } from "../../../scripts/drive"

const CARD = `(() => ({
  title: document.querySelector(".jot-title")?.textContent ?? null,
  facts: [...document.querySelectorAll(".jot-kv-row")].map(r => [r.querySelector(".jot-kv-key")?.textContent.trim(), r.querySelector(".jot-kv-value")?.textContent.trim()]),
}))()`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  let c = await d.eval<any>(CARD)
  t("the title reads /name", c.title === "Dana Whitfield", c.title)
  t("one Field per fact, its label and its value, in order (11)", JSON.stringify(c.facts) === JSON.stringify(data.facts.map((f: any) => [f.label, f.value])), c.facts)

  // contacts.person_updated: the host pushes the new model; the card follows in place
  const facts = [...data.facts.slice(0, 3), { label: "Phone", value: "(555) 010-0002" }]
  await d.eval(`jot.setData(${JSON.stringify({ name: "Dana W. Whitfield", facts })})`)
  await d.waitFor(`document.querySelectorAll(".jot-kv-row").length === 4`, 3000)
  c = await d.eval<any>(CARD)
  t("an update redraws the name and the facts", c.title === "Dana W. Whitfield" && JSON.stringify(c.facts) === JSON.stringify(facts.map((f) => [f.label, f.value])), c)

  // a person with no facts yet: the title alone
  await d.render(source, { data: { ...data, facts: [] } })
  c = await d.eval<any>(CARD)
  t("no facts: the name alone", c.title === "Dana Whitfield" && c.facts.length === 0, c)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
