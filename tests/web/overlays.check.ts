// The overlays family, operated for real in headless Chrome: dialog alert drawer tooltip hovercard toast
// accordion collapsible carousel nav menubar toolbar scroll split. Real keys and real pointer events; asserts
// state, !action events, ?approval, roles and focus. Then the vocab entries, and every line (and half-line)
// prefix of each gallery block, fresh and streamed into one widget.
import { readFileSync } from "node:fs"
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

/** Other families are edited beside this one: keep Vite's HMR from reloading the page mid-check. */
async function stable(d: Driver) {
  const source = `(() => { const W = window.WebSocket; window.WebSocket = function (url, proto) { if (String(proto).includes("vite-hmr")) return { readyState: 0, addEventListener() {}, removeEventListener() {}, send() {}, close() {} }; return new W(url, proto) }; window.WebSocket.prototype = W.prototype; Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }) })()`
  await d.cdp.send("Page.addScriptToEvaluateOnNewDocument", { source })
  await d.eval("window.__stale = 1")
  await d.cdp.send("Page.reload")
  await d.cdp.waitFor("!window.__stale && !!window.jot", 30000)
  // Escape in an unfocused headless window hides the page (animation frames stop): keep it focused
  await d.cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true })
}

const d = await Driver.open({ width: 1100, height: 800 })
await stable(d)
const q = (s: string) => JSON.stringify(s)
const ev = <T = any>(js: string) => d.eval<T>(js)
const attr = (sel: string, a: string) => ev<string | null>(`document.querySelector(${q(sel)})?.getAttribute(${q(a)}) ?? null`)
const has = (sel: string) => ev<boolean>(`!!document.querySelector(${q(sel)})`)
const isOpen = (sel: string) => ev<boolean>(`!!document.querySelector(${q(sel)})?.hasAttribute("data-open")`)
const st = () => d.state()
const fired = async (action: string) => (await d.events()).filter((e) => e.action === action && e.kind === "after").length
const asked = async (action: string) => (await d.events()).filter((e) => e.action === action && e.kind === "before").length
const lastEvent = async (action: string) => (await d.events()).filter((e) => e.action === action).at(-1)
const label = async () => (await d.active())?.label ?? ""
const render = async (src: string, data?: Record<string, unknown[]>) => {
  await d.render(src.endsWith("\n") ? src : src + "\n", data ? { data } : {})
  await d.frames(2)
}
const sleep = (ms: number) => Bun.sleep(ms)

try {
  // ------------------------------------------------------------------ dialog
  await render(`card "Profile"
  button "Edit" toggles:#edit
  dialog #edit "Edit profile" "Changes show on your public page" !opened
    input #name "Name"
    row
      button "Cancel" close
      button "Save" tone:accent ?save
      button "Apply" !apply`)
  const dlg = "ui-dialog-content"
  check("dialog: closed at first, content hidden", !(await isOpen(dlg)) && (await st()).edit === false)
  check("dialog: the toggling button says it opens a dialog", (await attr('[data-toggles="edit"]', "aria-haspopup")) === "dialog")
  await d.click('[data-toggles="edit"]')
  check("dialog: `button toggles:#edit` opens it (pointer)", (await isOpen(dlg)) && (await st()).edit === true)
  check("dialog: role dialog, aria-modal, named by its title", (await attr(dlg, "role")) === "dialog" && (await attr(dlg, "aria-modal")) === "true" && !!(await ev(`document.getElementById(document.querySelector("ui-dialog-content").getAttribute("aria-labelledby"))?.textContent === "Edit profile"`)))
  check("dialog: described by its second string", (await ev(`document.getElementById(document.querySelector("ui-dialog-content").getAttribute("aria-describedby") ?? "")?.textContent`)) === "Changes show on your public page")
  check("dialog: focus starts in the body (the first field)", (await d.active())?.tag === "input")
  // focus trap: Tab cycles inside
  const seen = new Set<string>()
  for (let i = 0; i < 7; i++) {
    await d.key("Tab")
    seen.add(await ev<string>(`document.activeElement.closest("ui-dialog-content") ? "in" : "out"`))
  }
  check("dialog: Tab stays inside (focus trap)", seen.size === 1 && seen.has("in"))
  await d.key("Escape")
  check("dialog: Escape closes it and #edit goes false", !(await isOpen(dlg)) && (await st()).edit === false)
  check("dialog: a dismissal fires its !opened with false", (await lastEvent("opened"))?.value === false)
  check("dialog: focus returns to the button that opened it", (await label()) === "Edit")
  await d.key("Enter")
  check("dialog: Enter on the toggle opens it again (keyboard)", (await st()).edit === true)
  await d.clickAt(12, 12)
  check("dialog: a press outside closes it", (await st()).edit === false)
  await d.click('[data-toggles="edit"]')
  await d.click(".jot-dlg .jot-btn-label:not(:empty)")
  check("dialog: a `close` button closes it", (await st()).edit === false)
  await d.click('[data-toggles="edit"]')
  await d.click(".jot-dlg-x")
  check("dialog: the Close (×) button closes it", (await st()).edit === false)
  check("dialog: the × has a tooltip name", (await attr(".jot-dlg-x", "aria-label")) === "Close")
  await d.click('[data-toggles="edit"]')
  await ev(`jot.setApprove(false)`)
  await d.click('.jot-dlg [data-key] .jot-btn[data-tone]')
  await sleep(80)
  check("dialog: `?save` asks the agent; a refusal keeps it open", (await asked("save")) === 1 && (await st()).edit === true)
  await ev(`jot.setApprove(true)`)
  await d.focus(".jot-dlg .jot-btn[data-tone]")
  await d.key("Enter")
  await sleep(80)
  check("dialog: approved, it closes (keyboard)", (await asked("save")) === 2 && (await st()).edit === false)
  await d.click('[data-toggles="edit"]')
  const applyBtn = await ev<string>(`[...document.querySelectorAll(".jot-dlg .jot-btn")].find(b => b.textContent === "Apply") ? "y" : "n"`)
  await ev(`[...document.querySelectorAll(".jot-dlg .jot-btn")].find(b => b.textContent === "Apply").setAttribute("id", "apply-btn")`)
  await d.click("#apply-btn")
  check("dialog: an `!apply` button fires and closes it", applyBtn === "y" && (await fired("apply")) === 1 && (await st()).edit === false)
  await render(`dialog "Shortcuts" "Keys that work everywhere" trigger:"Show shortcuts"
  text "⌘K opens search"`)
  await d.click("ui-dialog-trigger button")
  check("dialog: its own `trigger:` opens it", await isOpen(dlg))
  await d.key("Escape")

  // ------------------------------------------------------------------ alert
  await render(`alert #del "Delete file?" "This can't be undone" confirm:"Delete" tone:danger trigger:"Delete" ?delete !deleted`)
  const al = "ui-alert-dialog-content"
  await d.click("ui-alert-dialog-trigger button")
  check("alert: the trigger opens it, #del true", (await isOpen(al)) && (await st()).del === true)
  check("alert: role alertdialog, modal", (await attr(al, "role")) === "alertdialog" && (await attr(al, "aria-modal")) === "true")
  check("alert: focus starts on Cancel (the least destructive)", (await label()) === "Cancel")
  await d.clickAt(12, 12)
  check("alert: a press outside does not close it", (await isOpen(al)) && (await st()).del === true)
  await d.key("Tab")
  check("alert: Tab reaches Delete", (await label()) === "Delete")
  await d.key("Tab")
  check("alert: Tab cycles back to Cancel", (await label()) === "Cancel")
  await d.key("Escape")
  check("alert: Escape cancels without firing", !(await isOpen(al)) && (await st()).del === false && (await asked("delete")) === 0)
  await d.focus("ui-alert-dialog-trigger button")
  await d.key(" ")
  await ev(`jot.setApprove(false)`)
  await d.click(".jot-alert .jot-btn[data-tone]")
  await sleep(120)
  check("alert: confirming asks `?delete`; refused, it stays open", (await asked("delete")) === 1 && (await isOpen(al)) && (await fired("deleted")) === 0)
  await ev(`jot.setApprove(true)`)
  await d.focus(".jot-alert .jot-btn[data-tone]")
  await d.key("Enter")
  await sleep(150)
  check("alert: approved, it fires !deleted (value confirm) and closes", (await fired("deleted")) === 1 && (await lastEvent("deleted"))?.value === "confirm" && (await st()).del === false)
  await render(`button "Remove" toggles:#rm
alert #rm "Remove member?" confirm:"Remove" cancel:"Keep"`)
  await d.click('[data-toggles="rm"]')
  check("alert: opened by `button toggles:#id`; `cancel:` names Cancel", (await isOpen(al)) && (await ev<string>(`document.querySelector(".jot-alert ui-alert-dialog-close .jot-btn").textContent`)) === "Keep")
  await d.click(".jot-alert ui-alert-dialog-close .jot-btn")
  check("alert: Keep (pointer) cancels", (await st()).rm === false)

  // ------------------------------------------------------------------ drawer
  await render(`drawer #cart "Cart" "2 items" side:right trigger:"Open cart"
  text "Pour-over kettle"
  button "Checkout" !checkout`)
  const dr = "ui-drawer-content"
  await d.click("ui-drawer-trigger button")
  await sleep(500)
  check("drawer: opens from the right edge", (await isOpen(dr)) && (await attr(dr, "data-side")) === "right" && (await ev<number>(`Math.round(document.querySelector("ui-drawer-content").getBoundingClientRect().right)`)) === 1100)
  check("drawer: a modal dialog named by its title", (await attr(dr, "role")) === "dialog" && (await attr(dr, "aria-modal")) === "true")
  await d.key("Escape")
  await sleep(400)
  check("drawer: Escape closes it", !(await isOpen(dr)) && (await st()).cart === false)
  await d.focus("ui-drawer-trigger button")
  await d.key("Enter")
  await sleep(500)
  check("drawer: Enter on the trigger opens it (keyboard)", (await st()).cart === true)
  await d.drag(".jot-sheet .jot-dlg-titles", { dx: 320, dy: 0 }, 14)
  await sleep(600)
  check("drawer: dragging it toward its edge dismisses it (pointer)", (await st()).cart === false)
  await d.click("ui-drawer-trigger button")
  await sleep(500)
  await d.click(".jot-sheet .jot-btn:not(.jot-dlg-x)")
  await sleep(300)
  check("drawer: `!checkout` inside fires and closes it", (await fired("checkout")) === 1 && (await st()).cart === false)
  await render(`drawer #places "Places" snap:[0.4,0.9] trigger:"Browse"
${Array.from({ length: 20 }, (_, i) => `  text "Place ${i}"`).join("\n")}`)
  await d.click("ui-drawer-trigger button")
  await sleep(500)
  check("drawer: snap points open at the first", (await attr(dr, "data-snap-point")) === "0.4" && (await attr(dr, "data-side")) === "bottom")
  await d.focus(".jot-sheet-grip")
  await d.key("ArrowUp")
  await sleep(500)
  check("drawer: the grip's arrow keys move to the next snap point", (await attr(dr, "data-snap-point")) === "0.9")
  await d.key("Escape")
  await sleep(300)

  // ------------------------------------------------------------------ tooltip
  await render(`row
  tooltip "Copy link" > popup :above
    button "Copy" !copy
  tooltip "Delete forever"
    button icon:trash !del
  tooltip "Anyone with the link can view"
  tooltip "Rebuilt 4 minutes ago"
    badge "Live"`)
  const tip = ".jot-tooltip-root ui-tooltip-content"
  check("tooltip: role tooltip, hidden until asked", (await attr(tip, "role")) === "tooltip" && !(await isOpen(tip)))
  await d.hover(".jot-tooltip-root ui-tooltip-trigger .jot-btn")
  await sleep(900)
  check("tooltip: hovering opens it (pointer)", await isOpen(tip))
  check("tooltip: describes its labelled child", (await attr(".jot-tooltip-root ui-tooltip-trigger .jot-btn", "aria-describedby")) === (await attr(tip, "id")))
  check("tooltip: `> popup :above` asks for the top side", (await attr(tip, "side")) === "top")
  check("tooltip: at the viewport's top edge it flips below", (await attr(tip, "data-side")) === "bottom")
  await d.key("Escape")
  check("tooltip: Escape closes it", !(await isOpen(tip)))
  await d.mouse("mouseMoved", 600, 700)
  await d.focus(".jot-tip-host .jot-btn")
  await sleep(200)
  check("tooltip: an icon button gets the text as its name and its tip", (await label()) === "Delete forever" && (await ev<number>(`document.querySelectorAll(".jot-tip-host ui-tooltip-content[data-open]").length`)) === 1)
  await d.key("Enter")
  check("tooltip: the wrapped button still fires", (await fired("del")) === 1)
  await d.focus(".jot-tip-info")
  await sleep(200)
  check("tooltip: alone, an info button holds the hint (keyboard focus)", (await ev<boolean>(`[...document.querySelectorAll("ui-tooltip-content[data-open]")].some(c => c.textContent === "Anyone with the link can view")`)) && (await label()) === "More info")
  await d.key("Tab")
  await sleep(200)
  check("tooltip: a child that can't take focus gets a tab stop and a name", (await d.active())?.label === "Live" && (await ev<boolean>(`[...document.querySelectorAll("ui-tooltip-content[data-open]")].some(c => c.textContent === "Rebuilt 4 minutes ago")`)))

  // ------------------------------------------------------------------ hovercard
  await render(`text "Reply from"
hovercard "Ada Lovelace" href:"#" !profile
  text "Analyst · London"`)
  const hc = "ui-hover-card-content"
  await d.hover(".jot-hovercard-link")
  await sleep(1100)
  check("hovercard: resting the pointer on the link opens the card", (await isOpen(hc)) && (await ev<string>(`document.querySelector("ui-hover-card-content").textContent`)).includes("Analyst"))
  await d.key("Escape")
  check("hovercard: Escape closes it", !(await isOpen(hc)))
  await d.mouse("mouseMoved", 600, 700)
  await sleep(300)
  await ev(`document.body.tabIndex = -1; document.body.focus()`)
  await d.key("Tab")
  await sleep(1100)
  check("hovercard: keyboard focus opens it after the delay", await isOpen(hc))
  await d.key("Enter")
  check("hovercard: the link stays a link (Enter follows it, !profile fires)", (await d.active())?.tag === "a" && (await fired("profile")) === 1)

  // ------------------------------------------------------------------ toast
  await render(`toast #saved "Saved" "Your changes are live" tone:positive
toast #archived "Archived 3 threads" action:"Undo" !undo
row
  button "Save" set:#saved
  button "Archive" set:#archived`)
  await ev(`window.__notes = []; jot.renderer.hooks.notify = (n) => window.__notes.push(n)`)
  check("toast: nothing shows while #saved is false", (await ev<number>(`document.querySelectorAll("ui-toast").length`)) === 0)
  await d.click(".jot-row .jot-btn")
  await sleep(300)
  check("toast: #saved true shows it (pointer), then resets #saved", (await ev<string>(`document.querySelector("ui-toast")?.textContent ?? ""`)).includes("Your changes are live") && (await st()).saved === false)
  check("toast: tone:positive is a success toast", (await attr("ui-toast", "data-type")) === "success")
  check("toast: the host hears it (r.hooks.notify)", (await ev<string>(`JSON.stringify(window.__notes)`)) === JSON.stringify([{ kind: "toast", text: "Saved: Your changes are live", tone: "positive" }]))
  check("toast: the region is a Notifications landmark", (await attr("ui-toast-region", "aria-label")) === "Notifications")
  await d.focus(".jot-row .jot-btn:nth-child(2)")
  await d.key("Enter")
  await sleep(300)
  check("toast: a second one stacks in front (keyboard)", (await ev<number>(`document.querySelectorAll("ui-toast").length`)) === 2 && (await ev<string>(`document.querySelector("ui-toast[data-front]")?.textContent ?? ""`)).includes("Archived"))
  await d.click("ui-toast[data-front] ui-toast-action .jot-btn")
  await sleep(300)
  check("toast: its action button sends !undo", (await fired("undo")) === 1)
  const live = () => ev<number>(`document.querySelectorAll("ui-toast:not([data-ending-style])").length`)
  const before6 = await live()
  await d.focus(".jot-row .jot-btn")
  await d.key("F6")
  await sleep(150)
  const inRegion = await ev<boolean>(`!!document.activeElement?.closest("ui-toast-region")`)
  await d.key("Escape")
  await sleep(500)
  const after6 = await live()
  check("toast: F6 moves into the region, Escape dismisses the focused toast", inRegion && before6 >= 1 && after6 === before6 - 1, `${inRegion} ${before6} → ${after6}`)
  await d.click(".jot-row .jot-btn")
  await sleep(300)
  await d.click("ui-toast ui-toast-close .jot-btn")
  await sleep(500)
  check("toast: the × dismisses it (pointer)", (await ev<number>(`document.querySelectorAll("ui-toast:not([data-ending-style])").length`)) === 0)
  await render(`text "fresh"`)
  await sleep(50)
  check("toast: the region leaves with the widget", (await ev<number>(`document.querySelectorAll("ui-toast-region").length`)) === 0)

  // ------------------------------------------------------------------ accordion
  await render(`accordion #open =Shipping !toggle
  item "Shipping" "3-5 days"
    text "Ships fast"
  item "Returns"
    text "30 days"
  item "Warranty" disabled:true
    text "Two years"`)
  const trig = (i: number) => `.jot-acc-item:nth-child(${i}) .jot-acc-trigger`
  check("accordion: `=Shipping` opens Shipping", JSON.stringify((await st()).open) === '"Shipping"' && (await attr(trig(1), "aria-expanded")) === "true")
  check("accordion: triggers sit in headings, panels are regions labelled by them", (await ev<boolean>(`!!document.querySelector(".jot-acc-item h3 .jot-acc-trigger")`)) && (await attr(".jot-acc-panel", "role")) === "region")
  await d.click(trig(2))
  check("accordion: a click opens Returns and closes Shipping (single)", JSON.stringify((await st()).open) === '["Returns"]' && (await attr(trig(1), "aria-expanded")) === "false")
  await d.focus(trig(2))
  await d.key("Enter")
  check("accordion: Enter closes it (keyboard)", JSON.stringify((await st()).open) === "[]")
  await d.key("Tab")
  check("accordion: Tab moves to the next trigger", (await d.active())?.label.startsWith("Warranty"))
  await d.key(" ")
  check("accordion: a disabled item doesn't open", JSON.stringify((await st()).open) === "[]" && (await attr(trig(3), "aria-disabled")) === "true")
  check("accordion: each change fires !toggle with the open list", (await fired("toggle")) === 2)
  await render(`accordion #faq multiple
  item "A"
    text "a"
  item "B"
    text "b"`)
  await d.click(trig(1))
  await d.click(trig(2))
  check("accordion: `multiple` keeps several open", JSON.stringify((await st()).faq) === '["A","B"]')
  await ev(`jot.renderer.setState("faq", ["B"])`)
  await d.frames(2)
  check("accordion: #faq set from outside closes A", (await attr(trig(1), "aria-expanded")) === "false" && (await attr(trig(2), "aria-expanded")) === "true")

  // ------------------------------------------------------------------ collapsible
  await render(`collapsible #more "Show details" !more
  text "Details here"`)
  check("collapsible: closed, its body hidden", (await st()).more === false && (await attr(".jot-coll-trigger", "aria-expanded")) === "false" && (await ev<boolean>(`document.querySelector(".jot-coll-panel").hidden !== false`)))
  await d.click(".jot-coll-trigger")
  check("collapsible: a click opens it (pointer)", (await st()).more === true && (await attr(".jot-coll-trigger", "aria-expanded")) === "true")
  check("collapsible: the trigger controls the panel", (await attr(".jot-coll-trigger", "aria-controls")) === (await attr(".jot-coll-panel", "id")))
  await d.focus(".jot-coll-trigger")
  await d.key(" ")
  check("collapsible: Space closes it (keyboard), !more fired twice", (await st()).more === false && (await fired("more")) === 2)

  // ------------------------------------------------------------------ carousel
  await render(
    `carousel @shots #page "Featured places" !slide
  col pad:4
    text ^title`,
    { shots: [{ id: "a", title: "Lisbon" }, { id: "b", title: "Porto" }, { id: "c", title: "Sintra" }] },
  )
  check("carousel: one slide per row, a named carousel region", (await ev<number>(`document.querySelectorAll("ui-carousel-item").length`)) === 3 && (await attr("ui-carousel", "aria-label")) === "Featured places" && (await attr("ui-carousel", "aria-roledescription")) === "carousel")
  check("carousel: slides are groups labelled by position", (await attr("ui-carousel-item", "aria-label")) === "1 of 3" || (await attr("ui-carousel-item", "aria-roledescription")) === "slide")
  await d.click(".jot-car-next .jot-btn")
  await sleep(600)
  check("carousel: Next pages (pointer) → #page 2, !slide", (await st()).page === 2 && (await lastEvent("slide"))?.value === 2)
  await d.focus("ui-carousel-viewport")
  await d.key("ArrowRight")
  await sleep(600)
  check("carousel: ArrowRight in the slides pages (keyboard)", (await st()).page === 3)
  await d.key("Home")
  await sleep(600)
  check("carousel: Home goes to the first", (await st()).page === 1)
  await d.click(".jot-car-dot:nth-child(3) button")
  await sleep(600)
  check("carousel: an indicator picks its page; indicators are tabs", (await st()).page === 3 && (await attr(".jot-car-dot:nth-child(3) button", "aria-selected")) === "true" && (await attr(".jot-car-dots", "role")) === "tablist")
  await ev(`jot.renderer.store.set("shots", [...jot.renderer.store.get("shots"), { id: "d", title: "Algarve" }])`)
  await d.frames(3)
  check("carousel: a new row adds a slide and an indicator", (await ev<number>(`document.querySelectorAll("ui-carousel-item").length`)) === 4 && (await ev<number>(`document.querySelectorAll(".jot-car-dot").length`)) === 4)
  await render(`carousel #p2 "Auto" play:1 loop
  text "One"
  text "Two"`)
  await sleep(1800)
  check("carousel: `play:1` rotates on its own", (await st()).p2 === 2 || (await ev<number>(`document.querySelector("ui-carousel").page`)) === 2)
  await d.click(".jot-car-play .jot-btn")
  check("carousel: the play toggle stops rotation", (await ev<boolean>(`document.querySelector("ui-carousel").playing`)) === false && (await attr(".jot-car-play .jot-btn", "aria-label")) === "Start slide rotation")

  // ------------------------------------------------------------------ nav
  await render(`nav "Main"
  item "Products"
    link "Analytics" "Dashboards" href:"#" !analytics
    link "Automation" "Flows" href:"#"
  item "Resources"
    link "Docs" href:"#"
  link "Pricing" href:"#" !pricing`)
  const navTop = (i: number) => `ui-navigation-menu-item:nth-child(${i}) .jot-nav-top`
  check("nav: a named navigation landmark with a list", (await attr("ui-navigation-menu", "aria-label")) === "Main" && (await ev<string>(`document.querySelector("ui-navigation-menu").getAttribute("role") ?? document.querySelector("ui-navigation-menu").tagName`)) !== null && (await attr("ui-navigation-menu-list", "role")) === "list")
  await d.focus(navTop(1))
  await d.key("Enter")
  check("nav: Enter opens the flyout (keyboard)", (await attr(navTop(1), "aria-expanded")) === "true" && (await isOpen("ui-navigation-menu-item:nth-child(1) ui-navigation-menu-content")))
  await d.key("ArrowDown")
  check("nav: ArrowDown moves into the links", (await d.active())?.label.startsWith("Analytics"))
  await d.key("ArrowDown")
  check("nav: arrows move between links", (await d.active())?.label.startsWith("Automation"))
  await d.key("Escape")
  check("nav: Escape closes it, focus back on its trigger", (await attr(navTop(1), "aria-expanded")) === "false" && (await d.active())?.label.startsWith("Products"))
  await d.key("ArrowRight")
  check("nav: ArrowRight moves to the next top item", (await d.active())?.label.startsWith("Resources"))
  await d.hover(navTop(1))
  await sleep(500)
  check("nav: hovering a trigger opens its flyout (pointer)", (await attr(navTop(1), "aria-expanded")) === "true")
  await d.click('ui-navigation-menu-link a.jot-nav-link')
  check("nav: a link press fires !analytics", (await fired("analytics")) === 1)
  await d.click(navTop(3))
  check("nav: a top-level link fires !pricing", (await fired("pricing")) === 1)
  check("nav: the flyout follows `> popup` placement (bottom by default)", (await attr("ui-navigation-menu-content", "side")) === "bottom")

  // ------------------------------------------------------------------ menubar
  await render(`menubar "Editor" !menu
  menu "File"
    item "New" shortcut:"⌘N" !new
    divider
    item "Export"
      item "PDF" !pdf
  menu "Edit"
    item "Undo" !undo
  menu "View"
    checkbox #wrap "Word wrap"`)
  check("menubar: role menubar, named", (await attr("ui-menubar", "role")) === "menubar" && (await attr("ui-menubar", "aria-label")) === "Editor")
  check("menubar: one Tab stop", (await ev<number>(`[...document.querySelectorAll(".jot-bar-trigger")].filter(b => b.tabIndex === 0).length`)) === 1)
  await d.focus(".jot-bar-trigger")
  await d.key("ArrowRight")
  check("menubar: ArrowRight moves to Edit", (await label()) === "Edit")
  await d.key("ArrowLeft")
  await d.key("ArrowDown")
  check("menubar: ArrowDown opens File on its first item", (await d.active())?.label.startsWith("New") && (await d.active())?.role === "menuitem")
  await d.key("ArrowRight")
  check("menubar: ArrowRight in an open menu opens the next menu", (await d.active())?.label.startsWith("Undo"))
  await d.key("Enter")
  check("menubar: Enter picks an item: !undo and the bar's !menu", (await fired("undo")) === 1 && (await lastEvent("menu"))?.value === "Edit › Undo")
  await d.click(".jot-bar-menu:nth-child(1) .jot-bar-trigger")
  await d.hover("ui-menu-sub-trigger")
  await sleep(350)
  await d.click("ui-menu-sub-content ui-menu-item")
  check("menubar: a submenu item fires (pointer)", (await fired("pdf")) === 1)
  await d.click(".jot-bar-menu:nth-child(3) .jot-bar-trigger")
  await d.click("ui-menu-checkbox-item")
  check("menubar: a checkbox item sets its #id", (await st()).wrap === true)
  await d.click(".jot-bar-menu:nth-child(1) .jot-bar-trigger")
  check("menubar: a click opens a menu", await isOpen(".jot-bar-menu:nth-child(1) ui-menu-content"))
  await d.key("Escape")
  check("menubar: Escape closes it", !(await isOpen(".jot-bar-menu:nth-child(1) ui-menu-content")))

  // ------------------------------------------------------------------ toolbar
  await render(`toolbar "Formatting"
  toggle #bold icon:code label:"Bold"
  divider
  button icon:copy label:"Copy" !copy
  button "Share" icon:send !share`)
  check("toolbar: role toolbar, named, with a separator", (await attr("ui-toolbar", "role")) === "toolbar" && (await attr("ui-toolbar", "aria-label")) === "Formatting" && (await attr("ui-toolbar-separator", "role")) === "separator")
  check("toolbar: one Tab stop", (await ev<number>(`[...document.querySelectorAll("ui-toolbar button")].filter(b => b.tabIndex === 0).length`)) === 1)
  await d.focus("ui-toolbar button")
  await d.key("ArrowRight")
  check("toolbar: ArrowRight skips the separator to Copy", (await label()) === "Copy")
  await d.key("End")
  check("toolbar: End goes to the last", (await label()) === "Share")
  await d.key("Home")
  await d.key(" ")
  check("toolbar: Space presses the toggle (keyboard)", (await st()).bold === true)
  await d.click("ui-toolbar ui-toolbar-button:nth-of-type(2) .jot-btn")
  check("toolbar: a click presses Share (pointer)", (await fired("share")) === 1)
  check("toolbar: an icon+label button keeps its label visible", (await ev<number>(`document.querySelector("ui-toolbar ui-toolbar-button:nth-of-type(2) .jot-btn").getBoundingClientRect().width`)) > 50)

  // ------------------------------------------------------------------ scroll
  await render(`scroll "Log" h:[120px]
${Array.from({ length: 24 }, (_, i) => `  text "Line ${i}"`).join("\n")}`)
  const vp = "ui-scroll-area-viewport"
  check("scroll: a named region that overflows its 120px", (await attr(vp, "role")) === "region" && (await attr(vp, "aria-label")) === "Log" && (await ev<number>(`document.querySelector("ui-scroll-area").getBoundingClientRect().height`)) === 120)
  await d.focus(vp)
  await d.key("PageDown")
  await sleep(300)
  const afterKey = await ev<number>(`document.querySelector("ui-scroll-area-viewport").scrollTop`)
  check("scroll: PageDown scrolls it (keyboard)", afterKey > 40)
  const c = await d.center(vp)
  await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: c.x, y: c.y, deltaX: 0, deltaY: 200 })
  await sleep(400)
  check("scroll: the wheel scrolls it (pointer)", (await ev<number>(`document.querySelector("ui-scroll-area-viewport").scrollTop`)) > afterKey)
  await d.hover(vp)
  check("scroll: the custom vertical scrollbar shows on hover", await ev<boolean>(`document.querySelector('ui-scroll-area-scrollbar[orientation="vertical"]').hasAttribute("data-visible")`))
  const top0 = await ev<number>(`document.querySelector("ui-scroll-area-viewport").scrollTop`)
  await d.drag('ui-scroll-area-scrollbar[orientation="vertical"] ui-scroll-area-thumb', { dx: 0, dy: -40 })
  check("scroll: dragging the thumb scrolls back up", (await ev<number>(`document.querySelector("ui-scroll-area-viewport").scrollTop`)) < top0)

  // ------------------------------------------------------------------ split
  await render(`split #layout h:[200px] !resize
  pane "Files" size:30 min:20
    text "page.tsx"
  pane "Editor"
    text "code"`)
  const hd = "ui-resizable-handle"
  check("split: a window splitter (separator) at 30%", (await attr(hd, "role")) === "separator" && (await attr(hd, "aria-valuenow")) === "30" && (await attr(hd, "aria-label")) === "Resize Files")
  await d.focus(hd)
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  check("split: arrow keys resize (keyboard) → #layout, !resize", JSON.stringify((await st()).layout) === "[32,68]" && (await fired("resize")) === 2)
  await d.key("Home")
  check("split: Home stops at the pane's min:20", (await attr(hd, "aria-valuenow")) === "20")
  await d.drag(hd, { dx: 200, dy: 0 })
  const lay = (await st()).layout as number[]
  check("split: dragging the handle resizes (pointer)", Array.isArray(lay) && lay[0] > 30, JSON.stringify(lay))
  check("split: the panes stay filled to 100%", Math.round(lay[0] + lay[1]) === 100)

  // ------------------------------------------------------------------ the vocabulary
  const names = ["dialog", "alert", "drawer", "tooltip", "hovercard", "toast", "accordion", "collapsible", "carousel", "nav", "menubar", "toolbar", "scroll", "split"]
  const vocab = await ev<Record<string, any>>(`(async () => { const m = await import("/src/lang/vocab/index.ts"); const out = {}; for (const n of ${JSON.stringify([...names, "pane"])}) { const c = m.COMPONENTS[n]; out[n] = c && { sdk: c.sdk, family: c.family, swift: !!c.platforms?.swiftui, gpui: m.componentPlatforms(n).gpui?.[0], doc: c.doc } }; return out })()`)
  const bad = names.filter((n) => !vocab[n] || !vocab[n].sdk || vocab[n].family !== "overlays" || !vocab[n].swift || vocab[n].gpui !== "native" || !/`[a-z]+ [^`]*`/.test(vocab[n].doc))
  check("vocab: every overlays entry has its UI SDK element, platform notes and a usage line", bad.length === 0, bad.join(","))
  check("vocab: pane is documented with a usage line", !!vocab.pane && /`pane /.test(vocab.pane.doc))
  const reg = await ev<string[]>(`import("/src/render/web/index.ts").then(m => m.registeredComponents())`)
  check("vocab: every name has a web component", [...names, "pane"].every((n) => reg.includes(n)), names.filter((n) => !reg.includes(n)).join(","))

  // ------------------------------------------------------------------ every prefix of every gallery block renders
  const gallery = readFileSync(new URL("../../src/gallery/overlays.jot", import.meta.url), "utf8")
  const blocks = gallery.split(/^(?=\/\/ --- )/m).filter((b) => b.startsWith("// ---"))
  const prefixes: string[] = []
  const streams: string[][] = []
  for (const b of blocks) {
    const lines = b.split("\n")
    const stream: string[] = []
    for (let i = 1; i <= lines.length; i++) {
      const last = lines[i - 1]
      if (last.length > 4) stream.push(lines.slice(0, i - 1).concat(last.slice(0, Math.ceil(last.length / 2))).join("\n"))
      stream.push(lines.slice(0, i).join("\n"))
    }
    prefixes.push(...stream)
    streams.push(stream)
  }
  const before = d.logs().filter((l) => l.startsWith("exception")).length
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
  check(`gallery: ${blocks.length} blocks, ${prefixes.length} prefixes render fresh without throwing`, broken.length === 0, broken.slice(0, 3).join(" | "))
  const streamed = await ev<string[]>(`(async () => {
    const bad = []
    for (const s of ${JSON.stringify(streams)}) {
      jot.render("")
      for (const p of s) {
        try { jot.render(p, { keep: true, final: false }) } catch (e) { bad.push(p.split("\\n").at(-1) + " :: " + e.message); continue }
        await new Promise(r => requestAnimationFrame(r))
        const b = document.querySelector(".jot-broken")
        if (b) bad.push(p.split("\\n").at(-1) + " :: " + b.textContent)
      }
    }
    return bad
  })()`)
  check("gallery: every block streamed line by line into one widget rebuilds without throwing", streamed.length === 0, streamed.slice(0, 3).join(" | "))
  const exceptions = d.logs().filter((l) => l.startsWith("exception")).slice(before)
  check("gallery: no uncaught exceptions while streaming", exceptions.length === 0, exceptions.slice(0, 2).join(" | "))
  await render(`text "end"`)
  await sleep(50)
  check("gallery: no popup, backdrop or toast region left behind", (await ev<number>(`document.querySelectorAll("ui-toast-region, ui-dialog-content[data-open], ui-drawer-content[data-open]").length`)) === 0)
} finally {
  await d.close()
}
done()
