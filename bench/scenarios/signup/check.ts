import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

export default async function (d: Driver, t: T) {
  const q = JSON.stringify
  const st = () => d.state()
  const ev = async (action: string) => (await d.events()).filter((e) => e.action === action)
  const attr = (sel: string, a: string) => d.eval<string | null>(`document.querySelector(${q(sel)})?.getAttribute(${q(a)}) ?? null`)
  const invalid = (sel: string) => d.eval<boolean>(`document.querySelector(${q(sel)})?.getAttribute("aria-invalid") === "true"`)
  const insert = async (text: string) => {
    await d.cdp.send("Input.insertText", { text })
    await d.frames(2)
  }
  const nameOf = (sel: string) =>
    d.eval<string>(`(() => { const e = document.querySelector(${q(sel)}); return e.getAttribute("aria-label") || (e.getAttribute("aria-labelledby") || "").split(" ").map(i => document.getElementById(i)?.textContent ?? "").join(" ").trim() })()`)
  const hold = () =>
    d.eval(`(() => { const h = jot.renderer.hooks; window.__approve ??= h.approve; h.approve = (e) => { jot.events.push(e); return new Promise(r => (window.__release = r)) } })()`)
  const release = (ok: boolean) => d.eval(`(() => { window.__release(${ok}); jot.renderer.hooks.approve = window.__approve })()`)
  const NAME = "ui-field:nth-of-type(1) input"
  const EMAIL = 'input[type="email"]'
  const PW = "input.jot-password-input"
  await d.eval(`[...jot.root().querySelectorAll("button")].find(b => b.textContent.trim() === "Create account").id = "submit"`)

  const names = [await nameOf(NAME), await nameOf(EMAIL), await nameOf(PW), await nameOf("ui-meter"), await nameOf("ui-radio-group"), await nameOf("ui-checkbox")]
  t(
    "every control is named: Name, Email, Password, the strength meter, the Plan radiogroup, the terms checkbox",
    names.join("|") === "Name|Email|Password|Password strength|Plan|I agree to the terms and privacy policy" && (await d.eval<number>(`jot.root().querySelectorAll("[role=radio]").length`)) === 3,
    names.join("|"),
  )

  await d.click("#submit")
  await d.frames(3)
  t(
    "submit on an empty form: nothing is sent, every required field turns invalid, focus goes to Name",
    (await ev("submit")).length === 0 && (await invalid(NAME)) && (await invalid(EMAIL)) && (await invalid(PW)) && (await d.active())?.tag === "input" && (await nameOf(":focus")) === "Name",
    JSON.stringify(await d.active()),
  )

  await d.type("Ada Lovelace")
  await d.key("Tab")
  await d.type("ada")
  await d.key("Tab")
  await d.frames(2)
  t("email: leaving it as 'ada' shows its error", await invalid(EMAIL))
  await d.focus(EMAIL)
  await insert("@example.com")
  t("email: a full address clears the error", !(await invalid(EMAIL)) && (await st()).email === "ada@example.com")

  await d.focus(PW)
  await d.type("abcdefgh")
  const weak = await st()
  await insert("X1!")
  const strong = await st()
  const meter = await d.eval<{ v: string | null; tone: string | null }>(`(() => { const m = jot.root().querySelector("ui-meter"); return { v: m.getAttribute("aria-valuenow"), tone: m.closest("[data-tone]")?.dataset.tone ?? m.dataset.tone ?? null } })()`)
  const hint = await d.eval<string>(`jot.root().querySelector("ui-field:nth-of-type(3) .jot-fdesc").textContent`)
  t("strength: 8 lowercase letters is Weak (1/4); adding a capital, digit and symbol is Strong (4/4)", weak.strength === 1 && weak.hint === "Weak" && strong.strength === 4 && hint === "Strong" && meter.v === "4", JSON.stringify({ weak: weak.hint, strong: strong.hint, hint, meter }))
  t("strength: the meter's tone follows it (positive)", meter.tone === "positive", JSON.stringify(meter))

  await d.click(".jot-password-btn")
  const shownType = await attr(PW, "type")
  await d.focus(".jot-password-btn")
  await d.key("Enter")
  t("show/hide: a click reveals the password, Enter hides it again", shownType === "text" && (await attr(PW, "type")) === "password", `${shownType} ${await attr(PW, "type")}`)

  await d.click('ui-radio[value="pro"]')
  const viaClick = (await st()).plan
  await d.key("ArrowRight")
  t("plan: a click picks Pro, ArrowRight moves to Team", viaClick === "pro" && (await st()).plan === "team" && (await d.active())?.value === "team", `${viaClick} ${(await st()).plan}`)

  await d.click("#submit")
  await d.frames(3)
  t("submit without the terms: blocked, focus lands on the terms checkbox", (await ev("submit")).length === 0 && (await d.active())?.role === "checkbox", JSON.stringify(await d.active()))
  await d.key(" ")
  t("terms: Space checks it", (await st()).terms === true)

  await hold()
  await d.focus("#submit")
  await d.key("Enter")
  await d.frames(3)
  const asked = (await ev("submit")).at(-1)
  t(
    "?submit on a valid form waits for approval with the whole form (button pending)",
    asked?.kind === "before" && asked.state.name === "Ada Lovelace" && asked.state.email === "ada@example.com" && asked.state.plan === "team" && asked.state.terms === true && (await d.eval<boolean>(`document.querySelector("#submit").hasAttribute("data-pending")`)),
    JSON.stringify(asked?.state),
  )
  await release(false)
  await d.frames(3)
  t("?submit refused: the button is ready again and the values stay", !(await d.eval<boolean>(`document.querySelector("#submit").hasAttribute("data-pending")`)) && (await st()).name === "Ada Lovelace")
  await d.eval("jot.setApprove(true)")
  await d.click("#submit")
  await d.frames(3)
  t("?submit approved: a second request goes out and completes", (await ev("submit")).length === 2 && !(await d.eval<boolean>(`document.querySelector("#submit").hasAttribute("data-pending")`)))
}
