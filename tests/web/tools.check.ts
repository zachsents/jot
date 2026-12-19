// Controls that call a tool (`args:`), as Switch's house parts do: a checkbox that is the tool's (a press calls it
// and never flips on its own; dimmed while the call runs; a failure in words under it), an entry (Enter calls with
// the words as `field:`, waits, clears on success, keeps them on failure), a button's `confirm:` (a second press
// within 3 s), its pending mark held until the call settles (one call at a time), children as its face, and
// `open:` (the host opens another widget). Run: JOT_URL=http://127.0.0.1:5181 bun tests/web/tools.check.ts
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const d = await Driver.open({ width: 720 })
const ev = <T = any>(js: string) => d.eval<T>(js)
// a host whose calls wait until the check settles them: window.settle(ok, error?) answers the oldest
const deferredTool = `(() => { window.calls = []; jot.setTool((e) => new Promise((res, rej) => window.calls.push({ e, res, rej }))); window.settle = (ok, err) => { const c = window.calls.shift(); ok ? c.res({ ok: true }) : c.rej(new Error(err ?? "failed")) } })()`

try {
  // ------------------------------------------------------------------ checkbox: the tool's
  await d.render(`col @todos
  checkbox ^done "{^text}" args:id !todo_toggle`, { data: { todos: [{ id: "t1", text: "Book movers", done: false }, { id: "t2", text: "Forward mail", done: true }] } })
  await ev(deferredTool)
  await d.click(".jot-item:nth-child(1) ui-checkbox")
  await sleep(50)
  const calls1 = await ev<any[]>(`window.calls.map((c) => ({ action: c.e.action, args: c.e.args }))`)
  check("checkbox args: a press calls its tool with the row's args", calls1.length === 1 && calls1[0].action === "todo_toggle" && JSON.stringify(calls1[0].args) === '{"id":"t1"}', calls1)
  check("checkbox args: it doesn't flip on its own", (await ev<boolean>(`document.querySelectorAll("ui-checkbox")[0].checked`)) === false)
  check("checkbox args: dimmed while the call runs", await ev<boolean>(`document.querySelectorAll(".jot-checkbox-field")[0].hasAttribute("data-pending")`))
  check("checkbox args: the row's data isn't written", (await ev<any>(`jot.state().todos?.[0]?.done ?? jot.renderer.store.get("todos")[0].done`)) === false)
  await d.click(".jot-item:nth-child(1) ui-checkbox")
  await sleep(50)
  check("checkbox args: no second call while one runs", (await ev<number>(`window.calls.length`)) === 1)
  await ev(`window.settle(true)`)
  await sleep(50)
  check("checkbox args: the mark clears when the call settles", !(await ev<boolean>(`document.querySelectorAll(".jot-checkbox-field")[0].hasAttribute("data-pending")`)))
  await ev(`jot.setData({ todos: [{ id: "t1", text: "Book movers", done: true }, { id: "t2", text: "Forward mail", done: true }] })`)
  await sleep(80)
  check("checkbox args: it shows what the host's data says once it answers", await ev<boolean>(`document.querySelectorAll("ui-checkbox")[0].checked`))
  await d.click(".jot-item:nth-child(2) ui-checkbox")
  await sleep(50)
  await ev(`window.settle(false, "Couldn't reach the list")`)
  await sleep(80)
  const err = await ev<{ text: string; hidden: boolean; checked: boolean }>(`(() => { const f = document.querySelectorAll(".jot-checkbox-field")[1]; const e = f.querySelector(".jot-field-error"); return { text: e?.textContent ?? "", hidden: !!e?.hidden, checked: f.querySelector("ui-checkbox").checked } })()`)
  check("checkbox args: a failure says why under it, and it stays as it was", err.text === "Couldn't reach the list" && !err.hidden && err.checked === true, err)
  check("checkbox args: the failure is spoken (aria-live)", await ev<boolean>(`document.querySelectorAll(".jot-checkbox-field")[1].querySelector(".jot-field-error").getAttribute("aria-live") === "polite"`))

  // a checkbox without args stays a plain control: a press flips it and writes the row
  await d.render(`col @todos
  checkbox ^done "{^text}" !toggled`, { data: { todos: [{ id: "t1", text: "Book movers", done: false }] } })
  await ev(`jot.setTool(null)`)
  await d.click("ui-checkbox")
  await sleep(50)
  check("checkbox without args: a press flips it and writes the row", (await ev<boolean>(`document.querySelector("ui-checkbox").checked`)) && (await ev<boolean>(`jot.renderer.store.get("todos")[0].done === true`)))

  // ------------------------------------------------------------------ input: a tool's entry
  await d.render(`input "Add a task" args:list=move-in field:text !todo_add`)
  await ev(deferredTool)
  await d.focus("input.jot-input")
  await d.type("   ")
  await d.key("Enter")
  await sleep(30)
  check("input args: Enter with nothing written calls nothing", (await ev<number>(`window.calls.length`)) === 0)
  await d.type("Call the landlord ")
  await d.key("Enter")
  await sleep(50)
  const ic = await ev<any[]>(`window.calls.map((c) => ({ action: c.e.action, args: c.e.args }))`)
  check("input args: Enter calls with the words (trimmed) under field: and its args", ic.length === 1 && ic[0].action === "todo_add" && JSON.stringify(ic[0].args) === '{"list":"move-in","text":"Call the landlord"}', ic)
  check("input args: the words stay while the call runs", (await ev<string>(`document.querySelector("input.jot-input").value`)) === "   Call the landlord ")
  await d.key("Enter")
  await sleep(30)
  check("input args: no second call while one runs", (await ev<number>(`window.calls.length`)) === 1)
  await ev(`window.settle(true)`)
  await sleep(50)
  check("input args: cleared once the tool succeeds", (await ev<string>(`document.querySelector("input.jot-input").value`)) === "")
  await d.type("Pack the kitchen")
  await d.key("Enter")
  await sleep(30)
  await ev(`window.settle(false, "List is full")`)
  await sleep(50)
  const ie = await ev<{ v: string; err: string; hidden: boolean }>(`(() => { const e = document.querySelector(".jot-input-entry .jot-field-error"); return { v: document.querySelector("input.jot-input").value, err: e?.textContent ?? "", hidden: !!e?.hidden } })()`)
  check("input args: a failure keeps the words and says why under it", ie.v === "Pack the kitchen" && ie.err === "List is full" && !ie.hidden, ie)
  await ev(`jot.setTool(null)`)
  await d.render(`input "Name" field:name args:form=signup !save`)
  await d.focus("input.jot-input")
  await d.type("Ada")
  await d.key("Enter")
  await sleep(50)
  const plain = await ev<any[]>(`jot.events.map((e) => ({ action: e.action, args: e.args }))`)
  check("input args: with a host that only listens, the event carries the body", plain.length === 1 && JSON.stringify(plain[0].args) === '{"form":"signup","name":"Ada"}', plain)

  // ------------------------------------------------------------------ button confirm:
  await d.render(`button "Delete draft" confirm:"Really delete?" tone:danger !forget`)
  await d.click("button.jot-btn")
  await sleep(30)
  const armed = await ev<{ confirming: boolean; label: string; events: number }>(`(() => { const b = document.querySelector("button.jot-btn"); return { confirming: b.hasAttribute("data-confirming"), label: b.innerText.trim(), events: jot.events.length } })()`)
  check("button confirm: the first press relabels it and fires nothing", armed.confirming && armed.label === "Really delete?" && armed.events === 0, armed)
  await d.click("button.jot-btn")
  await sleep(30)
  check("button confirm: the second press fires", (await ev<string[]>(`jot.events.map((e) => e.action)`)).join() === "forget")
  check("button confirm: and it reads as before", (await ev<string>(`document.querySelector("button.jot-btn").innerText.trim()`)) === "Delete draft")
  await d.click("button.jot-btn")
  await sleep(3200)
  check("button confirm: unpressed again, it goes back after 3 s", !(await ev<boolean>(`document.querySelector("button.jot-btn").hasAttribute("data-confirming")`)) && (await ev<number>(`jot.events.length`)) === 1)
  await d.click("button.jot-btn")
  await d.key("Escape")
  await sleep(30)
  check("button confirm: Escape takes it back", !(await ev<boolean>(`document.querySelector("button.jot-btn").hasAttribute("data-confirming")`)))

  // ------------------------------------------------------------------ button: the call's pending mark, one call at a time
  await d.render(`button "Pause" args:printer=p1p !pause`)
  await ev(deferredTool)
  await d.click("button.jot-btn")
  await sleep(50)
  check("button: pending while its call runs (the mark isn't dropped when the press is done)", await ev<boolean>(`document.querySelector("button.jot-btn").hasAttribute("data-pending")`))
  await d.click("button.jot-btn")
  await sleep(30)
  check("button: no second call while one runs", (await ev<number>(`window.calls.length`)) === 1)
  check("button: the call carries its args", (await ev<string>(`JSON.stringify(window.calls[0].e.args)`)) === '{"printer":"p1p"}')
  await ev(`window.settle(true)`)
  await sleep(50)
  check("button: the mark clears when it settles", !(await ev<boolean>(`document.querySelector("button.jot-btn").hasAttribute("data-pending")`)))
  await ev(`jot.setTool(null)`)

  // ------------------------------------------------------------------ button: children are its face
  await d.render(`button "Open the plate" variant:ghost !open_plate
  image src:"data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='100'/%3E" alt:"Plate"
  caption "Plate 3"`)
  const face = await ev<{ inside: boolean; label: string | null; buttons: number }>(`(() => { const b = document.querySelector("button.jot-btn"); return { inside: !!b.querySelector(".jot-image, img") && !!b.querySelector(".jot-caption, .jot-text"), label: b.getAttribute("aria-label"), buttons: document.querySelectorAll("button").length } })()`)
  check("button face: its children draw inside it, its text names it", face.inside && face.label === "Open the plate" && face.buttons === 1, face)
  await d.click("button.jot-btn")
  await sleep(30)
  check("button face: a press anywhere on it fires", (await ev<string[]>(`jot.events.map((e) => e.action)`)).join() === "open_plate")

  // ------------------------------------------------------------------ open: on a button
  await d.render(`button "Open the document" open:reader/document args:doc=a6ae`)
  await d.click("button.jot-btn")
  await sleep(30)
  const opened = await ev<any[]>(`jot.opened`)
  check("button open: the host opens that widget with the args as its input", opened.length === 1 && opened[0].widget === "reader/document" && opened[0].input?.doc === "a6ae", opened)
  check("button open: nothing goes to the agent", (await ev<number>(`jot.events.length`)) === 0)

  // ------------------------------------------------------------------ an icon-only button whose call fails
  await d.render(`button icon:pause label:Pause args:"" !toggle`)
  await ev(`jot.setTool(() => { throw new Error("No active device") })`)
  await d.click("button.jot-btn")
  await sleep(80)
  const iconFail = await ev<{ failed: boolean; error: string | undefined; tip: string }>(`(() => { const b = document.querySelector("button.jot-btn"); return { failed: b.hasAttribute("data-failed"), error: b.dataset.error, tip: document.querySelector("ui-tooltip-content")?.textContent ?? "" } })()`)
  check("icon button failed: the button itself is marked, with the host's words", iconFail.failed && iconFail.error === "No active device", iconFail)
  check("icon button failed: its tooltip says why", iconFail.tip === "Pause: No active device", iconFail.tip)
  await ev(`jot.setTool(() => ({ ok: true }))`)
  await d.click("button.jot-btn")
  await sleep(80)
  check("icon button: the next call that goes through clears it", !(await ev<boolean>(`document.querySelector("button.jot-btn").hasAttribute("data-failed")`)) && (await ev<string>(`document.querySelector("ui-tooltip-content").textContent`)) === "Pause")
  await ev(`jot.setTool(null)`)

  check("no uncaught page errors", (await d.errors()).length === 0, await d.errors())
} finally {
  await d.close()
}
done()
