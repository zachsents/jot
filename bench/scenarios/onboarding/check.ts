import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

export default async function (d: Driver, t: T) {
  const q = JSON.stringify
  const st = () => d.state()
  const ev = async (action: string) => (await d.events()).filter((e) => e.action === action)
  const visible = (sel: string) => d.eval<boolean>(`(() => { const e = document.querySelector(${q(sel)}); return !!e && !e.closest("[hidden]") && e.getClientRects().length > 0 })()`)
  const panel = (v: string) => `ui-stepper-panel[value="${v}"]`
  const current = () => d.eval<string>(`jot.root().querySelector("ui-stepper-item:has(button[aria-current=step]) .jot-step-title")?.textContent`)
  const insert = async (text: string) => {
    await d.cdp.send("Input.insertText", { text })
    await d.frames(2)
  }
  const NEXT = "ui-stepper-next button"
  const BACK = "ui-stepper-previous button"
  const FINISH = ".jot-step-finish"

  const steps = await d.eval<string[]>(`[...jot.root().querySelectorAll("ui-stepper-item")].map(i => i.querySelector(".jot-step-title").textContent)`)
  t(
    "structure: a list of 4 named steps, Profile is aria-current, its panel alone shows, Back is disabled",
    steps.join() === "Profile,Team,Interests,Notifications" && (await current())?.startsWith("Profile") && (await visible(`${panel("Profile")} input`)) && !(await visible(`${panel("Team")} [role=radiogroup]`)) && (await d.eval<boolean>(`document.querySelector(${q(BACK)}).getAttribute("aria-disabled") === "true"`)),
    `${steps} ${await current()}`,
  )

  await d.focus(`${panel("Profile")} input`)
  await d.type("Ada")
  await d.key("Tab")
  await d.key("Enter")
  await d.key("ArrowDown")
  await d.key("Enter")
  await d.frames(3)
  let s = await st()
  t("step 1: type a name, Tab to Role and pick Designer with the keyboard", s.name === "Ada" && s.role === "Designer", JSON.stringify(s))

  await d.click(NEXT)
  s = await st()
  t("Next (click) moves to Team, reports !onboard with the step, and swaps the panel", s.step === "Team" && (await ev("onboard")).at(-1)?.value === "Team" && (await visible(`${panel("Team")} [role=radiogroup]`)) && !(await visible(`${panel("Profile")} input`)), `${s.step}`)

  await d.click(`ui-radio[value="small"]`)
  await d.key("ArrowRight")
  await d.focus(`${panel("Team")} [role=textbox]`)
  await insert("grace@acme.dev")
  await d.key("Enter")
  await insert("alan@acme.dev")
  await d.key(",")
  s = await st()
  t("step 2: team size by click then ArrowRight (11 or more); two invites, one by Enter and one by comma", s.size === "large" && (s.invites as string[]).join() === "grace@acme.dev,alan@acme.dev", JSON.stringify({ size: s.size, invites: s.invites }))

  await d.focus(NEXT)
  await d.key("Enter")
  await d.click(`${panel("Interests")} ui-checkbox[value="Engineering"]`)
  await d.focus(`${panel("Interests")} ui-checkbox[value="Research"]`)
  await d.key(" ")
  s = await st()
  t("Next (Enter) reaches Interests; a click and Space add Engineering and Research to Design", s.step === "Interests" && [...(s.topics as string[])].join() === "Design,Engineering,Research", JSON.stringify({ step: s.step, topics: s.topics }))

  await d.click(BACK)
  s = await st()
  const kept = s.step === "Team" && s.size === "large" && (s.invites as string[]).length === 2 && (await visible(`${panel("Team")} [role=radiogroup]`))
  await d.focus(NEXT)
  await d.key(" ")
  await d.click(NEXT)
  s = await st()
  t("Back returns to Team with its answers kept; Space on Next and a click reach the last step", kept && s.step === "Notifications" && (await current())?.startsWith("Notifications"), `${kept} ${s.step}`)
  t("last step: Next gives way to Get started", !(await visible(NEXT)) && (await visible(FINISH)) && (await d.eval<string>(`document.querySelector(${q(FINISH)}).textContent`)) === "Get started")

  await d.focus(`${panel("Notifications")} [role=switch]`)
  await d.key(" ")
  await d.focus(`${panel("Notifications")} input[role=slider]`)
  await d.key("ArrowLeft")
  const left = (await st()).quiet
  await d.key("Home")
  s = await st()
  t("step 4: Space turns the digest off; the slider steps with ArrowLeft and Home", s.digest === false && left === 20 && s.quiet === 18, JSON.stringify({ digest: s.digest, left, quiet: s.quiet }))

  const before = (await ev("onboard")).length
  await d.focus(FINISH)
  await d.key("Enter")
  await d.frames(3)
  const fin = await ev("onboard")
  const last = fin.at(-1)
  t(
    "Get started (Enter) fires !onboard once with value finish and every answer",
    fin.length === before + 1 &&
      last?.kind === "after" &&
      last.value === "finish" &&
      last.state.name === "Ada" &&
      last.state.role === "Designer" &&
      last.state.size === "large" &&
      (last.state.invites as string[]).length === 2 &&
      (last.state.topics as string[]).length === 3 &&
      last.state.digest === false &&
      last.state.quiet === 18,
    JSON.stringify(last?.state),
  )
}
