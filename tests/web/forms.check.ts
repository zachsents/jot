// The forms family, operated for real in headless Chrome: field (validation, error:, the ?submit guard)
// fieldset label textarea password number otp tokens file color cropper radio checks toggles date
// dateinput time calendar. Real keys and real pointer events; asserts state, !action events, ?approval,
// roles and focus. Then the vocab entries, and every line (and half-line) prefix of each gallery block.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

/** Other families are being edited beside this one: keep Vite's HMR from reloading the page mid-check. */
async function noReloads(d: Driver) {
  const source = `(() => { const W = window.WebSocket; window.WebSocket = function (url, proto) { if (String(proto).includes("vite-hmr")) return { readyState: 0, addEventListener() {}, removeEventListener() {}, send() {}, close() {} }; return new W(url, proto) }; window.WebSocket.prototype = W.prototype; Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }) })()`
  await d.cdp.send("Page.addScriptToEvaluateOnNewDocument", { source })
  await d.eval("window.__stale = 1")
  await d.cdp.send("Page.reload")
  await d.cdp.waitFor("!window.__stale && !!window.jot", 30000)
}

const d = await Driver.open()
await noReloads(d)
const q = (s: string) => JSON.stringify(s)
const ev = <T = any>(js: string) => d.eval<T>(js)
const attr = (sel: string, a: string) => ev<string | null>(`document.querySelector(${q(sel)})?.getAttribute(${q(a)}) ?? null`)
const has = (sel: string) => ev<boolean>(`!!document.querySelector(${q(sel)})`)
const text = (sel: string) => ev<string>(`(document.querySelector(${q(sel)})?.textContent ?? "").trim()`)
const shown = (sel: string) => ev<boolean>(`(() => { const e = document.querySelector(${q(sel)}); return !!e && !e.hidden && !e.closest("[hidden]") && e.getClientRects().length > 0 })()`)
const lastEvent = async (action: string) => (await d.events()).filter((e) => e.action === action).at(-1)
const fired = async (action: string) => (await d.events()).filter((e) => e.action === action).length
const render = async (src: string, data?: Record<string, unknown[]>) => {
  await d.render(src.endsWith("\n") ? src : src + "\n", data ? { data } : {})
  await d.frames(3)
}
const st = () => d.state()
/** type text in one go (the driver's per-key path reads "." as Delete) */
const insert = async (t: string) => {
  await d.cdp.send("Input.insertText", { text: t })
  await d.frames(2)
}
const roles = async (r: string) => (await d.roles()).filter((x) => x.role === r)
/** the accessible name of an element: aria-label, else the text of its aria-labelledby */
const nameOf = (sel: string) =>
  ev<string>(`(() => { const e = document.querySelector(${q(sel)}); if (!e) return ""; const l = e.getAttribute("aria-label"); if (l) return l; const ids = (e.getAttribute("aria-labelledby") || "").split(/\\s+/).filter(Boolean); return ids.map(i => document.getElementById(i)?.textContent.trim() ?? "").join(" ") })()`)
const scratch = join(process.env.HOME!, "scratch", "task-e9ade727d3a3", "forms", "files")

try {
  // ------------------------------------------------------------------ field: validation and the submit guard
  await render(`card "Join"
  field "Email" "We send a link"
    input #email kind:email required
  field "Password"
    password #pw new required min:8
  button "Sign up" ?submit
`)
  let s = await st()
  check("field: a flag word is not the input's value", s.email === "" && s.pw === "", JSON.stringify(s))
  check("field: the label names the input", (await nameOf('ui-field input[type="email"]')) === "Email", await nameOf('ui-field input[type="email"]'))
  check("field: the description describes it", !!(await attr('input[type="email"]', "aria-describedby")))
  check("field: required reaches the input and marks the label", (await ev<boolean>(`document.querySelector('input[type="email"]').required`)) && (await has(".jot-flabel[data-required]")))
  check("field: no error before a submit", !(await shown("ui-field .jot-ferror")))
  await d.click(".jot-btn[data-approval]")
  check("submit guard: an invalid form doesn't submit", (await fired("submit")) === 0)
  check("submit guard: the errors show", await shown('ui-field[data-invalid] .jot-ferror'))
  check("submit guard: the input is aria-invalid", (await attr('input[type="email"]', "aria-invalid")) === "true")
  check("submit guard: the empty required password shows its error too", (await attr("input.jot-password-input", "aria-invalid")) === "true")
  check("submit guard: focus goes to the first invalid control", (await d.active())?.tag === "input" && (await ev<string>(`document.activeElement.type`)) === "email")
  await d.type("ada")
  check("field: the error updates as you type", (await text("ui-field[data-invalid] .jot-ferror")).length > 0)
  await insert("@example.com")
  check("field: a valid value clears it", (await attr('input[type="email"]', "aria-invalid")) !== "true")
  await d.focus("input.jot-password-input")
  await d.type("hunter22")
  await d.key("Enter")
  await d.focus(".jot-btn[data-approval]")
  await d.key("Enter")
  await d.frames(3)
  const sub = await lastEvent("submit")
  check("submit guard: a valid form submits (?submit, with the state)", sub?.kind === "before" && sub.state.email === "ada@example.com" && sub.state.pw === "hunter22", JSON.stringify(sub?.state))

  // leaving a filled field shows its problem; error: from the agent, static and live
  await render(`field "Email"
  input #e kind:email
field "Handle" error:"That handle is taken"
  input #h =ada
field "Name" error:#nameErr
  input #name
`)
  await d.focus('input[type="email"]')
  await d.type("nope")
  await d.key("Tab")
  check("field: blur on a filled invalid field reveals the error", await shown('[data-key="n1"] .jot-ferror'))
  check("field error: a static error shows at once", (await text('[data-key="n3"] .jot-ferror:not(:empty)')) === "That handle is taken")
  check("field error: the control is aria-invalid", (await attr('[data-key="n3"] input', "aria-invalid")) === "true")
  check("field error: #id empty shows nothing", !(await shown('[data-key="n5"] .jot-ferror:not(:empty)')))
  await ev(`jot.renderer.setState("nameErr", "Too short")`)
  await d.frames(2)
  check("field error: #id sets the message live", (await text('[data-key="n5"] .jot-ferror:not(:empty)')) === "Too short")
  await ev(`jot.renderer.setState("nameErr", "")`)
  await d.frames(2)
  check("field error: clearing #id clears it", !(await shown('[data-key="n5"] .jot-ferror:not(:empty)')) && (await attr('[data-key="n5"] input', "aria-invalid")) !== "true")

  // ------------------------------------------------------------------ fieldset
  await render(`fieldset "Shipping" "Where we send it" disabled:#off
  field "Street"
    input #street
switch #off "Off"
`)
  const groups = await roles("group")
  check("fieldset: a native fieldset named by its legend", (await has("fieldset.jot-fieldset legend")) && (await text("legend")) === "Shipping")
  check("fieldset: its description describes the group", !!(await attr("fieldset", "aria-describedby")) || (await has("fieldset > ui-field-description")), groups.length)
  await d.click("ui-switch")
  await d.frames(2)
  check("fieldset: disabled:#id disables every control in it", await ev<boolean>(`document.querySelector("fieldset").disabled && document.querySelector("fieldset input").matches(":disabled")`))

  // ------------------------------------------------------------------ label
  await render(`label "Notify me" for:#notify\nswitch #notify\n`)
  await d.frames(4)
  check("label: names its control", (await nameOf("ui-switch")) === "Notify me", await nameOf("ui-switch"))
  await d.click("ui-label")
  check("label: a press reaches the control", (await st()).notify === true)

  // ------------------------------------------------------------------ textarea
  await render(`textarea #note "Note" placeholder:"Say it" max:40 !send`)
  check("textarea: named by its label", (await nameOf("textarea")) === "Note")
  await d.click(".jot-flabel")
  check("textarea: a press on the label focuses it", (await d.active())?.tag === "textarea")
  const h0 = await ev<number>(`document.querySelector("textarea").offsetHeight`)
  await d.type("one")
  await d.key("Enter")
  await d.type("two")
  await d.key("Enter")
  await d.type("three")
  await d.key("Enter")
  await d.type("four")
  s = await st()
  check("textarea: typing writes #id (Enter is a new line)", s.note === "one\ntwo\nthree\nfour", JSON.stringify(s.note))
  check("textarea: it grows with its text", (await ev<number>(`document.querySelector("textarea").offsetHeight`)) > h0)
  check("textarea: the count follows", (await text(".jot-count")) === "18 / 40")
  check("textarea: Enter alone sends nothing", (await fired("send")) === 0)
  await d.key("Enter", { meta: true })
  await d.key("Enter", { ctrl: true })
  check("textarea: Cmd/Ctrl+Enter fires !send with the text", (await lastEvent("send"))?.value === "one\ntwo\nthree\nfour")

  // ------------------------------------------------------------------ password
  await render(`password #pw "Password" !login`)
  check("password: a password field named by its label", (await attr("input.jot-password-input", "type")) === "password" && (await nameOf("input.jot-password-input")) === "Password")
  await d.focus("input.jot-password-input")
  await d.type("s3cret")
  check("password: typing writes #id", (await st()).pw === "s3cret")
  await d.click(".jot-password-btn")
  check("password: the toggle shows it (pointer)", (await attr("input.jot-password-input", "type")) === "text" && (await attr(".jot-password-btn", "aria-pressed")) === "true")
  check("password: the toggle is a named button with a tooltip", (await nameOf(".jot-password-btn")) === "Show password" && (await has("ui-tooltip .jot-password-toggle")))
  await d.focus(".jot-password-btn")
  await d.key(" ")
  check("password: Space on the toggle hides it again, focus stays", (await attr("input.jot-password-input", "type")) === "password" && (await d.active())?.label === "Show password")
  await d.focus("input.jot-password-input")
  await d.key("Enter")
  check("password: Enter fires !login", (await lastEvent("login"))?.value === "s3cret")

  // ------------------------------------------------------------------ number
  await render(`number #qty "Qty" 0..10 =1 step:1 !qty`)
  check("number: the input is named by its label", (await nameOf("input.jot-number-input")) === "Qty")
  check("number: step buttons are named, out of the Tab order", (await nameOf("ui-number-input-increment button")) === "Increase" && (await attr("ui-number-input-increment button", "tabindex")) === "-1")
  await d.focus("input.jot-number-input")
  await d.key("ArrowUp")
  check("number: ArrowUp steps", (await st()).qty === 2)
  await d.key("End")
  check("number: End goes to max", (await st()).qty === 10)
  await d.key("ArrowUp")
  check("number: clamps at max", (await st()).qty === 10)
  await d.key("Home")
  check("number: Home goes to min", (await st()).qty === 0)
  await d.click("ui-number-input-increment button")
  await d.click("ui-number-input-increment button")
  check("number: + steps (pointer)", (await st()).qty === 2)
  await d.click("ui-number-input-decrement button")
  check("number: − steps (pointer)", (await st()).qty === 1)
  check("number: !qty fired with the number", (await lastEvent("qty"))?.value === 1)
  await d.drag(".jot-scrub", { dx: 24, dy: 0 }, 12)
  const scrubbed = (await st()).qty
  check("number: dragging the label scrubs the value", scrubbed > 1, scrubbed)
  await d.focus("input.jot-number-input")
  await ev(`document.activeElement.select()`)
  await d.type("7")
  await d.key("Enter")
  check("number: typing + Enter commits", (await st()).qty === 7)
  await render(`number #n 0..9 =3`)
  check("number: unlabelled, a scrub handle and its own name", (await has(".jot-scrub-handle")) && (await nameOf("input.jot-number-input")) === "n")

  // ------------------------------------------------------------------ otp
  await render(`otp #code length:4 !verify`)
  check("otp: one native input with one-time-code autofill", (await attr("ui-otp-input input", "autocomplete")) === "one-time-code")
  check("otp: four slots", (await ev<number>(`document.querySelectorAll("ui-otp-input-slot").length`)) === 4)
  await d.click("ui-otp-input-slot")
  check("otp: a press on a slot focuses the input", (await d.active())?.tag === "input")
  await d.type("12a3")
  check("otp: digits only", (await st()).code === "123")
  check("otp: not complete, no !verify", (await fired("verify")) === 0)
  await d.type("4")
  check("otp: the full code writes #id", (await st()).code === "1234")
  check("otp: a full code fires !verify", (await lastEvent("verify"))?.value === "1234")
  check("otp: shows complete", (await attr("ui-otp-input", "data-complete")) !== null)
  await d.key("Backspace")
  check("otp: Backspace edits", (await st()).code === "123")

  // ------------------------------------------------------------------ tokens
  await render(`tokens #tags "Tags" design | eng !tags`)
  s = await st()
  check("tokens: options are the starting tags", JSON.stringify(s.tags) === '["design","eng"]', JSON.stringify(s.tags))
  check("tokens: a textbox named by its label", (await attr(".jot-tokens-editor", "role")) === "textbox" && (await nameOf(".jot-tokens-editor")) === "Tags")
  await d.click(".jot-tokens-editor")
  await ev(`(() => { const e = document.querySelector(".jot-tokens-editor"); const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r) })()`)
  await d.type("research")
  await d.key("Enter")
  s = await st()
  check("tokens: Enter commits a tag", JSON.stringify(s.tags) === '["design","eng","research"]', JSON.stringify(s.tags))
  check("tokens: !tags fired with the list", JSON.stringify((await lastEvent("tags"))?.value) === '["design","eng","research"]')
  await d.type("q3,")
  s = await st()
  check("tokens: a comma commits a tag", JSON.stringify(s.tags) === '["design","eng","research","q3"]', JSON.stringify(s.tags))
  await d.key("Backspace")
  s = await st()
  check("tokens: Backspace removes the last tag", JSON.stringify(s.tags) === '["design","eng","research"]', JSON.stringify(s.tags))
  await d.click(".jot-token-remove")
  s = await st()
  check("tokens: × removes its tag (pointer)", JSON.stringify(s.tags) === '["eng","research"]', JSON.stringify(s.tags))
  check("tokens: chips show as tokens", (await ev<string>(`[...document.querySelectorAll(".jot-token-label")].map(e => e.textContent).join()`)) === "eng,research")
  // ?before holds a new tag until the agent approves
  await render(`tokens #t2 a ?add`)
  await ev(`jot.setApprove(false)`)
  await d.click(".jot-tokens-editor")
  await ev(`(() => { const e = document.querySelector(".jot-tokens-editor"); const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r) })()`)
  await d.type("b")
  await d.key("Enter")
  await d.frames(2)
  check("tokens ?add: a vetoed tag isn't added (its text stays to edit)", JSON.stringify((await st()).t2) === '["a"]' && (await fired("add")) === 1, JSON.stringify((await st()).t2))
  await ev(`jot.setApprove(true)`)
  await d.key("Backspace")
  await d.type("c")
  await d.key("Enter")
  await d.frames(2)
  check("tokens ?add: an approved tag is added", JSON.stringify((await st()).t2) === '["a","c"]', JSON.stringify((await st()).t2))

  // ------------------------------------------------------------------ file
  mkdirSync(scratch, { recursive: true })
  writeFileSync(join(scratch, "brief.pdf"), "%PDF-1.4\n% test\n")
  writeFileSync(join(scratch, "notes.txt"), "hello")
  await render(`file #docs "Docs" multiple !files`)
  check("file: #id starts as an empty list", JSON.stringify((await st()).docs) === "[]")
  check("file: the trigger is a named button", (await nameOf("ui-file-input-trigger button")).includes("Docs"))
  // pointer: the Browse button opens the system picker (intercepted), and files come back through it
  await d.cdp.send("Page.setInterceptFileChooserDialog", { enabled: true })
  const opened = new Promise<any>((res) => d.cdp.on("Page.fileChooserOpened", res))
  await d.click("ui-file-input-trigger button")
  const chooser = await Promise.race([opened, Bun.sleep(3000).then(() => null)])
  check("file: Browse opens the file picker", !!chooser)
  if (chooser?.backendNodeId) await d.cdp.send("DOM.setFileInputFiles", { backendNodeId: chooser.backendNodeId, files: [join(scratch, "brief.pdf"), join(scratch, "notes.txt")] })
  await d.cdp.send("Page.setInterceptFileChooserDialog", { enabled: false })
  await d.frames(4)
  s = await st()
  check("file: chosen files land in #id as { name size type }", s.docs?.length === 2 && s.docs[0].name === "brief.pdf" && typeof s.docs[0].size === "number", JSON.stringify(s.docs))
  check("file: !files fired", (await lastEvent("files"))?.value?.length === 2)
  check("file: the list shows them", (await ev<string>(`[...document.querySelectorAll(".jot-file-name")].map(e => e.textContent).join()`)) === "brief.pdf,notes.txt")
  await d.focus("ui-file-input-item")
  await d.key("Delete")
  s = await st()
  check("file: Delete on a focused file removes it (keyboard)", s.docs?.length === 1 && s.docs[0].name === "notes.txt", JSON.stringify(s.docs))
  await d.click(".jot-file-remove button")
  check("file: the remove button removes it (pointer)", (await st()).docs?.length === 0)

  // ------------------------------------------------------------------ color
  await render(`color #c "Accent" =#ff0000 !color`)
  check("color: a group named by its label", (await attr("ui-color-picker", "role")) === "group" || !!(await attr("ui-color-picker", "aria-labelledby")))
  check("color: the area thumb and hue thumb are sliders", (await ev<number>(`document.querySelectorAll('ui-color-picker [role="slider"]').length`)) >= 2)
  await d.focus('ui-color-picker-slider [role="slider"]')
  await d.key("ArrowRight", { shift: true })
  let c1 = (await st()).c
  check("color: arrows on the hue slider change it (keyboard)", c1 !== "#ff0000" && /^#[0-9a-f]{6}$/.test(c1), c1)
  check("color: a key commits: !color fired", (await lastEvent("color"))?.value === c1)
  const area = await d.center(".jot-color-area")
  await d.mouse("mouseMoved", area.x - area.w / 2 + 6, area.y + area.h / 2 - 6)
  await d.mouse("mousePressed", area.x - area.w / 2 + 6, area.y + area.h / 2 - 6, 1)
  await d.mouse("mouseMoved", area.x - area.w / 2 + 4, area.y + area.h / 2 - 3, 1)
  await d.mouse("mouseReleased", area.x - area.w / 2 + 4, area.y + area.h / 2 - 3)
  await d.frames(2)
  c1 = (await st()).c
  check("color: a press in the area's dark corner picks near black (pointer)", /^#[0-2][0-9a-f][0-2][0-9a-f][0-2][0-9a-f]$/.test(c1), c1)
  await d.click('.jot-color-preset button[aria-label]')
  check("color: a preset sets it", (await st()).c === "#e5484d", (await st()).c)
  await d.focus(".jot-color-hex")
  await ev(`document.activeElement.select()`)
  await insert("#00aa55")
  await d.key("Enter")
  check("color: typing a hex + Enter sets it", (await st()).c === "#00aa55", (await st()).c)

  // ------------------------------------------------------------------ cropper
  await render(`cropper #crop "Photo" aspect:16/9 !crop`)
  await ev(`new Promise(r => { const t = Date.now(); const w = () => (!document.querySelector("ui-image-cropper[data-loading]") || Date.now() - t > 4000) ? r(1) : setTimeout(w, 50); w() })`)
  await d.frames(3)
  s = await st()
  check("cropper: #id holds the starting crop once the image loads, at aspect:", s.crop && s.crop.width > 0 && Math.abs(s.crop.width / s.crop.height - 16 / 9) < 0.02, JSON.stringify(s.crop))
  check("cropper: the selection is a named slider", (await attr(".jot-crop-selection", "role")) === "slider")
  const x0 = s.crop.x
  await d.focus(".jot-crop-selection")
  await d.key("ArrowRight", { shift: true })
  s = await st()
  check("cropper: arrows move the selection (keyboard) and commit", s.crop.x > x0 && (await fired("crop")) >= 1, `${x0} -> ${s.crop.x}`)
  const x1 = s.crop.x
  await d.drag(".jot-crop-selection", { dx: -30, dy: 0 }, 10)
  s = await st()
  check("cropper: dragging the selection moves it (pointer)", s.crop.x < x1, `${x1} -> ${s.crop.x}`)
  await d.click("ui-image-cropper-rotate button")
  check("cropper: Rotate turns the image", (await st()).crop.rotation === 90, JSON.stringify((await st()).crop))
  const w0 = (await st()).crop.width
  await d.drag('.jot-crop-handle[position="se"]', { dx: -20, dy: -20 }, 8)
  check("cropper: a corner handle resizes it", (await st()).crop.width < w0, `${w0} -> ${(await st()).crop.width}`)

  // ------------------------------------------------------------------ radio
  await render(`radio #size "Size" s | m | l !size`)
  check("radio: a radiogroup named by its label", (await attr("ui-radio-group", "role")) === "radiogroup" && (await nameOf("ui-radio-group")) === "Size")
  check("radio: three radios, the first checked", (await roles("radio")).length === 3 && (await st()).size === "s")
  await d.focus('ui-radio[value="s"]')
  await d.key("ArrowDown")
  check("radio: arrows move and check", (await st()).size === "m" && (await d.active())?.value === "m")
  await d.click('ui-radio[value="l"]')
  check("radio: a press checks (pointer)", (await st()).size === "l")
  await d.click(".jot-choice:nth-child(1) .jot-choice-label")
  check("radio: a press on its label checks", (await st()).size === "s")
  check("radio: !size fired", (await lastEvent("size"))?.value === "s")
  await render(`radio #ship "Shipping"\n  item "Standard" "3–5 days" value:std\n  item "Express" "Tomorrow" value:exp\n`)
  check("radio: item children with descriptions", (await ev<string>(`[...document.querySelectorAll(".jot-choice-sub")].map(e => e.textContent).join()`)) === "3–5 days,Tomorrow" && (await st()).ship === "")
  await d.click('ui-radio[value="exp"]')
  check("radio: item value:", (await st()).ship === "exp")

  // ------------------------------------------------------------------ checks
  await render(`checks #days "Days" mon | tue | wed row !days`)
  check("checks: a named group of checkboxes", (await attr("ui-checkbox-group", "role")) === "group" && (await nameOf("ui-checkbox-group")) === "Days" && (await roles("checkbox")).length === 3)
  check("checks: starts as an empty list", JSON.stringify((await st()).days) === "[]")
  await d.focus('ui-checkbox[value="tue"]')
  await d.key(" ")
  await d.click('.jot-choice:nth-child(1) .jot-choice-label')
  s = await st()
  check("checks: Space and a press check; the list is in option order", JSON.stringify(s.days) === '["mon","tue"]', JSON.stringify(s.days))
  check("checks: !days fired with the list", JSON.stringify((await lastEvent("days"))?.value) === '["mon","tue"]')
  await d.click('ui-checkbox[value="mon"]')
  check("checks: a press unchecks", JSON.stringify((await st()).days) === '["tue"]')

  // ------------------------------------------------------------------ toggles
  await render(`toggles #fmt bold | italic | underline multiple !fmt\ntoggles #align left | center | right =left\n`)
  check("toggles: a group of pressed-state buttons", (await ev<number>(`document.querySelectorAll('[data-key="n1"] button[aria-pressed]').length`)) === 3)
  check("toggles: icon options draw icons, named and with tooltips", (await nameOf('[data-key="n1"] ui-toggle[value="bold"] button')) === "Bold" && (await has('[data-key="n1"] ui-tooltip-content')))
  check("toggles: one Tab stop", (await ev<number>(`[...document.querySelectorAll('[data-key="n1"] button')].filter(b => b.tabIndex === 0).length`)) === 1)
  await d.focus('[data-key="n1"] ui-toggle[value="bold"] button')
  await d.key("ArrowRight")
  check("toggles: arrows move focus", (await d.active())?.label === "Italic")
  await d.key(" ")
  await d.click('[data-key="n1"] ui-toggle[value="bold"] button')
  s = await st()
  check("toggles multiple: Space and a press keep both pressed (a list)", JSON.stringify(s.fmt) === '["bold","italic"]', JSON.stringify(s.fmt))
  check("toggles: !fmt fired", JSON.stringify((await lastEvent("fmt"))?.value) === '["bold","italic"]')
  check("toggles single: =left is pressed", (await st()).align === "left" && (await attr('[data-key="n2"] ui-toggle[value="left"] button', "aria-pressed")) === "true")
  await d.click('[data-key="n2"] ui-toggle[value="center"] button')
  check("toggles single: one pressed at a time (a string)", (await st()).align === "center" && (await attr('[data-key="n2"] ui-toggle[value="left"] button', "aria-pressed")) === "false")

  // ------------------------------------------------------------------ date
  await render(`date #due "Due" =2026-12-24 !due`)
  check("date: the input shows the default and is named by its label", (await ev<string>(`document.querySelector(".jot-date-native").value`)) === "12/24/2026" && (await nameOf(".jot-date-native")) === "Due")
  await d.click(".jot-date-trigger")
  await d.frames(3)
  check("date: the trigger opens the calendar (pointer)", (await attr("ui-date-picker-content", "hidden")) === null && (await shown(".jot-date-popup .jot-cal-day")))
  check("date: focus moves to the selected day", (await ev<string>(`document.activeElement.getAttribute("data-value")`)) === "2026-12-24")
  await d.key("ArrowRight")
  await d.key("Enter")
  await d.frames(3)
  s = await st()
  check("date: arrows + Enter pick a day (keyboard)", s.due === "2026-12-25", s.due)
  check("date: picking closes it and returns focus to the trigger", (await attr("ui-date-picker-content", "hidden")) !== null && (await d.active())?.label === (await attr(".jot-date-trigger", "aria-label")))
  check("date: !due fired", (await lastEvent("due"))?.value === "2026-12-25")
  await d.focus(".jot-date-native")
  await ev(`document.activeElement.select()`)
  await insert("1/2/2027")
  await d.key("Enter")
  check("date: typing a date + Enter sets it", (await st()).due === "2027-01-02", (await st()).due)
  await d.click(".jot-date-trigger")
  await d.frames(2)
  await d.click('.jot-date-popup .jot-cal-day[data-value="2027-01-15"]')
  check("date: a click on a day picks it", (await st()).due === "2027-01-15", (await st()).due)
  await d.click(".jot-date-trigger")
  await d.key("Escape")
  check("date: Escape closes the popup", (await attr("ui-date-picker-content", "hidden")) !== null)
  // range
  await render(`date #stay "Stay" range month:2027-03`)
  await d.click(".jot-date-trigger")
  await d.frames(2)
  check("date range: two months", (await ev<number>(`document.querySelectorAll(".jot-date-popup ui-calendar-grid").length`)) === 2)
  const firstDay = await ev<string>(`document.querySelector('.jot-date-popup .jot-cal-day:not([data-outside])').getAttribute("data-value")`)
  const [yy, mm] = firstDay.split("-")
  await d.click(`.jot-date-popup .jot-cal-day[data-value="${yy}-${mm}-10"]`)
  await d.click(`.jot-date-popup .jot-cal-day[data-value="${yy}-${mm}-14"]`)
  s = await st()
  check("date range: two presses pick [start, end]", JSON.stringify(s.stay) === JSON.stringify([`${yy}-${mm}-10`, `${yy}-${mm}-14`]), JSON.stringify(s.stay))

  // ------------------------------------------------------------------ dateinput, time
  await render(`dateinput #bday "Birthday" !bday`)
  check("dateinput: a group of spinbutton segments named by its label", (await attr("ui-date-input", "role")) === "group" && (await nameOf("ui-date-input")) === "Birthday" && (await ev<number>(`document.querySelectorAll('ui-date-input [role="spinbutton"]').length`)) === 3)
  await d.click(".jot-flabel")
  check("dateinput: a press on the label focuses the first segment", (await ev<string>(`document.activeElement.getAttribute("data-type")`)) === "month")
  await d.type("07041990")
  s = await st()
  check("dateinput: typing fills the segments and writes an ISO date", s.bday === "1990-07-04", s.bday)
  check("dateinput: !bday fired", (await lastEvent("bday"))?.value === "1990-07-04")
  await d.focus('ui-date-input input[data-type="day"]')
  await d.key("ArrowUp")
  check("dateinput: ArrowUp steps a segment", (await st()).bday === "1990-07-05", (await st()).bday)

  await render(`time #at "Starts" =09:30 cycle:24`)
  check("time: shows the default on a 24-hour clock", (await ev<string>(`[...document.querySelectorAll('ui-time-input input')].map(i => i.value).join(":")`)) === "09:30")
  await d.focus('ui-time-input input[data-type="hour"]')
  await d.key("ArrowUp")
  check("time: ArrowUp steps the hour", (await st()).at === "10:30", (await st()).at)
  await d.key("ArrowRight")
  await d.type("45")
  check("time: typing a segment", (await st()).at === "10:45", (await st()).at)

  // ------------------------------------------------------------------ calendar
  await render(`calendar #day "Day" =2026-12-10 !day`)
  check("calendar: a grid named by its month, days are gridcells", (await attr("ui-calendar-grid", "role")) === "grid" && (await roles("gridcell")).length >= 28)
  check("calendar: the default is selected", (await attr('.jot-cal-day[data-value="2026-12-10"]', "aria-selected")) === "true")
  await d.click('.jot-cal-day[data-value="2026-12-12"]')
  check("calendar: a press selects (pointer)", (await st()).day === "2026-12-12")
  await d.key("ArrowDown")
  await d.key("Enter")
  check("calendar: arrows + Enter select (keyboard)", (await st()).day === "2026-12-19", (await st()).day)
  check("calendar: !day fired", (await lastEvent("day"))?.value === "2026-12-19")
  await d.focus('.jot-cal-day[data-value="2026-12-19"]')
  await d.key("PageDown")
  check("calendar: PageDown shows the next month", (await text(".jot-cal-heading")).startsWith("January 2027"))
  await d.click(".jot-cal-nav[aria-label='Previous month']")
  check("calendar: Previous goes back (pointer)", (await text(".jot-cal-heading")).startsWith("December 2026"))
  await render(`calendar #nights mode:range months:2 month:2027-02`)
  check("calendar range: two month grids, multiselectable", (await ev<number>(`document.querySelectorAll("ui-calendar-grid").length`)) === 2 && (await attr("ui-calendar-grid", "aria-multiselectable")) === "true")
  await d.click('.jot-cal-day[data-value="2027-02-03"]:not([data-outside])')
  await d.click('.jot-cal-day[data-value="2027-02-07"]:not([data-outside])')
  check("calendar range: [start, end]", JSON.stringify((await st()).nights) === '["2027-02-03","2027-02-07"]', JSON.stringify((await st()).nights))
  check("calendar range: the days between are marked", (await ev<number>(`document.querySelectorAll(".jot-cal-day[data-range-middle]").length`)) === 3)
  await render(`calendar #off mode:multiple month:2027-02`)
  await d.click('.jot-cal-day[data-value="2027-02-09"]')
  await d.click('.jot-cal-day[data-value="2027-02-02"]')
  check("calendar multiple: a sorted list", JSON.stringify((await st()).off) === '["2027-02-02","2027-02-09"]', JSON.stringify((await st()).off))

  // ------------------------------------------------------------------ the vocabulary: sdk, state, platforms, usage
  const names = ["input", "checkbox", "switch", "slider", "select", "segmented", "rating", "toggle", "textarea", "password", "number", "otp", "tokens", "file", "color", "cropper", "field", "fieldset", "label", "radio", "checks", "toggles", "date", "dateinput", "time", "calendar"]
  const vocab = await ev<Record<string, any>>(`(async () => { const m = await import("/src/lang/vocab/index.ts"); const out = {}; for (const n of ${JSON.stringify(names)}) { const c = m.COMPONENTS[n]; out[n] = c && { sdk: c.sdk, family: c.family, swift: !!c.platforms?.swiftui, gpui: m.componentPlatforms(n).gpui?.[0], doc: c.doc } }; return out })()`)
  const bad = names.filter((n) => !vocab[n] || !vocab[n].sdk || vocab[n].family !== "forms" || !vocab[n].swift || vocab[n].gpui !== "native" || !/`[a-z]+ [^`]*`/.test(vocab[n].doc))
  check("vocab: every forms entry has an sdk element, platforms and a usage line", bad.length === 0, bad.join(","))
  const reg = await ev<string[]>(`import("/src/render/web/index.ts").then(m => m.registeredComponents())`)
  check("vocab: every new name has a web component", names.every((n) => reg.includes(n)), names.filter((n) => !reg.includes(n)).join(","))

  // ------------------------------------------------------------------ every prefix of every gallery block renders
  const gallery = readFileSync(new URL("../../src/gallery/forms.jot", import.meta.url), "utf8")
  const blocks = gallery.split(/^(?=\/\/ --- )/m).filter((b) => b.trim())
  const prefixes: string[] = []
  for (const b of blocks) {
    const lines = b.split("\n")
    for (let i = 1; i <= lines.length; i++) {
      const full = lines.slice(0, i).join("\n")
      prefixes.push(full)
      const last = lines[i - 1]
      if (last.length > 4) prefixes.push(lines.slice(0, i - 1).concat(last.slice(0, Math.ceil(last.length / 2))).join("\n"))
    }
  }
  const before = d.logs().length
  const broken = await ev<string[]>(`(async () => {
    const bad = []
    for (const p of ${JSON.stringify(prefixes)}) {
      try { jot.render(p, { final: false }) } catch (e) { bad.push(p.split("\\n").at(-1) + " :: " + e.message); continue }
      await new Promise(r => requestAnimationFrame(r))
      const b = document.querySelector(".jot-broken")
      if (b) bad.push(p.split("\\n").at(-1) + " :: " + b.textContent)
    }
    return bad
  })()`)
  check(`gallery: ${blocks.length} blocks, ${prefixes.length} prefixes render without throwing`, broken.length === 0, broken.slice(0, 3).join(" | "))
  const exceptions = d.logs().slice(before).filter((l) => l.startsWith("exception"))
  check("gallery: no uncaught exceptions while streaming", exceptions.length === 0, exceptions.slice(0, 2).join(" | "))
  check("no console errors or warnings from the forms", d.logs().filter((l) => /forms|ui-sdk/.test(l)).length === 0, d.logs().filter((l) => /forms|ui-sdk/.test(l)).slice(0, 3).join(" | "))
} finally {
  await d.close()
  rmSync(scratch, { recursive: true, force: true })
}
done()
