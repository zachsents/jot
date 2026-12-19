// The host family and the layout it brought: `meta` (drawn nowhere, the host hears it), `widget` (the host
// draws another widget, else a quiet box), `grid min:` / `divided` (measured columns, a short last row
// stretches, hairlines only between cells), `wrap` and `stack`, and `gallery` (a strip, a slider with a
// track, the full-screen viewer by mouse and keyboard); every gallery block renders, and so does every prefix.
import { readFileSync } from "node:fs"
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
// pictures as data URLs, so the check needs no network
const pic = (hue: number, w = 300, h = 200) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="hsl(${hue} 60% 55%)"/></svg>`)}`
const photos = [0, 60, 120, 200, 280].map((hue, i) => ({ url: pic(hue, i === 1 ? 420 : 300), caption: ["Red", "Gold", "Green", "Blue", "Violet"][i] }))

const d = await open({ width: 900 })
try {
  // ------------------------------------------------------------------ meta
  await d.render(`meta title:"Web page" aspect:wide ratio:1.6 empty:hide refresh:browser.preview,*.tick size:4x3 min:2x2 grows
  select #every "Refresh" 5m | 30m | 60m =30m
text "Body"`)
  await sleep(200)
  const metas = await d.eval<any[]>(`window.jot.metas`)
  const m = metas.at(-1) ?? {}
  check("meta: the host hears title, aspect, ratio, empty, refresh, size, min, grows", m.title === "Web page" && m.aspect === "wide" && m.ratio === 1.6 && m.empty === "hide" && JSON.stringify(m.refresh) === '["browser.preview","*.tick"]' && m.size === "4x3" && m.min === "2x2" && m.grows === true, JSON.stringify(m))
  check("meta: its controls are the placement's settings, with their values", JSON.stringify(m.settings) === '[{"id":"every","type":"select","label":"Refresh","options":["5m","30m","60m"],"value":"30m"}]', JSON.stringify(m.settings))
  check("meta: drawn nowhere (no box, no control in the page)", await d.eval<boolean>(`(() => { const e = document.querySelector(".jot-meta"); return !!e && e.getBoundingClientRect().height === 0 && !e.querySelector("ui-select, select, button") })()`))
  check("meta: a setting's #id reads like any state", (await d.state()).every === "30m")
  await d.eval(`jot.renderer.setState("every", "60m")`)
  await sleep(100)
  check("meta: a setting that changes is heard again", (await d.eval<any[]>(`window.jot.metas`)).at(-1)?.settings?.[0]?.value === "60m")

  // ------------------------------------------------------------------ widget
  await d.render(`widget src:printers/printer-p1p input:@page\nwidget src:nowhere`, { data: { page: { url: "https://example.com", every: "30m" } } })
  await sleep(150)
  const box = await d.eval<any>(`[...document.querySelectorAll(".jot-widget")].map(w => ({ empty: w.hasAttribute("data-empty"), name: w.querySelector(".jot-widget-name")?.textContent, note: w.querySelector(".jot-widget-note")?.textContent, label: w.getAttribute("aria-label") }))`)
  check("widget: with no host, a quiet box names the widget", box[0]?.empty && box[0].name === "printers/printer-p1p" && /host/i.test(box[0].note) && box[0].label === "Widget printers/printer-p1p", JSON.stringify(box[0]))
  check("widget: a src that isn't app/name says how to write it", box[1]?.empty && /app\/name/.test(box[1].note), JSON.stringify(box[1]))
  await d.eval(`window.__drawn = []; window.jot.setWidget((el, req) => { window.__drawn.push(req); el.textContent = "drawn " + req.app + "/" + req.name + " " + JSON.stringify(req.input); return () => window.__drawn.push("gone") })`)
  await d.render(`widget src:printers/printer-p1p input:@page`, { data: { page: { url: "https://example.com" } } })
  await sleep(150)
  const drawn = await d.eval<any>(`({ calls: window.__drawn, text: document.querySelector(".jot-widget").textContent, empty: document.querySelector(".jot-widget").hasAttribute("data-empty") })`)
  check("widget: a host draws it with app, name and input", drawn.calls[0]?.app === "printers" && drawn.calls[0]?.name === "printer-p1p" && drawn.calls[0]?.input?.url === "https://example.com" && !drawn.empty && /drawn printers\/printer-p1p/.test(drawn.text), JSON.stringify(drawn))
  await d.eval(`window.jot.setData({ url: "https://example.org" }, "page")`)
  await sleep(150)
  const again = await d.eval<any>(`window.__drawn`)
  check("widget: a new input cleans up and draws again", again.includes("gone") && again.at(-1)?.input?.url === "https://example.org", JSON.stringify(again))
  await d.render(`widget src:a/b input:[{"k":1}]`)
  await sleep(100)
  check("widget: input as JSON in brackets", (await d.eval<any>(`window.__drawn.at(-1)`))?.input?.k === 1, JSON.stringify(await d.eval(`window.__drawn.at(-1)`)))
  await d.eval(`window.jot.setWidget(null)`)

  // ------------------------------------------------------------------ grid min / divided
  const cells = async () =>
    d.eval<any[]>(`[...document.querySelectorAll(".jot-grid-flow > *")].map(c => ({ w: Math.round(c.getBoundingClientRect().width), top: Math.round(c.getBoundingClientRect().top), marks: ["data-row-start","data-row-end","data-first-row","data-last-row"].filter(a => c.hasAttribute(a)).map(a => a.slice(5)).join(",") }))`)
  await d.render(`card "Grid" w:[640px]\n  grid min:180 cols:3 divided\n    stat "A" "1"\n    stat "B" "2"\n    stat "C" "3"\n    stat "D" "4"\n    stat "E" "5"`)
  await sleep(250)
  let c = await cells()
  const rows = [...new Set(c.map((x) => x.top))]
  check("grid min: at most cols: columns (3), then rows", rows.length === 2 && c.filter((x) => x.top === rows[0]).length === 3, JSON.stringify(c))
  check("grid min: a short last row's cells share its width", c[3].w > c[0].w * 1.3 && Math.abs(c[3].w - c[4].w) <= 1, JSON.stringify(c.map((x) => x.w)))
  check("grid divided: cells know where they sit", c[0].marks === "row-start,first-row" && c[2].marks === "row-end,first-row" && c[4].marks === "row-end,last-row", JSON.stringify(c.map((x) => x.marks)))
  const lines = await d.eval<any>(`[...document.querySelectorAll(".jot-grid-flow > *")].map(c => { const s = getComputedStyle(c); return [s.borderRightWidth, s.borderBottomWidth].join("/") })`)
  check("grid divided: hairlines only between cells (none on the outer edges)", lines[0] !== "0px/0px" && lines[2].startsWith("0px") && lines[4] === "0px/0px" && lines[3].endsWith("0px"), JSON.stringify(lines))
  await d.cdp.send("Emulation.setDeviceMetricsOverride", { width: 400, height: 900, deviceScaleFactor: 2, mobile: true })
  await sleep(300)
  c = await cells()
  check("grid min: narrow, as many as fit (one column at 180 in ~340px)", new Set(c.map((x) => x.top)).size === 5 && c.every((x) => x.marks.includes("row-start") && x.marks.includes("row-end")), JSON.stringify(c))
  await d.cdp.send("Emulation.setDeviceMetricsOverride", { width: 900, height: 900, deviceScaleFactor: 2, mobile: false })
  await d.render(`grid @rows min:200\n  col\n    text ^name`, { data: { rows: [{ name: "a" }, { name: "b" }] } })
  await sleep(200)
  await d.eval(`window.jot.setData([{ name: "a" }, { name: "b" }, { name: "c" }, { name: "d" }, { name: "e" }], "rows")`)
  await sleep(250)
  check("grid min: rows of data that come later are laid out too", (await d.eval<number>(`document.querySelectorAll(".jot-grid-flow > [data-row-start]").length`)) >= 2)

  // ------------------------------------------------------------------ wrap, stack
  await d.render(`card w:[260px]\n  wrap gap:1\n    badge "one"\n    badge "two"\n    badge "three"\n    badge "four"\n    badge "five"\n    badge "six"\n    badge "seven"`)
  await sleep(150)
  const wrap = await d.eval<any>(`(() => { const w = document.querySelector(".jot-wrap"); const tops = new Set([...w.children].map(c => Math.round(c.getBoundingClientRect().top))); return { display: getComputedStyle(w).display, wrap: getComputedStyle(w).flexWrap, rows: tops.size } })()`)
  check("wrap: a row that wraps (flex, wrap, more than one line when narrow)", wrap.display === "flex" && wrap.wrap === "wrap" && wrap.rows > 1, JSON.stringify(wrap))
  await d.render(`stack h:[120px]\n  text "under"\n  text "over"`)
  await sleep(100)
  const st = await d.eval<any>(`[...document.querySelectorAll(".jot-stack > *")].map(c => Math.round(c.getBoundingClientRect().top))`)
  check("stack: children layered on one spot", st.length === 2 && st[0] === st[1], JSON.stringify(st))

  // ------------------------------------------------------------------ gallery
  await d.render(`gallery @photos\n  image src:^url alt:^caption\ngallery @photos #shown slider ratio:1.5\n  image src:^url alt:^caption`, { data: { photos } })
  await sleep(400)
  const strip = await d.eval<any>(`(() => { const g = document.querySelector('.jot-gallery[data-mode="strip"]'); const lane = g.querySelector(".jot-gallery-lane"); const imgs = [...lane.querySelectorAll("img")]; return { overflow: getComputedStyle(lane).overflowX, h: imgs.map(i => Math.round(i.getBoundingClientRect().height)), roles: [...lane.children].map(c => c.getAttribute("role") + ":" + c.getAttribute("aria-label")), tabs: [...lane.children].filter(c => c.tabIndex === 0).length, group: g.getAttribute("role") + "/" + g.getAttribute("aria-roledescription") } })()`)
  check("gallery strip: scrolls sideways, pictures 160 tall", strip.overflow === "auto" && strip.h.every((x: number) => x === 160), JSON.stringify(strip))
  check("gallery strip: each picture is a button named for what it opens, one tab stop each", strip.roles[0] === "button:Open Red" && strip.tabs === 5 && strip.group === "group/gallery", JSON.stringify(strip))
  await d.click('.jot-gallery[data-mode="strip"] .jot-gallery-item:nth-child(2)')
  await sleep(300)
  let v = await d.eval<any>(`(() => { const dl = document.querySelector("dialog.jot-gallery-viewer"); return dl && { open: dl.open, cap: dl.querySelector(".jot-gallery-cap").textContent, focus: document.activeElement?.getAttribute("aria-label"), prevOff: dl.querySelector(".jot-gallery-prev").disabled } })()`)
  check("gallery viewer: a click opens it full screen at that picture, focus on Close", v?.open && v.cap === "Gold · 2 / 5" && v.focus === "Close" && !v.prevOff, JSON.stringify(v))
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  v = await d.eval<any>(`(() => { const dl = document.querySelector("dialog.jot-gallery-viewer"); return { cap: dl.querySelector(".jot-gallery-cap").textContent, nextOff: dl.querySelector(".jot-gallery-next").disabled } })()`)
  check("gallery viewer: arrows step and stop at the last", v.cap === "Violet · 5 / 5" && v.nextOff, JSON.stringify(v))
  check("gallery viewer: its icon buttons have tooltips and names", await d.eval<boolean>(`[...document.querySelectorAll("dialog.jot-gallery-viewer .jot-btn-icon")].every(b => b.getAttribute("aria-label") && b.closest("ui-tooltip, [data-tooltip], .jot-tip, ui-tooltip-trigger"))`))
  await d.key("Escape")
  await sleep(200)
  check("gallery viewer: Escape closes it and focus comes back to the picture", await d.eval<boolean>(`!document.querySelector("dialog.jot-gallery-viewer") && document.activeElement?.getAttribute("aria-label") === "Open Gold"`))
  await d.eval(`document.querySelector('.jot-gallery[data-mode="strip"] .jot-gallery-item:nth-child(3)').focus()`)
  await d.key("Enter")
  await sleep(200)
  check("gallery viewer: Enter on a picture opens it (keyboard)", (await d.eval<string>(`document.querySelector("dialog.jot-gallery-viewer .jot-gallery-cap")?.textContent`)) === "Green · 3 / 5")
  await d.key("Escape")
  await sleep(150)
  const sl = async () =>
    d.eval<any>(`(() => { const g = document.querySelector('.jot-gallery[data-mode="slider"]'); const lane = g.querySelector(".jot-gallery-lane"); const shown = [...lane.children].filter(c => !c.hidden); const r = lane.getBoundingClientRect(); return { shown: shown.length, which: shown[0]?.querySelector("img")?.alt, count: g.querySelector(".jot-gallery-count").textContent, label: lane.getAttribute("aria-label"), ratio: +(r.width / r.height).toFixed(2), thumb: g.querySelector("ui-slider-thumb")?.getAttribute("aria-valuetext") } })()`)
  let s = await sl()
  check("gallery slider: one at a time in a 1.5 frame, with a count and a named track", s.shown === 1 && s.which === "Red" && s.count === "1 / 5" && s.ratio === 1.5 && s.thumb === "1 of 5: Red", JSON.stringify(s))
  await d.eval(`document.querySelector('.jot-gallery[data-mode="slider"] .jot-gallery-lane').focus()`)
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  s = await sl()
  check("gallery slider: arrows on the frame step, #id follows (from 1)", s.which === "Green" && s.count === "3 / 5" && (await d.state()).shown === 3, JSON.stringify(s))
  await d.eval(`jot.renderer.setState("shown", 5)`)
  await sleep(100)
  s = await sl()
  check("gallery slider: #id set elsewhere shows that one", s.which === "Violet" && s.count === "5 / 5", JSON.stringify(s))
  await d.key("Enter")
  await sleep(200)
  check("gallery slider: Enter on the frame opens the viewer at the one shown", (await d.eval<string>(`document.querySelector("dialog.jot-gallery-viewer .jot-gallery-cap")?.textContent`)) === "Violet · 5 / 5")
  await d.key("Escape")
  await sleep(100)

  // ------------------------------------------------------------------ the gallery file's blocks for these, every prefix
  const file = readFileSync(new URL("../../src/gallery/live.jot", import.meta.url), "utf8")
  const blocks = file.split(/^(?=\/\/ --- )/m).filter((b) => b.startsWith("// --- "))
  const names = blocks.map((b) => /^\/\/ --- (\w+)/.exec(b)![1])
  for (const want of ["meta", "widget", "grid", "gallery"]) check(`gallery file: has ${want}`, names.includes(want), names.join(","))
  for (const [i, b] of blocks.entries()) {
    if (!["meta", "widget", "grid", "gallery"].includes(names[i])) continue
    await d.render(b)
    const errs = (await d.settledErrors(6000, 300)).filter((e: any) => !/load|network|fetch/i.test(e.message))
    const broken = await d.eval<number>(`document.querySelectorAll(".jot-broken").length`)
    check(`gallery ${names[i]}: renders clean`, errs.length === 0 && broken === 0, JSON.stringify(errs))
    const ls = b.split("\n")
    let thrown = 0
    let at = ""
    for (let k = 1; k <= ls.length; k++) {
      const head = ls.slice(0, k - 1).join("\n")
      for (const cut of [ls[k - 1], ls[k - 1].slice(0, Math.ceil(ls[k - 1].length / 2))]) {
        const prefix = head ? `${head}\n${cut}` : cut
        const r = await d.eval(`(() => { try { jot.render(${JSON.stringify(prefix)}, { keep: true, final: false }); return document.querySelectorAll(".jot-broken").length } catch (e) { return "throw: " + e.message } })()`)
        if (r !== 0) {
          thrown++
          at ||= `line ${k}: ${String(r)}`
        }
      }
    }
    check(`gallery ${names[i]}: every prefix renders`, thrown === 0, at)
  }
  const pageErrors = d.logs().filter((l) => /^(exception|console\.error)/.test(l) && !/Failed to load resource|net::/i.test(l))
  check("no uncaught page errors", pageErrors.length === 0, JSON.stringify(pageErrors.slice(0, 3)))
} finally {
  await d.close()
}
done()
