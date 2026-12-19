// The accessibility pass. axe-core (WCAG 2.1 A and AA rules) on the widget root of every scenario and every
// gallery block, in light and in dark, plus a keyboard-only sweep per scenario: Tab through the widget, record
// every focus stop, and check that every interactive element is reachable, that each stop shows a focus ring
// and that Tab never gets stuck outside a dialog.
//
//   ONLY=a11y bun bench/run.ts           this part only (the rest of latest.json is kept)
//   A11Y=todo ONLY=a11y bun bench/run.ts  only targets whose id contains "todo"
//
// Theme: the harness follows prefers-color-scheme unless :root has data-theme. Each theme gets a fresh render
// with both set (data-theme for the CSS tokens, the emulated media for escapes that read matchMedia). The
// harness page has no background of its own; the site paints var(--bg) behind every widget (app.css), so the
// pass does too, or axe would measure dark-theme text against an assumed white page.

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { join } from "node:path"
import { Driver } from "../scripts/drive"

const root = new URL("..", import.meta.url).pathname
const require = createRequire(import.meta.url)
const AXE_PATH = require.resolve("axe-core/axe.min.js")
const AXE_VERSION: string = JSON.parse(readFileSync(join(AXE_PATH, "../package.json"), "utf8")).version
export const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]
const THEMES = ["light", "dark"] as const
type Theme = (typeof THEMES)[number]

interface Target {
  id: string
  kind: "scenario" | "gallery"
  title: string
  source: string
  data?: Record<string, unknown[]>
}

export interface Violation {
  id: string
  impact: string | null
  nodes: number
  help: string
  /** a few failing nodes: selector and a short summary */
  sample: { target: string; html: string; summary: string }[]
}
export interface AxeResult {
  violations: Violation[]
  /** rules that passed / needed review (axe "incomplete": it couldn't decide, e.g. text over a gradient) */
  passes: number
  incomplete: { id: string; nodes: number }[]
  error?: string
}
export interface KeyboardResult {
  ok: boolean
  stops: { desc: string; ring: boolean; focusVisible: boolean; inDialog: boolean }[]
  interactive: number
  /** interactive elements counted reachable only because their composite (listbox, radiogroup, ...) has a Tab stop */
  viaComposite: number
  /** tabindex=-1 controls counted reachable because the stop they act on (aria-controls) is reachable */
  viaControls: number
  /** tabindex=-1 members of a roving set whose Tab stop is reached */
  viaRoving: number
  unreachable: string[]
  noRing: string[]
  trap: string | null
  backward: { stops: number; trap: string | null }
}
export interface A11yEntry {
  component: string
  kind: "scenario" | "gallery"
  title: string
  role?: string
  keyboard?: boolean
  notes?: string
  ok: boolean
  axe: Record<Theme, AxeResult>
  kb?: KeyboardResult
  error?: string
}

// ------------------------------------------------------------------ targets

/** Split a gallery file the way the site's gallery does (src/app/pages/gallery.ts parseGallery). */
export function parseGallery(family: string, text: string) {
  const out: { family: string; name: string; caption: string; source: string }[] = []
  let cur: (typeof out)[number] | null = null
  const lines: string[] = []
  const flush = () => {
    if (cur) {
      while (lines.length && !lines[0].trim()) lines.shift()
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
      cur.source = lines.join("\n")
      out.push(cur)
    }
    lines.length = 0
  }
  for (const line of text.split("\n")) {
    const m = /^\s*\/\/\s*---+\s*(.*?)\s*$/.exec(line)
    if (m) {
      flush()
      const head = m[1].replace(/\s*-+\s*$/, "")
      const i = head.indexOf(":")
      cur = { family, name: (i < 0 ? head : head.slice(0, i)).trim() || "untitled", caption: i < 0 ? "" : head.slice(i + 1).trim(), source: "" }
      continue
    }
    if (cur) lines.push(line)
  }
  flush()
  return out
}

function targets(): Target[] {
  const out: Target[] = []
  const sdir = join(root, "bench/scenarios")
  for (const d of readdirSync(sdir).sort()) {
    if (!existsSync(join(sdir, d, "scenario.json")) || !existsSync(join(sdir, d, "widget.jot"))) continue
    const meta = JSON.parse(readFileSync(join(sdir, d, "scenario.json"), "utf8"))
    out.push({ id: `scenario/${meta.id ?? d}`, kind: "scenario", title: meta.title ?? d, source: readFileSync(join(sdir, d, "widget.jot"), "utf8"), data: meta.data })
  }
  const gdir = join(root, "src/gallery")
  const families = readdirSync(gdir)
    .filter((f) => f.endsWith(".jot"))
    .map((f) => f.replace(/\.jot$/, ""))
    .sort((a, b) => (a === "core" ? -1 : b === "core" ? 1 : a.localeCompare(b)))
  const seen = new Set<string>()
  for (const fam of families) {
    for (const b of parseGallery(fam, readFileSync(join(gdir, `${fam}.jot`), "utf8"))) {
      let id = `gallery/${fam}/${b.name}`
      for (let k = 2; seen.has(id); k++) id = `gallery/${fam}/${b.name}-${k}`
      seen.add(id)
      out.push({ id, kind: "gallery", title: `${fam}: ${b.name}`, source: b.source })
    }
  }
  const f = process.env.A11Y ?? process.env.SCENARIO
  return f ? out.filter((t) => t.id.includes(f)) : out
}

// ------------------------------------------------------------------ in the page

const PAGE_HELPERS = String.raw`(() => {
  if (window.__kb) return 1
  const ids = new WeakMap(), els = []
  const idOf = (e) => { if (!ids.has(e)) { ids.set(e, els.length); els.push(e) } return ids.get(e) }
  const deep = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a }
  const props = (e, pseudo) => {
    const cs = getComputedStyle(e, pseudo)
    const o = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0 ? cs.outlineStyle + " " + cs.outlineWidth + " " + cs.outlineColor : "none"
    return o + " | " + cs.boxShadow
  }
  // where a ring can be drawn: the element, its pseudo-elements, two ancestors (a :has(:focus-visible) host), and
  // its first two children (a focusable wrapper ringing the box inside it: a tree item's row, a header cell's checkbox)
  const spots = (e) => [[e, null], [e, "::before"], [e, "::after"], [e.parentElement, null], [e.parentElement && e.parentElement.parentElement, null], [e.children[0], null], [e.children[1], null]]
  const snap = (e) => spots(e).map(([x, p]) => (x ? props(x, p) : "none | none"))
  const label = (e) => (e.getAttribute("aria-label") || (e.labels && e.labels[0] && e.labels[0].textContent) || e.getAttribute("placeholder") || e.getAttribute("title") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40)
  const desc = (e) => e.tagName.toLowerCase() + (e.getAttribute("role") ? "[" + e.getAttribute("role") + "]" : "") + (e.getAttribute("type") ? "[type=" + e.getAttribute("type") + "]" : "") + (label(e) ? ' "' + label(e) + '"' : "")
  const DIALOG = "[role=dialog],[role=alertdialog],[aria-modal=true],dialog[open]"
  const COMPOSITE = "[role=listbox],[role=radiogroup],[role=tablist],[role=grid],[role=treegrid],[role=tree],[role=menu],[role=menubar],[role=toolbar],jot-group"
  const NATIVE = "a[href],button,input:not([type=hidden]),select,textarea,summary,[contenteditable=''],[contenteditable=true]"
  const ROLES = ["button", "link", "checkbox", "radio", "switch", "slider", "spinbutton", "textbox", "searchbox", "combobox", "option", "tab", "menuitem", "menuitemcheckbox", "menuitemradio", "treeitem", "gridcell", "scrollbar"]
  const all = (r) => { const out = []; const walk = (n) => { for (const c of n.children) { out.push(c); if (c.shadowRoot) walk(c.shadowRoot); walk(c) } }; walk(r); return out }
  const live = (e) => e.isConnected && e.checkVisibility({ visibilityProperty: true }) && !e.closest("[inert],[aria-hidden=true]") && !e.matches(":disabled") && e.getAttribute("aria-disabled") !== "true"
  const where = (a) => !a || a === document.body || a === document.documentElement ? "body" : a.id === "__a11y_end" ? "end" : a.id === "__a11y_start" ? "start" : jot.root() && jot.root().contains(a) ? "root" : "outside"
  window.__kb = {
    sentinels() {
      document.getElementById("__a11y_start")?.remove(); document.getElementById("__a11y_end")?.remove()
      const s = document.createElement("button"); s.id = "__a11y_start"; s.textContent = "start"
      const e = document.createElement("button"); e.id = "__a11y_end"; e.textContent = "end"
      document.body.prepend(s); document.body.append(e)
    },
    clear() { document.getElementById("__a11y_start")?.remove(); document.getElementById("__a11y_end")?.remove() },
    at(which) { document.getElementById(which === "end" ? "__a11y_end" : "__a11y_start").focus() },
    stop() {
      const a = deep(); const w = where(a)
      if (w !== "root" && w !== "outside") return { id: -1, where: w }
      return { id: idOf(a), where: w, desc: desc(a), fv: a.matches(":focus-visible"), dialog: !!a.closest(DIALOG), snap: snap(a) }
    },
    rest(list) { return list.map((id) => (els[id] && els[id].isConnected ? snap(els[id]) : null)) },
    interactive() {
      const r = jot.root(); if (!r) return []
      return all(r).filter((e) => {
        const role = e.getAttribute("role")
        if (role === "presentation" || role === "none") return false
        const native = e.matches(NATIVE), aria = ROLES.includes(role), tab = e.hasAttribute("tabindex") && e.tabIndex >= 0
        return (native || aria || tab) && live(e)
      }).map((e) => { const c = e.parentElement && e.parentElement.closest(COMPOSITE); return { id: idOf(e), desc: desc(e), composite: c && r.contains(c) ? idOf(c) : -1 } })
    },
    /** for each interactive id: reached directly, by containing a stop, or through its composite's stop */
    reach(interactive, stops) {
      const st = stops.map((i) => els[i]).filter(Boolean)
      return interactive.map((x) => {
        const e = els[x.id]
        if (stops.includes(x.id)) return "stop"
        if (st.some((s) => e.contains(s))) return "contains"
        if (x.composite >= 0 && st.some((s) => els[x.composite].contains(s))) return "composite"
        // one of a roving set (tabindex=-1, the same part as a sibling that is the set's Tab stop, in the same
        // list): a roving group has one Tab stop and arrows move inside it (stepper steps, a tree's rows); the
        // families checks drive those arrows
        const slot = e.getAttribute("tabindex") === "-1" && e.getAttribute("data-slot")
        if (slot) {
          const set = (x) => x.closest("[role=list],[role=group],[role=tree],[role=listbox],[role=tablist],[role=toolbar],[role=radiogroup],[role=menu],[role=grid]")
          const mine = set(e)
          if (mine && st.some((s) => s.getAttribute("data-slot") === slot && set(s) === mine)) return "roving"
        }
        // kept out of the Tab order on purpose (tabindex=-1) and pointing at a stop it acts on: a number field's
        // Increase/Decrease, whose field steps with ArrowUp/ArrowDown (APG spinbutton; tests/web/forms.check.ts
        // drives those keys), so the buttons are pointer shortcuts, not a second way in
        const ctl = e.getAttribute("tabindex") === "-1" && e.getAttribute("aria-controls")
        const target = ctl && e.getRootNode().getElementById?.(ctl)
        if (target && st.some((s) => s === target || target.contains(s))) return "controls"
        return "no"
      })
    },
    roles() {
      const r = jot.root(); if (!r) return []
      const imp = (e) => e.getAttribute("role") || ({ BUTTON: "button", A: e.hasAttribute("href") ? "link" : "", SELECT: "combobox", TEXTAREA: "textbox", INPUT: { checkbox: "checkbox", radio: "radio", range: "slider", search: "searchbox", button: "button", submit: "button" }[e.type] || "textbox" })[e.tagName] || ""
      const counts = {}
      for (const e of all(r)) { const x = imp(e); if (x && x !== "presentation" && x !== "none" && !e.closest("[aria-hidden=true]")) counts[x] = (counts[x] || 0) + 1 }
      return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k]) => k)
    },
  }
  return 1
})()`

// ------------------------------------------------------------------ driver

class Page {
  d!: Driver
  /** why the page went away under us, when it did (a crash, a navigation): a harness fault, not a finding */
  gone: string | null = null
  async open() {
    this.d = await Driver.open({ width: 1280, height: 900 })
    this.gone = null
    this.d.cdp.on("Inspector.targetCrashed", () => (this.gone = "the page crashed"))
    this.d.cdp.on("Page.frameNavigated", (p: any) => {
      if (!p.frame?.parentId) this.gone = `the page navigated to ${p.frame?.url}`
    })
    await this.d.eval(`${readFileSync(AXE_PATH, "utf8")}\n;1`)
    await this.d.eval(PAGE_HELPERS)
    // the site paints var(--bg) behind every widget; the bare harness doesn't
    await this.d.eval(`(() => { const s = document.createElement("style"); s.textContent = "html, body { background: var(--bg); color: var(--fg); }"; document.head.append(s); return 1 })()`)
  }
  async theme(t: Theme) {
    await this.d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: t }] })
    await this.d.eval(`document.documentElement.dataset.theme = ${JSON.stringify(t)}`)
  }
  async render(t: Target) {
    await this.d.eval(`window.__kb.clear(), 1`)
    const r = await this.d.render(t.source, { data: t.data })
    await this.d.eval(`jot.settled(6000, 600)`)
    await this.d.frames(2)
    return r
  }
  async axe(): Promise<AxeResult> {
    const r = await this.d.eval(`(async () => {
      const res = await axe.run(jot.root(), { runOnly: { type: "tag", values: ${JSON.stringify(TAGS)} }, resultTypes: ["violations"], iframes: false, elementRef: true })
      // label-content-name-mismatch reads an expanded treeitem's text with its child rows in it; ARIA nests a
      // branch's group inside its treeitem (APG tree view), so the rows' text isn't the item's own. Drop the node
      // when its name holds its text without the nested groups (and anything aria-hidden).
      const norm = (t) => (t || "").replace(/\\s+/g, " ").trim().toLowerCase()
      const nameOf = (el) => el.getAttribute("aria-label") || (el.getAttribute("aria-labelledby") || "").split(/\\s+/).map((id) => el.getRootNode().getElementById?.(id)?.textContent || "").join(" ")
      for (const v of res.violations) {
        if (v.id !== "label-content-name-mismatch") continue
        v.nodes = v.nodes.filter((n) => {
          const el = n.element
          if (!el || el.getAttribute("role") !== "treeitem" || !el.querySelector("[role=group]")) return true
          const own = el.cloneNode(true)
          own.querySelectorAll("[role=group], [aria-hidden=true]").forEach((x) => x.remove())
          return !norm(nameOf(el)).includes(norm(own.textContent))
        })
      }
      res.violations = res.violations.filter((v) => v.nodes.length)
      return {
        violations: res.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help,
          sample: v.nodes.slice(0, 3).map((n) => ({ target: n.target.join(" "), html: n.html.slice(0, 160), summary: (n.failureSummary || "").split("\\n").slice(1, 3).join(" ").trim().slice(0, 220) })) })),
        passes: res.passes.length,
        incomplete: res.incomplete.map((v) => ({ id: v.id, nodes: v.nodes.length })),
      }
    })()`)
    return r as AxeResult
  }
  async keyboard(): Promise<KeyboardResult> {
    const d = this.d
    await d.eval(`window.__kb.sentinels(), 1`)
    const interactive = await d.eval<{ id: number; desc: string; composite: number }[]>(`window.__kb.interactive()`)
    const max = Math.min(400, interactive.length * 2 + 25)
    // forward: from a button before the widget to a button after it
    await d.eval(`window.__kb.at("start"), 1`)
    const stops: any[] = []
    let trap: string | null = null
    let reachedEnd = false
    for (let i = 0; i < max; i++) {
      await d.key("Tab")
      const s = await d.eval(`window.__kb.stop()`)
      if (s.where === "end") {
        reachedEnd = true
        break
      }
      if (s.id < 0) continue // body/start: the browser's own UI between laps; keep going
      const prev = stops.at(-1)
      if (prev && prev.id === s.id) {
        if (!s.dialog) trap = `Tab doesn't move on from ${s.desc}`
        break
      }
      const k = stops.findIndex((x) => x.id === s.id)
      if (k >= 0) {
        const cycle = stops.slice(k)
        if (!cycle.every((x) => x.dialog)) trap = `Tab cycles back to ${s.desc} after ${cycle.length} stops without leaving the widget`
        break
      }
      stops.push(s)
    }
    if (!reachedEnd && !trap) {
      const inDialog = stops.length && stops.slice(-3).every((x) => x.dialog)
      if (!inDialog) trap = `focus never left the widget in ${max} Tabs`
    }
    // backward: Shift+Tab from after the widget back to before it
    await d.eval(`window.__kb.at("end"), 1`)
    const back: any[] = []
    let btrap: string | null = null
    let reachedStart = false
    for (let i = 0; i < max; i++) {
      await d.key("Tab", { shift: true })
      const s = await d.eval(`window.__kb.stop()`)
      if (s.where === "start") {
        reachedStart = true
        break
      }
      if (s.id < 0) continue
      if (back.at(-1)?.id === s.id || back.some((x) => x.id === s.id)) {
        if (!s.dialog) btrap = `Shift+Tab gets stuck at ${s.desc}`
        break
      }
      back.push(s)
    }
    if (!reachedStart && !btrap && !back.slice(-3).every((x) => x.dialog)) btrap = `focus never left the widget in ${max} Shift+Tabs`
    // rings: a stop's style while focused, against the same element with focus parked outside the widget
    await d.eval(`window.__kb.at("start"), document.activeElement.blur(), 1`)
    await Bun.sleep(250)
    const rest: (string[] | null)[] = await d.eval(`window.__kb.rest(${JSON.stringify(stops.map((s) => s.id))})`)
    const isRing = (v: string) => v !== "none | none"
    const rows = stops.map((s, i) => {
      const r = rest[i]
      const ring = s.snap.some((v: string, j: number) => isRing(v) && (r ? r[j] !== v : j === 0))
      return { desc: s.desc as string, ring: ring && s.fv, focusVisible: s.fv as boolean, inDialog: s.dialog as boolean }
    })
    const reach: string[] = await d.eval(`window.__kb.reach(${JSON.stringify(interactive)}, ${JSON.stringify(stops.map((s) => s.id))})`)
    await d.eval(`window.__kb.clear(), 1`)
    const unreachable = interactive.filter((_, i) => reach[i] === "no").map((x) => x.desc)
    const noRing = rows.filter((r) => !r.ring).map((r) => r.desc)
    const outside = stops.filter((s) => s.where === "outside").length
    void outside
    return {
      ok: !unreachable.length && !noRing.length && !trap && !btrap,
      stops: rows,
      interactive: interactive.length,
      viaComposite: reach.filter((x) => x === "composite").length,
      viaControls: reach.filter((x) => x === "controls").length,
      viaRoving: reach.filter((x) => x === "roving").length,
      unreachable,
      noRing,
      trap,
      backward: { stops: back.length, trap: btrap },
    }
  }
  close() {
    return this.d?.close()
  }
}

// ------------------------------------------------------------------ run

const short = (v: Violation[]) => v.map((x) => `${x.id} x${x.nodes}`).join(", ")

export async function runA11y(): Promise<{ entries: A11yEntry[]; meta: any }> {
  const list = targets()
  const entries: A11yEntry[] = []
  let page = new Page()
  await page.open()
  let rendered = 0
  const t0 = Date.now()
  try {
    for (const t of list) {
      let axeBy = {} as Record<Theme, AxeResult>
      let kb: KeyboardResult | undefined
      let error: string | undefined
      let roles: string[] = []
      let retried: string | undefined
      // a fresh page every 30 targets, so no run depends on what 100 earlier renders left in one page
      if (++rendered % 30 === 0) {
        await page.close().catch(() => {})
        page = new Page()
        await page.open()
      }
      for (let attempt = 0; attempt < 2; attempt++) {
        axeBy = {} as Record<Theme, AxeResult>
        kb = undefined
        error = undefined
        let lost = false
        for (const th of THEMES) {
          try {
            await page.theme(th)
            await page.render(t)
            axeBy[th] = await page.axe()
            if (th === "light") {
              roles = await page.d.eval(`window.__kb.roles()`)
              if (t.kind === "scenario") kb = await page.keyboard()
            }
          } catch (e) {
            const msg = (e as Error).message.split("\n")[0]
            // the page itself went away (navigated, crashed, closed): that's the harness, not the widget
            lost = !!page.gone || /navigated or closed|crashed|Target closed|WebSocket|socket/i.test(msg)
            error = `${th}: ${page.gone ?? msg}`
            axeBy[th] = { violations: [], passes: 0, incomplete: [], error }
            await page.close().catch(() => {})
            page = new Page()
            await page.open()
            if (lost) break
          }
        }
        if (!lost) break
        // run the whole target again on the fresh page, once, and say so
        retried = error
      }
      for (const th of THEMES) axeBy[th] ??= { violations: [], passes: 0, incomplete: [], error: error ?? "not run" }
      const axeOk = THEMES.every((th) => !axeBy[th].error && axeBy[th].violations.length === 0)
      const ok = axeOk && (kb ? kb.ok : true)
      const notes = [
        ...THEMES.map((th) => (axeBy[th].error ? `${th}: error ${axeBy[th].error}` : axeBy[th].violations.length ? `${th}: ${short(axeBy[th].violations)}` : `${th}: clean`)),
        kb
          ? `keyboard: ${kb.stops.length} stops for ${kb.interactive} interactive${kb.unreachable.length ? `, ${kb.unreachable.length} unreachable (${kb.unreachable.slice(0, 3).join("; ")})` : ""}${kb.noRing.length ? `, ${kb.noRing.length} without a ring (${kb.noRing.slice(0, 3).join("; ")})` : ""}${kb.trap ? `, trap: ${kb.trap}` : ""}${kb.backward.trap ? `, ${kb.backward.trap}` : ""}`
          : "",
        retried ? `retried on a fresh page (${retried})` : "",
      ].filter(Boolean)
      const entry: A11yEntry = {
        component: t.id,
        kind: t.kind,
        title: t.title,
        role: roles.slice(0, 6).join(", ") + (roles.length > 6 ? ` +${roles.length - 6}` : ""),
        keyboard: kb?.ok,
        notes: notes.join("; "),
        ok,
        axe: axeBy,
        ...(kb ? { kb } : {}),
        ...(error ? { error } : {}),
      }
      entries.push(entry)
      console.log(`  ${ok ? "pass" : "FAIL"} a11y ${t.id}: ${notes.join("; ")}`)
    }
  } finally {
    await page.close()
  }
  return { entries, meta: { axe: AXE_VERSION, tags: TAGS, themes: [...THEMES], ms: Date.now() - t0 } }
}
