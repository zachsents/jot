// Chart props and wide data, and kv over rows, rendered for real in headless Chrome: wide data (`labels:` +
// `series:`) drawn series by series in order, a null breaking its line; `ticks:`, `max:`, `limit:` (a red rule),
// `prefix:` and `suffix:` on axis labels, value labels and tooltips; props from data that redraw when the data
// changes; `horizontal` bars drawn sideways; `limit:` no longer cutting rows; `kv @rows` repeating its items with
// `alert:` marking a value (and a static kv as it was); axe in light and dark; every new gallery block and every
// prefix of it. Run: bun tests/web/chart-props.check.ts (JOT_URL picks the server; JOT_SHOTS=<dir> saves shots).
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

/** The harness, with Vite's HMR socket stubbed: other modules changing on disk must not reload the page mid-check. */
async function open(opts: { dark?: boolean; width?: number; height?: number } = {}) {
  const d = await Driver.open({ width: 1100, height: 1000, ...opts })
  await d.cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => { const W = window.WebSocket; const S = function (url, p) { if (p === "vite-hmr" || p === "vite-ping") { const t = new EventTarget(); t.readyState = 0; t.send = () => {}; t.close = () => {}; return t } return new W(url, p) }; S.prototype = W.prototype; Object.assign(S, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = S })()`,
  })
  await d.eval("window.__stale = 1")
  await d.cdp.send("Page.reload", {})
  if (!(await (d.cdp as any).waitFor("!window.__stale && !!window.jot", 30000))) throw new Error("the harness didn't reload")
  return d
}

const SHOTS = process.env.JOT_SHOTS
const require = createRequire(import.meta.url)
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8")
const q = (s: string) => JSON.stringify(s)

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const uptime = [
  { name: "API", values: [99.9, 99.7, 98.2, null, 99.1, 99.8, 99.9] },
  { name: "Web", values: [99.5, 99.6, 99.4, 99.2, 97.8, 99.0, 99.3] },
]
const regions = ["North", "South", "East", "West", "Central"]
const latency = [{ name: "p95", values: [182, 240, 131, 305, 158] }]
const sales = [
  { month: "Jan", region: "N", sales: 120 },
  { month: "Jan", region: "S", sales: 80 },
  { month: "Feb", region: "N", sales: 132 },
  { month: "Feb", region: "S", sales: 95 },
]

const d = await open()
const ev = <T = any>(js: string) => d.eval<T>(js)
const count = (sel: string) => ev<number>(`document.querySelectorAll(${q(sel)}).length`)
const texts = (sel: string) => ev<string[]>(`[...document.querySelectorAll(${q(sel)})].map(e => e.textContent)`)
/** Render, then wait for the chart to draw. */
const draw = async (src: string, data: Record<string, unknown>) => {
  await d.render(src, { data: data as any, final: true })
  const errs = await d.settledErrors(8000, 500)
  await d.frames(2)
  return errs
}
const axisLabel = (dir: "X" | "Y") => ev<string>(`[...document.querySelectorAll(".jot-dchart svg g[aria-roledescription=axis]")].map(g => g.getAttribute("aria-label") || "").find(l => l.startsWith(${q(dir + "-axis")})) ?? ""`)
const axisTexts = () => texts(".jot-dchart svg .role-axis-label text")
const color = (v: string) => ev<string>(`(() => { const e = document.createElement("div"); e.style.color = "var(${v})"; document.querySelector(".jot-root").append(e); const c = getComputedStyle(e).color; e.remove(); return c })()`)
const hex = (rgb: string) => "#" + (rgb.match(/\d+/g) ?? []).slice(0, 3).map((x) => Number(x).toString(16).padStart(2, "0")).join("")
/** The limit rule drawn: its stroke and its line's transform. */
const rule = () => ev<{ stroke: string; at: string; x2: string; y2: string } | null>(`(() => { const l = document.querySelector(".jot-dchart svg .mark-rule.role-mark line"); return l && { stroke: l.getAttribute("stroke"), at: l.getAttribute("transform"), x2: l.getAttribute("x2") ?? "", y2: l.getAttribute("y2") ?? "" } })()`)

try {
  // ------------------------------------------------------------------ lines: wide data, ticks, max, limit, suffix
  let errs = await draw(`card "Uptime" w:[560px]\n  lines labels:@days series:@uptime ticks:[96,98,100] max:100 limit:99 suffix:"%" h:[220px]`, { days, uptime })
  check("lines wide: draws clean", errs.length === 0 && (await count(".jot-dchart svg .mark-line path")) === 2, JSON.stringify(errs))
  check("lines wide: one line per series, in their order (the legend)", /2 values: API, Web$/.test(await ev(`document.querySelector(".jot-dchart svg g[aria-roledescription=legend]")?.getAttribute("aria-label") ?? ""`)))
  check("lines wide: the labels along x, in order", (await axisLabel("X")).endsWith("7 values: Mon, Tue, Wed, Thu, Fri, Sat, Sun"), await axisLabel("X"))
  check("lines wide: the house palette in order (accent, then warning)", JSON.stringify(await ev(`[...document.querySelectorAll(".jot-dchart svg .mark-line path")].map(p => p.getAttribute("stroke"))`)) === JSON.stringify([hex(await color("--c-accent")), hex(await color("--c-warning"))]))
  check("lines wide: a null breaks its line", JSON.stringify(await ev(`[...document.querySelectorAll(".jot-dchart svg .mark-line path")].map(p => (p.getAttribute("d").match(/M/g) || []).length)`)) === JSON.stringify([2, 1]))
  check("lines: max: is the top and ticks: the y values marked", (await axisLabel("Y")).endsWith("values from 96 to 100"), await axisLabel("Y"))
  check("lines: suffix: on the axis labels", (await axisTexts()).slice(-3).join("|") === "96%|98%|100%", (await axisTexts()).join("|"))
  let lim = await rule()
  check("lines: limit: is a red rule across the plot", !!lim && lim.stroke === hex(await color("--c-danger")) && Number(lim.x2) < -100, JSON.stringify(lim))
  check("lines: the rule sits at the limit (99 of 96..100)", !!lim && /translate\(\d+(\.\d+)?,39\.5\)/.test(lim.at), lim?.at)
  check("lines wide: the figure says what it shows", (await ev(`document.querySelector(".jot-dchart").getAttribute("aria-label")`)) === "Line chart of API, Web, limit 99%, 7 points", await ev(`document.querySelector(".jot-dchart").getAttribute("aria-label")`))

  // props from data: they redraw when it changes
  errs = await draw(`card w:[560px]\n  lines labels:@days series:@uptime max:@cap limit:@lim suffix:"%" h:[220px]`, { days, uptime, cap: 100 as any, lim: 99 as any })
  const before = await rule()
  await ev(`jot.renderer.setState("lim", 98)`)
  await d.settledErrors(6000, 500)
  const after = await rule()
  check("props from data: limit:@lim draws, and moves when it changes", !!before && !!after && before.at !== after.at, `${before?.at} → ${after?.at}`)
  await ev(`jot.renderer.setState("cap", 104)`)
  await d.settledErrors(6000, 500)
  check("props from data: max:@cap tops the scale, and follows it", (await axisLabel("Y")).endsWith("to 104"), await axisLabel("Y"))
  await ev(`jot.renderer.setState("uptime", ${JSON.stringify([uptime[0]])})`)
  await d.settledErrors(6000, 500)
  check("wide data from data: new series redraw", (await count(".jot-dchart svg .mark-line path")) === 1)

  // words under the x labels (Switch's ticks), when ticks: are words
  await draw(`lines labels:@days series:@uptime ticks:["","Tue","","Thu","","Sat",""] h:[200px]`, { days, uptime })
  check("ticks: as words write those under their labels only", (await axisTexts()).filter((t) => /^[A-Z]/.test(t)).join("|") === "Tue|Thu|Sat", (await axisTexts()).join("|"))

  // ------------------------------------------------------------------ bars: horizontal, prefix/suffix on labels, limit
  errs = await draw(`card "p95" w:[520px]\n  bars labels:@regions series:@latency horizontal labels suffix:" ms" limit:250 h:[220px]`, { regions, latency })
  check("bars horizontal: draws clean", errs.length === 0, JSON.stringify(errs))
  check("bars horizontal: the categories run down the y axis", (await axisLabel("Y")).endsWith("5 values: North, South, East, West, Central") && (await axisLabel("X")).startsWith("X-axis for a linear scale"), (await axisLabel("Y")) + " / " + (await axisLabel("X")))
  const boxes = await ev<{ w: number; h: number }[]>(`[...document.querySelectorAll(".jot-dchart svg .mark-rect.role-mark path")].map(p => { const b = p.getBBox(); return { w: Math.round(b.width), h: Math.round(b.height) } })`)
  check("bars horizontal: bars are drawn sideways (one height, widths by value)", boxes.length === 5 && new Set(boxes.map((b) => b.h)).size === 1 && boxes[3].w > boxes[0].w && boxes[0].w > boxes[2].w, JSON.stringify(boxes))
  check("bars: suffix: on each value label", (await texts(".jot-dchart svg .mark-text.role-mark text")).join("|") === "182 ms|240 ms|131 ms|305 ms|158 ms", (await texts(".jot-dchart svg .mark-text.role-mark text")).join("|"))
  check("bars: suffix: on the axis labels", (await axisTexts()).some((t) => t === "100 ms"), (await axisTexts()).join("|"))
  lim = await rule()
  check("bars horizontal: the limit is a vertical rule", !!lim && Number(lim.y2) !== 0 && lim.stroke === hex(await color("--c-danger")), JSON.stringify(lim))
  // the tooltip writes the value as it's shown
  const west = await ev<{ x: number; y: number }>(`(() => { const p = document.querySelectorAll(".jot-dchart svg .mark-rect.role-mark path")[3]; p.scrollIntoView({ block: "center" }); const b = p.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 } })()`)
  await d.mouse("mouseMoved", west.x - 20, west.y)
  await d.mouse("mouseMoved", west.x, west.y)
  await d.frames(3)
  const tip = await ev<string>(`document.querySelector("#vg-tooltip-element")?.textContent ?? ""`)
  check("bars: the tooltip writes the value with its suffix", tip.includes("305 ms"), tip)
  check("bars: a lone series keeps its name in the tooltip (p95), though it takes no color", tip.includes("p95"), tip)

  // a bound collection, `horizontal` as the flag every element takes
  await draw(`bars @sales x:month y:sales color:region horizontal h:[200px]`, { sales })
  check("bars @rows horizontal: horizontal (the bug: it drew vertical)", (await axisLabel("Y")).includes("discrete") && (await axisLabel("X")).includes("linear"), (await axisLabel("Y")) + " / " + (await axisLabel("X")))
  // limit: is the rule, never a cut of the rows
  await draw(`bars @sales x:month y:sales color:region limit:100 h:[200px]`, { sales })
  check("bars: limit: no longer cuts the rows", (await count(".jot-dchart svg .mark-rect.role-mark path")) === 4 && !!(await rule()))

  // prefix: with fmt:, on axis and value labels
  await draw(`lines @rev x:m y:v prefix:"$" fmt:compact labels h:[200px]`, { rev: [{ m: "Q1", v: 1200 }, { m: "Q2", v: 2400 }, { m: "Q3", v: 1800 }] })
  check("prefix: + fmt: on value labels", (await texts(".jot-dchart svg .mark-text.role-mark text")).join("|") === "$1.2k|$2.4k|$1.8k", (await texts(".jot-dchart svg .mark-text.role-mark text")).join("|"))
  check("prefix: + fmt: on the axis", (await axisTexts()).some((t) => /^\$\d(\.\d)?k$/.test(t)), (await axisTexts()).join("|"))

  // area: one series takes the tone on its line too; limit past the values stretches the scale to show the rule
  await draw(`area labels:@weeks series:@used limit:90 suffix:" GB" h:[200px]`, { weeks: ["W1", "W2", "W3", "W4"], used: [{ name: "Used", values: [42, 48, 51, 58] }] })
  check("area: its line takes the area's color", (await ev(`document.querySelector(".jot-dchart svg .mark-line path")?.getAttribute("stroke")`)) === hex(await color("--c-accent")))
  check("area: a limit above the values stretches the scale to it", Number(/to (\d+)/.exec(await axisLabel("Y"))?.[1] ?? 0) >= 90 && !!(await rule()), await axisLabel("Y"))

  // histogram bins from data
  const totals = Array.from({ length: 200 }, (_, i) => ({ total: (i * 37) % 100 }))
  await draw(`histogram @o x:total bins:@b h:[200px]`, { o: totals, b: 4 as any })
  const few = await count(".jot-dchart svg .mark-rect.role-mark path")
  await ev(`jot.renderer.setState("b", 20)`)
  await d.settledErrors(6000, 500)
  const many = await count(".jot-dchart svg .mark-rect.role-mark path")
  check("histogram: bins:@b from data, and follows it", few > 0 && few <= 5 && many > few, `${few} → ${many}`)

  // ------------------------------------------------------------------ kv over rows, alert:
  const fields = [
    { label: "Plan", value: "Pro" },
    { label: "Card", value: "Expired", alert: true },
    { label: "Balance", value: "$42.50", alert: true },
  ]
  await d.render(`card w:[400px]\n  kv @fields\n    item ^label ^value alert:^alert`, { data: { fields }, final: true })
  await d.frames(2)
  const pairs = () => ev<string>(`[...document.querySelectorAll(".jot-kv > div")].map(r => r.querySelector("dt").textContent + "=" + r.querySelector("dd .jot-kv-text").textContent).join("|")`)
  check("kv @rows: its item repeats per row", (await pairs()) === "Plan=Pro|Card=Expired|Balance=$42.50", await pairs())
  check("kv @rows: still dt/dd pairs in a dl", (await ev(`document.querySelector(".jot-kv").tagName + document.querySelectorAll(".jot-kv > div > dt + dd").length`)) === "DL3")
  check("kv alert: the alerting values are marked (data-alert)", JSON.stringify(await ev(`[...document.querySelectorAll(".jot-kv dd")].map(dd => dd.hasAttribute("data-alert"))`)) === JSON.stringify([false, true, true]))
  check("kv alert: inked with the danger ink", (await ev(`getComputedStyle(document.querySelector(".jot-kv dd[data-alert]")).color`)) === (await color("--c-danger-ink")))
  check("kv alert: a warning glyph that says alert", (await count(".jot-kv dd[data-alert] .jot-kv-alert svg")) === 2 && (await texts(".jot-kv dd[data-alert] .jot-kv-alert")).every((t) => t.trim() === "alert:") && (await count(".jot-kv dd:not([data-alert]) .jot-kv-alert")) === 0)
  await ev(`jot.renderer.setState("fields", ${JSON.stringify([{ ...fields[0], alert: true }, { ...fields[1], alert: false }, fields[2], { label: "Seats", value: "18 of 20" }])})`)
  await d.frames(2)
  check("kv @rows: rows that change redraw (a new row, alerts flipped)", (await pairs()) === "Plan=Pro|Card=Expired|Balance=$42.50|Seats=18 of 20" && JSON.stringify(await ev(`[...document.querySelectorAll(".jot-kv dd")].map(dd => dd.querySelectorAll(".jot-kv-alert").length)`)) === JSON.stringify([1, 0, 1, 0]), await pairs())
  // an object is one row; fmt: and prefix: (from the row) format the value
  await d.render(`kv @plan\n  item "Plan" ^name\n  item "Price" ^price fmt:usd prefix:^sign\n  item "Seats" ^seats suffix:" seats"`, { data: { plan: { name: "Team", price: 240, sign: "≈", seats: 12 } as any }, final: true })
  await d.frames(2)
  check("kv @object: one row; fmt:, prefix: from the row, suffix:", (await pairs()) === "Plan=Team|Price=≈$240|Seats=12 seats", await pairs())
  // a static kv, as it was
  await d.render(`kv\n  item "Plan" "Pro"\n  item "Seats" #seats mono\n  item "Status"\n    badge "Active" tone:positive`)
  await ev(`jot.renderer.setState("seats", 12)`)
  await d.frames(2)
  const kv = await ev<string>(`[...document.querySelectorAll(".jot-kv dt")].map(e => e.textContent).join("|") + "=" + [...document.querySelectorAll(".jot-kv dd")].map(e => e.textContent).join("|")`)
  check("kv static: unchanged (strings, #state, child nodes)", kv === "Plan|Seats|Status=Pro|12|Active", kv)
  check("kv static: dt/dd pairs in a dl, no alert marks", (await ev(`document.querySelector(".jot-kv").tagName + document.querySelectorAll(".jot-kv > div > dt + dd").length + document.querySelectorAll(".jot-kv-alert").length`)) === "DL30")

  // ------------------------------------------------------------------ rows that aren't objects
  // a chart handed a list of words (two widgets on one page sharing a data name) names what's missing; it never throws
  const logsBefore = d.logs().length
  const wordErrs = await draw(`heatmap @days x:date y:count`, { days: ["Mon", "Tue", "Wed"] })
  const thrown = d.logs().slice(logsBefore)
  check("rows that aren't objects: no exception", thrown.length === 0, thrown.slice(0, 2).join(" | "))
  check("rows that aren't objects: the chart says the field is missing", wordErrs.some((e: any) => String(e.message) === 'heatmap: no field "date" for x (the rows have no fields)'), JSON.stringify(wordErrs).slice(0, 300))

  // ------------------------------------------------------------------ histogram bins: as a count (Switch's binning)
  await draw(`histogram @h x:v bins:6`, { h: [1.2, 2.5, 2.7, 3.1, 4.8].map((v) => ({ v })) })
  check("histogram bins:6 is a count: six one-wide bins from 1 to 7 over 1.2..4.8, the empty ones kept", (await axisLabel("X")).endsWith("values from 1 to 7") && (await count(".jot-dchart svg .mark-rect.role-mark path")) === 4, `${await axisLabel("X")} / ${await count(".jot-dchart svg .mark-rect.role-mark path")} bars`)

  // ------------------------------------------------------------------ axe, light and dark
  await d.eval(`${AXE}\n;1`)
  await d.eval(`(() => { const s = document.createElement("style"); s.textContent = "html, body { background: var(--bg); color: var(--fg); }"; document.head.append(s); return 1 })()`)
  const axe = () =>
    ev<any[]>(`(async () => { const r = await axe.run(jot.root(), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] }); return r.violations.map(v => ({ id: v.id, n: v.nodes.length, t: v.nodes[0].target.join(" "), s: (v.nodes[0].failureSummary || "").slice(0, 200) })) })()`)
  for (const theme of ["light", "dark"]) {
    await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] })
    await d.eval(`document.documentElement.dataset.theme = ${q(theme)}`)
    await draw(`col gap:4\n  card "Billing" w:[400px]\n    kv @fields\n      item ^label ^value alert:^alert\n  card "Uptime" w:[560px]\n    lines labels:@days series:@uptime max:100 limit:99 suffix:"%" h:[200px]\n  card w:[520px]\n    bars labels:@regions series:@latency horizontal labels suffix:" ms" limit:250 h:[200px]`, { fields, days, uptime, regions, latency })
    const res = await axe()
    check(`axe (${theme}): kv with alerts and the charts are clean`, res.length === 0, JSON.stringify(res))
  }
  await d.eval(`delete document.documentElement.dataset.theme`)
  await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] })

  // ------------------------------------------------------------------ the gallery: the new blocks, every prefix
  const gallery = readFileSync(new URL("../../src/gallery/data.jot", import.meta.url), "utf8")
  const mine = ["kv-rows", "lines-wide", "bars-horizontal", "area-cap"]
  const blocks = gallery
    .split(/^(?=\/\/ --- )/m)
    .filter((b) => b.startsWith("// --- "))
    .map((b) => ({ name: /^\/\/ --- ([\w-]+)/.exec(b)![1], src: b }))
    .filter((b) => mine.includes(b.name))
  for (const want of mine) check(`gallery: has ${want}`, blocks.some((b) => b.name === want))
  for (const b of blocks) {
    await d.render(b.src)
    const e = (await d.settledErrors(8000, 400)).filter((x: any) => !/load|network|fetch/i.test(x.message))
    const drawn = b.name.startsWith("kv") ? await count(".jot-kv > div") : await count(".jot-dchart svg .role-mark path, .jot-dchart svg .role-mark line")
    check(`gallery ${b.name}: renders clean`, e.length === 0 && (await count(".jot-broken")) === 0 && drawn > 0, JSON.stringify(e))
    const lines = b.src.split("\n")
    let bad = ""
    for (let k = 1; k <= lines.length; k++) {
      const head = lines.slice(0, k - 1).join("\n")
      const line = lines[k - 1]
      for (const cut of [line, line.slice(0, Math.ceil(line.length / 2))]) {
        const prefix = head ? `${head}\n${cut}` : cut
        const r = await ev(`(() => { try { jot.render(${q(prefix)}, { keep: true, final: false }); return document.querySelectorAll(".jot-broken").length } catch (e) { return "throw: " + e.message } })()`)
        if (r !== 0) bad ||= `line ${k}: ${String(r)}`
      }
    }
    check(`gallery ${b.name}: every prefix renders`, !bad, bad)
  }
  const logs = d.logs().filter((l) => /^(exception|console\.error)/.test(l) && !/Failed to load resource|net::|404/i.test(l))
  check("no uncaught page errors", logs.length === 0, JSON.stringify(logs.slice(0, 3)))
} finally {
  await d.close()
}

// screenshots of the new blocks, light and dark, wide and narrow (JOT_SHOTS=<dir>)
if (SHOTS) {
  const gallery = readFileSync(new URL("../../src/gallery/data.jot", import.meta.url), "utf8")
  const blocks = gallery
    .split(/^(?=\/\/ --- )/m)
    .filter((b) => /^\/\/ --- (kv-rows|lines-wide|bars-horizontal|area-cap)\b/.test(b))
    .map((b) => ({ name: /^\/\/ --- ([\w-]+)/.exec(b)![1], src: b }))
  for (const dark of [false, true])
    for (const width of [1100, 390]) {
      const s = await open({ dark, width, height: 1000 })
      try {
        for (const b of blocks) {
          await s.render(b.src)
          await s.settledErrors(8000, 600)
          await s.frames(3)
          await s.shot(`${SHOTS}/${b.name}-${dark ? "dark" : "light"}-${width < 600 ? "narrow" : "wide"}.png`, ".jot-root > *:not([hidden])")
        }
      } finally {
        await s.close()
      }
    }
}
done()
