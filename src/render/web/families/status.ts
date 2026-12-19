// The house status line and its live readouts (Switch's Row, and the marks and times of its Line and Slot):
//   status  one line: a mark, the label, a quiet `detail:`, end figures (`values:`), an h:mm countdown to
//           `ends:`, a 2px progress rule along its foot; `href:` makes the whole line a link, `note:` a tooltip;
//           children go under it as cells
//   mark    a status glyph: running (a runner that runs), needs (a raised hand), ringing (a bell), stop (an
//           octagon), warn (a triangle), conflict (the triangle, amber), done (a tick); by name or by flags
//   timer   a time that runs from the clock: `left:` down or `elapsed:` up from `asof:` while `running:`,
//           or an h:mm countdown to `ends:`
// Times redraw from Date.now() when their figure is next due to change (never from a counter), and stop with
// their node and while nothing runs. `ticker` and `glyph` are shared with meter and progress (controls.ts).

import "@ui-sdk/web/tooltip"
import "./status.css"
import type { IRNode } from "../../../lang/ir"
import { evalExpr, evalValue } from "../../../lang/eval"
import { formatsOf, safeHref } from "../../../lang/format"
import { registerComponent, type Ctx } from "../core/registry"
import { truthy, type WebRenderer } from "../core/renderer"
import { h, partClass } from "../components/dom"
import { shown } from "../components/rich"
import { componentReporter } from "../escapes/components"

// ------------------------------------------------------------------ glyphs

export type Glyph = "running" | "needs" | "ringing" | "stop" | "warn" | "conflict" | "done"
export const GLYPHS: readonly Glyph[] = ["running", "needs", "ringing", "stop", "warn", "conflict", "done"]
const ALIASES: Record<string, Glyph> = { needsyou: "needs", alert: "warn", warning: "warn", stopped: "stop" }
/** Each glyph's accessible name (its tooltip says it capitalized). */
const NAMES: Record<Glyph, string> = { running: "running", needs: "needs you", ringing: "ringing", stop: "stopped", warn: "warning", conflict: "conflict", done: "done" }

/** A glyph's name from a word (`needsYou`, `alert` and `warning` are aliases), or undefined. */
export function glyphName(v: unknown): Glyph | undefined {
  if (typeof v !== "string") return undefined
  const k = v.trim().toLowerCase().replace(/[^a-z]/g, "")
  return (GLYPHS as readonly string[]).includes(k) ? (k as Glyph) : ALIASES[k]
}

// Drawn on a 16-unit grid as Switch's marks are (switch_ui::marks, the iPhone's Marks.swift), in currentColor.
// The triangle's "!" and the octagon's bar are holes (even-odd), so they show whatever is behind, in any theme.
const TRI = "M8 1.9 14.6 13.9H1.4Z"
const OCT = "M14.42 10.66 10.66 14.42H5.34L1.58 10.66V5.34L5.34 1.58H10.66L14.42 5.34Z"
const TRIANGLE = `<path d="${TRI}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path fill="currentColor" fill-rule="evenodd" d="${TRI}M7.125 6.1A.875.875 0 0 1 8.875 6.1V9.6A.875.875 0 0 1 7.125 9.6ZM8 10.85A1 1 0 1 1 8 12.85 1 1 0 1 1 8 10.85Z"/>`
const DRAWN: Record<Exclude<Glyph, "running">, string> = {
  // a raised right hand, palm out: never a warning sign
  needs: `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.9"><path d="M4.75 4.4V9M7.35 2.7V9M9.95 2.95V9M12.45 4.7V9"/><path d="M5.1 11.1 2.55 8.35" stroke-width="2.1"/></g><path fill="currentColor" d="M3.8 8H13.4V10.6C13.4 13.1 11.6 14.9 9.1 14.9H8.2C5.7 14.9 3.8 13.1 3.8 10.6Z"/>`,
  // a bell (it rocks while it rings)
  ringing: `<path fill="currentColor" d="M8 1.6C5.9 1.6 4.3 3.2 4.3 5.4V8.2C4.3 9 3.9 9.7 3.3 10.3L2.6 11C2.3 11.3 2.5 11.8 2.9 11.8H13.1C13.5 11.8 13.7 11.3 13.4 11L12.7 10.3C12.1 9.7 11.7 9 11.7 8.2V5.4C11.7 3.2 10.1 1.6 8 1.6Z"/><path fill="currentColor" d="M6.3 12.8H9.7A1.7 1.7 0 0 1 6.3 12.8Z"/>`,
  stop: `<path d="${OCT}" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/><path fill="currentColor" fill-rule="evenodd" d="${OCT}M5.1 7.125H10.9A.875.875 0 0 1 10.9 8.875H5.1A.875.875 0 0 1 5.1 7.125Z"/>`,
  warn: TRIANGLE,
  conflict: TRIANGLE,
  done: `<path d="M3 8.6 6.4 12 13 4.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
}

// The runner (switch_ui::marks::runner): eight poses of a run cycle, a leg's thigh swing from straight down
// (forward positive) and how far the knee folds the shin back, in degrees; the near limbs part the far ones.
const THIGH = [30, 4, -26, -40, -10, 30, 52, 44]
const KNEE = [16, 40, 20, 95, 122, 100, 62, 26]
const BOUNCE = [0, 0.45, 0.15, -0.35, 0, 0.45, 0.15, -0.35]
type Pt = [number, number]
const at = ([x, y]: Pt, degrees: number, length: number): Pt => {
  const a = (degrees * Math.PI) / 180
  return [x + length * Math.sin(a), y + length * Math.cos(a)]
}
const stroke = (pts: Pt[], width: number, color = "currentColor") =>
  `<path d="M${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
/** One pose; `ID` is replaced by the instance's mask id. */
function pose(step: number): string {
  const hip: Pt = [7.2, 8.4 + BOUNCE[step]]
  const shoulder = at(hip, 166, 3.9)
  const head = at(shoulder, 158, 2.45)
  const leg = (k: number) => {
    const knee = at(hip, THIGH[k], 3.1)
    return [hip, knee, at(knee, THIGH[k] - KNEE[k], 3.2)]
  }
  const arm = (k: number) => {
    const swing = 4 - 1.2 * THIGH[k]
    const elbow = at(shoulder, swing, 2.6)
    return [shoulder, elbow, at(elbow, swing + 88, 2.2)]
  }
  const other = (step + 4) % 8
  const near = [leg(step), arm(other)]
  const far = [leg(other), arm(step)]
  const w = 1.9
  const mask = `<mask id="ID-${step}" maskUnits="userSpaceOnUse" x="-2" y="-2" width="20" height="20"><rect x="-2" y="-2" width="20" height="20" fill="white"/>${near.map((l) => stroke(l, 3, "black")).join("")}</mask>`
  return `<g data-k="${step}" style="--k:${step}">${mask}<g mask="url(#ID-${step})">${far.map((l) => stroke(l, w)).join("")}</g>${stroke([shoulder, hip], w)}<circle cx="${head[0].toFixed(2)}" cy="${head[1].toFixed(2)}" r="1.7" fill="currentColor"/>${near.map((l) => stroke(l, w)).join("")}</g>`
}
const RUNNER = Array.from({ length: 8 }, (_, i) => pose(i)).join("")
let masks = 0

const NS = "http://www.w3.org/2000/svg"
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * A glyph, sized to the text (1em), named (role img), with a tooltip that says its name (`tip`). The runner
 * shows one pose at a time, every runner on the page in step with the clock (eight a second); the bell rocks;
 * neither moves under reduced motion.
 */
export function glyph(name: Glyph, opts: { tip?: boolean; label?: string } = {}): HTMLElement {
  const label = opts.label ?? NAMES[name]
  const el = h("span", `jot-glyph jot-glyph-${name}`)
  el.dataset.glyph = name
  el.setAttribute("role", "img")
  el.setAttribute("aria-label", label)
  const svg = document.createElementNS(NS, "svg")
  svg.setAttribute("viewBox", "0 0 16 16")
  svg.setAttribute("width", "1em")
  svg.setAttribute("height", "1em")
  svg.setAttribute("aria-hidden", "true")
  svg.setAttribute("focusable", "false")
  if (name === "running") {
    svg.innerHTML = RUNNER.replace(/ID-/g, `jot-run${++masks}-`)
    svg.style.setProperty("--phase", `${Date.now() % 1000}ms`)
  } else svg.innerHTML = DRAWN[name]
  el.append(svg)
  if (!opts.tip) return el
  // the tooltip names it (type label), so a screen reader hears the name once
  const root = h("ui-tooltip", "jot-glyph-tip")
  root.setAttribute("type", "label")
  const trig = h("ui-tooltip-trigger")
  trig.append(el)
  const content = h("ui-tooltip-content", "jot-tooltip", cap(label))
  content.setAttribute("side-offset", "6")
  content.setAttribute("collision-padding", "8")
  root.append(trig, content)
  return root
}

/** Props that draw their glyph while true (`mark running:^running needs:^needsYou`), in the order written. */
function flagGlyphs(r: WebRenderer, n: IRNode, ctx: Ctx, skip: string[] = []): Glyph[] {
  const out: Glyph[] = []
  const scope = r.scope(ctx)
  for (const k of Object.keys(n.props)) {
    if (skip.includes(k)) continue
    const g = glyphName(k)
    if (g && truthy(evalValue(n.props[k], scope))) out.push(g)
  }
  return out
}

/** Names from a value: a name, or a list of them; anything else draws nothing. */
const namesIn = (v: unknown): Glyph[] => (Array.isArray(v) ? v.map(glyphName) : [glyphName(v)]).filter((g): g is Glyph => !!g)

/** Draw `names` into `host` (a `.jot-mark`), once per change. */
function drawGlyphs(host: HTMLElement, names: Glyph[], tip: boolean) {
  const uniq = [...new Set(names)]
  const key = `${uniq.join(" ")}|${tip}`
  if (host.dataset.drawn === key) return
  host.dataset.drawn = key
  host.replaceChildren(...uniq.map((g) => glyph(g, { tip })))
}

registerComponent("mark", {
  build({ n, ctx, r, cleanups }) {
    const el = h("span", "jot-mark")
    // a name spelled out that isn't one (`mark wran`) is the agent's to fix; a name from data that isn't one draws nothing
    const literal = [...(n.options ?? []), ...(n.text?.k === "str" ? [n.text.v] : [])]
    const unknown = literal.filter((w) => !glyphName(w))
    if (unknown.length && !n.partial) componentReporter(r, n, ctx, cleanups).fail(`mark: "${unknown[0]}" isn't a mark: use running, needs, ringing, stop, warn, conflict or done`)
    r.watch(el, () => {
      const scope = r.scope(ctx)
      const names: Glyph[] = literal.map(glyphName).filter((g): g is Glyph => !!g)
      if (n.text && n.text.k !== "str") names.push(...namesIn(evalExpr(n.text, scope)))
      if (n.value) names.push(...namesIn(evalExpr(n.value, scope)))
      names.push(...flagGlyphs(r, n, ctx))
      drawGlyphs(el, names, true)
    })
    return { el }
  },
})

// ------------------------------------------------------------------ live time

/**
 * A redraw loop: `draw(now)` runs now, and again after the ms it returns (when its figure is next due to
 * change); it stops when `draw` returns nothing, when it's started again, or when the node goes (`cleanups`).
 */
export function ticker(cleanups: (() => void)[]) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let gen = 0
  const stop = () => {
    clearTimeout(timer)
    timer = undefined
    gen++
  }
  cleanups.push(stop)
  return (draw: (now: number) => number | undefined) => {
    stop()
    const mine = gen
    const step = () => {
      if (mine !== gen) return
      const next = draw(Date.now())
      if (mine === gen && typeof next === "number" && Number.isFinite(next)) timer = setTimeout(step, Math.max(16, Math.min(next, 60_000)))
    }
    step()
  }
}

/** A number from a value (a number or a numeric string), or undefined. */
export const numOf = (v: unknown): number | undefined => {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN
  return Number.isFinite(x) ? x : undefined
}

/** A moment: ms since the epoch, or an ISO date-time. */
export const momentOf = (v: unknown): number | undefined => {
  const x = numOf(v)
  if (x !== undefined) return x
  if (typeof v === "string" && v.trim()) {
    const t = Date.parse(v.trim())
    return Number.isFinite(t) ? t : undefined
  }
  return undefined
}

/**
 * When the values were true, for a time that came without its `asof:`: the moment they were first seen (the
 * key is what they were), so a running time still runs from when it arrived.
 */
export function seenAt() {
  let key: string | undefined
  let since = 0
  return (k: string) => {
    if (k !== key) {
      key = k
      since = Date.now()
    }
    return since
  }
}

const pad = (x: number) => String(x).padStart(2, "0")

/** A span to the second (Switch's span_of): "4:05", "1:04:05"; whole seconds, never below 0:00. */
export function clockOf(ms: number): string {
  const s = Math.floor(Math.max(0, ms) / 1000)
  const hh = Math.floor(s / 3600)
  const mm = Math.floor(s / 60) % 60
  return hh ? `${hh}:${pad(mm)}:${pad(s % 60)}` : `${mm}:${pad(s % 60)}`
}

/** A span to the minute: "1:04" (hours and minutes), the minutes rounded. */
export function minutesOf(ms: number): string {
  const m = Math.round(Math.max(0, ms) / 60_000)
  return `${Math.floor(m / 60)}:${pad(m % 60)}`
}

/** A span as words for a screen reader: "1 hour 4 minutes", "4 minutes 5 seconds". */
function spoken(ms: number, minute: boolean): string {
  const words = (x: number, unit: string) => (x ? [`${x} ${unit}${x === 1 ? "" : "s"}`] : [])
  if (minute) {
    const m = Math.round(Math.max(0, ms) / 60_000)
    return [...words(Math.floor(m / 60), "hour"), ...words(m % 60, "minute")].join(" ") || "0 minutes"
  }
  const s = Math.floor(Math.max(0, ms) / 1000)
  return [...words(Math.floor(s / 3600), "hour"), ...words(Math.floor(s / 60) % 60, "minute"), ...words(s % 60, "second")].join(" ") || "0 seconds"
}

export interface TimeSpec {
  /** `left` counts down, `elapsed` counts up (both from `asof` while running), `ends` counts down to a moment */
  kind: "left" | "elapsed" | "ends" | "none"
  ms: number
  asof: number
  running: boolean
}

/**
 * A time now: its figure, its words, and in how many ms it changes (none once it can't: stopped, or past zero).
 * `left − (now − asof)` and `elapsed + (now − asof)` to the second while running; the value as given otherwise;
 * `ends − now` to the minute.
 */
export function timeAt(t: TimeSpec, now: number): { text: string; words: string; next?: number } {
  const ran = t.running ? Math.max(0, now - t.asof) : 0
  if (t.kind === "left") {
    const left = Math.max(0, t.ms - ran)
    return { text: clockOf(left), words: `${spoken(left, false)} left`, next: t.running && left > 0 ? (left % 1000) + 8 : undefined }
  }
  if (t.kind === "elapsed") {
    const up = Math.max(0, t.ms + ran)
    return { text: clockOf(up), words: `${spoken(up, false)} elapsed`, next: t.running ? 1000 - (up % 1000) + 8 : undefined }
  }
  if (t.kind === "ends") {
    const left = Math.max(0, t.ms - now)
    const m = Math.round(left / 60_000)
    // the rounded minute turns when what's left crosses the next half minute
    return { text: minutesOf(left), words: `${spoken(left, true)} left`, next: m > 0 ? left - (m - 0.5) * 60_000 + 8 : undefined }
  }
  return { text: "", words: "" }
}

/** Draw a time into `el` (its text, and its words as its name) now; returns when it next changes. */
export function drawTime(el: HTMLElement, t: TimeSpec, now: number): number | undefined {
  const { text, words, next } = timeAt(t, now)
  if (el.textContent !== text) el.textContent = text
  if (words) {
    if (el.getAttribute("aria-label") !== words) el.setAttribute("aria-label", words)
  } else el.removeAttribute("aria-label")
  el.hidden = !text
  return next
}

/** A timer's spec from its props: `left:` wins over `elapsed:`, which wins over `ends:`; a bare value is `left`. */
function timerSpec(r: WebRenderer, n: IRNode, ctx: Ctx, seen: (k: string) => number): TimeSpec {
  const scope = r.scope(ctx)
  const p = (k: string) => evalValue(n.props[k], scope)
  const running = n.props.running !== undefined && truthy(p("running"))
  let kind: TimeSpec["kind"] = "none"
  let ms = 0
  const left = numOf(p("left"))
  const elapsed = numOf(p("elapsed"))
  const bare = n.value && n.props.left === undefined && n.props.elapsed === undefined && n.props.ends === undefined ? evalExpr(n.value, scope) : undefined
  const ends = momentOf(p("ends")) ?? (typeof bare === "string" && numOf(bare) === undefined ? momentOf(bare) : undefined)
  if (left !== undefined || numOf(bare) !== undefined) {
    kind = "left"
    ms = left ?? numOf(bare)!
  } else if (elapsed !== undefined) {
    kind = "elapsed"
    ms = elapsed
  } else if (ends !== undefined) {
    kind = "ends"
    ms = ends
  }
  const asof = momentOf(p("asof")) ?? seen(`${kind}:${ms}:${running}`)
  return { kind, ms, asof, running }
}

registerComponent("timer", {
  build({ n, ctx, r, cleanups }) {
    // a timer is text: role timer is polite (aria-live off), so nothing is announced as it runs
    const el = h("span", "jot-timer")
    el.setAttribute("role", "timer")
    const run = ticker(cleanups)
    const seen = seenAt()
    let last = ""
    r.watch(el, () => {
      const spec = timerSpec(r, n, ctx, seen)
      const key = JSON.stringify(spec)
      // a state change elsewhere doesn't restart a time that didn't change
      if (key === last) return
      last = key
      run((now) => drawTime(el, spec, now))
    })
    return { el }
  },
})

// ------------------------------------------------------------------ status

/** A Row's fields from an object value (`status @line`): what a prop doesn't say, the object may. */
const ROW_ALIASES: Record<string, string[]> = { ends: ["ends", "endsAt"], href: ["href", "url"], label: ["label", "name", "title"] }

registerComponent("status", {
  build({ n, ctx, r, cleanups }) {
    const el = h("div", "jot-status")
    const line = h("a", `jot-status-line ${partClass(n, "line")}`)
    const main = h("span", "jot-status-main")
    const marks = h("span", `jot-mark jot-status-mark ${partClass(n, "mark")}`)
    const label = h("span", `jot-status-label ${partClass(n, "label")}`)
    const detail = h("span", `jot-status-detail ${partClass(n, "detail")}`)
    const end = h("span", `jot-status-end ${partClass(n, "values")}`)
    const ends = h("span", "jot-timer jot-status-ends")
    ends.setAttribute("role", "timer")
    const rule = h("span", `jot-status-rule ${partClass(n, "rule")}`)
    rule.setAttribute("aria-hidden", "true")
    const sr = h("span", "jot-status-sr")
    main.append(marks, label, detail)
    line.append(main, end, rule, sr)
    el.append(line)
    const cells = h("div", `jot-status-cells ${partClass(n, "cells")}`)
    el.append(cells)

    const formats = formatsOf(n.props.fmt)
    const run = ticker(cleanups)
    const seen = seenAt()
    let endsKey = ""
    let tip: { root: HTMLElement; content: HTMLElement } | undefined

    const read = () => {
      const scope = r.scope(ctx)
      const v = n.text ? evalExpr(n.text, scope) : n.value ? evalExpr(n.value, scope) : undefined
      const row = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
      const p = (k: string) => {
        if (n.props[k] !== undefined) return evalValue(n.props[k], scope)
        return row ? (ROW_ALIASES[k] ?? [k]).map((a) => row[a]).find((x) => x !== undefined) : undefined
      }
      return { label: row ? p("label") : v, mark: p("mark"), detail: p("detail"), alert: p("alert"), values: p("values"), progress: p("progress"), max: p("max"), ends: p("ends"), href: p("href"), note: p("note"), min: p("min") }
    }
    const text = (x: unknown, i = 0) => (x === undefined || x === null || x === false || (typeof x === "object" && !Array.isArray(x)) ? "" : Array.isArray(x) ? x.map((y) => shown(y, formats, i)).join(", ") : shown(x, formats, i))
    const put = (span: HTMLElement, s: string) => {
      if (span.textContent !== s) span.textContent = s
      span.hidden = !s
    }

    r.watch(el, () => {
      const d = read()
      put(label, text(d.label))
      put(detail, text(d.detail))
      el.classList.toggle("jot-status-alerting", truthy(d.alert))

      // values at the end, each its own figure; then the countdown
      const vals = (Array.isArray(d.values) ? d.values : [d.values]).map((x, i) => text(x, i)).filter(Boolean)
      const vkey = JSON.stringify(vals)
      if (end.dataset.values !== vkey) {
        end.dataset.values = vkey
        end.replaceChildren(...vals.map((s) => h("span", "jot-status-value", s)), ends)
      }
      const at = momentOf(d.ends)
      const spec: TimeSpec = at === undefined ? { kind: "none", ms: 0, asof: 0, running: false } : { kind: "ends", ms: at, asof: seen(String(at)), running: true }
      end.hidden = !vals.length && at === undefined
      const key = JSON.stringify(spec)
      if (key !== endsKey) {
        endsKey = key
        run((now) => drawTime(ends, spec, now))
      }

      // the rule along the foot: over `max:` when it's given (`max:100` reads a percentage, 1 as 1%), else 0..1, or a
      // percentage over 1; none without a value
      const raw = numOf(d.progress)
      const max = numOf(d.max)
      const p = raw === undefined ? undefined : Math.max(0, Math.min(1, max ? raw / max : raw > 1 ? raw / 100 : raw))
      rule.hidden = p === undefined
      if (p !== undefined) rule.style.setProperty("--p", String(p))
      put(sr, p === undefined ? "" : `, ${Math.round(p * 100)}%`)

      // the whole line a link: one tab stop, a new tab
      const href = d.href === undefined || d.href === null || d.href === "" ? undefined : safeHref(String(d.href))
      if (href) {
        if (line.getAttribute("href") !== href) line.setAttribute("href", href)
        line.target = "_blank"
        line.rel = "noopener noreferrer"
      } else {
        line.removeAttribute("href")
        line.removeAttribute("target")
        line.removeAttribute("rel")
      }

      // the note: a tooltip on the line (hover, or focus: a line that isn't a link takes focus for it)
      const note = text(d.note)
      if (note && !tip) {
        const root = h("ui-tooltip", "jot-status-tip")
        const trig = h("ui-tooltip-trigger")
        const content = h("ui-tooltip-content", `jot-tooltip jot-status-note ${partClass(n, "note")}`)
        content.setAttribute("side", "bottom")
        content.setAttribute("align", "start")
        content.setAttribute("side-offset", "6")
        content.setAttribute("collision-padding", "8")
        line.replaceWith(root)
        trig.append(line)
        root.append(trig, content)
        tip = { root, content }
      }
      if (tip) {
        if (tip.content.textContent !== note) tip.content.textContent = note
        tip.root.toggleAttribute("disabled", !note)
      }
      if (note && !href) line.tabIndex = 0
      else line.removeAttribute("tabindex")

      // its marks: the one it names, then those its flags turn on (a noted line's tooltip is the only one)
      drawGlyphs(marks, [...namesIn(d.mark), ...flagGlyphs(r, n, ctx, ["alert"])], !note)

      // children wrap as cells at least `min:` px wide
      const min = numOf(d.min)
      cells.style.setProperty("--cell-min", `${min !== undefined && min > 0 ? min : 72}px`)
    })
    return { el, host: cells }
  },
})
