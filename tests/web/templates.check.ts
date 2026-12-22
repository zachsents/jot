// The item under a bound component runs in its row, including its actions and panel.
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

const d = await Driver.open({ width: 760, height: 900 })
const rows = [
  { id: "a", what: "Start", more: "Red", first: true, mark: "check", stage: "complete" },
  { id: "b", what: "Finish", more: "Blue", first: false, mark: "clock", stage: "current" },
]
const render = (s: string) => d.render(s + "\n", { data: { rows } })
const text = (sel: string) => d.eval<string>(`[...document.querySelectorAll(${JSON.stringify(sel)})].map(e => e.textContent).join("|")`)
const fired = async () => (await d.events()).some((e) => e.action === "pick" && e.item?.what === "Finish" && e.value === "b")
try {
  await render(`timeline @rows
  event "{^what}" "{^more}" time:^id status:^stage when:^first
  event "{^what}" "{^more}" icon:^mark value:^id unless:^first !pick
    badge ^more`)
  check("timeline: each event runs only for its matching rows", (await text(".jot-tl-title")) === "Start|Finish")
  check("timeline: time, detail, icon and children belong to the same row", (await text(".jot-tl-time")) === "a" && (await text(".jot-tl-desc")) === "Red|Blue" && (await text(".jot-tl-body")) === "Blue" && !!(await d.eval('document.querySelector(".jot-tl-actionable .jot-icon") !== null')))
  await d.click(".jot-tl-actionable")
  check("timeline: a press sends the event's row and value", await fired())
  await d.eval('jot.renderer.setState("rows", [{id:"b", what:"Again", more:"Yellow", first:true}])')
  await d.frames()
  check("timeline: replacing rows updates the template", (await text(".jot-tl-title")) === "Again")

  for (const [owner, child, heading, body] of [
    ["accordion", "item", ".jot-acc-title", ".jot-acc-body"],
    ["stepper", "step", ".jot-step-title", ".jot-step-panel"],
    ["tabs #view", "tab", "ui-tabs-tab", "ui-tabs-panel"],
  ]) {
    await render(`${owner} @rows\n  ${child} "{^what}" value:^id\n    text ^more`)
    check(`${owner}: panels keep separate row scopes`, (await text(heading)) === "Start|Finish" && (await text(body)) === "Red|Blue")
  }
  for (const [owner, child, selector] of [
    ["menu \"Pick\"", "item", "ui-menu-item"],
    ["toolbar", "button", "ui-toolbar button"],
    ["nav", "link", "ui-navigation-menu a"],
    ["command", "item", "ui-command-item"],
    ["listbox #which", "item", "ui-listbox-item"],
    ["combobox #which", "item", "ui-combobox-item"],
  ]) {
    await render(`${owner} @rows\n  ${child} "{^what}" value:^id !pick`)
    if (owner.startsWith("menu")) await d.click("ui-menu-trigger button")
    if (owner.startsWith("combobox")) await d.click(".jot-cbx-trigger")
    await d.frames(3)
    const names = await text(selector)
    check(`${owner}: both items use the written words`, names.includes("Start") && names.includes("Finish"), names)
    if (!names.includes("Finish")) continue
    await d.eval(`document.querySelectorAll(${JSON.stringify(selector)})[1].classList.add("test-pick")`)
    await d.click(".test-pick")
    await d.frames(2)
    check(`${owner}: the item's own event carries its row`, await fired(), JSON.stringify(await d.events()))
  }
  // written once, an item acts as a row's does
  for (const [owner, pick] of [
    ["radio #which", ".jot-choice:last-of-type ui-radio"],
    ["segmented #which", "ui-segmented-control-item:last-of-type"],
    ["listbox #which", "ui-listbox-item:last-of-type"],
    ["tabs #which", "ui-tabs-tab:last-of-type button"],
  ]) {
    const child = owner.startsWith("tabs") ? "tab" : "item"
    await d.render(`${owner} !moved\n  ${child} "One"\n  ${child} "Two" !chosen\n`, {})
    await d.click(pick)
    await d.frames(2)
    const got = (await d.events()).map((e) => `${e.action}:${e.value}`)
    check(`${owner.split(" ")[0]}: a written item's own action runs too`, got.includes("chosen:Two") && got.includes("moved:Two"), got.join())
  }
  await d.render('stepper #at\n  step "One"\n  step "Two" !reached\n', {})
  await d.click("ui-stepper-next button")
  await d.frames(2)
  check("stepper: Next reaches a step as its own button does", (await d.events()).some((e) => e.action === "reached" && e.value === "Two"))
  // `when:` lets a written item come and go
  for (const [owner, child, open] of [
    ["timeline", "event"], ["stepper", "step"], ["tabs #t", "tab"], ["accordion", "item"], ["nav", "link"], ["toolbar", "button"], ["kv", "item"], ["tree", "item"],
    ["listbox #l", "item"], ["command", "item"], ["radio #r", "item"], ["checks #c", "item"], ["toggles #g", "item"], ["segmented #s", "item"],
    ["menu \"Pick\"", "item", "ui-menu-trigger button"], ["menubar", "menu"], ["select #p", "item", "ui-select-trigger button"], ["combobox #b", "item", ".jot-cbx-trigger"],
  ]) {
    await d.render(`${owner}\n  ${child} "Always"\n  ${child} "Sometimes" when:#show\nswitch #show\n`, {})
    const names = async () => {
      if (open) await d.click(open)
      await d.frames(2)
      return d.eval<string>("document.body.innerText")
    }
    const before = await names()
    if (open) await d.eval("document.activeElement?.blur(); document.body.click()")
    await d.eval('jot.renderer.setState("show", true)')
    await d.frames(2)
    const after = await names()
    check(`${owner.split(" ")[0]}: a written item comes when it's let`, before.includes("Always") && !before.includes("Sometimes") && after.includes("Always") && after.includes("Sometimes"), JSON.stringify([before, after]))
  }
  // a field alone, or before a string, is what an element with no value says
  await render('timeline @rows\n  event ^what "by {^more}"')
  check("event: its title, then a line about it", (await text(".jot-tl-title")) === "Start|Finish" && (await text(".jot-tl-desc")) === "by Red|by Blue")
  await render("stepper @rows\n  step ^what")
  check("step: a field is its title", (await text(".jot-step-title")) === "Start|Finish")
  await render("row @rows\n  button ^what !pick")
  check("button: a field is what it says", (await text(".jot-btn-label")) === "Start|Finish")
  await render('col @rows\n  title ^what "by {^more}"')
  check("title: a line about it under its words", (await text(".jot-title > span:first-child")) === "Start|Finish" && (await text(".jot-title-sub")) === "by Red|by Blue")
  await render('list @rows\n  item ^what "by {^more}"')
  check("item: its name, then a line about it", (await text(".jot-plain-item .jot-caption")) === "by Red|by Blue")
  await d.render('stepper @rows\nlistbox #pick @rows\n', { data: { rows: [{ label: "One" }, { label: "Two" }] } })
  check("no item: read the row fields by name", (await text(".jot-step-title")) === "One|Two" && (await text(".jot-opt-label")) === "One|Two")
  await render('radio #choice @rows\n  item "{^what}" "{^more}" value:^id\n    badge ^more')
  check("choice: the second string and nested body read the same row", (await text(".jot-choice-sub")) === "Red|Blue" && (await text(".jot-choice .jot-badge")) === "Red|Blue")
  await render('listbox #pick @rows\n  item "{^what}" value:^id when:#show\n  item "{^more}" value:^id unless:#show\ncheckbox #show "Names"')
  check("when: picks an item per row", (await text(".jot-opt-label")) === "Red|Blue")
  await d.eval('jot.renderer.setState("show", true)')
  await d.frames()
  check("when: reacts to widget state too", (await text(".jot-opt-label")) === "Start|Finish")
  await render('kv @rows\n  item "{^what}" "{^more}" value:^id !pick')
  await d.click(".jot-kv-row:last-child")
  check("kv: the item's action carries its row and value", await fired())
  await d.render('tree @nodes open\n  item "{^what}" value:^id\n', { data: { nodes: [{ ...rows[0], children: [rows[1]] }] } })
  check("tree: the same template reads nested rows", (await text(".jot-tree-text")) === "Start|Finish")
  await render('list @rows\n  item "{^what}" "{^more}"\ntable @rows\n  column "Two" "{^more}"')
  check("list: second string", (await text(".jot-plain-item .jot-caption")) === "Red|Blue")
  check("table: second string, not a field guessed from the header", (await text('[role="gridcell"]')) === "Red|Blue")
  await d.render('kv\n  item "Down payment" "{#cash} down" fmt:usd\nstat "Total" "{@sum}" fmt:usd\nslider #cash 0..200000 =128000 "Cash"', { data: { sum: 128000 } })
  check("fmt: formats a value before joining it to the words", (await text(".jot-kv-text")) === "$128,000 down" && (await text(".jot-stat-value")) === "$128,000")
  await d.eval('jot.renderer.setState("cash", 42)')
  await d.frames()
  check("fmt: the second string stays live", (await text(".jot-kv-text")) === "$42 down")
  await render('card w:[180px]\n  kv\n    item "Starting step" "Handshake first"\n    item "Prerequisite" "Authentication first"')
  check("kv: a word that fits stays whole", await d.eval(`(() => {
    const t = document.querySelector(".jot-kv-text").firstChild, range = document.createRange()
    range.setStart(t, 0); range.setEnd(t, "Handshake".length)
    return range.getClientRects().length === 1
  })()`))
  check("kv: a value that can't share the line gets a line of its own", await d.eval(`(() => {
    const row = document.querySelector(".jot-kv-row:last-child")
    return row.querySelector("dd").offsetTop > row.querySelector("dt").offsetTop && row.scrollWidth <= row.clientWidth
  })()`))
  await render('card w:[180px]\n  kv\n    item "Key" "AnExceptionallyLongUnbrokenWord"')
  check("kv: a word longer than the whole line can break", await d.eval('document.querySelector(".jot-kv").scrollWidth <= document.querySelector(".jot-kv").clientWidth'))
} finally {
  await d.close()
}
done()
