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
  check("no console errors", d.logs().filter((l: any) => /error/i.test(JSON.stringify(l))).length === 0, JSON.stringify(d.logs().slice(0, 3)))
} finally {
  await d.close()
}
done()
