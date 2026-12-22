// Core fixes, each operated for real in headless Chrome: the card subtitle and the input's icon wrapper,
// plain Enter vs Cmd/Ctrl+Enter, updaters that end with their node, the `final` compile option, the icon set,
// `tip:` on any element (the prop-wrapper registry), aria-haspopup and a toggled dialog's events, a
// component's own error channel, default seeding, and the trait lifecycle hooks (connected, owned children,
// claimed style). Run: bun tests/web/core-fixes.check.ts (JOT_URL picks the server).
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

const d = await Driver.open({ width: 1000, height: 800 })
const q = (s: string) => JSON.stringify(s)
const ev = <T = any>(js: string) => d.eval<T>(js)
const box = (sel: string) => ev<{ x: number; y: number; w: number; h: number; r: number; b: number } | null>(`(() => { const e = document.querySelector(${q(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom } })()`)
const css = (sel: string, prop: string) => ev<string>(`getComputedStyle(document.querySelector(${q(sel)})).getPropertyValue(${q(prop)})`)
const events = async (action: string) => (await d.events()).filter((e) => e.action === action)
const render = async (src: string, opts: { data?: Record<string, unknown[]>; keep?: boolean; final?: boolean } = {}) => {
  await d.render(src, opts)
  await d.frames(2)
}

try {
  // A prop follows the same state on a native input and inside the SDK textarea.
  await render('switch #lock "Lock" =on\ninput #i readonly:#lock\ntextarea #t readonly:#lock')
  const locked = (on: boolean) => ev<boolean>(`[...document.querySelectorAll(".jot-input")].filter(e => e.readOnly === ${on}).length === 2`)
  check("readonly: both fields start locked", await locked(true))
  await d.click("ui-switch")
  check("readonly: both unlock without rebuilding", await locked(false))

  await render('row w:[400px] gap:0\n  col w:[1px] h:[20px]\n  divider vertical\n  text "a"')
  const rule = await box(".jot-divider")
  check("a fixed width isn't a growing column", (await box(".jot-col"))?.w === 1)
  check("a vertical divider stretches down the row", !!rule && rule.w <= 1 && rule.w > 0 && rule.h >= 20)
  await render("row @bars w:[400px] gap:0\n  col w:^w h:[10px]", { data: { bars: [{ w: "[50%]" }, { w: "[25%]" }] } })
  check("a repeated child's percentages are of the row", await ev(`[...document.querySelectorAll(".jot-col")].map(e => e.offsetWidth).join() === "200,100"`))

  await render('text #n\ncaption #n fmt:1\nslider #n 0..9 =5 "N"')
  const figures = () => ev<string>(`[...document.querySelectorAll(".jot-text,.jot-caption")].map(e => e.textContent).join()`)
  check("a bare #id reads state, including with fmt:", (await figures()) === "5,5.0")
  await d.eval('jot.renderer.setState("n", 0)')
  await d.frames()
  check("a bare #id follows state to zero", (await figures()) === "0,0.0")

  // ------------------------------------------------------------------ 1. card subtitle
  await render(`col w:[480px]\n  card "Stays" "3 nights in Lisbon"\n    text "Body"\n  card "Plain"\n    text "Body"`)
  const t1 = await box(".jot-card:nth-child(1) .jot-card-title")
  const s1 = await box(".jot-card:nth-child(1) .jot-card-sub")
  const c1 = await box(".jot-card:nth-child(1)")
  const t2 = await box(".jot-card:nth-child(2) .jot-card-title")
  const c2 = await box(".jot-card:nth-child(2)")
  check("card sub: under the title, inside the head", !!s1 && !!t1 && s1.y >= t1.b - 1 && s1.b <= (await box(".jot-card:nth-child(1) .jot-card-head"))!.b, JSON.stringify({ t1, s1 }))
  check("card sub: smaller than the title", parseFloat(await css(".jot-card-sub", "font-size")) < parseFloat(await css(".jot-card-title", "font-size")))
  check("card sub: muted (the fg-3 ink), no margins", (await css(".jot-card-sub", "color")) === (await ev<string>(`(() => { const p = document.createElement("span"); p.style.color = "var(--fg-3)"; document.querySelector(".jot-root").append(p); const c = getComputedStyle(p).color; p.remove(); return c })()`)) && (await css(".jot-card-sub", "margin-top")) === "0px")
  check("card sub: the title sits where it does without one (no reflow)", !!t1 && !!t2 && Math.abs(t1.y - c1!.y - (t2.y - c2!.y)) < 0.5 && Math.abs(t1.x - t2.x) < 0.5 && Math.abs(t1.h - t2.h) < 0.5, JSON.stringify({ a: t1!.y - c1!.y, b: t2!.y - c2!.y }))
  check("card head: one band (the title has no border of its own)", (await css(".jot-card-title", "border-bottom-width")) === "0px" && (await css(".jot-card-head", "border-bottom-width")) === "1px")

  // ------------------------------------------------------------------ 2. input with an icon
  await render(`col w:[480px]\n  input #q "Search" icon:search\n  field "Email"\n    input #e "you@x.com" icon:mail\n  row\n    field "Name"\n      input #n "Name" icon:user`)
  const inp = await box(".jot-col > .jot-input-wrap .jot-input")
  const ic = await box(".jot-col > .jot-input-wrap .jot-icon")
  check("input icon: inside the input, at its start", !!inp && !!ic && ic.x > inp.x && ic.r < inp.x + 40 && ic.y > inp.y && ic.b < inp.b, JSON.stringify({ inp, ic }))
  check("input icon: the text starts after the icon", parseFloat(await css(".jot-col > .jot-input-wrap .jot-input", "padding-left")) >= ic!.r - inp!.x)
  check("input icon: the wrapped input fills its column", Math.abs(inp!.w - (await box(".jot-col"))!.w) < 1, `${inp!.w}`)
  const fin = await box(".jot-ffield .jot-input")
  const ff = await box(".jot-ffield")
  check("input icon: inside a field the input fills the field", !!fin && !!ff && Math.abs(fin.w - ff.w) < 1, JSON.stringify({ fin, ff }))
  const rowField = await box(".jot-row .jot-ffield")
  check("input icon: a field in a row grows (the input fills it)", !!rowField && rowField.w > 300 && Math.abs((await box(".jot-row .jot-ffield .jot-input"))!.w - rowField.w) < 1, JSON.stringify(rowField))

  // ------------------------------------------------------------------ 3. Enter vs Cmd/Ctrl+Enter
  await render(`input #msg "Message" !search\nbutton "Send" +shortcut key:"mod+enter" !send`)
  await ev(`(() => { window.__keys = []; document.addEventListener("keydown", e => { if (e.key === "Enter") __keys.push({ meta: e.metaKey, ctrl: e.ctrlKey, prevented: e.defaultPrevented }) }) })()`)
  await d.focus(".jot-input")
  await d.type("hi")
  await d.key("Enter")
  check("plain Enter: fires the input's !search", (await events("search")).length === 1 && (await events("search"))[0].value === "hi")
  check("plain Enter: handled (default prevented)", (await ev<any[]>("__keys")).at(-1)?.prevented === true)
  const mac = await ev<boolean>(`/Mac|iPhone|iPad/.test(navigator.platform)`)
  await d.key("Enter", mac ? { meta: true } : { ctrl: true })
  const k = (await ev<any[]>("__keys")).at(-1)
  check("Cmd/Ctrl+Enter: doesn't fire the input's own action", (await events("search")).length === 1)
  check("Cmd/Ctrl+Enter: reaches a page shortcut (the +shortcut button's !send)", (await events("send")).length === 1, JSON.stringify(await d.events()))
  await render(`input #msg2 "Message" !search`)
  await ev(`(() => { window.__keys = []; document.addEventListener("keydown", e => { if (e.key === "Enter") __keys.push({ prevented: e.defaultPrevented }) }) })()`)
  await d.focus(".jot-input")
  await d.key("Enter", mac ? { meta: true } : { ctrl: true })
  check("Cmd/Ctrl+Enter: bubbles to the document untouched", (await ev<any[]>("__keys")).at(-1)?.prevented === false && (await events("search")).length === 0, JSON.stringify(k))

  // ------------------------------------------------------------------ 4. updaters end with their node
  const doc = (i: number) => `card "Run ${i}"\n  slider #s 0..10 =3\n  text "tick ${i} {#s}"\n  row\n    badge "b${i}"\n    switch #on "On"\n  list @rows\n    text ^name`
  const rows = [{ id: "a", name: "A" }, { id: "b", name: "B" }]
  await render(doc(0), { data: { rows } })
  const base = await ev<number>("jot.renderer.updaterCount()")
  for (let i = 1; i <= 25; i++) await ev(`jot.render(${q(doc(i))}, { keep: true, data: ${JSON.stringify({ rows })} }), 1`)
  await d.frames(2)
  const after = await ev<number>("jot.renderer.updaterCount()")
  check("watch: re-rendering 25 times keeps the updaters flat", after <= base, `${base} -> ${after}`)
  // streaming: every prefix into one widget, then the whole
  const full = doc(99)
  await render("")
  for (let i = 1; i <= full.length; i += 3) await ev(`jot.render(${q(full.slice(0, i))}, { keep: true, final: false, data: ${JSON.stringify({ rows })} }), 1`)
  await ev(`jot.render(${q(full)}, { keep: true, data: ${JSON.stringify({ rows })} }), 1`)
  await d.frames(2)
  const streamed = await ev<number>("jot.renderer.updaterCount()")
  await render(full, { data: { rows } })
  const fresh = await ev<number>("jot.renderer.updaterCount()")
  check("watch: streaming a widget in leaves as many updaters as drawing it at once", streamed <= fresh, `${streamed} vs ${fresh}`)
  await ev(`jot.renderer.setState("s", 7)`)
  await d.frames(2)
  check("watch: the live updaters still update", (await ev<string>(`document.querySelector(".jot-root [data-type=text]").textContent`)).includes("7"))

  // ------------------------------------------------------------------ 5. final
  const clip = "https://example.com/clip.mp4"
  await render(`video "Clip" src:"${clip}"`)
  check("final: a last line with no newline is whole (the video loads at once)", (await ev<string | null>(`document.querySelector("video").getAttribute("src")`)) === clip)
  await render(`video "Clip" src:"${clip}"`, { final: false })
  check("final: while streaming, the last line waits (no src yet)", (await ev<string | null>(`document.querySelector("video").getAttribute("src")`)) === null)
  check("final: the streamed last line is drawn partial", await d.exists(".jot-partial"))
  const sales = [{ month: "Jan", sales: 3 }, { month: "Feb", sales: 5 }]
  await render(`bars @sales x:month y:revenue`, { data: { sales } })
  let errs = await d.settledErrors(6000, 800)
  check("final: a chart on the last line reports its error", errs.some((e: any) => e.block === "chart" && /revenue/.test(e.message)), JSON.stringify(errs))
  await render(`bars @sales x:month y:revenue`, { data: { sales }, final: false })
  errs = await d.settledErrors(6000, 800)
  check("final: a half-written chart line isn't an error yet", errs.length === 0, JSON.stringify(errs))

  // ------------------------------------------------------------------ 6. icons
  const names = ["folder", "file", "chevron-left", "mail", "phone", "lock", "download", "upload", "share", "refresh", "warning", "error", "home", "cart", "volume", "visibility", "calendar", "next", "prev"]
  await render(names.map((n) => `icon ${n}`).join("\n") + "\nicon not-an-icon")
  const ds = await ev<string[]>(`[...document.querySelectorAll(".jot-root svg.jot-icon path")].map(p => p.getAttribute("d"))`)
  const fallback = ds.at(-1)
  const missing = names.filter((_, i) => !ds[i] || ds[i] === fallback)
  check("icons: every common name draws its own icon (none falls back)", missing.length === 0, missing.join(", "))
  check("icons: drawn on the uniform grid and stroke", await ev<boolean>(`[...document.querySelectorAll(".jot-root svg.jot-icon")].every(s => s.getAttribute("viewBox") === "0 0 24 24" && s.getAttribute("stroke-width") === "1.75")`))

  // ------------------------------------------------------------------ 7. tip: on any element
  await render(`row\n  stat "Revenue" "$12.4k" tip:"Last 30 days"\n  button icon:copy tip:"Copy link" !copy\n  button "Save" tip:"Saves a draft"`)
  check("tip: wraps any element in a tooltip (its element keeps its key)", await ev<boolean>(`!!document.querySelector("ui-tooltip.jot-tip-wrap > ui-tooltip-trigger > [data-type=stat]")`))
  check("tip: the wrapper doesn't change the layout (display: contents)", (await css("ui-tooltip.jot-tip-wrap", "display")) === "contents")
  check("tip: a stat that can't take focus gets a tab stop and a name", (await ev<number>(`document.querySelector("[data-type=stat]").tabIndex`)) === 0 && (await ev<string>(`document.querySelector("[data-type=stat]").getAttribute("aria-label")`)).includes("Revenue"))
  await d.hover("[data-type=stat]")
  await Bun.sleep(900)
  check("tip: hovering shows it", await ev<boolean>(`[...document.querySelectorAll("ui-tooltip-content")].some(c => c.hasAttribute("data-open") && c.textContent === "Last 30 days")`))
  await d.mouse("mouseMoved", 5, 700)
  await Bun.sleep(400)
  check("tip: an icon button isn't wrapped twice; the tip is its tooltip and its name", (await ev<number>(`(() => { let n = 0; for (let e = document.querySelector(".jot-btn-icon"); e; e = e.parentElement) if (e.localName === "ui-tooltip") n++; return n })()`)) === 1 && (await ev<string>(`document.querySelector(".jot-btn-icon").getAttribute("aria-label")`)) === "Copy link" && (await ev<string>(`document.querySelector(".jot-btn-icon").closest("ui-tooltip").querySelector("ui-tooltip-content").textContent`)) === "Copy link")
  await d.focus(".jot-btn-icon")
  await d.key("Tab")
  await Bun.sleep(900)
  check("tip: keyboard focus shows it", await ev<boolean>(`[...document.querySelectorAll("ui-tooltip-content")].some(c => c.hasAttribute("data-open") && c.textContent === "Saves a draft")`))
  await d.click(".jot-btn-icon")
  check("tip: the wrapped button still fires", (await events("copy")).length === 1)

  // ------------------------------------------------------------------ 8. aria-haspopup and a toggled dialog's events
  await render(`row\n  button "Edit" toggles:#edit\n  button "Help" toggles:#help\n  button "More" toggles:#more\n  button "Note" toggles:#note\ndialog #edit "Edit profile" !opened\n  text "Body"\npanel #help\n  text "Help"\nmenu #more "More"\n  item "Copy"\ncard #note +float\n  text "Note"`)
  const pop = (t: string) => ev<string | null>(`document.querySelector('[data-toggles="${t}"]').getAttribute("aria-haspopup")`)
  check("haspopup: a dialog target says dialog", (await pop("edit")) === "dialog")
  check("haspopup: a menu target says menu", (await pop("more")) === "menu")
  check("haspopup: a plain disclosure (a panel, a card) has none", (await pop("help")) === null && (await pop("note")) === null, `${await pop("help")} ${await pop("note")}`)
  await d.click('[data-toggles="edit"]')
  await Bun.sleep(150)
  check("toggles a dialog: it opens and fires its !opened with true", (await ev<boolean>(`document.querySelector("ui-dialog-content").hasAttribute("data-open")`)) && (await events("opened")).map((e) => e.value).join() === "true", JSON.stringify(await events("opened")))
  await ev(`jot.renderer.setState("edit", false)`)
  await Bun.sleep(150)
  check("toggles a dialog: closing it from the store fires !opened with false", (await events("opened")).map((e) => e.value).join() === "true,false", JSON.stringify(await events("opened")))
  await d.click('[data-toggles="edit"]')
  await Bun.sleep(150)
  await d.key("Escape")
  await Bun.sleep(150)
  check("toggles a dialog: a dismissal still fires once (no double event)", (await events("opened")).map((e) => e.value).join() === "true,false,true,false", JSON.stringify(await events("opened")))
  await render(`button "Edit" toggles:#e2\ndialog #e2 "Edit" ?open_edit\n  text "Body"`)
  await ev(`jot.setApprove(false)`)
  await d.click('[data-toggles="e2"]')
  await Bun.sleep(200)
  check("toggles a dialog: a ?hook is asked first; refused, it stays closed", (await d.events()).filter((e) => e.kind === "before").length === 1 && (await d.state()).e2 === false && !(await ev<boolean>(`document.querySelector("ui-dialog-content").hasAttribute("data-open")`)))
  await ev(`jot.setApprove(true)`)

  // ------------------------------------------------------------------ 9. a component's own errors
  await render(`card "Sales"\n  bars @nowhere x:month y:sales\n  video "Clip"\n  image alt:"Logo"\n  image src:"https://example.com/a.png" alt:"ok"`)
  errs = await d.settledErrors(8000, 3200)
  const byBlock = (b: string) => errs.find((e: any) => e.block === b) as any
  check("component error: a chart bound to a collection that doesn't exist", !!byBlock("bars") && /@nowhere/.test(byBlock("bars").message) && byBlock("bars").nodeLine === 2 && typeof byBlock("bars").nodeId === "string", JSON.stringify(errs))
  check("component error: a video with no src", !!byBlock("video") && /src/.test(byBlock("video").message) && byBlock("video").nodeLine === 3, JSON.stringify(errs))
  check("component error: an image with no src (and only that one)", errs.filter((e: any) => e.block === "image").length === 1 && byBlock("image").nodeLine === 4, JSON.stringify(errs))
  check("component error: it reaches the host on the block-error path", (await ev<any[]>("jot.escapeErrors")).some((e) => e.block === "video" && e.nodeLine === 3))
  check("component error: the video says what's wrong", await ev<boolean>(`!document.querySelector(".jot-media-fail").hidden && document.querySelector(".jot-media-fail").textContent.includes("No video source")`))
  await render(`data @sales\n  \`\`\`json\n  [{ "month": "Jan", "sales": 3 }]\n  \`\`\`\nbars @sales x:month y:sales\nvideo "Clip" src:"${clip}"`)
  errs = await d.settledErrors(8000, 3200)
  check("component error: none when the collection and the src are there", !errs.some((e: any) => e.block === "bars" || e.block === "video"), JSON.stringify(errs))
  await render(`bars @later x:month y:sales\n\`\`\`js\nset("later", [{ month: "Jan", sales: 3 }])\n\`\`\``)
  errs = await d.settledErrors(8000, 3200)
  check("component error: a collection logic fills isn't missing", !errs.some((e: any) => e.block === "bars"), JSON.stringify(errs))

  // ------------------------------------------------------------------ 10. default seeding
  await render(`pagination #page pages:5\ntext "page {#page}"`)
  check("seed: pagination starts on page 1", (await d.state()).page === 1)
  await ev(`jot.render(${q(`pagination #page pages:5\ntext "page {#page}"\ntext "more"`)}, { keep: true }), 1`)
  await d.frames(2)
  check("seed: a re-render (streaming) keeps the seeded page", (await d.state()).page === 1 && (await ev<string>(`document.querySelector("[data-type=text]").textContent`)) === "page 1", JSON.stringify(await d.state()))
  await render(`password #pw "Password" new required`)
  check("seed: a flag word isn't the value", (await d.state()).pw === "")
  await ev(`jot.render(${q(`password #pw "Password" new required\ntext "x"`)}, { keep: true }), 1`)
  await d.frames(2)
  check("seed: and it stays empty across a re-render", (await d.state()).pw === "" && (await ev<string>(`document.querySelector("input").value`)) === "")

  // ------------------------------------------------------------------ 11. trait lifecycle hooks
  await ev(`(async () => {
    // the registry module the page runs (its URL may carry Vite's update stamp)
    const url = performance.getEntriesByType("resource").map((e) => e.name).find((u) => u.includes("/src/render/web/core/registry.ts")) ?? "/src/render/web/core/registry.ts"
    const reg = await import(url)
    window.__probe = { attachConnected: [], connected: [], helper: [] }
    reg.registerElementTrait("probe", {
      attach(a) {
        __probe.attachConnected.push(a.el.isConnected)
        a.whenConnected(() => { __probe.helper.push(a.el.isConnected) })
        const mark = document.createElement("span")
        mark.className = "probe-own"
        a.own(mark)
        a.claimStyle("width")
        a.el.style.width = "77px"
      },
      connected(a) { __probe.connected.push(a.el.isConnected && document.contains(a.el)) },
    })
  })()`)
  const probe = (kids: string) => `slider #w 100..300 =150\nrow +probe w:#w\n${kids}`
  await render(probe(`  text "a"\n  text "b"`))
  const p = await ev<any>("__probe")
  check("connected: traits attach before the element is in the document", p.attachConnected[0] === false)
  check("connected: the hook runs once it's in the document", p.connected.length === 1 && p.connected[0] === true && p.helper.length === 1 && p.helper[0] === true, JSON.stringify(p))
  await ev(`jot.render(${q(probe(`  text "a"\n  text "c"\n  text "d"`))}, { keep: true }), 1`)
  await d.frames(2)
  check("owned children: reconcile keeps a trait's own child", (await ev<number>(`document.querySelectorAll("[data-type=row] > .probe-own").length`)) === 1 && (await ev<string>(`[...document.querySelectorAll("[data-type=row] > [data-type=text]")].map(e => e.textContent).join()`)) === "a,c,d")
  await ev(`jot.renderer.setState("w", 250)`)
  await d.frames(2)
  check("claimed style: a token doesn't write a property a trait claimed", (await ev<string>(`document.querySelector("[data-type=row]").style.width`)) === "77px")
  // no claim: a static token is written once, not again on every state change
  await render(`slider #v 0..10 =2\ncard "Box" w:[300px]\n  text "{#v}"`)
  await ev(`document.querySelector("[data-type=card]").style.width = "333px"`)
  await ev(`jot.renderer.setState("v", 9)`)
  await d.frames(2)
  check("style: a state change doesn't re-apply static tokens", (await ev<string>(`document.querySelector("[data-type=card]").style.width`)) === "333px")
  // the families on the hooks: +resizable owns its handles and claims the size
  await render(`slider #other 0..10 =1\ncard "Note" #size +resizable w:[280px]\n  text "Resize me"`)
  await d.focus(`[data-type=card] [data-resize-handle="e"]`)
  for (let i = 0; i < 4; i++) await d.key("ArrowRight")
  const w1 = (await box("[data-type=card]"))!.w
  await ev(`jot.renderer.setState("other", 8)`)
  await d.frames(2)
  check("+resizable: a resize survives a state change", w1 > 285 && Math.abs((await box("[data-type=card]"))!.w - w1) < 1, `${w1} -> ${(await box("[data-type=card]"))!.w}`)
  check("+resizable: its handles stay through a re-render", await ev<boolean>(`!!document.querySelector("[data-type=card] > .jot-resize-handles")`))
  const F = "\`\`\`"
  // ------------------------------------------------------------------ 12. steppers clamp (roast, bagels)
  await render(`button icon:minus label:"Fewer" dec:#n min:1 radius:full\ntext "{#n}" #n =2\nbutton icon:plus label:"More" inc:#n max:4 variant:outline`)
  for (let i = 0; i < 4; i++) await d.click('.jot-btn[aria-label="Fewer"]')
  check("stepper: dec stops at min:1", (await d.state()).n === 1, JSON.stringify(await d.state()))
  check("stepper: the button at its bound says so (aria-disabled, focus stays)", (await ev<string | null>(`document.querySelector('.jot-btn[aria-label="Fewer"]').getAttribute("aria-disabled")`)) === "true" && !(await ev<boolean>(`document.querySelector('.jot-btn[aria-label="Fewer"]').disabled`)))
  for (let i = 0; i < 5; i++) await d.click('.jot-btn[aria-label="More"]')
  check("stepper: inc stops at max:4, and Fewer is live again", (await d.state()).n === 4 && (await ev<string | null>(`document.querySelector('.jot-btn[aria-label="Fewer"]').getAttribute("aria-disabled")`)) === null)
  check("icon button: its look tokens reach the button inside the tooltip (radius, variant)", (await css('.jot-btn[aria-label="Fewer"]', "border-top-left-radius")) === "999px" && (await ev<string | null>(`document.querySelector('.jot-btn[aria-label="More"]').dataset.variant ?? null`)) === "outline")

  // ------------------------------------------------------------------ 13. heading and caption
  await render(`title "Plan"\nheading "1. The menu"\ntext "Body"\ncaption "Small print"\ncaption "Warn" tone:danger`)
  const fsz = async (sel: string) => parseFloat(await css(sel, "font-size"))
  check("heading: a section title (between text and title, bold)", (await fsz(".jot-heading")) > (await fsz(".jot-text")) && (await fsz(".jot-heading")) < (await fsz(".jot-title")) && Number(await css(".jot-heading", "font-weight")) >= 600 && (await css(".jot-heading", "margin-top")) === "0px")
  const fg3 = await ev<string>(`(() => { const p = document.createElement("span"); p.style.color = "var(--fg-3)"; document.querySelector(".jot-root").append(p); const c = getComputedStyle(p).color; p.remove(); return c })()`)
  check("caption: small and muted (the AA --fg-3 ink)", (await fsz(".jot-caption")) < (await fsz(".jot-text")) && (await css(".jot-caption", "color")) === fg3, `${await css(".jot-caption", "color")} vs ${fg3}`)
  check("caption: a tone still colors it", (await ev<string>(`getComputedStyle(document.querySelectorAll(".jot-caption")[1]).color`)) !== fg3)

  // ------------------------------------------------------------------ 14. radius on buttons, boxes and controls
  await render(`card radius:xl\n  button "Pill" radius:full\n  button "Plain"\n  col radius:3 bg:neutral pad:2\n    text "Box"\n  segmented #s a | b radius:full\n  checkbox #c "Round" radius:full\n  checks #k a | b radius:full\n  tabs #t radius:full\n    tab "One"\n      text "1"\n    tab "Two"\n      text "2"`)
  const rad = (sel: string) => css(sel, "border-top-left-radius")
  check("radius: radius:full makes a pill button", (await rad(".jot-btn")) === "999px")
  check("radius: a card's radius doesn't round the buttons inside it", (await ev<string>(`getComputedStyle(document.querySelectorAll(".jot-btn")[1]).borderTopLeftRadius`)) === "8px")
  check("radius: a col rounds", (await rad("[data-type=col]")) === "12px")
  check("radius: a pill segmented control (and its items)", (await rad("ui-segmented-control")) === "999px" && parseFloat(await rad("ui-segmented-control-item")) > 100)
  check("radius: a round checkbox and round checks", (await rad(".jot-checkbox-field ui-checkbox")) === "999px" && (await rad(".jot-checks-group ui-checkbox")) === "999px")
  check("radius: pill tabs (a track with a lit pill, no underline)", (await rad("ui-tabs-list")) === "999px" && (await css("ui-tabs-list", "border-bottom-width")) === "0px" && (await css("ui-tabs-indicator", "top")) === "2px")

  // ------------------------------------------------------------------ 15. an event follows its state into the logic
  await render("segmented #s Winter | Spring | Summer =Summer !pick\nbutton \"Up\" inc:#n !go\ntext \"{#got} {#seen}\" #n =1\n" + `${F}js\non("pick", (e) => set("got", state.s + "/" + e.value))\non("go", () => set("seen", state.n))\n${F}`)
  await d.settledErrors(8000, 300)
  await d.click("ui-segmented-control-item[value=Winter]")
  await d.click(".jot-btn")
  await Bun.sleep(300)
  check("on(pick): a segmented pick reaches the logic, which reads the new value", (await d.state()).got === "Winter/Winter", JSON.stringify(await d.state()))
  check("on(action): a press's inc: is in state when its action runs", (await d.state()).seen === 2, JSON.stringify(await d.state()))

  // ------------------------------------------------------------------ 16. numeric row ids on a select group (clapping)
  await render("text \"Step {#step}\"\ngrid @steps #step =1 +select cols:3\n  text ^id\nbutton \"Next\" !next\n" + `${F}js\nset("steps", [1, 2, 3].map((i) => ({ id: i })))\non("next", () => set("step", (state.step % 3) + 1))\n${F}`)
  await d.settledErrors(8000, 300)
  await d.click("[data-selects] > :nth-child(3)")
  await Bun.sleep(100)
  check("select: a numeric row id stays a number in #step", (await d.state()).step === 3, JSON.stringify((await d.state()).step))
  await d.click(".jot-btn")
  await Bun.sleep(300)
  check("select: the logic moves it on and the grid follows", (await d.state()).step === 1 && (await ev<string>(`document.querySelector("[data-selected]")?.textContent ?? ""`)) === "1")

  // ------------------------------------------------------------------ 17. an image whose src the logic fills (music-player)
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
  await render(`image src:#art alt:"Art" w:[40px]\nimage src:#never alt:"Never" w:[40px]\n${F}js\nset("art", "${png}")\n${F}`)
  errs = await d.settledErrors(8000, 3200)
  check("image: a src the logic fills isn't reported missing", !errs.some((e: any) => e.block === "image" && e.nodeLine === 1) && (await ev<string>(`document.querySelector(".jot-image").getAttribute("src")`)) === png, JSON.stringify(errs))
  check("image: a state src nothing fills is still reported (after the grace)", errs.filter((e: any) => e.block === "image").length === 1 && errs.find((e: any) => e.block === "image").nodeLine === 2, JSON.stringify(errs))

  // ------------------------------------------------------------------ 18. a checks default reaches the logic as a list
  await render(`checks #c a | b | c ="a,b"\ntext "{#kind}"\n${F}js\nderive("kind", (s) => (Array.isArray(s.c) ? "list:" + s.c.length : typeof s.c))\n${F}`)
  await d.settledErrors(8000, 300)
  check("checks: a default of =\"a,b\" is a list in state and in the logic", JSON.stringify((await d.state()).c) === '["a","b"]' && (await d.state()).kind === "list:2", JSON.stringify(await d.state()))
  check("checks: both boxes start checked", (await ev<number>(`document.querySelectorAll(".jot-checks-group ui-checkbox[data-checked]").length`)) === 2)

  // ------------------------------------------------------------------ 19. tabs with no default, beside a logic fence
  await render(`card "T" w:[400px]\n  tabs #view\n    tab "A"\n      text "panel A"\n    tab "B"\n      text "panel B"\n  ${F}js\n  derive("n", (s) => 1)\n  ${F}`)
  await d.settledErrors(8000, 300)
  check("tabs: with no default the first tab is picked, and #view says so, even once the logic starts", (await d.state()).view === "A" && (await ev<string>(`[...document.querySelectorAll("ui-tabs-tab button")].map((b) => b.getAttribute("aria-selected")).join()`)) === "true,false", JSON.stringify(await d.state()))

  // ------------------------------------------------------------------ 19b. a chart over rows a derive makes (jot-model)
  {
    const sales = [{ region: "N", revenue: 3 }, { region: "S", revenue: 5 }, { region: "N", revenue: 4 }, { region: "E", revenue: 2 }]
    const src = `card "c" w:[420px]\n  bars @byRegion x:region y:total h:[180px]\n  ${F}js\n  derive("byRegion", (s) => Object.values((s.sales || []).reduce((m, r) => { m[r.region] = m[r.region] || { region: r.region, total: 0 }; m[r.region].total += r.revenue; return m }, {})))\n  ${F}`
    await ev(`(() => { window.__sets = 0; jot.render(${q(src)}, ${JSON.stringify({ data: { sales } })}); jot.renderer.store.subscribe((c) => { if (c.has("byRegion")) window.__sets++ }); return 1 })()`)
    await d.settledErrors(8000, 900)
    check("derive: a derived list settles (its own set isn't echoed back into another derive)", (await ev<number>("window.__sets")) <= 2, String(await ev<number>("window.__sets")))
    check("chart: bars over a derived collection draw their bars", (await ev<number>(`document.querySelectorAll(".jot-dchart svg .mark-rect path").length`)) === 3 && (await ev<string>(`document.querySelector(".jot-dchart").dataset.state`)) === "ok")
    const before = await ev<number>(`(window.__svg = document.querySelector(".jot-dchart svg"), 1)`)
    await ev(`jot.renderer.setState("sales", ${JSON.stringify([...sales, { region: "W", revenue: 9 }])})`)
    await Bun.sleep(600)
    check("chart: new rows redraw in place (same view, one more bar)", before === 1 && (await ev<boolean>(`document.querySelector(".jot-dchart svg") === window.__svg`)) && (await ev<number>(`document.querySelectorAll(".jot-dchart svg .mark-rect path").length`)) === 4)
  }

  // ------------------------------------------------------------------ 20. a control with its #id reads @name as its options
  await d.render(`select #pick @fruits "Fruit"\nsegmented #size @sizes "Size"`, { data: { fruits: [{ id: "a", name: "Apple" }, { id: "p", name: "Pear" }], sizes: [{ value: "s", label: "S" }, { value: "m", label: "M" }] } })
  await d.frames(3)
  check("select #pick @fruits: the rows are its options", (await ev<string>(`[...document.querySelectorAll("ui-select-item")].map((e) => e.textContent.trim()).join()`)) === "Apple,Pear", await ev<string>(`[...document.querySelectorAll("ui-select-item")].map((e) => e.textContent.trim()).join()`))
  check("segmented #size @sizes: the rows are its segments", (await ev<string>(`[...document.querySelectorAll("ui-segmented-control-item")].map((e) => e.textContent.trim()).join()`)) === "S,M")
  check("select #pick @fruits: #pick holds the choice", "pick" in (await d.state()), JSON.stringify(await d.state()))

  await d.render(`segmented #s options:[S,M,L] =M\nselect #t options:"Small, Large"\nslider #n 0..9 =2\nslider #p 0..1 =0.5`, { final: true })
  check("options:[S,M,L]: written out in brackets, they're its segments", (await ev<string>(`[...document.querySelectorAll("ui-segmented-control-item")].map((e) => e.textContent.trim()).join()`)) === "S,M,L")
  check("a slider with no step goes by ones, and one that's 1 wide by hundredths", (await ev<string>(`[...document.querySelectorAll("ui-slider")].map((e) => e.getAttribute("step")).join()`)) === "1,0.01")

  // ------------------------------------------------------------------ 21. two lone reads: the label, then the value
  await d.render(`kv @facts\n  item ^k ^v`, { data: { facts: [{ k: "Plan", v: "Pro" }, { k: "Seats", v: 3 }] } })
  await d.frames(3)
  check("kv item ^k ^v: each row's first read is its label, the second its value", (await ev<string>(`[...document.querySelectorAll(".jot-kv-row")].map((r) => r.querySelector(".jot-kv-label").textContent + "=" + r.querySelector(".jot-kv-text").textContent).join()`)) === "Plan=Pro,Seats=3", await ev<string>(`[...document.querySelectorAll(".jot-kv-row")].map((r) => r.textContent).join("|")`))

  // ------------------------------------------------------------------ 22. a multiple combobox holds a list from its default
  await d.render(`combobox #langs "Languages" multiple =Rust Rust | Go | Zig`)
  await d.frames(3)
  check("combobox multiple =Rust: the value is a list", JSON.stringify((await d.state()).langs) === '["Rust"]', JSON.stringify((await d.state()).langs))
  check("combobox multiple =Rust: one chip", (await ev<string>(`[...document.querySelectorAll("ui-combobox-chip")].map((e) => e.textContent.trim()).join()`)).startsWith("Rust"))

  // ------------------------------------------------------------------ 23. an image `when:` keeps off says nothing about its src
  await d.render(`col @now
  image ^art when:^art w:12 aspect:1
  text ^title`, { data: { now: [{ art: "", title: "Local file" }] } })
  await d.frames(3)
  await Bun.sleep(2800)
  check("image when:^art with no art: no 'no src' error goes out while it's off", !(await d.errors()).some((e: any) => /no src/.test(e.message)) && !(await ev<boolean>(`!!document.querySelector(".jot-image[data-missing]")`)), JSON.stringify(await d.errors()))

  // ------------------------------------------------------------------ 24. a picture that doesn't load keeps its box, empty
  await d.render(`image src:"data:image/png;base64,AAAA" w:12 aspect:1 alt:"Cover"`)
  await d.frames(3)
  await Bun.sleep(600)
  const broken = await ev<{ broken: boolean; src: string; w: number; h: number }>(`(() => { const i = document.querySelector(".jot-image"); const b = i.getBoundingClientRect(); return { broken: i.hasAttribute("data-broken"), src: i.getAttribute("src"), w: b.width, h: b.height } })()`)
  check("image that fails to load: an empty box of its size, no broken-image mark", broken.broken && broken.src.startsWith("data:image/gif") && broken.w > 20 && Math.abs(broken.w - broken.h) < 2, broken)

  // ------------------------------------------------------------------ 25. href: on a press (a button, a dialog's trigger)
  await d.render(`button "Policy" href:@url !read\ndialog "Cancellation policy" trigger:"Cancellation" href:"https://example.com/policy"\n  text "Free until 48 hours before"\nbutton "Nope" href:"javascript:alert(1)"`, { data: { url: "https://example.com/terms" } as any })
  await d.click(".jot-btn")
  const urlsA = await ev<unknown[]>(`jot.opened.map(o => o.url).filter(Boolean)`)
  check("href: a button opens its page (from data) and still fires its action", JSON.stringify(urlsA) === `["https://example.com/terms"]` && (await events("read")).length === 1, JSON.stringify({ urlsA, read: await events("read") }))
  await d.click("ui-dialog-trigger .jot-btn")
  await d.frames(3)
  const urlsB = await ev<unknown[]>(`jot.opened.map(o => o.url).filter(Boolean)`)
  check("href: a dialog's trigger opens the page as the dialog opens", urlsB[1] === "https://example.com/policy" && (await ev<boolean>(`document.querySelector("ui-dialog-content").hasAttribute("data-open")`)), JSON.stringify(urlsB))
  await d.key("Escape")
  await ev(`[...document.querySelectorAll(".jot-btn")].find((b) => b.textContent.includes("Nope")).click()`)
  check("href: a javascript: address is never opened", (await ev<unknown[]>(`jot.opened.map(o => o.url).filter(Boolean)`)).length === 2)

  // ------------------------------------------------------------------ 26. a select takes disabled: like any control
  await d.render(`row\n  select #to placeholder:"To" Draft | Notes disabled:#lock\n  button "Go" disabled:#lock !go\ncheckbox #lock "Lock"`)
  const selOff = () => ev<boolean>(`document.querySelector(".jot-select-btn").disabled`)
  check("select disabled: live while the lock is off", !(await selOff()))
  await ev(`jot.renderer.setState("lock", true)`)
  await d.frames(2)
  await ev(`document.querySelector(".jot-select-btn").click()`)
  await d.frames(3)
  check("select disabled: locked with the button, and a press doesn't open it", (await selOff()) && (await ev<boolean>(`document.querySelector(".jot-btn:not(.jot-select-btn)").disabled`)) && !(await ev<boolean>(`!!document.querySelector("ui-select-content[data-open]")`)))

  // ------------------------------------------------------------------ 27. a hidden key steps aside for the shown one sharing its shortcut
  await d.render(`button "Preview" unless:#review +shortcut key:"mod+enter" !preview\nbutton "Send" when:#review +shortcut key:"mod+enter" !send\ncheckbox #review "Review"`)
  await ev(`document.activeElement?.blur()`)
  await d.key("Enter", { meta: true })
  check("shared shortcut: while Preview shows, it runs Preview", (await events("preview")).length === 1 && (await events("send")).length === 0, JSON.stringify((await d.events()).map((e) => e.action)))
  await ev(`jot.renderer.setState("review", true)`)
  await d.frames(2)
  await ev(`document.activeElement?.blur()`)
  await d.key("Enter", { meta: true })
  check("shared shortcut: once Send shows in its place, the same keys run Send (the hidden Preview steps aside)", (await events("preview")).length === 1 && (await events("send")).length === 1, JSON.stringify((await d.events()).map((e) => e.action)))

  // ------------------------------------------------------------------ 28. a grown select fills its space, key and all
  await d.render(`row w:[420px]\n  select #a grow North | South\n  button "Go" !go`)
  const fill = await ev<{ key: number; row: number }>(`({ key: document.querySelector(".jot-select-btn").getBoundingClientRect().width, row: document.querySelector(".jot-row").getBoundingClientRect().width })`)
  check("select grow: its key takes the room the button leaves", fill.key > 260, JSON.stringify(fill))

  // ------------------------------------------------------------------ 29. a fieldset that only locks sits in a row like its control
  await d.render(`row\n  fieldset disabled:#hold\n    button "Delete" !forget\n  button "Edit" !edit\ncheckbox #hold "Hold"`)
  const tops = await ev<number[]>(`[...document.querySelectorAll(".jot-row .jot-btn")].map((b) => Math.round(b.getBoundingClientRect().top))`)
  check("fieldset in a row: as wide as its control, on the same line, no space above", tops.length === 2 && tops[0] === tops[1], JSON.stringify(tops))

  // ------------------------------------------------------------------ 30. focus: takes focus as its value turns true, once the widget's been used
  await d.render(`checkbox #asked "Asked" =true\nbutton "Edit" focus:#asked !edit\ntextarea #text focus:#editing\ncheckbox #editing "Editing"`)
  await d.frames(3)
  const focused = () => ev<string>(`(() => { const a = document.activeElement; return a ? (a.closest(".jot-btn, textarea, button")?.textContent?.trim() || a.tagName) : "" })()`)
  check("focus: a widget that draws with the value already true takes no focus", (await ev<string>(`document.activeElement?.tagName ?? ""`)) === "BODY", await focused())
  await ev(`jot.renderer.setState("asked", false)`)
  await d.frames(2)
  await ev(`jot.renderer.setState("asked", true)`)
  await d.frames(3)
  check("focus: a value that turns true before anyone uses the widget takes no focus (it never steals the page's)", (await ev<string>(`document.activeElement?.tagName ?? ""`)) === "BODY", await focused())
  // someone presses in it (the checkbox: now false), then the value turns true
  await d.click("ui-checkbox, [role=checkbox]")
  await d.frames(2)
  await ev(`document.activeElement?.blur()`)
  await ev(`jot.renderer.setState("asked", true)`)
  await d.frames(3)
  check("focus: turning true moves focus to the key", (await focused()) === "Edit", await focused())
  await ev(`jot.renderer.setState("editing", true)`)
  await d.frames(3)
  check("focus: and a field takes it the same way", (await ev<string>(`document.activeElement?.tagName ?? ""`)) === "TEXTAREA", await focused())

  // ------------------------------------------------------------------ 31. choices over a bound @collection (jot-model)
  {
    const cats = [{ name: "Rock" }, { name: "R&B" }, { name: "Jazz" }]
    const derived = `  ${F}js\n  derive("opts", (s) => [{ name: "All" }, { name: "Rock" }])\n  ${F}`
    const opts = (sel: string) => ev<string>(`[...document.querySelectorAll(${q(sel)})].map((x) => x.getAttribute("value") + "=" + (x.closest("label") ?? x).textContent.trim()).join(" | ")`)
    await render(`card "c" w:[420px]\n  select #a "Genre" @cats ="R&B"`, { data: { cats } })
    check("bound select: one option per row, valued by its name (not the r<i> row id)", (await opts("ui-select-item")) === "Rock=Rock | R&B=R&B | Jazz=Jazz", await opts("ui-select-item"))
    check("bound select: its default shows", (await ev<string>(`document.querySelector("ui-select-value").textContent`)) === "R&B")
    await d.click(".jot-select-btn")
    await d.frames(3)
    await d.click('ui-select-item[value="Jazz"]')
    await d.frames(2)
    check("bound select: a pick writes the row's name", (await d.state()).a === "Jazz", JSON.stringify((await d.state()).a))
    await render(`card "c" w:[420px]\n  select #a "Genre" @strs`, { data: { strs: ["All", "Rock"] } })
    check("bound select: rows of plain words are the options, and the first is picked", (await opts("ui-select-item")) === "All=All | Rock=Rock" && (await d.state()).a === "All", await opts("ui-select-item"))
    await render(`card "c" w:[420px]\n  select #a "Step" @steps`, { data: { steps: [{ id: 1, label: "One" }, { id: 2, label: "Two" }] } })
    check("bound select: rows with numeric ids keep the number as the value", (await d.state()).a === 1, JSON.stringify((await d.state()).a))
    await render(`card "c" w:[420px]\n  select #a "Genre" @opts\n${derived}`)
    await d.settledErrors(6000, 300)
    check("bound select: rows a derive makes arrive as options (the select redraws), the first picked", (await opts("ui-select-item")) === "All=All | Rock=Rock" && (await d.state()).a === "All", await opts("ui-select-item"))
    await render(`card "c" w:[420px]\n  radio #a "Genre" @opts\n    item "{^name}!" value:^name\n${derived}`)
    await d.settledErrors(6000, 300)
    check("bound radio: a lone child is each row's template (label and value read per row)", (await opts("ui-radio")) === "All=All! | Rock=Rock!", await opts("ui-radio"))
    await render(`card "c" w:[420px]\n  segmented #a @opts\n${derived}`)
    await d.settledErrors(6000, 300)
    check("bound segmented: derived rows draw as its items, the first picked", (await opts("ui-segmented-control-item")) === "All=All | Rock=Rock" && (await d.state()).a === "All", await opts("ui-segmented-control-item"))
    await render(`card "c" w:[420px]\n  checks #a "Genre" @cats`, { data: { cats } })
    check("bound checks: valued by name, nothing checked to start", (await opts("ui-checkbox")) === "Rock=Rock | R&B=R&B | Jazz=Jazz" && JSON.stringify((await d.state()).a) === "[]", await opts("ui-checkbox"))
  }

  check("no console errors", d.logs().filter((l: any) => /error/i.test(JSON.stringify(l))).length === 0, JSON.stringify(d.logs().slice(0, 3)))
} finally {
  await d.close()
}
done()
