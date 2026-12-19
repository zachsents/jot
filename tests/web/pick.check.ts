// The live family's pickers: pick (Switch's house Pick) and swatch, and color's swatches-only form. The key cell
// (swatch, title, label, strong), opening and closing by pointer and keys, word and swatch groups by click and
// arrows, the custom hex field, Set (waits for every group, fires args + picks, spins in place, closes on success,
// shows the error and stays open on failure), picks that start from `current` and never reach the data model,
// groups and the action from data, a press key that calls at once, rows that don't share picks; swatch forms;
// color swatches/custom; axe on the open choices in light and dark; every gallery block and every prefix.
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

/** The harness, with Vite's HMR socket stubbed: other modules changing on disk must not reload the page mid-check. */
async function open(opts: { dark?: boolean; width?: number } = {}) {
  const d = await Driver.open(opts)
  await d.cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => { const W = window.WebSocket; const S = function (url, p) { if (p === "vite-hmr" || p === "vite-ping") { const t = new EventTarget(); t.readyState = 0; t.send = () => {}; t.close = () => {}; return t } return new W(url, p) }; S.prototype = W.prototype; Object.assign(S, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = S })()`,
  })
  await d.eval("window.__stale = 1")
  await d.cdp.send("Page.reload", {})
  if (!(await (d.cdp as any).waitFor("!window.__stale && !!window.jot", 30000))) throw new Error("the harness didn't reload")
  return d
}

const SHOTS = process.env.JOT_SHOTS // a directory: screenshots of each gallery block, light and dark, wide and narrow
const require = createRequire(import.meta.url)
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8")

const TYPES = "PLA | PETG | ASA | TPU | PVA | PA-CF | ABS | PA | PC | PLA-CF | PETG-CF"
const COLORS = "000000 | FFFFFF | 8E8E8E | 289646 | F0E6D2 | C0C0C0 | C81E23 | F0781E | F0D228 | 009696 | 1E5AC8 | 14235A | 783CAA | F08CB4 | 6E4628 | E1CDA5 | C8A03C"
const SLOT = (head: string) => `${head}
  segmented #type ${TYPES}
  color #color swatches custom ${COLORS}`
const CELLS = `row @cells gap:1
  pick ^label swatch:^swatch title:^title current:^current args:^args strong:^strong !set_filament
    segmented #type ${TYPES}
    color #color swatches custom ${COLORS}`
const cells = [
  { id: "A1", label: "PLA", swatch: "FFFFFF", title: "A1", strong: true, current: { type: "PLA", color: "FFFFFF" }, args: { printer: "p1s", slot: "A1" } },
  { id: "A2", label: "PETG", swatch: "000000", title: "A2", strong: false, current: { type: "PETG", color: "000000" }, args: { printer: "p1s", slot: "A2" } },
  { id: "B1", label: "PVA", swatch: "D3C5A3", title: "B1", strong: false, current: { type: "PVA", color: "D3C5A3" }, args: { printer: "p1s", slot: "B1" } },
]
const heat = [
  { id: "noz", title: "Nozzle", label: "24°C (75°F)", strong: false, current: { nozzle: "Off" }, args: { printer: "p1p" }, action: "heat", groups: [{ key: "nozzle", choices: ["Off", "190", "200", "210", "220", "230", "240", "250", "260", "270", "280", "300"] }] },
  { id: "cham", title: "Chamber", label: "25°C (77°F)", strong: false, current: { chamber: "Off" }, args: { printer: "p1p" }, action: "heat", groups: [] },
  { id: "fil", title: "", label: "Filament", strong: false, press: true, current: { slot: "A1" }, args: { printer: "p1p" }, action: "load", groups: [{ key: "slot", choices: ["A1", "B1", "B2", "B3"] }] },
]
const HEAT = `row @heat gap:1
  pick ^label title:^title current:^current args:^args groups:^groups action:^action press:^press strong:^strong`

const OPEN = "ui-popover-content.jot-pick-popup:popover-open"

const d = await open()
const ev = <T = any>(js: string) => d.eval<T>(js)
const q = (s: string) => JSON.stringify(s)
const isOpen = () => ev<boolean>(`!!document.querySelector(${q(OPEN)})`)
const checked = (group: string) => ev<string | null>(`document.querySelector(${q(`${OPEN} [data-group="${group}"] ui-radio[data-checked]`)})?.getAttribute("value") ?? null`)
const setBtn = `${OPEN} .jot-pick-set`
const lastEvent = async (action: string) => (await d.events()).filter((e) => e.action === action).at(-1)
const count = async (action: string) => (await d.events()).filter((e) => e.action === action && e.kind === "after").length
/** Tag the nth pick's key (0-based) so a selector reaches it. */
const nth = async (i: number) => {
  await ev(`(() => { document.querySelectorAll("[data-t=key]").forEach(e => e.removeAttribute("data-t")); const k = document.querySelectorAll(".jot-pick .jot-pick-key")[${i}]; k?.setAttribute("data-t", "key"); return !!k })()`)
  return "[data-t=key]"
}
const wait = (ms: number) => d.eval(`new Promise(r => setTimeout(r, ${ms}))`)
const until = (js: string, ms = 3000) => d.waitFor(js, ms)

try {
  // ------------------------------------------------------------------ the key cell
  await d.render(
    `row\n${SLOT(`  pick "PLA" swatch:"1E5AC8" title:"Ext" strong !set_filament`).replace(/\n {2}(segmented|color)/g, "\n    $1")}\n  pick "PETG" title:"A2" !set_filament\n    segmented #type PLA | PETG\n  pick "Chamber" title:"25°C"`,
  )
  const key0 = await ev<any>(`(() => { const p = document.querySelectorAll(".jot-pick")[0]; const k = p.querySelector(".jot-pick-key"); const c = p.querySelector(".jot-pick-chip"); return { tag: k.localName, haspopup: k.getAttribute("aria-haspopup"), expanded: k.getAttribute("aria-expanded"), name: k.getAttribute("aria-label"), chip: getComputedStyle(c).backgroundColor, chipHidden: c.hidden, title: p.querySelector(".jot-pick-title").textContent, label: p.querySelector(".jot-pick-label").textContent, strong: k.hasAttribute("data-strong"), weight: getComputedStyle(p.querySelector(".jot-pick-label")).fontWeight } })()`)
  check("key: a button that opens a dialog", key0.tag === "button" && key0.haspopup === "dialog" && key0.expanded === "false", JSON.stringify(key0))
  check("key: the swatch square shows swatch: (1E5AC8)", key0.chip === "rgb(30, 90, 200)" && !key0.chipHidden, key0.chip)
  check("key: the small title, then the label", key0.title === "Ext" && key0.label === "PLA", `${key0.title}|${key0.label}`)
  check("key: named title, label and color", key0.name === "Ext PLA, #1E5AC8", key0.name)
  const key1 = await ev<any>(`(() => { const p = document.querySelectorAll(".jot-pick")[1]; return { chip: p.querySelector(".jot-pick-chip").hidden, strong: p.querySelector(".jot-pick-key").hasAttribute("data-strong"), weight: getComputedStyle(p.querySelector(".jot-pick-label")).fontWeight, name: p.querySelector(".jot-pick-key").getAttribute("aria-label") } })()`)
  check("key: strong emphasizes the label (weight and ink)", key0.strong && !key1.strong && Number(key0.weight) > Number(key1.weight), `${key0.weight} vs ${key1.weight}`)
  check("key: no swatch: draws no square", key1.chip === true && key1.name === "A2 PETG")
  const stat = await ev<any>(`(() => { const p = document.querySelectorAll(".jot-pick")[2]; const k = p.querySelector(".jot-pick-key"); return { tag: k.localName, role: k.getAttribute("role"), tab: k.tabIndex, text: k.textContent } })()`)
  check("key: no groups and no press: a reading, not a button", stat.tag === "div" && stat.role === null && stat.tab < 0 && stat.text.includes("Chamber"), JSON.stringify(stat))

  // ------------------------------------------------------------------ opening and closing: pointer and keys
  await d.render(SLOT(`pick "PLA" swatch:"FFFFFF" title:"Ext" current:^current args:^args !set_filament`).replace("^current", `"type=PETG,color=1E5AC8"`).replace("args:^args", `args:"printer=p1p,slot=ext"`))
  check("closed at first", !(await isOpen()))
  await d.click(".jot-pick-key")
  check("a click on the key opens the choices", await isOpen())
  check("key: aria-expanded follows", (await ev(`document.querySelector(".jot-pick-key").getAttribute("aria-expanded")`)) === "true")
  const dialog = await ev<any>(`(() => { const c = document.querySelector(${q(OPEN)}); return { role: c.getAttribute("role"), name: c.getAttribute("aria-label") } })()`)
  check("the choices are a dialog named by the key", dialog.role === "dialog" && dialog.name === "Ext PLA", JSON.stringify(dialog))
  const a0 = await d.active()
  check("focus moves to the first group's pick", a0.role === "radio" && a0.value === "PETG", JSON.stringify(a0))
  check("picks start from current: (type)", (await checked("type")) === "PETG")
  check("picks start from current: (color, as the choices list it)", (await checked("color")) === "1E5AC8")
  const groups = await ev<any>(`[...document.querySelectorAll(${q(`${OPEN} ui-radio-group`)})].map(g => ({ role: g.getAttribute("role"), name: g.getAttribute("aria-label"), n: g.querySelectorAll("ui-radio").length }))`)
  check("two radio groups, named, with every choice", JSON.stringify(groups) === JSON.stringify([{ role: "radiogroup", name: "Type", n: 11 }, { role: "radiogroup", name: "Color", n: 17 }]), JSON.stringify(groups))
  const sw = await ev<any>(`(() => { const r = document.querySelector(${q(`${OPEN} ui-radio[value="1E5AC8"]`)}); const c = r.querySelector(".jot-pick-chip"); return { name: r.getAttribute("aria-label"), tip: r.closest("ui-tooltip")?.querySelector("ui-tooltip-content")?.textContent, bg: getComputedStyle(c).backgroundColor, ring: getComputedStyle(c).boxShadow } })()`)
  check("swatch: a radio named by its hex, with a tooltip", sw.name === "#1E5AC8" && sw.tip === "#1E5AC8", JSON.stringify(sw))
  const unpicked = await ev<string>(`getComputedStyle(document.querySelector(${q(`${OPEN} ui-radio[value="C81E23"] .jot-pick-chip`)})).boxShadow`)
  check("swatch: its color, and a ring when picked (none when not)", sw.bg === "rgb(30, 90, 200)" && /3\.5px/.test(sw.ring) && !/3\.5px/.test(unpicked), `${sw.ring} | ${unpicked}`)
  const cols = await ev<number>(`getComputedStyle(document.querySelector(${q(`${OPEN} [data-group="color"] ui-radio-group`)})).gridTemplateColumns.split(" ").length`)
  check("swatches: eight to a row", cols === 8, cols)
  await d.click(".jot-pick-key")
  check("a second click on the key closes them", !(await isOpen()))
  await d.focus(".jot-pick-key")
  await d.key("Enter")
  check("Enter on the key opens them", await isOpen())
  await d.key("Escape")
  check("Escape closes them", !(await isOpen()))
  check("focus returns to the key", (await ev(`document.activeElement === document.querySelector(".jot-pick-key")`)) === true)
  await d.key(" ")
  check("Space on the key opens them", await isOpen())
  await d.clickAt(5, 880)
  check("a press outside closes them", !(await isOpen()))

  // ------------------------------------------------------------------ word and swatch groups: click and arrows
  await d.click(".jot-pick-key")
  await d.click(`${OPEN} ui-radio[value="ASA"]`)
  check("words: a click picks", (await checked("type")) === "ASA")
  await d.key("ArrowRight")
  check("words: an arrow moves the pick", (await checked("type")) === "TPU" && (await d.active()).value === "TPU")
  await d.key("ArrowLeft")
  await d.key("ArrowLeft")
  check("words: arrows go back too", (await checked("type")) === "PETG")
  await d.click(`${OPEN} ui-radio[value="C81E23"]`)
  check("swatches: a click picks", (await checked("color")) === "C81E23")
  await d.key("ArrowRight")
  check("swatches: an arrow moves the pick", (await checked("color")) === "F0781E" && (await d.active()).value === "F0781E")
  check("one pick per group (the type stays)", (await checked("type")) === "PETG")
  // Tab moves from group to group, then the hex field, then Set
  await d.key("Tab")
  check("Tab reaches the hex field", (await ev(`document.activeElement?.classList.contains("jot-pick-hex-input")`)) === true)
  await d.key("Tab")
  check("then Set", (await ev(`document.activeElement?.classList.contains("jot-pick-set")`)) === true)

  // ------------------------------------------------------------------ the custom hex
  await d.focus(`${OPEN} .jot-pick-hex-input`)
  await d.type("#12ab3")
  check("hex: typed as upper-case digits", (await ev(`document.querySelector(${q(`${OPEN} .jot-pick-hex-input`)}).value`)) === "12AB3")
  check("hex: typing replaces the swatch pick", (await checked("color")) === null)
  check("hex: incomplete is invalid and Set waits", (await ev(`document.querySelector(${q(`${OPEN} .jot-pick-hex-input`)}).getAttribute("aria-invalid")`)) === "true" && (await ev(`document.querySelector(${q(setBtn)}).getAttribute("aria-disabled")`)) === "true")
  check("hex: Set's tooltip says why", (await ev(`document.querySelector(${q(setBtn)}).closest("ui-tooltip").querySelector("ui-tooltip-content").textContent`)) === "Type six hex digits")
  await d.type("4")
  check("hex: six digits are a pick; Set is ready", (await ev(`document.querySelector(${q(setBtn)}).hasAttribute("aria-disabled")`)) === false)
  check("hex: its square shows the color", (await ev(`getComputedStyle(document.querySelector(${q(`${OPEN} .jot-pick-hex .jot-pick-chip`)})).backgroundColor`)) === "rgb(18, 171, 52)")
  await d.key("Backspace")
  await d.key("Backspace")
  await d.type("1e5ac8".slice(4))
  await ev(`(() => { const i = document.querySelector(${q(`${OPEN} .jot-pick-hex-input`)}); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); return 1 })()`)
  await d.type("1e5ac8")
  check("hex: a listed color typed picks that swatch", (await checked("color")) === "1E5AC8")
  await d.click(`${OPEN} ui-radio[value="009696"]`)
  check("hex: a swatch click empties the field", (await ev(`document.querySelector(${q(`${OPEN} .jot-pick-hex-input`)}).value`)) === "" && (await checked("color")) === "009696")
  await d.focus(`${OPEN} .jot-pick-hex-input`)
  await d.type("12ab34")
  const before = await d.state()
  await d.key("Enter")
  const e1 = await lastEvent("set_filament")
  check("hex: Enter in the field is Set; the color goes as typed (RRGGBB)", JSON.stringify(e1?.args) === JSON.stringify({ printer: "p1p", slot: "ext", type: "PETG", color: "12AB34" }), JSON.stringify(e1?.args))
  check("no host promise: done at once, the choices close", !(await isOpen()))
  check("nothing written to state", JSON.stringify(await d.state()) === JSON.stringify(before), JSON.stringify(await d.state()))

  // ------------------------------------------------------------------ Set: waits for every group, fires args + picks
  await d.render(CELLS.replace(/current:\^current /, ""), { data: { cells } })
  await d.click(await nth(0))
  check("no current: nothing picked", (await checked("type")) === null && (await checked("color")) === null)
  check("Set waits until every group has a pick", (await ev(`document.querySelector(${q(setBtn)}).getAttribute("aria-disabled")`)) === "true")
  check("Set: a tooltip says what's missing", (await ev(`document.querySelector(${q(setBtn)}).closest("ui-tooltip").querySelector("ui-tooltip-content").textContent`)) === "Choose type and color")
  await d.click(setBtn)
  check("Set does nothing while it waits", (await count("set_filament")) === 0 && (await isOpen()))
  check("Set stays focusable while it waits (aria-disabled, not disabled)", (await ev(`document.activeElement === document.querySelector(${q(setBtn)})`)) === true)
  await d.click(`${OPEN} ui-radio[value="PETG"]`)
  check("one group picked: still waiting", (await ev(`document.querySelector(${q(setBtn)}).getAttribute("aria-disabled")`)) === "true" && (await ev(`document.querySelector(${q(setBtn)}).closest("ui-tooltip").querySelector("ui-tooltip-content").textContent`)) === "Choose color")
  await d.click(`${OPEN} ui-radio[value="1E5AC8"]`)
  check("every group picked: Set is ready", (await ev(`document.querySelector(${q(setBtn)}).hasAttribute("aria-disabled")`)) === false)
  const stateBefore = await d.state()
  // pending: the host's tool takes a while
  await ev(`jot.setTool(() => new Promise(r => setTimeout(() => r({ ok: true }), 700))), 1`)
  const w0 = await ev<number>(`document.querySelector(${q(setBtn)}).getBoundingClientRect().width`)
  await d.click(setBtn)
  const e2 = await lastEvent("set_filament")
  check("Set fires !set_filament with ev.args = args + picks", JSON.stringify(e2?.args) === JSON.stringify({ printer: "p1s", slot: "A1", type: "PETG", color: "1E5AC8" }), JSON.stringify(e2?.args))
  check("…and the picks as its value, the row as its item", JSON.stringify(e2?.value) === JSON.stringify({ type: "PETG", color: "1E5AC8" }) && e2?.item?.id === "A1", JSON.stringify([e2?.value, e2?.item?.id]))
  const pend = await ev<any>(`(() => { const b = document.querySelector(${q(setBtn)}); return { busy: b.hasAttribute("data-busy"), aria: b.getAttribute("aria-busy"), spin: getComputedStyle(b.querySelector(".jot-pick-spin")).opacity, w: b.getBoundingClientRect().width, pending: b.closest(".jot-pick").hasAttribute("data-pending"), label: b.textContent } })()`)
  check("pending: Set spins (aria-busy), the pick is :pending", pend.busy && pend.aria === "true" && pend.spin === "1" && pend.pending, JSON.stringify(pend))
  check("pending: Set keeps its width and its word", Math.abs(pend.w - w0) < 0.5 && pend.label === "Set", `${w0} → ${pend.w}`)
  await d.click(setBtn)
  check("pending: another press doesn't call again", (await count("set_filament")) === 1)
  check("pending: still open", await isOpen())
  await until(`!document.querySelector(${q(OPEN)})`, 3000)
  check("success: the choices close", !(await isOpen()))
  check("success: focus back on the key", (await ev(`document.activeElement?.classList.contains("jot-pick-key")`)) === true)
  check("success: no longer pending", (await ev(`document.querySelectorAll(".jot-pick")[0].hasAttribute("data-pending")`)) === false)
  check("the picks never reach the data model (state and the row unchanged)", JSON.stringify(await d.state()) === JSON.stringify(stateBefore) && JSON.stringify((await d.state()).cells[0]) === JSON.stringify({ ...cells[0] }), JSON.stringify((await d.state()).cells[0]))

  // failure: the error inline, the choices stay open
  await ev(`jot.setTool(() => new Promise((_, no) => setTimeout(() => no(new Error("Charlie is printing; wait for it to finish")), 200))), 1`)
  await d.click(await nth(1))
  await d.click(`${OPEN} ui-radio[value="ASA"]`)
  await d.click(`${OPEN} ui-radio[value="F0D228"]`)
  await d.click(setBtn)
  await until(`!!document.querySelector(${q(`${OPEN} .jot-pick-error:not([hidden])`)})`, 2000)
  const err = await ev<any>(`(() => { const e = document.querySelector(${q(`${OPEN} .jot-pick-error`)}); return e ? { text: e.textContent, role: e.getAttribute("role"), hidden: e.hidden } : null })()`)
  check("failure: the error shows inline (role alert)", err?.text === "Charlie is printing; wait for it to finish" && err?.role === "alert" && !err.hidden, JSON.stringify(err))
  check("failure: the choices stay open, picks kept", (await isOpen()) && (await checked("type")) === "ASA" && (await checked("color")) === "F0D228")
  check("failure: the pick is :failed with the message", (await ev(`document.querySelectorAll(".jot-pick")[1].dataset.error`)) === "Charlie is printing; wait for it to finish")
  check("failure: Set is ready again (not spinning)", (await ev(`document.querySelector(${q(setBtn)}).hasAttribute("data-busy")`)) === false)
  await ev(`jot.setTool(() => ({ ok: true })), 1`)
  await d.click(setBtn)
  await until(`!document.querySelector(${q(OPEN)})`, 2000)
  check("a retry that works closes them", !(await isOpen()))
  check("…and clears :failed", (await ev(`document.querySelectorAll(".jot-pick")[1].hasAttribute("data-failed")`)) === false)
  await ev(`jot.setTool(null), 1`)

  // ------------------------------------------------------------------ rows don't share picks
  await d.render(CELLS, { data: { cells } })
  await d.click(await nth(0))
  check("row A1 opens on its own current", (await checked("type")) === "PLA" && (await checked("color")) === "FFFFFF")
  await d.click(`${OPEN} ui-radio[value="ABS"]`)
  await d.key("Escape")
  await d.click(await nth(1))
  check("row A2 opens on its own current, not A1's pick", (await checked("type")) === "PETG" && (await checked("color")) === "000000", `${await checked("type")} ${await checked("color")}`)
  await d.key("Escape")
  await d.click(await nth(0))
  check("closing without Set drops the picks (A1 starts again)", (await checked("type")) === "PLA")
  await d.key("Escape")
  await d.click(await nth(2))
  check("a custom color in current: the hex field holds it, no swatch", (await checked("color")) === null && (await ev(`document.querySelector(${q(`${OPEN} .jot-pick-hex-input`)}).value`)) === "D3C5A3")
  check("…and Set is ready with it", (await ev(`document.querySelector(${q(setBtn)}).hasAttribute("aria-disabled")`)) === false)
  await d.click(setBtn)
  const e3 = await lastEvent("set_filament")
  check("row B1's Set sends B1's args and its custom color", JSON.stringify(e3?.args) === JSON.stringify({ printer: "p1s", slot: "B1", type: "PVA", color: "D3C5A3" }), JSON.stringify(e3?.args))
  // `current` changing while open starts the choices again
  await d.click(await nth(0))
  await d.click(`${OPEN} ui-radio[value="ABS"]`)
  await ev(`jot.setData({ cells: jot.state().cells.map(c => c.id === "A1" ? { ...c, label: "TPU", current: { type: "TPU", color: "000000" } } : c) }), 1`)
  await d.frames(2)
  check("current changes while open: the choices start again from it", (await checked("type")) === "TPU" && (await checked("color")) === "000000")
  check("…and the key follows the data", (await ev(`document.querySelectorAll(".jot-pick-label")[0].textContent`)) === "TPU")
  await d.key("Escape")

  // ------------------------------------------------------------------ groups:^groups and action:^action from data; press
  await d.render(HEAT, { data: { heat } })
  const modes = await ev<string>(`[...document.querySelectorAll(".jot-pick")].map(p => p.dataset.mode + (p.classList.contains("jot-pick-press") ? "+press" : "")).join()`)
  check("from data: groups open choices, no groups is a reading, press is an outlined key", modes === "pop,static,pop+press", modes)
  check("press: drawn outlined", (await ev(`getComputedStyle(document.querySelectorAll(".jot-pick-key")[2]).borderTopStyle`)) === "solid" && (await ev(`getComputedStyle(document.querySelectorAll(".jot-pick-key")[2]).borderTopColor`)) !== "rgba(0, 0, 0, 0)")
  await d.click(await nth(0))
  check("from data: the group's choices, current picked", (await checked("nozzle")) === "Off" && (await ev(`document.querySelectorAll(${q(`${OPEN} ui-radio`)}).length`)) === 12)
  check("from data: a word group has no hex field", (await ev(`!document.querySelector(${q(`${OPEN} .jot-pick-hex`)})`)) === true)
  await d.click(`${OPEN} ui-radio[value="220"]`)
  await d.click(setBtn)
  const e4 = await lastEvent("heat")
  check("action:^action names the call; args + the pick", e4?.kind === "after" && JSON.stringify(e4?.args) === JSON.stringify({ printer: "p1p", nozzle: "220" }), JSON.stringify(e4))
  await d.click(await nth(2))
  check("a press key with groups opens its choices (Switch's Filament key)", (await isOpen()) && (await checked("slot")) === "A1")
  await d.click(`${OPEN} ui-radio[value="B2"]`)
  await d.click(setBtn)
  check("…and Set calls its action with the slot", JSON.stringify((await lastEvent("load"))?.args) === JSON.stringify({ printer: "p1p", slot: "B2" }))
  // groups that change in the data change the key
  await ev(`jot.setData({ heat: jot.state().heat.map(c => c.id === "noz" ? { ...c, groups: [] } : c) }), 1`)
  await d.frames(2)
  check("groups emptied by the data: the key becomes a reading", (await ev(`document.querySelectorAll(".jot-pick")[0].dataset.mode`)) === "static")

  // a press key with no choices calls at once
  await d.render(`row\n  pick "Home" press args:"printer=p1p" !home\n  pick "Light" press !light`)
  check("press, no groups: a plain button (no popup)", (await ev(`(() => { const k = document.querySelector(".jot-pick-key"); return k.localName === "button" && !k.hasAttribute("aria-haspopup") && !document.querySelector(".jot-pick-popup") })()`)) === true)
  await ev(`jot.setTool((e) => e.action === "home" ? new Promise(r => setTimeout(() => r(1), 500)) : Promise.reject(new Error("The light is broken"))), 1`)
  const pw = await ev<number>(`document.querySelector(".jot-pick-key").getBoundingClientRect().width`)
  await d.click(".jot-pick-key")
  const e5 = await lastEvent("home")
  check("press: calls at once with args", e5?.kind === "after" && JSON.stringify(e5?.args) === JSON.stringify({ printer: "p1p" }), JSON.stringify(e5))
  const pk = await ev<any>(`(() => { const k = document.querySelector(".jot-pick-key"); return { busy: k.hasAttribute("data-busy"), aria: k.getAttribute("aria-busy"), w: k.getBoundingClientRect().width, spin: getComputedStyle(k.querySelector(".jot-pick-spin")).opacity } })()`)
  check("press: spins in place while the call runs (same width)", pk.busy && pk.aria === "true" && pk.spin === "1" && Math.abs(pk.w - pw) < 0.5, JSON.stringify(pk))
  await d.click(".jot-pick-key")
  check("press: a press while pending doesn't call again", (await count("home")) === 1)
  await until(`!document.querySelector(".jot-pick-key").hasAttribute("data-busy")`, 2000)
  await d.click(await nth(1))
  await until(`document.querySelectorAll(".jot-pick-key")[1].hasAttribute("data-failed")`, 2000)
  const fk = await ev<any>(`(() => { const k = document.querySelectorAll(".jot-pick-key")[1]; const t = k.closest("ui-tooltip"); return { failed: k.hasAttribute("data-failed"), tip: t.querySelector("ui-tooltip-content").textContent, off: t.hasAttribute("disabled") } })()`)
  check("press: a failure tints the key and its tooltip says why", fk.failed && fk.tip === "The light is broken" && !fk.off, JSON.stringify(fk))
  await ev(`jot.setTool(null), 1`)

  // ------------------------------------------------------------------ swatch
  await d.render(
    [`swatch "1E5AC8"`, `swatch "#1e5ac8" label:"Cobalt"`, `swatch 000000`, `swatch 1E5AC8`, `swatch #C81E23`, `swatch accent`, `swatch red`, `swatch ""`, `list @inks`, `  swatch ^hex label:^name`].join("\n"),
    { data: { inks: [{ id: "i1", hex: "F0D228", name: "Sun" }, { id: "i2", hex: "", name: "" }] } as any },
  )
  const sws = await ev<any[]>(`[...document.querySelectorAll(".jot-swatch-sq")].map(s => ({ bg: getComputedStyle(s).backgroundColor, name: s.getAttribute("aria-label"), role: s.getAttribute("role"), empty: s.hasAttribute("data-empty"), tip: s.closest("ui-tooltip")?.querySelector("ui-tooltip-content")?.textContent, w: s.getBoundingClientRect().width, h: s.getBoundingClientRect().height }))`)
  const accent = await ev<string>(`(() => { const x = document.createElement("span"); x.style.color = "var(--c-accent)"; jot.root().append(x); const c = getComputedStyle(x).color; x.remove(); return c })()`)
  check("swatch: hex without #", sws[0]?.bg === "rgb(30, 90, 200)" && sws[0]?.name === "#1E5AC8", JSON.stringify(sws[0]))
  check("swatch: hex with #, named by label:", sws[1]?.bg === "rgb(30, 90, 200)" && sws[1]?.name === "Cobalt" && sws[1]?.tip === "Cobalt", JSON.stringify(sws[1]))
  check("swatch: an all-digit hex (000000) keeps its zeros", sws[2]?.bg === "rgb(0, 0, 0)" && sws[2]?.name === "#000000", JSON.stringify(sws[2]))
  check("swatch: a bare hex that starts with digits (1E5AC8)", sws[3]?.bg === "rgb(30, 90, 200)", JSON.stringify(sws[3]))
  check("swatch: a bare #hex", sws[4]?.bg === "rgb(200, 30, 35)" && sws[4]?.name === "#C81E23", JSON.stringify(sws[4]))
  check("swatch: a tone name", sws[5]?.bg === accent && sws[5]?.name === "accent", `${sws[5]?.bg} vs ${accent}`)
  check("swatch: a CSS color", sws[6]?.bg === "rgb(255, 0, 0)" && sws[6]?.name === "red", JSON.stringify(sws[6]))
  check("swatch: empty draws a hollow square", sws[7]?.empty === true && sws[7]?.bg === "rgba(0, 0, 0, 0)" && sws[7]?.name === "No color", JSON.stringify(sws[7]))
  check("swatch: from a row (^hex, label:^name)", sws[8]?.bg === "rgb(240, 210, 40)" && sws[8]?.name === "Sun" && sws[9]?.empty === true, JSON.stringify(sws.slice(8)))
  check("swatch: role img, a square", sws.every((s) => s.role === "img" && Math.abs(s.w - s.h) < 0.5 && s.w > 0), JSON.stringify(sws.map((s) => s.w)))
  await ev(`jot.setData({ inks: [{ id: "i1", hex: "1E5AC8", name: "Cobalt" }] }), 1`)
  await d.frames(2)
  check("swatch: follows the data", (await ev(`getComputedStyle(document.querySelectorAll(".jot-swatch-sq")[8]).backgroundColor`)) === "rgb(30, 90, 200)")

  // ------------------------------------------------------------------ color swatches / custom
  await d.render(`color #c "Filament color" swatches custom 000000 | FFFFFF | 1E5AC8 | C81E23 | 289646 | F0D228 | 783CAA | F08CB4 | 6E4628 !color`)
  const cs = await ev<any>(`(() => { const p = document.querySelector("ui-color-picker"); return { area: !!p.querySelector("ui-color-picker-area"), hue: !!p.querySelector("ui-color-picker-slider"), presets: p.querySelectorAll("ui-color-picker-swatch-item").length, cols: getComputedStyle(p.querySelector("ui-color-picker-swatches")).gridTemplateColumns.split(" ").length, input: !!p.querySelector("input") } })()`)
  check("color swatches: no area, no hue slider", !cs.area && !cs.hue, JSON.stringify(cs))
  check("color swatches: the presets, eight to a row", cs.presets === 9 && cs.cols === 8, JSON.stringify(cs))
  check("color swatches custom: a hex input", cs.input)
  check("color swatches: starts on the first, as listed (000000)", (await d.state()).c === "000000", (await d.state()).c)
  await d.click(`ui-color-picker-swatch-item[value="#1E5AC8"] button`)
  check("color swatches: a press picks; the value is the hex as listed", (await d.state()).c === "1E5AC8", (await d.state()).c)
  check("color swatches: !color hears it", (await lastEvent("color"))?.value === "1E5AC8")
  await d.focus(`ui-color-picker-swatch-item[value="#1E5AC8"] button`)
  await d.key("ArrowRight")
  await d.key("Enter")
  check("color swatches: arrows and Enter pick", (await d.state()).c === "C81E23", (await d.state()).c)
  await d.focus("ui-color-picker input")
  await ev(`(() => { const i = document.querySelector("ui-color-picker input"); i.select(); return 1 })()`)
  await d.type("12ab34")
  await d.key("Enter")
  check("color custom: a typed hex is the value (RRGGBB like the list)", (await d.state()).c === "12AB34", (await d.state()).c)
  await d.render(`color #c swatches "#ff0000" | "#00ff00" | "#0000ff"`)
  check("color swatches without custom: no input", (await ev(`!document.querySelector("ui-color-picker input")`)) === true)
  await d.click(`ui-color-picker-swatch-item:nth-child(2) button`)
  check("color swatches: listed with # and lower case: written so", (await d.state()).c === "#00ff00", (await d.state()).c)

  // ------------------------------------------------------------------ a11y: axe on the open choices and the keys, light and dark
  await d.eval(`${AXE}\n;1`)
  await d.eval(`(() => { const s = document.createElement("style"); s.textContent = "html, body { background: var(--bg); color: var(--fg); }"; document.head.append(s); return 1 })()`)
  const axe = async () =>
    ev<any[]>(`(async () => { const r = await axe.run(document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] }); return r.violations.filter(v => v.nodes.some(n => !n.target.join(" ").includes("__a11y"))).map(v => ({ id: v.id, n: v.nodes.length, t: v.nodes[0].target.join(" "), s: (v.nodes[0].failureSummary || "").slice(0, 160) })) })()`)
  for (const theme of ["light", "dark"]) {
    await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] })
    await d.eval(`document.documentElement.dataset.theme = ${q(theme)}`)
    await d.render(`card "Alpha" w:[420px]\n${CELLS.replace(/^/gm, "  ")}\n${HEAT.replace(/^/gm, "  ")}\n  row\n    swatch "1E5AC8" label:"Cobalt"\n    swatch ""`, { data: { cells, heat } })
    await d.frames(2)
    const closed = await axe()
    check(`axe (${theme}): the keys are clean`, closed.length === 0, JSON.stringify(closed))
    await d.click(await nth(0))
    await d.focus(`${OPEN} .jot-pick-hex-input`)
    await d.type("12a")
    const opened = await axe()
    check(`axe (${theme}): the open choices are clean`, opened.length === 0, JSON.stringify(opened))
    await d.key("Escape")
    // the failed state too
    await ev(`jot.setTool(() => Promise.reject(new Error("Offline"))), 1`)
    await d.click(await nth(0))
    await d.click(setBtn)
    await until(`!!document.querySelector(${q(`${OPEN} .jot-pick-error:not([hidden])`)})`, 2000)
    const failed = await axe()
    check(`axe (${theme}): an error showing is clean`, failed.length === 0, JSON.stringify(failed))
    await d.key("Escape")
    await ev(`jot.setTool(null), 1`)
  }
  await d.eval(`delete document.documentElement.dataset.theme`)
  await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] })

  // ------------------------------------------------------------------ the gallery: every block, every prefix
  const files = [
    { file: new URL("../../src/gallery/live.jot", import.meta.url), names: ["pick", "swatch"] },
    { file: new URL("../../src/gallery/forms.jot", import.meta.url), names: ["color"] },
  ]
  const scratch = process.env.PICK_GALLERY // the blocks before the lead merges them into live.jot
  const blocks: { name: string; source: string }[] = []
  for (const f of scratch ? [{ file: new URL(`file://${scratch}`), names: ["pick", "swatch"] }, files[1]] : files) {
    let text = ""
    try {
      text = readFileSync(f.file, "utf8")
    } catch {
      check(`gallery: ${f.file.pathname.split("/").pop()} exists`, false)
      continue
    }
    const bs = text.split(/^(?=\/\/ --- )/m).filter((b) => b.startsWith("// --- "))
    const mine = bs.filter((b) => f.names.some((nm) => new RegExp(`^// --- ${nm}\\b`).test(b)) && (f.names[0] !== "color" || /swatches/.test(b)))
    for (const nm of f.names) check(`gallery: has ${nm}${nm === "color" ? " (swatches)" : ""}`, mine.some((b) => new RegExp(`^// --- ${nm}\\b`).test(b)))
    for (const b of mine) blocks.push({ name: /^\/\/ --- ([\w-]+)/.exec(b)![1], source: b })
  }
  for (const b of blocks) {
    await d.render(b.source)
    const errs = await d.errors()
    const broken = await ev<number>(`document.querySelectorAll(".jot-broken").length`)
    const drawn = await ev<number>(`document.querySelectorAll(".jot-pick, .jot-swatch-sq, ui-color-picker").length`)
    check(`gallery ${b.name}: renders clean`, errs.length === 0 && broken === 0 && drawn > 0, JSON.stringify(errs) + ` broken ${broken} drawn ${drawn}`)
    // every pick in it opens and closes
    const keys = await ev<number>(`document.querySelectorAll(".jot-pick[data-mode=pop] .jot-pick-key").length`)
    let opens = 0
    for (let i = 0; i < keys; i++) {
      await ev(`(() => { document.querySelectorAll("[data-t=key]").forEach(e => e.removeAttribute("data-t")); document.querySelectorAll(".jot-pick[data-mode=pop] .jot-pick-key")[${i}].setAttribute("data-t", "key"); return 1 })()`)
      await d.click("[data-t=key]")
      if (await isOpen()) opens++
      await d.key("Escape")
    }
    check(`gallery ${b.name}: every pick opens (${keys})`, opens === keys, `${opens}/${keys}`)
    const lines = b.source.split("\n")
    let brokenAt = ""
    let thrown = 0
    for (let k = 1; k <= lines.length; k++) {
      const head = lines.slice(0, k - 1).join("\n")
      const line = lines[k - 1]
      for (const cut of [line, line.slice(0, Math.ceil(line.length / 2))]) {
        const prefix = head ? `${head}\n${cut}` : cut
        const r = await ev(`(() => { try { jot.render(${q(prefix)}, { keep: true, final: false }); return document.querySelectorAll(".jot-broken").length } catch (e) { return "throw: " + e.message } })()`)
        if (r !== 0) {
          thrown++
          brokenAt ||= `line ${k}: ${String(r)}`
        }
      }
    }
    check(`gallery ${b.name}: every prefix renders`, thrown === 0, brokenAt)
  }

  // ------------------------------------------------------------------ streaming: every prefix of a pick, char by char
  const stream = `${CELLS}\n${HEAT}\nswatch ^hex label:"x"\npick "Home" press !home`
  let bad = ""
  for (let i = 1; i <= stream.length; i++) {
    const r = await ev(`(() => { try { jot.render(${q(stream.slice(0, i))}, { keep: true, final: false, data: ${JSON.stringify({ cells, heat })} }); return document.querySelectorAll(".jot-broken").length } catch (e) { return "throw: " + e.message } })()`)
    if (r !== 0 && !bad) bad = `at ${i}: ${String(r)}`
  }
  check("streaming: every character prefix renders", !bad, bad)

  const pageErrors = d.logs().filter((l) => /^(exception|console\.error)/.test(l) && !/Failed to load resource|net::|404/i.test(l))
  check("no uncaught page errors", pageErrors.length === 0, JSON.stringify(pageErrors.slice(0, 3)))
} finally {
  await d.close()
}

// screenshots of each block, light and dark, wide and narrow (JOT_SHOTS=<dir>)
if (SHOTS) {
  const scratch = process.env.PICK_GALLERY
  const live = readFileSync(scratch ?? new URL("../../src/gallery/live.jot", import.meta.url), "utf8")
  const forms = readFileSync(new URL("../../src/gallery/forms.jot", import.meta.url), "utf8")
  const blocks = [...live.split(/^(?=\/\/ --- )/m).filter((b) => /^\/\/ --- (pick|swatch)\b/.test(b)), ...forms.split(/^(?=\/\/ --- )/m).filter((b) => /^\/\/ --- color\b/.test(b) && /swatches/.test(b))]
  for (const dark of [false, true])
    for (const width of [1200, 390]) {
      const s = await open({ dark, width })
      try {
        for (const [i, b] of blocks.entries()) {
          const name = `${/^\/\/ --- ([\w-]+)/.exec(b)![1]}${i}`
          await s.render(b)
          await s.frames(2)
          const tag = `${dark ? "dark" : "light"}-${width < 600 ? "narrow" : "wide"}`
          await s.shot(`${SHOTS}/${name}-${tag}.png`, ".jot-root > *:not([hidden])")
          if (await s.exists(".jot-pick[data-mode=pop] .jot-pick-key")) {
            await s.click(".jot-pick[data-mode=pop] .jot-pick-key")
            await s.frames(3)
            const box = await s.eval(`(() => { const a = document.querySelector(".jot-root > *:not([hidden])").getBoundingClientRect(); const c = document.querySelector(${JSON.stringify(OPEN)})?.getBoundingClientRect() ?? a; const x = Math.max(0, Math.min(a.x, c.x) - 12), y = Math.max(0, Math.min(a.y, c.y) - 12); return { x, y, width: Math.max(a.right, c.right) + 12 - x, height: Math.max(a.bottom, c.bottom) + 12 - y } })()`)
            const r = await s.cdp.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } })
            await Bun.write(`${SHOTS}/${name}-${tag}-open.png`, Buffer.from(r.data, "base64"))
            await s.key("Escape")
          }
        }
      } finally {
        await s.close()
      }
    }
}
done()
