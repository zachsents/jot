// Wispr compose. Open draft calls wispr_restore {}; Delete asks 'Delete saved draft?' and its Confirm calls wispr_forget
// {id}; the submit key, after a local Preview, wispr_route {id, source, text, destination, previous}. A call shows on its
// key while it runs and locks the page; how it ended shows in the notice line, and a failure keeps the request to retry.
import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  const ev = <X = any>(js: string) => d.eval<X>(js)
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const settle = () => Bun.sleep(250)
  // the page as a user sees it: the shown keys by label (off, busy, failed), the selects' faces and whether they're
  // locked, the text and whether it's locked, the notice line
  const page = () =>
    ev<any>(`(() => {
      const shown = (e) => e.getClientRects().length > 0, keys = {}
      for (const b of document.querySelectorAll(".jot-root button[data-type=button]")) if (shown(b)) keys[b.innerText.split("\\n")[0].trim()] = { off: b.matches(":disabled"), busy: b.hasAttribute("data-pending") && b.getAttribute("aria-busy") === "true", failed: b.hasAttribute("data-failed") }
      const ta = document.querySelector(".jot-root textarea"), n = document.querySelector(".jot-root .jot-text")
      return { keys, faces: [...document.querySelectorAll(".jot-select-btn")].map((b) => b.innerText.trim()), sourceOff: document.querySelector(".jot-select-btn").matches(":disabled"), toOff: document.querySelectorAll(".jot-select-btn")[1].matches(":disabled"), text: ta.value, locked: ta.matches(":disabled, :read-only"), notice: n && shown(n) ? n.textContent : "" }
    })()`)
  const tag = (js: string) => ev<boolean>(`(() => { document.querySelectorAll("[data-t]").forEach((e) => e.removeAttribute("data-t")); const e = ${js}; e?.setAttribute("data-t", "x"); return !!e })()`)
  const press = async (label: string) => {
    if (!(await tag(`[...document.querySelectorAll(".jot-root button[data-type=button]")].find((b) => b.getClientRects().length && b.innerText.split("\\n")[0].trim() === ${JSON.stringify(label)})`))) throw new Error(`no key "${label}"`)
    await d.click(`[data-t="x"]`)
    await settle()
  }
  const pick = async (i: number, label: string) => {
    await tag(`document.querySelectorAll(".jot-select-btn")[${i}]`)
    await d.click(`[data-t="x"]`)
    await settle()
    if (!(await tag(`[...document.querySelectorAll("ui-select-item")].find((e) => e.getClientRects().length && e.textContent.trim() === ${JSON.stringify(label)})`))) throw new Error(`no option "${label}"`)
    await d.click(`[data-t="x"]`)
    await settle()
  }
  const keyPress = async (key: string, meta = false) => (await d.key(key, { meta }), await settle())
  // the host: a tool call waits until the check answers it; a local action (no args) is done at once
  await ev(`(window.calls = [], jot.setTool((e) => e.args ? new Promise((res, rej) => window.calls.push({ action: e.action, args: e.args, res, rej })) : undefined), 1)`)
  const call = () => ev<any>(`(() => { const c = window.calls.at(-1); return { action: c?.action, args: c?.args, n: window.calls.length } })()`)
  const answer = async (value: unknown) => (await ev(`(window.calls.at(-1).res(${JSON.stringify(value)}), 1)`), await settle())
  const fail = async (message: string) => (await ev(`(window.calls.at(-1).rej(new Error(${JSON.stringify(message)})), 1)`), await settle())
  const offs = (p: any) => Object.entries(p.keys).map(([k, b]: [string, any]) => [k, b.off])

  try {
    let p = await page()
    t("starts as the page does: both selects on their placeholders, no text, Open draft the only key on, no Delete, no notice", same(p.faces, ["Source", "To"]) && p.text === "" && !p.locked && p.notice === "" && same(offs(p), [["Open draft", false], ["Clear", true], ["Edit", true], ["Preview", true]]), p)

    // Open draft: wispr_restore {}
    await press("Open draft")
    let c = await call()
    p = await page()
    t("Open draft calls wispr_restore with {} and the page waits: the key pending, both selects and the text locked, the submit key '…' and off", c.action === "wispr_restore" && same(c.args, {}) && p.keys["Open draft"]?.busy && p.sourceOff && p.toOff && p.locked && p.keys["…"]?.off, { c, p })
    await answer({ draft: null })
    p = await page()
    t("no saved draft: 'No saved draft', the page free again", p.notice === "No saved draft" && !p.keys["Open draft"].busy && !p.keys["Open draft"].off && !p.locked && !!p.keys.Preview, p)
    await press("Open draft")
    await fail("Host unavailable")
    p = await page()
    t("Open draft failing: 'Draft unavailable', the key marked failed, the page free", p.notice === "Draft unavailable" && p.keys["Open draft"]?.failed && !p.locked, p)
    await press("Open draft")
    await answer({ draft: { id: "d-7", text: "Call the bank", source: "Selection" } })
    p = await page()
    t("a saved draft comes back: its text and source, To cleared, Delete shown, Open draft off while there's text", p.text === "Call the bank" && same(p.faces, ["Selection", "To"]) && p.notice === "" && p.keys.Delete?.off === false && p.keys["Open draft"]?.off, p)

    // Delete: wispr_forget {id}, on the second press
    const before = (await call()).n
    await press("Delete")
    p = await page()
    t("Delete asks first: 'Delete saved draft?', the key now Confirm, nothing called", p.notice === "Delete saved draft?" && !!p.keys.Confirm && !p.keys.Delete && (await call()).n === before, p)
    await press("Confirm")
    c = await call()
    p = await page()
    t("the second press calls wispr_forget with the draft's {id}, the key pending, the page locked", c.action === "wispr_forget" && same(c.args, { id: "d-7" }) && c.n === before + 1 && p.keys.Confirm?.busy && p.locked && p.toOff, { c, p })
    await answer({ deleted: false })
    p = await page()
    t("the draft changed meanwhile: 'Draft changed', Delete back", p.notice === "Draft changed" && p.keys.Delete?.off === false && !p.keys.Confirm, p)
    await press("Delete")
    await Bun.sleep(3300)
    p = await page()
    t("an armed Delete waits for its second press (no time limit)", p.notice === "Delete saved draft?" && !!p.keys.Confirm, p)
    await keyPress("Escape")
    p = await page()
    t("Escape disarms it: Delete back, the question gone, nothing called", p.notice === "" && p.keys.Delete?.off === false && !p.keys.Confirm && (await call()).n === before + 1, p)
    await press("Delete")
    await press("Confirm")
    await fail("Timed out")
    p = await page()
    t("deleting fails: 'Deletion unconfirmed', Delete back", p.notice === "Deletion unconfirmed" && p.keys.Delete?.off === false && !p.keys.Confirm, p)
    await press("Delete")
    await d.click(".jot-root textarea")
    await d.type(" today")
    await settle()
    p = await page()
    t("typing disarms it and clears the notice", p.text === "Call the bank today" && p.notice === "" && !!p.keys.Delete && !p.keys.Confirm, p)
    await press("Delete")
    await press("Confirm")
    await answer({ deleted: true })
    p = await page()
    t("deleted: 'Draft deleted', and Delete goes", p.notice === "Draft deleted" && !p.keys.Delete && !p.keys.Confirm, p)

    // Preview (local), Edit, the keys
    await pick(0, "Wispr Flow")
    p = await page()
    t("Preview stays off until a destination is picked", p.keys.Preview?.off === true, p)
    await pick(1, "Notes")
    const sent = (await call()).n
    await press("Preview")
    p = await page()
    t("Preview is local: the line 'Wispr Flow → Notes', source and text locked, Edit on, the key now 'New note', nothing sent", p.notice === "Wispr Flow → Notes" && p.locked && p.sourceOff && p.keys.Edit?.off === false && p.keys["New note"]?.off === false && (await call()).n === sent, p)
    const focusOn = () => ev<string>(`(() => { const a = document.activeElement; return a?.tagName === "TEXTAREA" ? "text" : (a?.innerText ?? "").split("\\n")[0].trim() })()`)
    t("after Preview, focus moves to Edit (as the page does)", (await focusOn()) === "Edit", await focusOn())
    await press("Edit")
    p = await page()
    t("Edit goes back: the text open, 'Preview' again, the review line gone", !p.locked && p.keys.Preview?.off === false && p.notice === "", p)
    t("after Edit, focus goes back to the text", (await focusOn()) === "text", await focusOn())
    await d.click(".jot-root textarea")
    await keyPress("Enter", true)
    p = await page()
    t("⌘↵ in the text previews", p.notice === "Wispr Flow → Notes" && !!p.keys["New note"] && (await call()).n === sent, p)
    await keyPress("Escape")
    p = await page()
    t("Escape goes back to editing", !p.locked && !!p.keys.Preview && !(await d.state()).request, p)

    // the submit key: wispr_route with the request; ⌘↵ from outside the text previews too (the hidden submit key
    // sharing the shortcut steps aside for the shown Preview)
    await ev(`document.activeElement?.blur()`)
    await keyPress("Enter", true)
    t("⌘↵ from outside the text previews", !!(await page()).keys["New note"], await page())
    await press("New note")
    c = await call()
    const request = (await d.state()).request
    p = await page()
    t("the submit key calls wispr_route with the request {id (a v4 uuid), source, text, destination, previous}", c.action === "wispr_route" && same(c.args, { id: request?.id, source: "Flow", text: "Call the bank today", destination: "Notes", previous: null }) && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(c.args?.id), c)
    t("while it runs: 'Submitting', the key pending and '…', Edit and both selects off", p.notice === "Submitting" && p.keys["…"]?.busy && p.keys.Edit?.off && p.sourceOff && p.toOff, p)
    await fail("Network down")
    p = await page()
    t("it fails: 'Unconfirmed. Retry unchanged.', the key marked failed and on again, still in review", p.notice === "Unconfirmed. Retry unchanged." && p.keys["New note"]?.failed && !p.keys["New note"].off && p.locked, p)
    await keyPress("Enter", true)
    const retry = await call()
    t("a retry (⌘↵) sends the same request, the same id", retry.action === "wispr_route" && same(retry.args, c.args) && retry.n === c.n + 1, retry)
    await answer({ status: "done" })
    p = await page()
    t("done: 'Note created', the key 'Done' and off", p.notice === "Note created" && p.keys.Done?.off === true, p)
    const ends: unknown[] = []
    for (const [status, reply] of [["conflict"], ["incomplete"], ["done", "Added to Errands"], ["queued"]]) {
      await press("Edit")
      await press("Preview")
      await press("New note")
      await answer({ status, ...(reply ? { reply } : {}) })
      p = await page()
      ends.push([status, p.notice, Object.keys(p.keys).at(-1)])
    }
    t(
      "the other answers: a conflict or a stop says so and finishes, a reply shows as given, anything else is unconfirmed and stays open to retry",
      same(ends, [["conflict", "Draft exists. Clear, then open draft.", "Done"], ["incomplete", "Switch stopped. Check before resubmitting.", "Done"], ["done", "Added to Errands", "Done"], ["queued", "Unconfirmed. Retry unchanged.", "New note"]]),
      ends,
    )

    // to Draft: Save, then Replace naming the saved one
    await press("Edit")
    await pick(1, "Draft")
    await press("Preview")
    p = await page()
    t("to Draft with none saved: 'Save draft'", p.keys["Save draft"]?.off === false, p)
    await press("Save draft")
    const saved = await call()
    await answer({ status: "done" })
    p = await page()
    t("saved: 'Draft saved'", p.notice === "Draft saved" && saved.args?.destination === "Draft" && p.keys.Done?.off === true, p)
    await press("Edit")
    p = await page()
    t("back in editing, Delete shows for the draft just saved", !!p.keys.Delete, p)
    await press("Preview")
    p = await page()
    t("with a draft saved: 'Replace draft', and the request names it as previous", !!p.keys["Replace draft"] && (await d.state()).request?.previous === saved.args?.id, { p, request: (await d.state()).request })
    await press("Edit")

    // Clear and Undo
    await press("Clear")
    p = await page()
    t("Clear empties the text and both selects, hides Delete, and offers Undo", p.text === "" && same(p.faces, ["Source", "To"]) && !p.keys.Delete && p.keys.Undo?.off === false, p)
    await press("Undo")
    p = await page()
    t("Undo brings them all back, Delete too", p.text === "Call the bank today" && same(p.faces, ["Wispr Flow", "Draft"]) && !!p.keys.Delete && !!p.keys.Clear, p)

    // the limit: a paste over the text (typed input; a script's value write isn't a user's change)
    await d.click(".jot-root textarea")
    await ev(`(document.querySelector(".jot-root textarea").select(), 1)`)
    await d.cdp.send("Input.insertText", { text: "a".repeat(32001) })
    await settle()
    p = await page()
    t("over 32,000 characters: says so, Preview off", p.notice === "Over 32,000 characters" && p.keys.Preview?.off === true, { notice: p.notice, preview: p.keys.Preview })
    t("no errors", (await d.errors()).length === 0, await d.errors())
  } finally {
    await ev(`(jot.setTool(null), 1)`)
  }
}
