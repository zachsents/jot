import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  const ev = async (a: string) => (await d.events()).filter((e) => e.action === a)
  await d.click('.jot-item:nth-child(2) [role="checkbox"], .jot-item:nth-child(2) input[type="checkbox"], .jot-item:nth-child(2) ui-checkbox')
  const tog = (await ev("todo_toggle")).at(-1)
  t("the Check ring fires !todo_toggle with its row (Switch: todo_toggle {id})", (tog?.item as any)?.id === "t2", tog)
  const t2 = (await d.state()).todo?.find((r: any) => r.id === "t2")
  t("like Switch's Check, the row stays undone until the tool answers (authoritative; expected to fail: Jot flips locally)", t2?.done === false, t2)
  await d.click(`input[placeholder="Add a step"]`)
  await d.type("Measure couch")
  await d.key("Enter")
  const add = (await ev("todo_add")).at(-1)
  t("Enter in the entry fires !todo_add with the text (Switch: todo_add {list, label})", add?.value === "Measure couch" || add?.state?.step === "Measure couch", (await d.events()).map((e) => [e.action, e.value]))
  const left = await d.eval<string>(`document.querySelector('input[placeholder="Add a step"]').value`)
  t("the entry clears after Enter", left === "", left)
  await d.click('ui-tabs-tab:nth-of-type(2) [role="tab"]')
  const shown = await d.eval<number>(`[...document.querySelectorAll("img")].filter(i => i.offsetParent).length`)
  t("the Photos tab shows the strip and the carousel", shown >= 4, shown)
}
