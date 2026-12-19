// The house status line and live readouts: mark (every name, from data, flags), timer (counting down and up
// from asof while running, still when not, an ends countdown, stopping when it leaves), status (its pieces,
// alert ink, the progress rule, one link that opens a new tab, a note, cells under it), meter (cells and the
// min-one rule, levels, figure/fmt/suffix, alert, max from data), live progress, slider and segmented fields
// from data, an icon with an empty name; every gallery block renders, and so does every prefix of it.
// The clock is the page's: Date.now is pinned and setTimeout shortened while a section checks ticking.
import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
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
  // page helpers: a token's resolved color, and a pinned clock (setTimeout shortened so a redraw comes quickly)
  await d.eval(`(() => {
    window.__col = (v) => { const s = document.createElement("span"); s.style.color = v; (jot.root() || document.body).append(s); const c = getComputedStyle(s).color; s.remove(); return c }
    window.__realNow = Date.now; window.__realST = window.setTimeout; window.__st = 0
    window.__clock = (t) => { window.__t = t; Date.now = () => window.__t; window.setTimeout = (f, ms, ...a) => { window.__st++; return window.__realST(f, Math.min(Number(ms) || 0, 30), ...a) } }
    window.__unclock = () => { Date.now = window.__realNow; window.setTimeout = window.__realST }
  })()`)
  return d
}

// the gallery blocks: the task's scratch file until the lead merges them into src/gallery/live.jot
const MINE = ["mark", "timer", "status", "status-cells", "meter-segments", "progress-live", "slider-rows", "segmented-data", "icon-data"]
const SCRATCH = `${homedir()}/scratch/task-e9ade727d3a3/full48/gallery/status.jot`
const GALLERY = process.env.JOT_GALLERY ?? (existsSync(SCRATCH) ? SCRATCH : new URL("../../src/gallery/live.jot", import.meta.url).pathname)
const nameOf = (b: string) => /^\/\/ --- ([\w-]+)/.exec(b)![1]

const T0 = 1797613200000
const MIN = 60_000

const d = await open()
const texts = (sel: string) => d.eval<string[]>(`[...document.querySelectorAll(${JSON.stringify(sel)})].map(e => e.textContent.trim())`)
const attr = (sel: string, a: string) => d.eval<string | null>(`document.querySelector(${JSON.stringify(sel)})?.getAttribute(${JSON.stringify(a)}) ?? null`)
const waitText = (sel: string, want: string, ms = 3000) => d.waitFor(`document.querySelector(${JSON.stringify(sel)})?.textContent.trim() === ${JSON.stringify(want)}`, ms)
try {
  // ------------------------------------------------------------------ mark: every name, aliases, one glyph each
  await d.render(`row
  mark running
  mark needs
  mark needsYou
  mark ringing
  mark stop
  mark warn
  mark alert
  mark conflict
  mark done`)
  await d.settledErrors(4000, 200)
  const marks = await d.eval<{ glyph: string; role: string; label: string; tip: string; vb: string; w: number; fs: number; color: string }[]>(
    `[...document.querySelectorAll(".jot-mark")].map(m => { const g = m.querySelector(".jot-glyph"); const svg = g.querySelector("svg"); return { glyph: [...m.querySelectorAll(".jot-glyph")].map(x => x.dataset.glyph).join(), role: g.getAttribute("role"), label: g.getAttribute("aria-label"), tip: m.querySelector("ui-tooltip-content")?.textContent ?? "", vb: svg.getAttribute("viewBox"), w: parseFloat(getComputedStyle(svg).width), fs: parseFloat(getComputedStyle(g).fontSize), color: getComputedStyle(g).color } })`,
  )
  check("mark: each name draws one glyph (needsYou and alert are aliases)", marks.map((m) => m.glyph).join("|") === "running|needs|needs|ringing|stop|warn|warn|conflict|done", marks.map((m) => m.glyph).join("|"))
  check("mark: role img with a spoken name", marks.every((m) => m.role === "img") && marks.map((m) => m.label).join("|") === "running|needs you|needs you|ringing|stopped|warning|warning|conflict|done", marks.map((m) => m.label).join("|"))
  check("mark: each has a tooltip naming it", marks.map((m) => m.tip).join("|") === "Running|Needs you|Needs you|Ringing|Stopped|Warning|Warning|Conflict|Done", marks.map((m) => m.tip).join("|"))
  check("mark: a uniform set about 1em", marks.every((m) => m.vb === "0 0 16 16" && Math.abs(m.w - m.fs) < 1.5), JSON.stringify(marks.map((m) => [m.vb, m.w, m.fs])))
  const tones = await d.eval<Record<string, string>>(`({ accent: __col("var(--c-accent)"), danger: __col("var(--c-danger)"), warning: __col("var(--c-warning)") })`)
  check("mark: needs is the accent, warn and stop are danger, conflict a warning", marks[1].color === tones.accent && marks[4].color === tones.danger && marks[5].color === tones.danger && marks[7].color === tones.warning, JSON.stringify([marks.map((m) => m.color), tones]))
  const anim = await d.eval<string>(`getComputedStyle(document.querySelector(".jot-glyph-running svg g[data-k]")).animationName`)
  check("mark: the runner moves", anim === "jot-run", anim)
  await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] })
  const still = await d.eval<{ anim: string; shown: number }>(`(() => { const gs = [...document.querySelectorAll(".jot-glyph-running svg g[data-k]")]; return { anim: getComputedStyle(gs[0]).animationName, shown: gs.filter(g => getComputedStyle(g).visibility === "visible").length } })()`)
  check("mark: with reduced motion the runner stands still in one pose", still.anim === "none" && still.shown === 1, JSON.stringify(still))
  await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] })

  // a literal name that isn't one is the agent's error
  await d.render(`mark bogus`)
  const bogus = await d.settledErrors(3000, 200)
  check("mark: an unknown literal name is reported", bogus.some((e: any) => /isn't a mark/.test(e.message)), JSON.stringify(bogus))

  // from data: a name, empty or unknown draws nothing and takes no space
  const jobs = [
    { id: "j1", mark: "running" },
    { id: "j2", mark: "needsYou" },
    { id: "j3", mark: "" },
    { id: "j4", mark: "nonsense" },
    { id: "j5", mark: "alert" },
  ]
  await d.render(`col @jobs
  row
    mark ^mark
    text ^id
mark @state`, { data: { jobs, state: "done" } as any })
  await d.settledErrors(4000, 200)
  const fromData = await d.eval<{ g: string; w: number }[]>(`[...document.querySelectorAll(".jot-mark")].map(m => ({ g: [...m.querySelectorAll(".jot-glyph")].map(x => x.dataset.glyph).join(), w: m.getBoundingClientRect().width }))`)
  check("mark ^mark: names from rows (aliases too)", fromData.map((m) => m.g).join("|") === "running|needs|||warn|done", fromData.map((m) => m.g).join("|"))
  check("mark ^mark: empty and unknown draw nothing and take no space", fromData[2].w === 0 && fromData[3].w === 0 && fromData[0].w > 0, JSON.stringify(fromData))
  await d.eval(`jot.setData({ state: "conflict" })`)
  check("mark @name: follows the data", await d.waitFor(`document.querySelectorAll(".jot-mark")[5]?.querySelector(".jot-glyph")?.dataset.glyph === "conflict"`, 2000))
  await d.eval(`jot.setData({ state: "" })`)
  check("mark @name: an empty value clears it", await d.waitFor(`document.querySelectorAll(".jot-mark")[5]?.children.length === 0`, 2000))

  // flags: each true glyph, in the order written
  const alarms = [
    { id: "a1", running: true, needsYou: true, conflict: false, ringing: true },
    { id: "a2", running: false, needsYou: false, conflict: false, ringing: false },
    { id: "a3", running: false, needsYou: false, conflict: true, ringing: false },
  ]
  await d.render(`col @alarms
  row
    mark running:^running needs:^needsYou conflict:^conflict ringing:^ringing
    text ^id`, { data: { alarms } })
  await d.settledErrors(4000, 200)
  const flags = () => d.eval<string[]>(`[...document.querySelectorAll(".jot-mark")].map(m => [...m.querySelectorAll(".jot-glyph")].map(x => x.dataset.glyph).join())`)
  let fl = await flags()
  check("mark flags: each true one, in order", fl.join("|") === "running,needs,ringing||conflict", fl.join("|"))
  check("mark flags: none true draws nothing", (await d.eval(`document.querySelectorAll(".jot-mark")[1].getBoundingClientRect().width`)) === 0)
  await d.eval(`jot.setData({ alarms: ${JSON.stringify([{ ...alarms[0], needsYou: false }, { ...alarms[1], ringing: true }, alarms[2]])} })`)
  await d.waitFor(`document.querySelectorAll(".jot-mark")[1]?.children.length > 0`, 2000)
  fl = await flags()
  check("mark flags: follow the data", fl.join("|") === "running,ringing|ringing|conflict", fl.join("|"))

  // ------------------------------------------------------------------ timer: from the clock, never from a counter
  await d.eval(`__clock(${T0})`)
  const timers = [
    { id: "down", left: 300000, asof: T0 - 61000, running: true },
    { id: "held", left: 300000, asof: T0 - 61000, running: false },
    { id: "up", elapsed: 1394000, asof: T0 - 10000, running: true },
    { id: "long", left: 3725000, asof: T0, running: false },
    { id: "over", left: 5000, asof: T0 - 20000, running: true },
  ]
  await d.render(`col @timers
  row
    text ^id
    timer left:^left elapsed:^elapsed asof:^asof running:^running
row
  timer ends:@ends
  timer ends:@endsIso
  timer ends:@past`, { data: { timers, ends: T0 + 90 * MIN, endsIso: new Date(T0 + 45 * MIN + 10_000).toISOString(), past: T0 - MIN } as any })
  const shownTimes = () => texts(".jot-timer")
  let times = await shownTimes()
  check("timer: left counts down from asof while running", times[0] === "3:59", times[0])
  check("timer: not running shows the value as given", times[1] === "5:00", times[1])
  check("timer: elapsed counts up from asof", times[2] === "23:24", times[2])
  check("timer: an hour or more is h:mm:ss", times[3] === "1:02:05", times[3])
  check("timer: never below 0:00", times[4] === "0:00", times[4])
  check("timer: ends counts down to a moment as h:mm (ms, ISO)", times[5] === "1:30" && times[6] === "0:45", `${times[5]} ${times[6]}`)
  check("timer: an ends in the past is 0:00", times[7] === "0:00", times[7])
  check("timer: role timer, tabular figures", (await d.eval(`[...document.querySelectorAll(".jot-timer")].every(e => e.getAttribute("role") === "timer" && getComputedStyle(e).fontVariantNumeric.includes("tabular-nums"))`)) === true)
  check("timer: its name says what it means", (await attr(".jot-timer", "aria-label")) === "3 minutes 59 seconds left", await attr(".jot-timer", "aria-label"))
  await d.eval(`window.__t += ${MIN}`)
  await waitText(".jot-timer", "2:59")
  times = await shownTimes()
  check("timer: a minute later it has moved on (down, up, ends)", times[0] === "2:59" && times[2] === "24:24" && times[5] === "1:29", times.join(" "))
  check("timer: one not running doesn't move", times[1] === "5:00" && times[3] === "1:02:05", times.join(" "))
  await d.eval(`window.__t += 2 * ${MIN}`)
  await waitText(".jot-timer", "0:59")
  check("timer: the countdown keeps going from the clock", (await shownTimes())[0] === "0:59", (await shownTimes())[0])
  await d.eval(`window.__t += 5 * ${MIN}`)
  await waitText(".jot-timer", "0:00")
  check("timer: past zero it stays at 0:00", (await shownTimes())[0] === "0:00")
  // a value from data restarts it: asof moves, the count follows
  await d.eval(`jot.setData({ timers: ${JSON.stringify(timers.map((t) => (t.id === "down" ? { ...t, left: 120000, asof: T0 + 8 * MIN } : t)))} })`)
  check("timer: new data redraws from its asof", await waitText(".jot-timer", "2:00"), (await shownTimes())[0])

  // it stops: one not running holds, and one that's gone no longer draws (its old element keeps its last text)
  await d.render(`timer left:90000 asof:${T0 + 8 * MIN} running:true
timer left:90000 asof:${T0 + 8 * MIN} running:false`)
  await d.eval(`window.__old = document.querySelectorAll(".jot-timer")[0]`)
  await d.eval(`window.__t += 10000`)
  check("timer: running, it ticks", await waitText(".jot-timer", "1:20"), (await texts(".jot-timer")).join())
  check("timer: not running, it holds", (await texts(".jot-timer"))[1] === "1:30", (await texts(".jot-timer"))[1])
  await d.render(`text "gone"`)
  await d.eval(`window.__t += 10000`)
  await Bun.sleep(1200)
  check("timer: gone, it stops drawing", (await d.eval(`__old.textContent`)) === "1:20", await d.eval(`__old.textContent`))

  // ------------------------------------------------------------------ progress: live, at of from asof while running
  const T1 = T0 + 10 * MIN
  await d.eval(`__clock(${T1})`)
  const tracks = [
    { id: "p1", at: 60000, of: 240000, asof: T1 - 30000, playing: true },
    { id: "p2", at: 60000, of: 240000, asof: T1 - 30000, playing: false },
    { id: "p3", at: 230000, of: 240000, asof: T1 - 60000, playing: true },
  ]
  await d.render(`col @tracks
  progress at:^at of:^of asof:^asof running:^playing
progress @done max:@total
progress 64`, { data: { tracks, done: 3, total: 12 } as any })
  const fills = () => d.eval<number[]>(`[...document.querySelectorAll(".jot-progress-field")].map(w => +(+w.style.getPropertyValue("--fill")).toFixed(4))`)
  let pf = await fills()
  check("progress live: (at + now - asof) / of while running", pf[0] === 0.375, pf.join())
  check("progress live: paused is at / of", pf[1] === 0.25, pf.join())
  check("progress live: clamped at the end", pf[2] === 1, pf.join())
  check("progress: max from data", pf[3] === 0.25, pf.join())
  check("progress: a value over 1 is a percentage", pf[4] === 0.64, pf.join())
  check("progress live: aria value follows", (await attr(".jot-progress", "aria-valuenow")) === "37.5", await attr(".jot-progress", "aria-valuenow"))
  await d.eval(`window.__t += ${MIN}`)
  await d.waitFor(`+document.querySelector(".jot-progress-field").style.getPropertyValue("--fill") > 0.6`, 3000)
  pf = await fills()
  check("progress live: a minute later it has moved, the paused one hasn't", pf[0] === 0.625 && pf[1] === 0.25, pf.join())
  await d.eval(`__unclock()`)

  // ------------------------------------------------------------------ status: its pieces
  const rows = [
    { id: "r1", label: "NW-1042 · Riverside Cafe", mark: "warn", detail: "Proof rejected", alert: true, values: ["$184.00", "Tue"], progress: 0.4, ends: Date.now() + 90 * MIN + 10_000, url: "https://example.com/o/1", note: "Re-cut at 0.8 mm" },
    { id: "r2", label: "Hill Studio", mark: "running", detail: "Ornaments", alert: false, values: ["$312.50"], progress: 60, ends: null, url: "", note: "" },
    { id: "r3", label: "Quiet", mark: "", detail: "", alert: false, values: [], progress: null, ends: null, url: "", note: "Only a note" },
  ]
  await d.render(`button "Before"
col @rows gap:0
  status ^label mark:^mark detail:^detail alert:^alert values:^values progress:^progress ends:^ends href:^url note:^note
button "After"`, { data: { rows } })
  await d.settledErrors(4000, 200)
  const st = await d.eval<any[]>(`[...document.querySelectorAll(".jot-status")].map(s => {
    const line = s.querySelector(".jot-status-line"), rule = s.querySelector(".jot-status-rule")
    return { tag: line.tagName, href: line.getAttribute("href"), target: line.getAttribute("target"), rel: line.getAttribute("rel"),
      mark: [...s.querySelectorAll(".jot-status-mark .jot-glyph")].map(g => g.dataset.glyph).join(),
      label: s.querySelector(".jot-status-label").textContent, detail: s.querySelector(".jot-status-detail").textContent,
      values: [...s.querySelectorAll(".jot-status-end > :not(.jot-status-ends)")].map(v => v.textContent),
      ends: s.querySelector(".jot-status-ends").hidden ? "" : s.querySelector(".jot-status-ends").textContent,
      alert: s.hasAttribute("data-alert"), detailColor: getComputedStyle(s.querySelector(".jot-status-detail")).color,
      rule: getComputedStyle(rule).display === "none" ? -1 : rule.getBoundingClientRect().width / line.getBoundingClientRect().width, ruleH: rule.getBoundingClientRect().height,
      tabbable: [...s.querySelectorAll("a[href], [tabindex]")].filter(e => e.tabIndex >= 0).length,
      note: s.querySelector(".jot-status-note")?.textContent ?? "" } })`)
  const danger = await d.eval<string>(`__col("var(--c-danger-ink)")`)
  check("status: mark, label, detail, values", st[0].mark === "warn" && st[0].label === "NW-1042 · Riverside Cafe" && st[0].detail === "Proof rejected" && st[0].values.join() === "$184.00,Tue", JSON.stringify(st[0]))
  check("status: an empty mark draws nothing, no values no end", st[2].mark === "" && st[2].values.length === 0, JSON.stringify(st[2]))
  check("status: an h:mm countdown to ends", st[0].ends === "1:30" && st[1].ends === "", `${st[0].ends}|${st[1].ends}`)
  check("status: alert inks the detail red", st[0].alert && st[0].detailColor === danger && st[1].detailColor !== danger, `${st[0].detailColor} ${st[1].detailColor} ${danger}`)
  check("status: a 2px progress rule as wide as the progress (0..1, or a percentage)", Math.abs(st[0].rule - 0.4) < 0.02 && Math.abs(st[1].rule - 0.6) < 0.02 && st[0].ruleH === 2, `${st[0].rule} ${st[1].rule} ${st[0].ruleH}`)
  check("status: no progress, no rule", st[2].rule === -1 || st[2].rule === 0, st[2].rule)
  check("status: href makes the line a link to a new tab", st[0].tag === "A" && st[0].href === "https://example.com/o/1" && st[0].target === "_blank" && /noopener/.test(st[0].rel ?? ""), JSON.stringify(st[0]))
  check("status: no href, no link", st[1].href === null && st[1].target === null)
  check("status: one tab stop for a linked line", st[0].tabbable === 1, st[0].tabbable)
  check("status: a line with neither href nor note isn't a tab stop", st[1].tabbable === 0, st[1].tabbable)
  check("status: note is a hover note", st[0].note === "Re-cut at 0.8 mm" && st[2].note === "Only a note", `${st[0].note}|${st[2].note}`)
  check("status: the progress is spoken", (await d.eval(`document.querySelector(".jot-status-sr").textContent`)).includes("40%"))
  // the real keyboard: Tab from the button before lands on the link, then the noted line, then the button after
  await d.focus(".jot-root button")
  await d.key("Tab")
  check("status keys: Tab reaches the link", (await d.eval(`document.activeElement.matches(".jot-status-line") && document.activeElement.getAttribute("href")`)) === "https://example.com/o/1")
  check("status keys: focused, its note shows", await d.waitFor(`(() => { const c = document.querySelector(".jot-status-note"); return !!c && c.getBoundingClientRect().height > 0 && getComputedStyle(c).visibility !== "hidden" })()`, 2500))
  await d.eval(`document.querySelector(".jot-status-line").addEventListener("click", e => { window.__opened = e.currentTarget.href + "|" + e.currentTarget.target; e.preventDefault() }, { once: true })`)
  await d.key("Enter")
  check("status keys: Enter opens it in a new tab", (await d.eval(`window.__opened`)) === "https://example.com/o/1|_blank", await d.eval(`window.__opened`))
  await d.key("Tab")
  check("status keys: the next stop is the noted line (no stops inside the link)", (await d.eval(`document.activeElement.closest(".jot-status")?.querySelector(".jot-status-label").textContent`)) === "Quiet")
  await d.key("Tab")
  check("status keys: then out", (await d.eval(`document.activeElement.textContent.trim()`)) === "After")
  // `max:100` reads a strict percentage (Switch's Row): 1 is 1%, not a whole rule
  await d.render(`col @rows gap:0\n  status ^label progress:^progress max:100`, { data: { rows: [{ id: "a", label: "one", progress: 1 }, { id: "b", label: "half", progress: 50 }] } })
  await d.frames(3)
  const pct = await d.eval<number[]>(`[...document.querySelectorAll(".jot-status")].map(s => s.querySelector(".jot-status-rule").getBoundingClientRect().width / s.querySelector(".jot-status-line").getBoundingClientRect().width)`)
  check("status max:100: progress 1 is 1%, 50 is half", pct[0] < 0.03 && Math.abs(pct[1] - 0.5) < 0.02, pct)

  // a whole line from one object, flags as its marks, cells under it at min: px
  await d.render(`status @line running:@line.running needs:@line.needsYou min:90
  grid @spools min:72
    text ^name`, { data: { line: { label: "Charlie", detail: "Printing 73%", running: true, needsYou: true, progress: 73, values: ["220°"] }, spools: [{ id: "a", name: "ASA" }, { id: "b", name: "PLA" }, { id: "c", name: "PETG" }] } as any })
  await d.settledErrors(4000, 200)
  const one = await d.eval<any>(`(() => { const s = document.querySelector(".jot-status"); return { label: s.querySelector(".jot-status-label").textContent, detail: s.querySelector(".jot-status-detail").textContent, values: s.querySelector(".jot-status-end").textContent, marks: [...s.querySelectorAll(".jot-status-mark .jot-glyph")].map(g => g.dataset.glyph).join(), cells: [...s.querySelectorAll(".jot-status-cells .jot-text, .jot-status-cells [data-type=text]")].map(t => t.textContent).join(), min: s.querySelector(".jot-status-cells").style.getPropertyValue("--cell-min"), rule: s.querySelector(".jot-status-rule").getBoundingClientRect().width / s.querySelector(".jot-status-line").getBoundingClientRect().width } })()`)
  check("status @line: label, detail and values from one object", one.label === "Charlie" && one.detail === "Printing 73%" && one.values.includes("220°"), JSON.stringify(one))
  check("status: flags draw its marks", one.marks === "running,needs", one.marks)
  check("status: children are cells under the line", one.cells === "ASA,PLA,PETG", one.cells)
  check("status: min: sets the cells' width", one.min === "90px", one.min)
  check("status @line: its progress from the object", Math.abs(one.rule - 0.73) < 0.02, one.rule)

  // ------------------------------------------------------------------ meter: cells, levels, figure, alert, max from data
  await d.render(`slider #cap 10..200 =50 "Cap"
meter @cpu max:100 "CPU" segments:20 fmt:int suffix:"%"
meter @load max:@cores "Load" segments:20 fmt:short
meter @idle max:@cores "Idle" segments:20 fmt:short
meter 100 - @diskUsedPct max:100 figure:@diskFreeGb fmt:short suffix:GB "Disk free" segments:20 alert:@lowDisk
meter @pressure normal | warn | critical segments:3 "Pressure"
meter @zero max:100 segments:10 "Zero"
meter @load "Load, no max"
meter 20 max:#cap segments:10 "Of the cap"
meter @price max:400 figure:@price prefix:"$" fmt:int "Price"
meter @memory max:100 "Memory" alert:@hot
meter @memory max:100 "Memory calm"`, { data: { cpu: 20.5, load: 12.1, cores: 10, idle: 0.04, diskUsedPct: 89.8, diskFreeGb: 24.9, lowDisk: true, pressure: "warn", zero: 0, price: 123.4, memory: 28, hot: true } as any })
  await d.settledErrors(4000, 200)
  const meters = () =>
    d.eval<any[]>(`[...document.querySelectorAll(".jot-meter-field")].map(w => ({
      label: w.querySelector(".jot-meter-label")?.textContent ?? "", fill: +(+w.style.getPropertyValue("--fill")).toFixed(4),
      cells: w.querySelectorAll(".jot-meter-cell").length, lit: w.querySelectorAll(".jot-meter-cell[data-lit]").length,
      figure: w.querySelector(".jot-meter-figure")?.textContent ?? null, unit: w.querySelector(".jot-meter-unit")?.textContent ?? "",
      alert: w.hasAttribute("data-alert"), warn: !!w.querySelector(".jot-meter-warn") && getComputedStyle(w.querySelector(".jot-meter-warn")).display !== "none",
      litColor: w.querySelector(".jot-meter-cell[data-lit]") ? getComputedStyle(w.querySelector(".jot-meter-cell[data-lit]")).backgroundColor : "",
      ind: w.querySelector("ui-meter-indicator") ? getComputedStyle(w.querySelector("ui-meter-indicator")).backgroundImage : "",
      valuetext: w.querySelector("ui-meter").getAttribute("aria-valuetext") }))`)
  let m = await meters()
  const dangerFill = await d.eval<string>(`__col("var(--c-danger)")`)
  check("meter: segments:20 draws 20 cells, lit by the fill (20.5 of 100: 4)", m[0].cells === 20 && m[0].lit === 4, `${m[0].cells} ${m[0].lit}`)
  check("meter: max from data (12.1 of @cores 10 clamps full)", m[1].lit === 20 && m[1].fill === 1, `${m[1].lit} ${m[1].fill}`)
  check("meter: any value above zero lights one cell", m[2].lit === 1, m[2].lit)
  check("meter: zero lights none", m[5].lit === 0 && m[5].cells === 10, `${m[5].lit}/${m[5].cells}`)
  check("meter: figure: shown instead of the value, fmt:short, suffix smaller", m[3].figure === "25GB" && m[3].unit === "GB" && m[3].lit === 2, JSON.stringify(m[3]))
  check("meter: fmt:int with a % suffix", m[0].figure === "21%" && m[0].unit === "%", m[0].figure)
  check("meter: the figure is what a screen reader hears", m[3].valuetext === "25 GB" && m[0].valuetext === "21%", `${m[3].valuetext} ${m[0].valuetext}`)
  check("meter: levels as options: warn is 2 of 3, no figure", m[4].lit === 2 && m[4].cells === 3 && m[4].figure === null && m[4].valuetext === "warn", JSON.stringify(m[4]))
  check("meter: alert lights it red with a triangle", m[3].alert && m[3].warn && m[3].litColor === dangerFill && !m[0].warn, JSON.stringify([m[3].litColor, dangerFill, m[0].warn]))
  check("meter: alert on a continuous bar reddens the indicator", m[9].alert && m[9].ind !== m[10].ind && m[9].warn, `${m[9].ind} | ${m[10].ind}`)
  check("meter: a value over 1 with no max isn't a percentage (clamps full)", m[6].fill === 1, m[6].fill)
  check("meter: max:#cap from state (20 of 50: 4 of 10)", m[7].lit === 4, m[7].lit)
  check("meter: prefix and fmt on the figure", m[8].figure === "$123" && Math.abs(m[8].fill - 0.3085) < 0.001, `${m[8].figure} ${m[8].fill}`)
  check("meter: the label sits in the head above the bar", m[0].label === "CPU" && (await d.eval(`(() => { const w = document.querySelectorAll(".jot-meter-field")[0]; return w.querySelector(".jot-meter-head").getBoundingClientRect().bottom <= w.querySelector(".jot-meter-cells").getBoundingClientRect().top })()`)) === true)
  await d.eval(`jot.renderer.setState("cap", 100)`)
  await d.waitFor(`document.querySelectorAll(".jot-meter-field")[7].querySelectorAll(".jot-meter-cell[data-lit]").length === 2`, 2000)
  m = await meters()
  check("meter: follows its max when it changes (20 of 100: 2)", m[7].lit === 2, m[7].lit)
  await d.eval(`jot.setData({ pressure: "critical", lowDisk: false, cpu: 95 })`)
  await d.waitFor(`document.querySelectorAll(".jot-meter-field")[4].querySelectorAll(".jot-meter-cell[data-lit]").length === 3`, 2000)
  m = await meters()
  check("meter: follows the data (critical 3 of 3, cpu 95: 19, alert off)", m[4].lit === 3 && m[0].lit === 19 && m[0].figure === "95%" && !m[3].alert && !m[3].warn, JSON.stringify([m[4].lit, m[0].lit, m[0].figure, m[3].alert]))

  // ------------------------------------------------------------------ slider: range, steps and unit from a row
  const sliders = [
    { id: "width_mm", label: "Width", value: 40, min: 20, max: 80, steps: 60, unit: "mm" },
    { id: "hole_mm", label: "Hole", value: 5.2, min: 3, max: 8, steps: 50, unit: "mm" },
    { id: "angle", label: "Angle", value: 15, min: 0, max: 90, step: 5, unit: "°" },
  ]
  await d.render(`col @sliders gap:3
  slider ^value min:^min max:^max steps:^steps step:^step unit:^unit "{^label}"
slider #scale 50..200 =100 "Text size {#scale}%"`, { data: { sliders } })
  await d.settledErrors(4000, 200)
  const sl = () =>
    d.eval<any[]>(`[...document.querySelectorAll(".jot-slider-field")].map(f => { const s = f.querySelector("ui-slider"), v = f.querySelector(".jot-slider-value"); return {
      min: s.getAttribute("min"), max: s.getAttribute("max"), step: s.getAttribute("step"), label: f.querySelector(".jot-field-label").textContent,
      value: v ? v.textContent : null, seen: !!v && v.getBoundingClientRect().width > 0 && getComputedStyle(v).visibility !== "hidden",
      thumb: f.querySelector("ui-slider-thumb input[role=slider]")?.getAttribute("aria-label") ?? null } })`)
  let s = await sl()
  check("slider: min and max from the row", s[0].min === "20" && s[0].max === "80" && s[1].min === "3" && s[1].max === "8", JSON.stringify(s.map((x) => [x.min, x.max])))
  check("slider: steps: a count (60 over 20..80 is 1, 50 over 3..8 is 0.1)", Number(s[0].step) === 1 && Math.abs(Number(s[1].step) - 0.1) < 1e-9, `${s[0].step} ${s[1].step}`)
  check("slider: step: from the row", s[2].step === "5", s[2].step)
  check("slider: unit from the row (a word spaced, a sign glued)", s[0].value === "40 mm" && s[1].value === "5.2 mm" && s[2].value === "15°", s.map((x) => x.value).join("|"))
  check("slider: a label read from the row keeps the readout", s[0].label === "Width" && s[0].seen && s[1].label === "Hole" && s[1].seen, JSON.stringify(s[0]))
  check("slider: the thumb is named by the label", s[0].thumb === "Width" && s[1].thumb === "Hole", `${s[0].thumb} ${s[1].thumb}`)
  check("slider: a label showing its own value is its readout", s[3].label === "Text size 100%" && s[3].value === null, JSON.stringify(s[3]))
  await d.focus(".jot-slider-field ui-slider-thumb input")
  await d.key("ArrowRight")
  await d.waitFor(`document.querySelector(".jot-slider-value").textContent === "41 mm"`, 2000)
  s = await sl()
  const rowVal = await d.eval(`jot.state().sliders?.[0]?.value`)
  check("slider keys: a step of 1 moves it and writes the row", s[0].value === "41 mm" && rowVal === 41, `${s[0].value} ${rowVal}`)
  await d.eval(`jot.setData({ sliders: ${JSON.stringify([{ ...sliders[0], min: 30, max: 120, steps: 9 }, sliders[1], sliders[2]])} })`)
  await d.waitFor(`document.querySelector(".jot-slider-field ui-slider").getAttribute("max") === "120"`, 2000)
  s = await sl()
  check("slider: limits follow the row when it changes", s[0].min === "30" && s[0].max === "120" && Number(s[0].step) === 10, JSON.stringify(s[0]))
  await d.render(`col @parts
  number ^value min:^min max:^max step:^step unit:^unit "Width"`, { data: { parts: [{ id: "p", value: 40, min: 20, max: 80, step: 5, unit: "mm" }] } })
  await d.settledErrors(4000, 200)
  const num = await d.eval<any>(`(() => { const i = document.querySelector("ui-number-input.jot-number"); return i ? { min: i.getAttribute("min"), max: i.getAttribute("max"), step: i.getAttribute("step"), text: i.closest(".jot-root").textContent } : null })()`)
  check("number: min, max, step and unit from the row", !!num && num.min === "20" && num.max === "80" && num.step === "5" && num.text.includes("mm"), JSON.stringify(num))

  // ------------------------------------------------------------------ segmented: options from data, a list value
  const choices = [
    { id: "finish", label: "Finish", value: ["matte"], options: [{ label: "Matte", value: "matte" }, { label: "Silk", value: "silk" }, { label: "Gloss", value: "gloss" }] },
    { id: "infill", label: "Infill", value: 15, options: [10, 15, 25] },
  ]
  await d.render(`col @choices gap:3
  segmented ^value options:^options "{^label}"
segmented #size options:@sizes
select #pick "Pick" a | b | c`, { data: { choices, sizes: ["S", "M", "L"] } as any })
  await d.settledErrors(4000, 200)
  const seg = () =>
    d.eval<any[]>(`[...document.querySelectorAll("ui-segmented-control")].map(c => ({ items: [...c.querySelectorAll("ui-segmented-control-item")].map(i => i.textContent.trim()).join(), values: [...c.querySelectorAll("ui-segmented-control-item")].map(i => i.getAttribute("value")).join(), value: c.value, on: c.querySelector("ui-segmented-control-item[data-state=on], ui-segmented-control-item[aria-checked=true], ui-segmented-control-item[data-selected]")?.textContent.trim() ?? null, label: c.closest(".jot-labelled")?.querySelector(".jot-field-label")?.textContent ?? "" }))`)
  let sg = await seg()
  check("segmented: options from a row show their labels", sg[0].items === "Matte,Silk,Gloss" && sg[0].values === "matte,silk,gloss", JSON.stringify(sg[0]))
  check("segmented: a list value shows its first", sg[0].value === "matte", JSON.stringify(sg[0]))
  check("segmented: plain options from a row (numbers)", sg[1].items === "10,15,25" && sg[1].value === "15", JSON.stringify(sg[1]))
  check("segmented: options:@name from the data model", sg[2].items === "S,M,L", JSON.stringify(sg[2]))
  check("segmented: the label read from the row", sg[0].label === "Finish" && sg[1].label === "Infill", `${sg[0].label} ${sg[1].label}`)
  await d.click(`ui-segmented-control-item[value="gloss"]`)
  await d.waitFor(`JSON.stringify(jot.state().choices?.[0]?.value) === '["gloss"]'`, 2000)
  const written = await d.eval(`JSON.stringify(jot.state().choices?.[0]?.value)`)
  check("segmented: picking writes the value, as a list when it came as one", written === `["gloss"]`, written)
  await d.click(`ui-segmented-control-item[value="25"]`)
  await d.waitFor(`jot.state().choices?.[1]?.value === 25`, 2000)
  const typedBack = await d.eval(`JSON.stringify(jot.state().choices?.[1]?.value)`)
  check("segmented: a number option is written back as a number", typedBack === "25", typedBack)
  await d.eval(`jot.setData({ sizes: ["XS", "S", "M", "L", "XL"] })`)
  await d.waitFor(`document.querySelectorAll("ui-segmented-control")[2].querySelectorAll("ui-segmented-control-item").length === 5`, 2000)
  sg = await seg()
  check("segmented: options follow the data", sg[2].items === "XS,S,M,L,XL", sg[2].items)
  check("select: still draws its options", (await d.eval(`document.querySelectorAll(".jot-select-field ui-select-item, ui-select ui-select-item").length`)) === 3)

  // ------------------------------------------------------------------ icon: an empty name draws nothing
  await d.render(`col @files
  row
    icon ^kind
    text ^name
icon`, { data: { files: [{ id: "f1", name: "Plans", kind: "folder" }, { id: "f2", name: "notes", kind: "" }, { id: "f3", name: "Starred", kind: "star" }] } })
  await d.settledErrors(4000, 200)
  const icons = await d.eval<{ svg: number; w: number }[]>(`[...document.querySelectorAll(".jot-icon-wrap")].map(e => ({ svg: e.querySelectorAll("svg").length, w: e.getBoundingClientRect().width }))`)
  check("icon ^kind: an empty name draws nothing and takes no space", icons[1].svg === 0 && icons[1].w === 0, JSON.stringify(icons))
  check("icon ^kind: a name draws its icon", icons[0].svg === 1 && icons[2].svg === 1, JSON.stringify(icons))
  check("icon: no name at all is still the sparkle", icons[3].svg === 1, JSON.stringify(icons))

  // ------------------------------------------------------------------ the gallery: every block, every prefix
  const blocks = readFileSync(GALLERY, "utf8")
    .split(/^(?=\/\/ --- )/m)
    .filter((b) => b.startsWith("// --- ") && MINE.includes(nameOf(b)))
  for (const c of MINE) check(`gallery: has ${c}`, blocks.some((b) => nameOf(b) === c))
  for (const b of blocks) {
    const name = nameOf(b)
    await d.render(b)
    const errs = (await d.settledErrors(8000, 300)).filter((e: any) => !/load|network|fetch/i.test(e.message))
    const broken = await d.eval<number>(`document.querySelectorAll(".jot-broken").length`)
    check(`gallery ${name}: renders clean`, errs.length === 0 && broken === 0, JSON.stringify(errs))
    const lines = b.split("\n")
    let thrown = 0
    let brokenAt = ""
    for (let k = 1; k <= lines.length; k++) {
      const head = lines.slice(0, k - 1).join("\n")
      const line = lines[k - 1]
      // the whole line, and the line cut halfway (a token still streaming)
      for (const cut of [line, line.slice(0, Math.ceil(line.length / 2))]) {
        const prefix = head ? `${head}\n${cut}` : cut
        const r = await d.eval(`(() => { try { jot.render(${JSON.stringify(prefix)}, { keep: true, final: false }); return document.querySelectorAll(".jot-broken").length } catch (e) { return "throw: " + e.message } })()`)
        if (r !== 0) {
          thrown++
          brokenAt ||= `line ${k}: ${String(r)}`
        }
      }
    }
    check(`gallery ${name}: every prefix renders`, thrown === 0, brokenAt)
  }
  const logs = d.logs()
  const pageErrors = logs.filter((l) => /^(exception|console\.error)/.test(l) && !/Failed to load resource|net::|404/i.test(l))
  check("no uncaught page errors", pageErrors.length === 0, JSON.stringify(pageErrors.slice(0, 3)))
} finally {
  await d.close()
}
done()
