// The live family's pickers. `pick` is Switch's house Pick (desktop house/pick.rs, iPhone HouseLines.swift
// PickView): a key cell (a swatch, a small title, the label) that opens a popover of choice groups, words or
// color swatches, one pick each; Set calls the node's action with `args:` plus the picks, spins while the
// call runs, closes when it succeeds and shows the error when it fails. The picks are the pick's own: they
// start from `current:` and go out only as the call's body, never into the data model (its groups are
// declarations, so their #ids, shared by every row of a collection, are never live controls). `swatch` is
// a color square.

import "@ui-sdk/web/popover"
import "@ui-sdk/web/radio"
import "@ui-sdk/web/tooltip"
import "./pick.css"

import type { IRNode } from "../../../lang/ir"
import { evalExpr, evalValue } from "../../../lang/eval"
import { TONES } from "../../../lang/vocab"
import { registerComponent, type Ctx } from "../core/registry"
import { truthy, type WebRenderer } from "../core/renderer"
import { h, icon, partClass, sideOf, withTooltip } from "../components/dom"

type AnyEl = HTMLElement & Record<string, any>

// ------------------------------------------------------------------ colors

/**
 * The digits of a hex color (3, 4, 6 or 8 of them, `#` optional). The compiler reads an all-digit word as a
 * number, so `000000` arrives as `0` and `001122` as `1122`: those get their zeros back (six digits).
 */
export function hexDigits(raw: unknown): string | null {
  if (typeof raw === "number") raw = Number.isInteger(raw) && raw >= 0 ? String(raw) : ""
  if (typeof raw !== "string") return null
  const t = raw.trim().replace(/^#/, "")
  if (/^\d{1,5}$/.test(t) && t.length !== 3) return t.padStart(6, "0")
  return /^(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(t) ? t : null
}

/** Six (or eight) upper-case digits, for comparing two hexes however each is written. */
function hex6(raw: unknown): string | null {
  const d = hexDigits(raw)
  if (!d) return null
  const full = d.length <= 4 ? [...d].map((c) => c + c).join("") : d
  return full.toUpperCase()
}

/** A color as written, drawn: hex with or without `#`, a tone name, or any CSS color. Null for nothing. */
export function colorOf(raw: unknown): { css: string; name: string } | null {
  if (raw === null || raw === undefined || raw === false || raw === "") return null
  const hex = hex6(raw)
  if (hex) return { css: `#${hex}`, name: `#${hex}` }
  const s = String(raw).trim()
  if (!s) return null
  if (TONES.includes(s)) return { css: `var(--c-${s})`, name: s }
  if (typeof CSS !== "undefined" && CSS.supports?.("color", s)) return { css: s, name: s }
  return null
}

const sameColor = (a: unknown, b: unknown) => {
  const x = hex6(a)
  const y = hex6(b)
  return x && y ? x === y : String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase()
}

/** A choice as the author listed it: an all-digit hex the compiler shortened gets its zeros back. */
const listed = (v: string, swatch: boolean) => (swatch && /^\d{1,5}$/.test(v) && v.length !== 3 ? v.padStart(6, "0") : v)

// ------------------------------------------------------------------ groups

interface Choice {
  /** what goes out in the call, as the choices list it */
  value: string
  /** its name (a swatch's is its hex, `#1E5AC8`) */
  label: string
  css?: string
}

interface Group {
  key: string
  label: string
  /** the label is the author's (drawn over the group), not one made from the key */
  shown: boolean
  choices: Choice[]
  swatches: boolean
  /** any RRGGBB too, typed in the hex field */
  custom: boolean
  /** the pick it starts on when `current` has none (a child's `=default`) */
  start?: unknown
}

const humanize = (k: string) => k.replace(/[_.-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, (c) => c.toUpperCase())

/** Words a choice child carries as flags, never as choices (a wasm that doesn't know the flag yet). */
const FLAG_WORDS = new Set(["swatches", "custom", "multiple", "required", "disabled", "readonly", "row", "vertical", "horizontal"])

const flagOf = (n: IRNode, name: string) => n.props[name] === true || n.props[name] === "true" || !!n.options?.includes(name)

function choiceOf(x: unknown, swatches: boolean): Choice | null {
  let value: unknown = x
  let label: unknown
  if (x && typeof x === "object" && !Array.isArray(x)) {
    const o = x as Record<string, unknown>
    value = o.value ?? o.id ?? o.label ?? o.name
    label = o.label ?? o.name
  }
  if (value === null || value === undefined || typeof value === "object") return null
  const v = listed(String(value).trim(), swatches)
  if (!v) return null
  if (!swatches) return { value: v, label: label !== undefined ? String(label) : v }
  const c = colorOf(v)
  return { value: v, label: label !== undefined ? String(label) : (c?.name ?? v), css: c?.css }
}

/** `groups:` from data: `[{ key, choices, swatches?, custom?, label? }]`. */
function dataGroups(v: unknown): Group[] {
  if (!Array.isArray(v)) return []
  const out: Group[] = []
  v.forEach((g, i) => {
    if (!g || typeof g !== "object") return
    const o = g as Record<string, unknown>
    const key = String(o.key ?? o.id ?? `group${i + 1}`)
    const swatches = o.swatches === true
    const list = Array.isArray(o.choices) ? o.choices : Array.isArray(o.options) ? o.options : []
    const label = typeof o.label === "string" && o.label ? o.label : ""
    out.push({ key, label: label || humanize(key), shown: !!label, swatches, custom: swatches && o.custom === true, choices: list.map((x) => choiceOf(x, swatches)).filter(Boolean) as Choice[] })
  })
  return out
}

/**
 * The groups a pick's children declare: `segmented #type PLA | PETG` is a word group keyed `type`, `color #color
 * swatches custom 000000 | FFFFFF` a swatch group keyed `color` with a hex field. Any child with options (radio,
 * toggles, select...) is a word group; its key is its #id (or `^field`), its label its string.
 */
function childGroups(r: WebRenderer, n: IRNode, ctx: Ctx): Group[] {
  const scope = r.scope(ctx)
  const out: Group[] = []
  n.children.forEach((c, i) => {
    if (c.type === "data" || c.type === "def") return
    const swatches = c.type === "color" || c.type === "swatch" || flagOf(c, "swatches")
    const text = c.text ? String(evalExpr(c.text, scope) ?? "").trim() : ""
    const labelProp = evalValue(c.props.label, scope)
    const named = c.props.key !== undefined ? String(evalValue(c.props.key, scope) ?? "") : ""
    const key =
      c.id ??
      (c.value?.k === "field" ? c.value.name : c.value?.k === "state" ? c.value.id : undefined) ??
      (named || (text ? text.toLowerCase().replace(/\s+/g, "_") : `group${i + 1}`))
    let raw: unknown[] = (c.options ?? []).filter((o) => !FLAG_WORDS.has(o))
    if (!raw.length) {
      const v = evalValue(c.props.options ?? c.props.choices, scope)
      if (Array.isArray(v)) raw = v
    }
    if (!raw.length)
      raw = c.children
        .filter((k) => k.type === "item")
        .map((k) => {
          const label = k.text ? String(evalExpr(k.text, scope) ?? "") : (k.options?.[0] ?? "")
          const value = evalValue(k.props.value, scope)
          return { label, value: value !== undefined ? value : label }
        })
    const label = text || (labelProp !== undefined && labelProp !== null ? String(labelProp) : "")
    out.push({
      key,
      label: label || humanize(key),
      shown: !!label,
      swatches,
      custom: swatches && flagOf(c, "custom"),
      choices: raw.map((x) => choiceOf(x, swatches)).filter(Boolean) as Choice[],
      start: c.default,
    })
  })
  return out
}

/** A pick's groups now: `groups:` from data, else its children. A group with nothing to pick is left out. */
function groupsOf(r: WebRenderer, n: IRNode, ctx: Ctx): Group[] {
  const fromData = n.props.groups !== undefined ? dataGroups(r.prop(n, ctx, "groups")) : []
  const groups = fromData.length || n.props.groups !== undefined ? fromData : childGroups(r, n, ctx)
  const seen = new Set<string>()
  return groups.filter((g) => {
    if (seen.has(g.key) || (!g.choices.length && !g.custom)) return false
    seen.add(g.key)
    return true
  })
}

/** `current:` as a record: an object from data, or `key=value,key=value` / JSON in a string. */
function recordOf(v: unknown): Record<string, unknown> {
  if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>
  if (typeof v !== "string" || !v.trim()) return {}
  const s = v.trim()
  if (s.startsWith("{")) {
    try {
      const j = JSON.parse(s)
      return j && typeof j === "object" ? j : {}
    } catch {
      return {}
    }
  }
  const out: Record<string, unknown> = {}
  for (const part of s.split(",")) {
    const at = part.indexOf("=")
    if (at > 0) out[part.slice(0, at).trim()] = part.slice(at + 1).trim()
  }
  return out
}

/** The choice of `g` that `raw` names (a word in any case, a hex however written), as the choices list it. */
function choiceFor(g: Group, raw: unknown): string | undefined {
  if (raw === null || raw === undefined || raw === "" || typeof raw === "object") return undefined
  const s = String(raw).trim()
  const c = g.swatches ? g.choices.find((x) => sameColor(x.value, s)) : g.choices.find((x) => x.value.toLowerCase() === s.toLowerCase())
  return c?.value
}

/** A typed RRGGBB as the group writes its hexes: with `#` when they have one, lower case when theirs are. */
function customSpelling(g: Group, digits: string) {
  const hexes = g.choices.map((c) => c.value).filter((v) => hexDigits(v))
  const hash = hexes.some((v) => v.startsWith("#"))
  const lower = hexes.some((v) => /[a-f]/.test(v)) && !hexes.some((v) => /[A-F]/.test(v))
  return `${hash ? "#" : ""}${lower ? digits.toLowerCase() : digits.toUpperCase()}`
}

const isHex6 = (v: unknown) => typeof v === "string" && /^#?[0-9a-f]{6}$/i.test(v.trim())

/** Whether `v` is a pick `g` takes: one of its choices, or for a custom group any RRGGBB. */
const takes = (g: Group, v: string | undefined) => v !== undefined && v !== "" && (g.choices.some((c) => c.value === v) || (g.custom && isHex6(v)))

/** The picks a pick opens on: what `current` holds for each group, else the group's own default; else none. */
function startPicks(groups: Group[], current: Record<string, unknown>) {
  const picks = new Map<string, string>()
  for (const g of groups) {
    const now = current[g.key]
    const v = choiceFor(g, now) ?? (g.custom && isHex6(String(now ?? "")) ? customSpelling(g, String(now).trim().replace(/^#/, "")) : undefined) ?? choiceFor(g, g.start)
    if (v !== undefined) picks.set(g.key, v)
  }
  return picks
}

/** Columns for a group of words: up to five on one line, else rows of at most four, balanced; long words get fewer. */
function columnsFor(g: Group) {
  const n = g.choices.length
  if (g.swatches) return 8
  const longest = Math.max(1, ...g.choices.map((c) => c.label.length))
  const cap = longest > 14 ? 2 : longest > 9 ? 3 : longest > 6 ? 4 : 5
  const cols = n <= 5 ? n : Math.ceil(n / Math.ceil(n / 4))
  return Math.max(1, Math.min(cols, cap))
}

// ------------------------------------------------------------------ the key

/** A small spinner (no layout of its own: it sits over something that keeps its size). */
const spinner = () => {
  const s = h("span", "jot-pick-spin")
  s.setAttribute("aria-hidden", "true")
  return s
}

/** The key's swatch, title and label, live. */
function keyParts(r: WebRenderer, n: IRNode, ctx: Ctx, key: HTMLElement, owner: (() => void)[]) {
  const chip = h("span", "jot-pick-chip")
  chip.setAttribute("aria-hidden", "true")
  const title = h("span", "jot-pick-title")
  const label = h("span", "jot-pick-label")
  // a space between the words, so the text reads "Ext PLA" (layout ignores it in the flex row)
  key.append(chip, title, document.createTextNode(" "), label)
  const labelExpr = n.text ?? n.value
  r.watch(
    key,
    () => {
      const scope = r.scope(ctx)
      const lv = labelExpr ? evalExpr(labelExpr, scope) : evalValue(n.props.label, scope)
      const l = lv === null || lv === undefined ? "" : String(lv)
      const t = String(r.prop(n, ctx, "title") ?? "")
      if (label.textContent !== l) label.textContent = l
      if (title.textContent !== t) title.textContent = t
      label.hidden = !l
      title.hidden = !t
      // `swatch:` given but empty draws a hollow square (an empty slot); no `swatch:` draws none
      const has = n.props.swatch !== undefined
      const c = has ? colorOf(r.prop(n, ctx, "swatch")) : null
      chip.hidden = !has
      chip.toggleAttribute("data-empty", has && !c)
      chip.style.setProperty("--swatch", c?.css ?? "transparent")
      key.toggleAttribute("data-strong", truthy(r.prop(n, ctx, "strong")))
      // named by what it shows, title first (`Ext PLA`), then the color it holds
      const name = [t, l].map((x) => x.trim()).filter(Boolean).join(" ")
      const full = c ? (name ? `${name}, ${c.name}` : c.name) : name || "Choose"
      if (key.localName === "button" && key.getAttribute("aria-label") !== full) key.setAttribute("aria-label", full)
    },
    owner,
  )
}

/** The key's name: its title and label (`Ext PLA`). */
function keyName(r: WebRenderer, n: IRNode, ctx: Ctx) {
  const scope = r.scope(ctx)
  const labelExpr = n.text ?? n.value
  const l = labelExpr ? evalExpr(labelExpr, scope) : evalValue(n.props.label, scope)
  return [r.prop(n, ctx, "title"), l].map((x) => (x === null || x === undefined ? "" : String(x).trim())).filter(Boolean).join(" ")
}

// ------------------------------------------------------------------ pick

type Mode = "static" | "call" | "pop"

registerComponent("pick", {
  ownsChildren: true,
  build({ n, ctx, r, cleanups }) {
    const root = h("div", "jot-pick") as AnyEl
    let mode: Mode | "" = ""
    let modeCleanups: (() => void)[] = []
    const groupsNow = () => groupsOf(r, n, ctx)
    const pressNow = () => truthy(r.prop(n, ctx, "press"))
    const modeOf = (groups: Group[]): Mode => (groups.length ? "pop" : pressNow() ? "call" : "static")
    const draw = (m: Mode) => {
      modeCleanups.forEach((c) => c())
      modeCleanups = []
      root.replaceChildren()
      root.dataset.mode = m
      if (m === "pop") popKey(r, n, ctx, root, groupsNow, modeCleanups)
      else if (m === "call") callKey(r, n, ctx, root, modeCleanups)
      else {
        const key = h("div", `jot-pick-key jot-pick-static ${partClass(n, "key")}`)
        keyParts(r, n, ctx, key, modeCleanups)
        root.append(key)
      }
    }
    // groups and `press` may come from data, so what the key does can change with it
    r.watch(root, () => {
      const m = modeOf(groupsNow())
      root.classList.toggle("jot-pick-press", pressNow())
      if (m !== mode) {
        mode = m
        draw(m)
      }
    })
    cleanups.push(() => modeCleanups.forEach((c) => c()))
    return { el: root }
  },
})

/** A press key with no choices: it calls at once, spins while the call runs, and wears its error as a tooltip. */
function callKey(r: WebRenderer, n: IRNode, ctx: Ctx, root: HTMLElement, owner: (() => void)[]) {
  const key = h("button", `jot-pick-key ${partClass(n, "key")}`)
  key.type = "button"
  keyParts(r, n, ctx, key, owner)
  key.append(spinner())
  const tip = withTooltip(key, "") as AnyEl
  tip.classList.add("jot-pick-tip")
  tip.setAttribute("disabled", "")
  const tipText = tip.querySelector(".jot-tooltip") as HTMLElement
  root.append(tip)
  let busy = false
  key.addEventListener("click", async () => {
    if (busy || r.callState(n, ctx).pending) return
    busy = true
    sync()
    await r.call(n, ctx)
    busy = false
    sync()
  })
  const sync = () => {
    const st = r.callState(n, ctx)
    const pending = busy || st.pending
    key.toggleAttribute("data-busy", pending)
    if (pending) key.setAttribute("aria-busy", "true")
    else key.removeAttribute("aria-busy")
    const err = !pending && st.error ? st.error : ""
    key.toggleAttribute("data-failed", !!err)
    if (tipText.textContent !== err) tipText.textContent = err
    tip.toggleAttribute("disabled", !err)
  }
  r.watch(key, sync, owner)
}

/** The key that opens the choices, and the choices: groups, the hex field, the error and Set. */
function popKey(r: WebRenderer, n: IRNode, ctx: Ctx, root: HTMLElement, groupsNow: () => Group[], owner: (() => void)[]) {
  const pop = h("ui-popover", "jot-pick-pop") as AnyEl
  const trig = h("ui-popover-trigger")
  const key = h("button", `jot-pick-key ${partClass(n, "key")}`)
  key.type = "button"
  keyParts(r, n, ctx, key, owner)
  trig.append(key)
  const content = h("ui-popover-content", `jot-popup jot-pick-popup ${partClass(n, "popup")}`) as AnyEl
  content.setAttribute("side", sideOf(n))
  content.setAttribute("align", "start")
  content.setAttribute("side-offset", "4")
  content.setAttribute("collision-padding", "8")
  pop.append(trig, content)
  root.append(pop)

  let groups: Group[] = []
  let groupsSig = ""
  let picks = new Map<string, string>()
  let hexText = ""
  let currentSig = ""
  let open = false
  let built = false
  let busy = false
  /** the last call's error while the choices show it; one that came while they were closed waits for them */
  let error = ""
  let unseen = ""
  const radios = new Map<string, AnyEl>()
  let hexInput: HTMLInputElement | null = null
  let hexChip: HTMLElement | null = null
  let errorRow: HTMLElement | null = null
  let errorText: HTMLElement | null = null
  let setBtn: HTMLButtonElement | null = null
  let setTip: AnyEl | null = null
  let setTipText: HTMLElement | null = null

  const currentNow = () => recordOf(r.prop(n, ctx, "current"))
  const customGroup = () => groups.find((g) => g.custom)
  const ready = () => groups.every((g) => takes(g, picks.get(g.key)))

  /** What the choices start from: `current`, and the custom color's hex when it's none of the swatches. */
  const fresh = () => {
    const cur = currentNow()
    currentSig = JSON.stringify(cur)
    picks = startPicks(groups, cur)
    const cg = customGroup()
    const v = cg ? picks.get(cg.key) : undefined
    hexText = cg && v && !cg.choices.some((c) => c.value === v) ? v.replace(/^#/, "").toUpperCase() : ""
  }

  const buildBody = () => {
    built = true
    radios.clear()
    content.replaceChildren()
    const body = h("div", "jot-pick-groups")
    for (const g of groups) {
      const wrap = h("div", `jot-pick-group ${g.swatches ? "jot-pick-swatches" : "jot-pick-words"} ${partClass(n, "group")}`)
      wrap.dataset.group = g.key
      const rg = h("ui-radio-group", "jot-pick-choices") as AnyEl
      if (g.shown) {
        const lab = h("div", "jot-pick-group-label", g.label)
        lab.id = `${r.scopeId}-${cssId(ctx.prefix + n.key)}-${cssId(g.key)}-label`
        rg.setAttribute("aria-labelledby", lab.id)
        wrap.append(lab)
      } else rg.setAttribute("aria-label", g.label)
      rg.style.setProperty("--cols", String(columnsFor(g)))
      const v = picks.get(g.key)
      if (v !== undefined && g.choices.some((c) => c.value === v)) rg.setAttribute("default-value", v)
      for (const c of g.choices) {
        const rd = h("ui-radio", g.swatches ? "jot-pick-sw" : "jot-pick-word")
        rd.setAttribute("value", c.value)
        if (g.swatches) {
          const chip = h("span", "jot-pick-chip")
          chip.setAttribute("aria-hidden", "true")
          if (c.css) chip.style.setProperty("--swatch", c.css)
          else chip.setAttribute("data-empty", "")
          rd.append(chip)
          rd.setAttribute("aria-label", c.label)
          const tip = withTooltip(rd, c.label)
          tip.setAttribute("type", "label")
          tip.setAttribute("delay", "300")
          rg.append(tip)
        } else {
          rd.append(h("span", "jot-pick-word-text", c.label))
          rg.append(rd)
        }
      }
      rg.addEventListener("valuechange", (e: Event) => {
        const val = (e as CustomEvent).detail?.value
        if (val === null || val === undefined) return
        picks.set(g.key, String(val))
        // a swatch of the custom group empties what was typed
        if (g.custom) hexText = ""
        sync()
      })
      radios.set(g.key, rg)
      wrap.append(rg)
      body.append(wrap)
    }
    content.append(body)

    errorRow = h("div", `jot-pick-error ${partClass(n, "error")}`)
    errorRow.setAttribute("role", "alert")
    errorRow.append(icon("error", 14))
    errorText = h("span", "jot-pick-error-text")
    errorRow.append(errorText)
    errorRow.hidden = true

    const foot = h("div", "jot-pick-foot")
    const cg = customGroup()
    hexInput = null
    hexChip = null
    if (cg) {
      const field = h("label", "jot-pick-hex")
      hexChip = h("span", "jot-pick-chip jot-pick-hex-chip")
      hexChip.setAttribute("aria-hidden", "true")
      const hash = h("span", "jot-pick-hex-hash", "#")
      hash.setAttribute("aria-hidden", "true")
      const input = h("input", "jot-pick-hex-input")
      input.type = "text"
      input.placeholder = "Custom"
      input.maxLength = 7
      input.spellcheck = false
      input.autocomplete = "off"
      input.setAttribute("autocapitalize", "characters")
      input.setAttribute("aria-label", `Hex ${cg.label.toLowerCase()}`)
      input.addEventListener("input", () => {
        const digits = input.value.replace(/[^0-9a-f]/gi, "").toUpperCase().slice(0, 6)
        if (input.value !== digits) {
          const at = input.selectionStart ?? digits.length
          const cut = input.value.slice(0, at).replace(/[^0-9a-f]/gi, "").length
          input.value = digits
          input.setSelectionRange(Math.min(cut, digits.length), Math.min(cut, digits.length))
        }
        hexText = digits
        // what's typed is the custom group's pick (a listed color is picked as listed)
        if (!digits) picks.delete(cg.key)
        else if (digits.length === 6) picks.set(cg.key, choiceFor(cg, digits) ?? customSpelling(cg, digits))
        else picks.set(cg.key, digits)
        sync()
      })
      input.addEventListener("blur", () => input.toggleAttribute("data-touched", !!input.value))
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault()
          void submit()
        }
      })
      hexInput = input
      field.append(hexChip, hash, input)
      foot.append(field)
    } else foot.append(h("span", "jot-pick-foot-gap"))

    const set = h("button", `jot-btn jot-pick-set ${partClass(n, "set")}`)
    set.type = "button"
    set.dataset.tone = "accent"
    set.dataset.size = "sm"
    set.append(spinner(), h("span", "jot-pick-set-label", "Set"))
    set.addEventListener("click", () => void submit())
    setBtn = set
    setTip = withTooltip(set, "") as AnyEl
    setTip.classList.add("jot-pick-tip")
    setTipText = setTip.querySelector(".jot-tooltip")
    foot.append(setTip)
    content.append(errorRow, foot)
  }

  /** Bring the drawn choices in line with the picks, the call and the error. */
  const sync = () => {
    if (!built) return
    for (const g of groups) {
      const rg = radios.get(g.key)
      if (!rg) continue
      const v = picks.get(g.key)
      const want = v !== undefined && g.choices.some((c) => c.value === v) ? v : null
      if (rg.matches(":defined") && (rg.value ?? null) !== want) rg.value = want
    }
    const cg = customGroup()
    if (hexInput && cg) {
      if (hexInput.value !== hexText && document.activeElement !== hexInput) hexInput.value = hexText
      if (!hexText) hexInput.value = ""
      const c = hexText.length === 6 ? colorOf(hexText) : null
      hexChip!.style.setProperty("--swatch", c?.css ?? "transparent")
      hexChip!.toggleAttribute("data-empty", !c)
      const bad = !!hexText && hexText.length < 6
      if (bad) hexInput.setAttribute("aria-invalid", "true")
      else hexInput.removeAttribute("aria-invalid")
    }
    const st = r.callState(n, ctx)
    const pending = busy || st.pending
    const ok = ready()
    if (setBtn && setTip && setTipText) {
      setBtn.toggleAttribute("data-busy", pending)
      if (pending) setBtn.setAttribute("aria-busy", "true")
      else setBtn.removeAttribute("aria-busy")
      if (ok) setBtn.removeAttribute("aria-disabled")
      else setBtn.setAttribute("aria-disabled", "true")
      const why = ok ? "" : whyNot()
      if (setTipText.textContent !== why) setTipText.textContent = why
      setTip.toggleAttribute("disabled", !why)
    }
    if (errorRow && errorText) {
      if (errorText.textContent !== error) errorText.textContent = error
      errorRow.hidden = !error
    }
  }

  /** What Set waits for: the groups with no pick, or a hex still being typed. */
  const whyNot = () => {
    const cg = customGroup()
    if (cg && hexText && hexText.length < 6) return "Type six hex digits"
    const missing = groups.filter((g) => !takes(g, picks.get(g.key))).map((g) => g.label.toLowerCase())
    if (!missing.length) return ""
    return `Choose ${missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}` : missing[0]}`
  }

  const submit = async () => {
    if (!ready() || busy || r.callState(n, ctx).pending) return
    const chosen: Record<string, string> = {}
    for (const g of groups) chosen[g.key] = picks.get(g.key)!
    error = ""
    busy = true
    sync()
    const res = await r.call(n, ctx, { value: chosen, extra: chosen })
    busy = false
    if (res.ok) {
      if (open) close()
    } else if (res.fired && res.error) {
      if (open) error = res.error
      else unseen = res.error
    }
    key.toggleAttribute("data-unseen", !!unseen)
    sync()
  }

  /** Put the choices away (the extension took the call); focus goes back to the key, as on Escape. */
  const close = () => {
    const inside = content.contains(document.activeElement)
    if (typeof pop.api?.close === "function") pop.api.close()
    else pop.open = false
    toggled(false)
    if (inside && !content.contains(document.activeElement)) key.focus()
  }

  const toggled = (v: boolean) => {
    if (v === open) return
    open = v
    root.toggleAttribute("data-open", v)
    if (v) {
      groups = groupsNow()
      groupsSig = JSON.stringify(groups)
      fresh()
      error = unseen
      unseen = ""
      key.removeAttribute("data-unseen")
      content.setAttribute("aria-label", keyName(r, n, ctx) || "Choices")
      buildBody()
      sync()
    } else error = ""
  }
  pop.addEventListener("openchange", (e: Event) => toggled(!!(e as CustomEvent).detail?.value))

  // live: the groups from data, `current` (while open, a new one starts the choices again), the call's state
  r.watch(
    content,
    () => {
      if (!open) return
      const g = groupsNow()
      const gs = JSON.stringify(g)
      const cs = JSON.stringify(currentNow())
      if (gs !== groupsSig || cs !== currentSig) {
        groups = g
        groupsSig = gs
        fresh()
        buildBody()
      }
      sync()
    },
    owner,
  )
  owner.push(() => {
    if (open) pop.open = false
  })
}

const cssId = (s: string) => s.replace(/[^A-Za-z0-9_-]+/g, "-")

// ------------------------------------------------------------------ swatch

/**
 * The color a swatch shows: its first string or value (`swatch ^hex`, `swatch "#1E5AC8"`), a word (`swatch
 * accent`, `swatch C81E23`), or a `#id`'s value. The compiler splits a hex that starts with digits into a number
 * and a word (`1E5AC8` → 1, `E5AC8`), and reads `#1E5AC8` as an id: both come back together here.
 */
function swatchValue(r: WebRenderer, n: IRNode, ctx: Ctx): unknown {
  const scope = r.scope(ctx)
  const word = n.options?.[0]
  if (n.value && n.value.k === "num") {
    const num = String(n.value.v)
    if (word && /^[0-9a-f]+$/i.test(word) && /^\d+$/.test(num)) return num.padStart(Math.max(num.length, 6 - word.length), "0") + word
    return n.value.v
  }
  if (n.value) return evalExpr(n.value, scope)
  if (n.text) return evalExpr(n.text, scope)
  if (word !== undefined) return word
  if (n.id) {
    const v = r.store.get(n.id)
    if ((v === null || v === undefined) && hexDigits(n.id)) return n.id
    return v
  }
  return evalValue(n.props.color ?? n.props.hex, scope)
}

registerComponent("swatch", {
  build({ n, ctx, r }) {
    const sw = h("span", "jot-swatch-sq")
    sw.setAttribute("role", "img")
    const tip = withTooltip(sw, "")
    tip.classList.add("jot-swatch-tip")
    tip.setAttribute("type", "label")
    tip.setAttribute("delay", "300")
    const text = tip.querySelector(".jot-tooltip") as HTMLElement
    r.watch(sw, () => {
      const c = colorOf(swatchValue(r, n, ctx))
      sw.style.setProperty("--swatch", c?.css ?? "transparent")
      sw.toggleAttribute("data-empty", !c)
      const lab = r.prop(n, ctx, "label")
      const name = lab !== undefined && lab !== null && String(lab).trim() ? String(lab) : (c?.name ?? "No color")
      if (sw.getAttribute("aria-label") !== name) sw.setAttribute("aria-label", name)
      if (text.textContent !== name) text.textContent = name
    })
    return { el: tip, styleEl: sw }
  },
})
