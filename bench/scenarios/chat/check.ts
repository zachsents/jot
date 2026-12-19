import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

export default async function (d: Driver, t: T) {
  const ids = async () => ((await d.state()).messages ?? []).map((m: any) => m.id)
  const atBottom = () => d.eval<boolean>(`(() => { const g = document.querySelector("jot-group"); return g.scrollHeight - g.scrollTop - g.clientHeight < 30 })()`)
  const events = async (action: string, kind = "after") => (await d.events()).filter((e) => e.action === action && e.kind === kind)
  const menuOpen = (row: string) => d.eval<boolean>(`!!document.querySelector('jot-item[value="${row}"] ui-menu-content')?.hasAttribute("data-open")`)
  const send = "button.jot-btn:not(.jot-stick-jump):has(.jot-btn-label)"
  const trigger = (row: string) => `jot-item[value="${row}"] ui-menu-trigger button`
  const item = (row: string, n: number) => `jot-item[value="${row}"] ui-menu-item:nth-of-type(${n})`

  await Bun.sleep(200)
  t("thread renders every message with avatar initials", (await ids()).length === 8 && (await d.eval(`document.querySelector('jot-item[value="m1"] .jot-avatar, jot-item[value="m1"] ui-avatar')?.textContent.trim()`)) === "AO")
  t("starts pinned to the newest message", await atBottom())

  await d.click("input.jot-input")
  await d.type("Lunch works")
  await d.key("Enter")
  await Bun.sleep(300)
  const sent = (await d.state()).messages.at(-1)
  t("Enter sends: the message lands at the end and the composer clears", sent?.text === "Lunch works" && sent?.name === "You" && (await d.state()).draft === "" && (await d.eval(`document.querySelector("input.jot-input").value`)) === "")
  t("!send reaches the agent with the text", (await events("send")).at(-1)?.value === "Lunch works")
  t("it follows the new message to the bottom", await atBottom())

  await d.click(send)
  await Bun.sleep(150)
  t("Send with an empty composer adds nothing", (await ids()).length === 9)

  const c = await d.center("jot-group")
  await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: c.x, y: c.y, deltaX: 0, deltaY: -500 })
  await Bun.sleep(300)
  await d.click("input.jot-input")
  await d.type("One more")
  await d.click(send)
  await Bun.sleep(300)
  t("a reader who scrolled up stays put while a message arrives", !(await atBottom()) && (await ids()).length === 10)
  t("the jump-to-latest button shows", (await d.eval(`!document.querySelector(".jot-stick-jump").hidden`)) === true)
  await d.click(".jot-stick-jump")
  await Bun.sleep(700)
  t("jump-to-latest scrolls back and follows", await atBottom())

  await d.click(trigger("m8"))
  await d.frames(3)
  t("the message menu opens on the row's more button", (await menuOpen("m8")) && (await d.eval(`document.querySelector('jot-item[value="m8"] ui-menu-content').getAttribute("role")`)) === "menu")
  await d.click(item("m8", 1))
  await d.frames(2)
  t("Copy fires !copy with its message and closes the menu", (await events("copy")).at(-1)?.item?.id === "m8" && !(await menuOpen("m8")))

  await d.eval("jot.setApprove(false)")
  await d.click(trigger("m2"))
  await d.click(item("m2", 2))
  await Bun.sleep(200)
  t("Delete asks first (?delete); refused, the message stays", (await events("delete", "before")).at(-1)?.item?.id === "m2" && (await ids()).includes("m2"))
  await d.eval("jot.setApprove(true)")

  await d.eval(`(() => { const h = jot.renderer.hooks; window.__approve = h.approve; h.approve = (ev) => { jot.events.push(ev); return new Promise((r) => (window.__answer = r)) } })()`)
  await d.click(trigger("m3"))
  await d.click(item("m3", 2))
  await Bun.sleep(200)
  t("while approval is pending the message is still there", (await ids()).includes("m3") && (await events("delete", "before")).at(-1)?.item?.id === "m3")
  await d.eval(`window.__answer(true); jot.renderer.hooks.approve = window.__approve`)
  await Bun.sleep(400)
  t("approved, it's deleted", !(await ids()).includes("m3") && (await ids()).length === 9)
  if (await d.eval(`!document.querySelector(".jot-stick-jump").hidden`)) await d.click(".jot-stick-jump")
  await Bun.sleep(600)
}
