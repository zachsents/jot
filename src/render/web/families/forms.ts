// Forms on @ui-sdk/web: textarea password number otp tokens file color cropper, field fieldset label,
// radio checks toggles, date dateinput time calendar. Every one is the UI SDK element (its parts written
// out so `> part` styles them); state binds through r.bindValue so `?before` approval and `!after` events
// work. A `field` reveals the browser's own validation (ui-field) after a submit attempt or when you leave a
// filled control, and a `?submit` / `!submit` button waits until every field around it is valid.

import "@ui-sdk/web/textarea"
import "@ui-sdk/web/password-input"
import "@ui-sdk/web/number-input"
import "@ui-sdk/web/otp-input"
import "@ui-sdk/web/token-input"
import "@ui-sdk/web/file-input"
import "@ui-sdk/web/color-picker"
import "@ui-sdk/web/image-cropper"
import "@ui-sdk/web/field"
import "@ui-sdk/web/label"
import "@ui-sdk/web/radio"
import "@ui-sdk/web/checkbox"
import "@ui-sdk/web/toggle"
import "@ui-sdk/web/date-picker"
import "@ui-sdk/web/date-input"
import "@ui-sdk/web/time-input"
import "@ui-sdk/web/calendar"
import "@ui-sdk/web/tooltip"
import "./forms.css"

import type { IRNode } from "../../../lang/ir"
import { evalExpr, evalValue, isExpr } from "../../../lang/eval"
import { registerComponent, type Ctx } from "../core/registry"
import type { WebRenderer } from "../core/renderer"
import { h, icon, partClass, withTooltip } from "../components/dom"
import { ICON_NAMES } from "../icons"

// ------------------------------------------------------------------ icons the shared set lacks (same grid and stroke)

const EXTRA_ICONS: Record<string, string> = {
  "eye-off": "M9.9 4.2A10.4 10.4 0 0 1 12 4c6.5 0 10 8 10 8a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.6 8.6 2 12 2 12s3.5 8 10 8a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20",
  bold: "M6 12h8a4 4 0 0 1 0 8H6zM6 4h7a4 4 0 0 1 0 8H6z",
  italic: "M19 4h-9M14 20H5M15 4 9 20",
  underline: "M6 4v6a6 6 0 0 0 12 0V4M4 20h16",
  strike: "M16 4H9a3 3 0 0 0-2.8 4M14 12a4 4 0 0 1 0 8H6M4 12h16",
  strikethrough: "M16 4H9a3 3 0 0 0-2.8 4M14 12a4 4 0 0 1 0 8H6M4 12h16",
  left: "M21 6H3M15 12H3M17 18H3",
  center: "M21 6H3M17 12H7M19 18H5",
  right: "M21 6H3M21 12H9M21 18H7",
  justify: "M21 6H3M21 12H3M21 18H3",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6",
  rotate: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
  flip: "M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3M12 2v2M12 8v2M12 14v2M12 20v2",
  "move-h": "M18 8l4 4-4 4M6 8l-4 4 4 4M2 12h20",
  "zoom-in": "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3M11 8v6M8 11h6",
  "zoom-out": "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3M8 11h6",
  image: "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM21 15l-3.1-3.1a2 2 0 0 0-2.8 0L6 21",
  "chevron-left": "m15 18-6-6 6-6",
  pipette: "m2 22 1-1h3l9-9M3 21v-3l9-9M15 6l3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3z",
  link: "M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
}

/** An icon from the shared set, or one of this family's extras. */
function ficon(name: string, size = 16) {
  const svg = icon(name, size)
  const d = EXTRA_ICONS[name]
  if (d) svg.querySelector("path")!.setAttribute("d", d)
  return svg
}
const isIcon = (name: string) => ICON_NAMES.includes(name) || name in EXTRA_ICONS

// ------------------------------------------------------------------ small helpers

/** Bare words that are flags on a choice component, never options. */
const FLAG_WORDS = new Set(["multiple", "required", "disabled", "readonly", "row", "vertical", "horizontal", "range", "new", "letters", "alphanumeric", "circle", "frame", "time", "seconds", "inline"])

const flag = (n: IRNode, name: string) => !!n.options?.includes(name) || n.props[name] === true || n.props[name] === "true"

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function str(r: WebRenderer, n: IRNode, ctx: Ctx, key: string): string | undefined {
  const v = evalValue(n.props[key], r.scope(ctx))
  return v === undefined || v === null || v === "" ? undefined : String(v)
}
function num(r: WebRenderer, n: IRNode, ctx: Ctx, key: string): number | undefined {
  const v = Number(evalValue(n.props[key], r.scope(ctx)))
  return n.props[key] !== undefined && Number.isFinite(v) ? v : undefined
}

/** A stable element id for a node's control (`label for:#id` finds it by the #id). */
const controlId = (r: WebRenderer, n: IRNode, ctx: Ctx) => (n.id && !ctx.itemKey ? `${r.scopeId}-c-${n.id}` : `${r.scopeId}-${n.key}${ctx.itemKey ? `-${ctx.itemKey}` : ""}`)

/** Lists as values: arrays, "a,b" strings, or nothing. */
function toList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x))
  if (typeof v === "string") return v.split(",").map((s) => s.trim()).filter(Boolean)
  if (v === null || v === undefined || v === false) return []
  return [String(v)]
}
const sameList = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** `required` / `disabled` / `readonly` as flags or live expressions, mirrored onto an element. */
function wireStates(r: WebRenderer, n: IRNode, ctx: Ctx, el: HTMLElement, names = ["required", "disabled", "readonly"]) {
  for (const name of names) {
    const attr = name === "readonly" ? "read-only" : name
    if (n.options?.includes(name)) el.setAttribute(attr, "")
    else if (n.props[name] !== undefined) r.watch(el, () => el.toggleAttribute(attr, !!evalValue(n.props[name], r.scope(ctx))))
  }
}

/**
 * Wrap a control with its label and description: a `ui-field` when the node has a "label" (so the SDK
 * connects label, description and errors), else the control named by its own aria-label.
 */
function labelled(r: WebRenderer, n: IRNode, ctx: Ctx, control: HTMLElement, named: HTMLElement = control, opts: { label?: HTMLElement; inline?: boolean } = {}) {
  if (!n.text) {
    named.setAttribute("aria-label", r.ariaName(n, ctx))
    named.dataset.jotAutoname = ""
    return control
  }
  const f = h("ui-field", `jot-ffield${opts.inline ? " jot-ffield-inline" : ""}`)
  const lab = opts.label ?? h("ui-field-label", `jot-flabel ${partClass(n, "label")}`)
  if (!opts.label) r.text(lab, { ...n, value: undefined }, ctx)
  f.append(lab, control)
  if (n.props.sub) {
    const d = h("ui-field-description", `jot-fdesc ${partClass(n, "description")}`)
    r.bindText(d, n.props.sub, ctx)
    f.append(d)
  }
  f.append(h("ui-field-error", "jot-ferror"))
  return f
}

/**
 * Two-way binding for any value shape (lists, objects) through r.bindValue, so ?before / !after work:
 * `get` reads the element, `set` writes it, compared by value rather than identity.
 */
function bind(r: WebRenderer, n: IRNode, ctx: Ctx, el: HTMLElement, event: string, get: () => unknown, set: (v: unknown) => void, norm: (v: unknown) => unknown = (v) => v, pick?: (e: Event) => unknown) {
  let last: unknown
  r.bindValue(
    n,
    ctx,
    el,
    event,
    () => last,
    (v) => {
      const nv = norm(v)
      last = v
      if (!sameList(norm(get()), nv)) set(nv)
    },
    pick ? (e) => norm(pick(e)) : (e) => norm((e as CustomEvent).detail?.value),
  )
}

/** A small house button with an icon and its text, inside an SDK part. */
function textButton(name: string, label: string) {
  const b = h("button", "jot-btn jot-btn-sm")
  b.type = "button"
  b.dataset.size = "sm"
  b.append(ficon(name, 14), h("span", "jot-btn-label", label))
  return b
}

/**
 * The compiler gives a string #id its first option as the default, so `password #pw new required` would
 * start as "new". On a control whose options are flags, that default is dropped (the value starts empty).
 */
function dropFlagDefault(r: WebRenderer, n: IRNode, ctx: Ctx, el: HTMLElement, native?: HTMLInputElement | HTMLTextAreaElement) {
  const id = n.id
  const first = n.options?.[0]
  if (!id || ctx.item || n.default !== undefined || first === undefined) return
  const fix = () => {
    if (r.touched.has(id) || r.store.values[id] !== first) return
    r.store.values[id] = ""
    if (native && native.value === first) native.value = ""
  }
  fix()
  r.watch(el, fix)
}

// ------------------------------------------------------------------ choices

interface Choice {
  value: string
  label: string
  sub?: unknown
  icon?: string
  disabled?: boolean
}

/** Options (minus flag words), children `item "Label" "sub" value:x icon:x`, or a bound @collection. */
function choicesOf(r: WebRenderer, n: IRNode, ctx: Ctx): Choice[] {
  const opts = (n.options ?? []).filter((o) => !FLAG_WORDS.has(o))
  if (opts.length) return opts.map((o) => ({ value: o, label: o }))
  if (n.bind) {
    return r.rows(n).map((row: any, i) => {
      const value = String(row?.value ?? row?.id ?? i)
      return { value, label: String(row?.label ?? row?.name ?? row?.title ?? value), sub: row?.sub ?? row?.description, icon: row?.icon }
    })
  }
  return n.children
    .filter((c) => c.type !== "data" && c.type !== "def" && c.type !== "divider")
    .map((c) => {
      const label = c.text ? String(evalExpr(c.text, r.scope(ctx))) : c.options?.[0] ?? c.type
      const v = evalValue(c.props.value, r.scope(ctx))
      return {
        value: v !== undefined ? String(v) : c.id ?? c.options?.[0] ?? label,
        label,
        sub: c.props.sub,
        icon: c.props.icon !== undefined ? String(c.props.icon) : undefined,
        disabled: !!evalValue(c.props.disabled, r.scope(ctx)) || !!c.options?.includes("disabled"),
      }
    })
}

/** A group's own label (`"Size"`): a ui-field around it names the group; without one, aria-label. */
function choiceSig(n: IRNode) {
  return n.bind ? n.bind : null
}

registerComponent("radio", {
  ownsChildren: true,
  sig: choiceSig,
  build({ n, ctx, r }) {
    const g = h("ui-radio-group", `jot-radio-group${flag(n, "row") || flag(n, "horizontal") ? " jot-choice-row" : ""}`)
    g.id = controlId(r, n, ctx)
    const choices = choicesOf(r, n, ctx)
    const cur = r.valueOf(n, ctx)
    if (cur !== undefined && cur !== null && cur !== "") g.setAttribute("default-value", String(cur))
    wireStates(r, n, ctx, g)
    for (const c of choices) {
      const lab = h("label", `jot-choice ${partClass(n, "radio")}`)
      const radio = h("ui-radio", "jot-radio")
      radio.setAttribute("value", c.value)
      if (c.disabled) radio.setAttribute("disabled", "")
      const ind = h("ui-radio-indicator", `jot-radio-dot ${partClass(n, "indicator")}`)
      radio.append(ind)
      const text = h("span", "jot-choice-text")
      text.append(h("span", "jot-choice-label", c.label))
      if (c.sub !== undefined) {
        const s = h("span", "jot-choice-sub")
        r.bindText(s, c.sub, ctx)
        text.append(s)
      }
      lab.append(radio, text)
      g.append(lab)
    }
    bind(r, n, ctx, g, "valuechange", () => (g as any).value, (v) => ((g as any).value = v === "" ? null : v), (v) => (v === null || v === undefined ? "" : String(v)))
    return { el: labelled(r, n, ctx, g) }
  },
})

registerComponent("checks", {
  ownsChildren: true,
  sig: choiceSig,
  build({ n, ctx, r }) {
    const g = h("ui-checkbox-group", `jot-checks-group${flag(n, "row") || flag(n, "horizontal") ? " jot-choice-row" : ""}`)
    g.id = controlId(r, n, ctx)
    g.setAttribute("role", "group")
    const choices = choicesOf(r, n, ctx)
    const cur = toList(r.valueOf(n, ctx))
    if (cur.length) g.setAttribute("default-value", cur.join(","))
    seedList(r, n, ctx, cur)
    wireStates(r, n, ctx, g)
    for (const c of choices) {
      const lab = h("label", `jot-choice ${partClass(n, "checkbox")}`)
      const cb = h("ui-checkbox", "jot-checkbox")
      cb.setAttribute("value", c.value)
      if (c.disabled) cb.setAttribute("disabled", "")
      const ind = h("ui-checkbox-indicator", partClass(n, "indicator"))
      ind.setAttribute("aria-hidden", "true")
      ind.append(icon("check", 12))
      cb.append(ind)
      const text = h("span", "jot-choice-text")
      text.append(h("span", "jot-choice-label", c.label))
      if (c.sub !== undefined) {
        const s = h("span", "jot-choice-sub")
        r.bindText(s, c.sub, ctx)
        text.append(s)
      }
      lab.append(cb, text)
      g.append(lab)
    }
    bind(r, n, ctx, g, "valuechange", () => (g as any).value, (v) => ((g as any).value = v), toList)
    return { el: labelled(r, n, ctx, g) }
  },
})

/** A list-valued control's #id starts as a list (the compiler leaves list state null). */
function seedList(r: WebRenderer, n: IRNode, ctx: Ctx, list: unknown[]) {
  if (!n.id || ctx.item || r.touched.has(n.id)) return
  const v = r.store.values[n.id]
  if (v === undefined || v === null) r.store.values[n.id] = list
}

registerComponent("toggles", {
  ownsChildren: true,
  sig: choiceSig,
  build({ n, ctx, r }) {
    const g = h("ui-toggle-group", `jot-toggles ${partClass(n, "group")}`)
    g.id = controlId(r, n, ctx)
    const multiple = flag(n, "multiple")
    if (multiple) g.setAttribute("multiple", "")
    if (flag(n, "vertical")) g.setAttribute("orientation", "vertical")
    if (n.props.deselectable === false) g.setAttribute("deselectable", "false")
    wireStates(r, n, ctx, g, ["disabled"])
    const cur = toList(r.valueOf(n, ctx))
    if (cur.length) g.setAttribute("default-value", cur.join(","))
    if (multiple) seedList(r, n, ctx, cur)
    for (const c of choicesOf(r, n, ctx)) {
      const t = h("ui-toggle", "jot-toggle-item")
      t.setAttribute("value", c.value)
      if (c.disabled) t.setAttribute("disabled", "")
      const b = h("button", `jot-btn jot-tg-btn ${partClass(n, "item")}`)
      b.type = "button"
      const iconName = c.icon ?? (isIcon(c.value) ? c.value : undefined)
      const iconOnly = !!iconName && (c.icon === undefined || c.label === c.value)
      if (iconName) {
        const ti = h("ui-toggle-icon")
        ti.append(ficon(iconName, 16))
        b.append(ti)
      }
      if (iconOnly) {
        b.classList.add("jot-btn-icon")
        b.setAttribute("aria-label", cap(c.label))
        t.append(b)
        g.append(withTooltip(t, cap(c.label)))
      } else {
        b.append(h("span", "jot-btn-label", c.label))
        t.append(b)
        g.append(t)
      }
    }
    // the group's value is always a list; single mode stores the pressed one (or "")
    bind(
      r,
      n,
      ctx,
      g,
      "valuechange",
      () => (multiple ? (g as any).value : (g as any).value?.[0] ?? ""),
      (v) => ((g as any).value = toList(v)),
      (v) => (multiple ? toList(v) : Array.isArray(v) ? (v[0] ?? "") : v === null || v === undefined ? "" : String(v)),
    )
    return { el: labelled(r, n, ctx, g) }
  },
})

// ------------------------------------------------------------------ text

registerComponent("textarea", {
  build({ n, ctx, r }) {
    const ta = h("ui-textarea", "jot-textarea-root")
    ta.setAttribute("auto-resize", "")
    const area = h("textarea", "jot-input jot-textarea")
    area.id = controlId(r, n, ctx)
    const ph = str(r, n, ctx, "placeholder")
    if (ph) area.placeholder = ph
    const rows = num(r, n, ctx, "rows")
    area.rows = rows ?? 3
    if (rows !== undefined) area.style.setProperty("--rows", String(rows))
    const max = num(r, n, ctx, "max")
    if (max) area.maxLength = max
    const min = num(r, n, ctx, "min")
    if (min) area.minLength = min
    if (flag(n, "required")) area.required = true
    if (flag(n, "disabled")) area.disabled = true
    if (flag(n, "readonly")) area.readOnly = true
    dropFlagDefault(r, n, ctx, ta, area)
    const cur = r.valueOf(n, ctx)
    if (cur !== undefined && cur !== null) ta.setAttribute("default-value", String(cur))
    ta.append(area)
    if (n.events.length) {
      // Cmd/Ctrl+Enter sends; Enter stays a new line
      area.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.isComposing) {
          e.preventDefault()
          void r.fire(n, ctx, area.value)
        }
      })
    }
    ta.addEventListener("valuechange", (e) => r.putValue(n, ctx, (e as CustomEvent).detail?.value ?? ""))
    r.watch(area, () => {
      const v = String(r.valueOf(n, ctx) ?? "")
      if ((ta as any).value !== v && area.value !== v) (ta as any).value = v
    })
    if (!max) return { el: labelled(r, n, ctx, ta, area) }
    // a character count under it
    const wrap = h("div", "jot-textarea-wrap")
    const count = h("span", "jot-count")
    count.setAttribute("aria-hidden", "true")
    const upd = () => {
      const len = area.value.length
      count.textContent = `${len} / ${max}`
      count.toggleAttribute("data-near", len >= max * 0.9)
    }
    area.addEventListener("input", upd)
    r.watch(count, upd)
    wrap.append(ta, count)
    return { el: labelled(r, n, ctx, wrap, area) }
  },
})

registerComponent("password", {
  build({ n, ctx, r }) {
    const root = h("ui-password-input", "jot-password")
    const input = h("input", "jot-password-input")
    input.type = "password"
    input.id = controlId(r, n, ctx)
    input.autocomplete = flag(n, "new") ? "new-password" : "current-password"
    const ph = str(r, n, ctx, "placeholder")
    if (ph) input.placeholder = ph
    const min = num(r, n, ctx, "min")
    if (min) input.minLength = min
    wireStates(r, n, ctx, root)
    dropFlagDefault(r, n, ctx, root, input)
    const cur = r.valueOf(n, ctx)
    if (cur) root.setAttribute("default-value", String(cur))
    const tog = h("ui-password-input-toggle", `jot-password-toggle ${partClass(n, "toggle")}`)
    const b = h("button", "jot-ficon-btn jot-password-btn")
    b.type = "button"
    b.setAttribute("aria-label", "Show password")
    const eye = ficon("eye", 16)
    eye.classList.add("jot-eye-on")
    const eyeOff = ficon("eye-off", 16)
    eyeOff.classList.add("jot-eye-off")
    b.append(eye, eyeOff)
    tog.append(b)
    // the tooltip wraps the toggle part, so the part still owns its button
    root.append(input, withTooltip(tog, "Show password"))
    root.addEventListener("valuechange", (e) => r.putValue(n, ctx, (e as CustomEvent).detail?.value ?? ""))
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing && n.events.length) {
        e.preventDefault()
        void r.fire(n, ctx, input.value)
      }
    })
    r.watch(input, () => {
      const v = String(r.valueOf(n, ctx) ?? "")
      if (input.value !== v) (root as any).value = v
    })
    return { el: labelled(r, n, ctx, root, input) }
  },
})

registerComponent("number", {
  build({ n, ctx, r }) {
    const root = h("ui-number-input", "jot-number")
    root.id = controlId(r, n, ctx) + "-root"
    const [min, max] = n.range ?? [num(r, n, ctx, "min"), num(r, n, ctx, "max")]
    if (min !== undefined) root.setAttribute("min", String(min))
    if (max !== undefined) root.setAttribute("max", String(max))
    const step = num(r, n, ctx, "step")
    if (step !== undefined) root.setAttribute("step", String(step))
    wireStates(r, n, ctx, root)
    const cur = r.valueOf(n, ctx)
    if (typeof cur === "number" && Number.isFinite(cur)) root.setAttribute("default-value", String(cur))
    const group = h("ui-number-input-group", "jot-number-group")
    const dec = h("ui-number-input-decrement", partClass(n, "decrement"))
    const decB = h("button", "jot-step-btn")
    decB.type = "button"
    decB.setAttribute("aria-label", "Decrease")
    decB.append(icon("minus", 14))
    dec.append(decB)
    const ctl = h("ui-number-input-control", "jot-number-control")
    const input = h("input", "jot-number-input")
    input.id = controlId(r, n, ctx)
    input.inputMode = "decimal"
    ctl.append(input)
    const unit = str(r, n, ctx, "unit")
    const inc = h("ui-number-input-increment", partClass(n, "increment"))
    const incB = h("button", "jot-step-btn")
    incB.type = "button"
    incB.setAttribute("aria-label", "Increase")
    incB.append(icon("plus", 14))
    inc.append(incB)
    // drag to scrub: the label when there is one, else a handle at the start of the field
    let label: HTMLElement | undefined
    if (n.text) {
      label = h("ui-field-label", `jot-flabel ${partClass(n, "label")}`)
      const scrub = h("ui-number-input-scrub-area", `jot-scrub ${partClass(n, "scrub")}`)
      scrub.setAttribute("for", root.id)
      const t = h("span")
      r.text(t, { ...n, value: undefined }, ctx)
      scrub.append(t)
      label.append(scrub)
    } else {
      const scrub = h("ui-number-input-scrub-area", `jot-scrub jot-scrub-handle ${partClass(n, "scrub")}`)
      scrub.setAttribute("aria-hidden", "true")
      scrub.append(ficon("move-h", 13))
      group.append(scrub)
    }
    group.append(dec, ctl)
    if (unit) group.append(h("span", "jot-number-unit", unit))
    group.append(inc)
    root.append(group)
    bind(r, n, ctx, root, "valuechange", () => (root as any).value, (v) => ((root as any).value = v), (v) => (v === null || v === undefined || v === "" ? null : Number(v)))
    return { el: labelled(r, n, ctx, root, input, { label }) }
  },
})

registerComponent("otp", {
  build({ n, ctx, r }) {
    const root = h("ui-otp-input", "jot-otp")
    const len = Math.max(1, Math.min(12, num(r, n, ctx, "length") ?? num(r, n, ctx, "max") ?? 6))
    root.setAttribute("max-length", String(len))
    if (flag(n, "letters")) root.setAttribute("pattern", "letters")
    if (flag(n, "alphanumeric")) root.setAttribute("pattern", "alphanumeric")
    root.setAttribute("text-align", "center")
    wireStates(r, n, ctx, root)
    dropFlagDefault(r, n, ctx, root)
    const cur = r.valueOf(n, ctx)
    if (cur) root.setAttribute("default-value", String(cur))
    // 6 and 8 read better in two halves
    const halves = len >= 6 && len % 2 === 0
    const sizes = halves ? [len / 2, len / 2] : [len]
    let index = 0
    sizes.forEach((count, gi) => {
      if (gi) {
        const sep = h("ui-otp-input-separator", "jot-otp-sep")
        sep.setAttribute("aria-hidden", "true")
        root.append(sep)
      }
      const group = h("ui-otp-input-group", "jot-otp-group")
      for (let i = 0; i < count; i++) {
        const slot = h("ui-otp-input-slot", `jot-otp-slot ${partClass(n, "slot")}`)
        slot.setAttribute("index", String(index++))
        group.append(slot)
      }
      root.append(group)
    })
    root.addEventListener("valuechange", (e) => r.putValue(n, ctx, String((e as CustomEvent).detail?.value ?? "")))
    // a full code is the commit: it goes to the agent (and waits for ?approval)
    root.addEventListener("valuecommit", (e) => {
      const v = String((e as CustomEvent).detail?.value ?? "")
      if (v.length >= len) void r.fire(n, ctx, v)
    })
    r.watch(root, () => {
      const v = String(r.valueOf(n, ctx) ?? "")
      if ((root as any).value !== v) (root as any).value = v
    })
    return { el: labelled(r, n, ctx, root) }
  },
})

registerComponent("tokens", {
  build({ n, ctx, r }) {
    const root = h("ui-token-input", "jot-tokens")
    const editor = h("ui-token-input-editor", "jot-tokens-editor")
    editor.id = controlId(r, n, ctx)
    editor.setAttribute("placeholder", str(r, n, ctx, "placeholder") ?? "Add a tag…")
    const tpl = h("template")
    const tok = h("ui-token-input-token", `jot-token ${partClass(n, "token")}`)
    tok.append(h("span", "jot-token-label"))
    tok.querySelector("span")!.setAttribute("data-token-label", "")
    const rm = h("ui-token-input-token-remove", "jot-token-remove")
    rm.append(icon("x", 12))
    tok.append(rm)
    tpl.content.append(tok)
    root.append(editor, tpl)
    wireStates(r, n, ctx, root)
    const start = toList(r.valueOf(n, ctx) ?? (n.options ?? []).filter((o) => !FLAG_WORDS.has(o)))
    seedList(r, n, ctx, start)
    const tokenOf = (t: string) => ({ type: "tag", value: t, label: t })
    ;(root as any).defaultValue = start.map(tokenOf)
    const api = () => (root as any).api
    const valueOf = (): any[] => api()?.getValue?.() ?? []
    const tagsIn = (v: any[]) => v.filter((s) => typeof s !== "string").map((t) => String(t.value))
    const textIn = (v: any[]) => v.filter((s) => typeof s === "string").join("")
    let applying = false
    const apply = (tags: string[], text = "") => {
      applying = true
      try {
        api()?.setValue?.([...tags.map(tokenOf), ...(text ? [text] : [])])
      } finally {
        applying = false
      }
    }
    // a change to the tags goes through bindValue as its own event, so ?before can hold it
    const propose = (tags: string[], text = "") => {
      const ev = new CustomEvent("tagschange", { detail: { value: tags }, cancelable: true })
      root.dispatchEvent(ev)
      if (!ev.defaultPrevented) apply(tags, text)
    }
    const commit = () => {
      const v = valueOf()
      const typed = textIn(v)
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
      if (!typed.length) return false
      const tags = tagsIn(v)
      for (const t of typed) if (!tags.includes(t)) tags.push(t)
      propose(tags)
      return true
    }
    root.addEventListener(
      "keydown",
      (e) => {
        const k = e as KeyboardEvent
        if (k.isComposing) return
        if (k.key === "Enter" || k.key === ",") {
          k.preventDefault()
          k.stopPropagation()
          commit()
        }
      },
      true,
    )
    root.addEventListener("focusout", (e) => {
      if (!root.contains((e as FocusEvent).relatedTarget as Node)) commit()
    })
    root.addEventListener("valuechange", (e) => {
      if (applying) return
      const d = (e as CustomEvent).detail
      const next = tagsIn(d?.value ?? [])
      if (sameList(next, tagsIn(valueOf()))) return
      // a removal (Backspace, the ×) or a paste of tags: propose it instead
      e.preventDefault()
      queueMicrotask(() => propose(next, textIn(d?.value ?? [])))
    })
    let last: unknown
    r.bindValue(
      n,
      ctx,
      root,
      "tagschange",
      () => last,
      (v) => {
        last = v
        const tags = toList(v)
        if (!sameList(tags, tagsIn(valueOf()))) apply(tags, textIn(valueOf()))
      },
    )
    return { el: labelled(r, n, ctx, root, editor) }
  },
})

// ------------------------------------------------------------------ files, color, images

const fileInfo = (f: File) => ({ name: f.name, size: f.size, type: f.type })

registerComponent("file", {
  build({ n, ctx, r }) {
    const root = h("ui-file-input", "jot-file")
    const accept = str(r, n, ctx, "accept")
    if (accept) root.setAttribute("accept", accept)
    const multiple = flag(n, "multiple")
    if (multiple) root.setAttribute("multiple", "")
    const max = num(r, n, ctx, "max")
    if (max) root.setAttribute("max-files", String(max))
    const size = num(r, n, ctx, "size")
    if (size) root.setAttribute("max-size", String(size))
    wireStates(r, n, ctx, root, ["required", "disabled"])
    const zone = h("ui-file-input-dropzone", `jot-dropzone ${partClass(n, "dropzone")}`)
    const art = h("span", "jot-dropzone-icon")
    art.append(ficon("upload", 18))
    const copy = h("div", "jot-dropzone-copy")
    copy.append(h("span", "jot-dropzone-title", multiple ? "Drop files here" : "Drop a file here"))
    const hint = str(r, n, ctx, "hint") ?? (accept ? accept.split(",").map((s) => s.trim()).join(", ") : multiple ? "or paste them, or browse" : "or paste it, or browse")
    copy.append(h("span", "jot-dropzone-hint", hint))
    const trig = h("ui-file-input-trigger", partClass(n, "trigger"))
    const tb = h("button", "jot-btn")
    tb.type = "button"
    tb.id = controlId(r, n, ctx)
    tb.append(h("span", "jot-btn-label", str(r, n, ctx, "button") ?? "Browse…"))
    trig.append(tb)
    zone.append(art, copy, trig)
    const list = h("ui-file-input-list", `jot-file-list ${partClass(n, "list")}`)
    list.setAttribute("aria-label", n.text ? `${r.label(n, ctx)}: files` : "Files")
    const tpl = h("template")
    tpl.innerHTML = `<ui-file-input-item class="jot-file-item ${partClass(n, "item")}"><span class="jot-file-icon" aria-hidden="true"></span><span class="jot-file-name" data-file="name"></span><span class="jot-file-size" data-file="size"></span><ui-file-input-item-remove class="jot-file-remove"><button type="button" class="jot-ficon-btn"></button></ui-file-input-item-remove></ui-file-input-item>`
    tpl.content.querySelector(".jot-file-icon")!.append(ficon("file", 15))
    tpl.content.querySelector(".jot-file-remove button")!.append(icon("x", 13))
    list.append(tpl)
    root.append(zone, list)
    seedList(r, n, ctx, [])
    let last: unknown
    r.bindValue(
      n,
      ctx,
      root,
      "valuechange",
      () => last,
      (v) => {
        last = v
        // the store can't hold files: it can only empty the input
        const files = (root as any).value ?? []
        if (Array.isArray(v) && v.length === 0 && files.length) (root as any).api?.clear?.()
      },
      (e) => ((e as CustomEvent).detail?.value ?? []).map(fileInfo),
    )
    return { el: labelled(r, n, ctx, root, tb) }
  },
})

/** House presets: the tones, then a few more. */
const PRESETS = ["#e5484d", "#f97316", "#d97706", "#16a34a", "#0b8fb3", "#3a63f0", "#7c3aed", "#db2777", "#18181a"]

registerComponent("color", {
  build({ n, ctx, r }) {
    const root = h("ui-color-picker", "jot-color")
    root.id = controlId(r, n, ctx)
    root.setAttribute("format", "hex")
    const cur = r.valueOf(n, ctx)
    root.setAttribute("default-value", typeof cur === "string" && cur ? cur : "#3a63f0")
    wireStates(r, n, ctx, root, ["disabled", "readonly"])
    const area = h("ui-color-picker-area", `jot-color-area ${partClass(n, "area")}`)
    area.append(h("ui-color-picker-area-thumb", "jot-color-thumb"))
    const hue = h("ui-color-picker-slider", `jot-color-hue ${partClass(n, "hue")}`)
    hue.setAttribute("channel", "hue")
    hue.append(h("ui-color-picker-slider-thumb", "jot-color-thumb"))
    const row = h("div", "jot-color-row")
    const sw = h("ui-color-picker-swatch", `jot-color-swatch ${partClass(n, "swatch")}`)
    const inp = h("ui-color-picker-input", `jot-color-input ${partClass(n, "input")}`)
    const native = h("input", "jot-input jot-color-hex")
    native.setAttribute("aria-label", "Hex")
    native.spellcheck = false
    inp.append(native)
    row.append(sw, inp)
    const presets = (n.options ?? []).filter((o) => !FLAG_WORDS.has(o))
    const sws = h("ui-color-picker-swatches", "jot-color-presets")
    sws.setAttribute("aria-label", "Presets")
    for (const p of presets.length ? presets : PRESETS) {
      const it = h("ui-color-picker-swatch-item", "jot-color-preset")
      it.setAttribute("value", /^[0-9a-f]{3,8}$/i.test(p) ? `#${p}` : p)
      sws.append(it)
    }
    root.append(area, hue, row, sws)
    // the value follows every step of a drag; the agent hears the color once it's chosen
    let committed = typeof cur === "string" ? cur : ""
    const read = () => String((root as any).value ?? "")
    const detail = (e: Event) => String((e as CustomEvent).detail?.value ?? read())
    root.addEventListener("valuechange", (e) => {
      if (!r.hasBefore(n)) r.putValue(n, ctx, detail(e))
    })
    root.addEventListener("valuecommit", (e) => {
      const v = detail(e)
      if (v === committed) return
      if (!r.hasBefore(n)) {
        committed = v
        void r.fire(n, ctx, v)
        return
      }
      void r.fire(n, ctx, v).then((ok) => {
        if (ok) {
          committed = v
          r.putValue(n, ctx, v)
        } else if (committed) (root as any).value = committed
      })
    })
    r.watch(root, () => {
      const v = r.valueOf(n, ctx)
      if (typeof v === "string" && v && v.toLowerCase() !== read().toLowerCase()) {
        ;(root as any).value = v
        committed = v
      }
    })
    return { el: labelled(r, n, ctx, root) }
  },
})

/** `1`, `1.5`, `16/9`, `[16/9]` as a number. */
function ratio(v: unknown): number | undefined {
  if (typeof v === "number") return v > 0 ? v : undefined
  if (typeof v !== "string") return undefined
  const m = /^\[?\s*([\d.]+)\s*(?:[/:]\s*([\d.]+))?\s*\]?$/.exec(v)
  if (!m) return undefined
  const x = Number(m[1]) / (m[2] ? Number(m[2]) : 1)
  return Number.isFinite(x) && x > 0 ? x : undefined
}

/** A placeholder photo (a soft landscape) when a cropper has no `src:` yet. */
let placeholderUrl = ""
function placeholderImage() {
  if (placeholderUrl) return placeholderUrl
  const c = document.createElement("canvas")
  c.width = 960
  c.height = 640
  const g = c.getContext("2d")
  if (!g) return ""
  const sky = g.createLinearGradient(0, 0, 0, 640)
  sky.addColorStop(0, "#9ec5f0")
  sky.addColorStop(1, "#f3d9c6")
  g.fillStyle = sky
  g.fillRect(0, 0, 960, 640)
  g.fillStyle = "#fbe6a8"
  g.beginPath()
  g.arc(690, 220, 70, 0, Math.PI * 2)
  g.fill()
  const hill = (y: number, amp: number, color: string, ph: number) => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, 640)
    for (let x = 0; x <= 960; x += 16) g.lineTo(x, y + Math.sin(x / 140 + ph) * amp)
    g.lineTo(960, 640)
    g.fill()
  }
  hill(420, 36, "#6f9a7d", 0.4)
  hill(480, 28, "#4f7d63", 2.1)
  hill(560, 20, "#36594a", 4.2)
  placeholderUrl = c.toDataURL("image/png")
  return placeholderUrl
}

registerComponent("cropper", {
  build({ n, ctx, r }) {
    const root = h("ui-image-cropper", "jot-cropper")
    root.setAttribute("aria-label", r.ariaName(n, ctx))
    const src = str(r, n, ctx, "src") ?? placeholderImage()
    root.setAttribute("src", src)
    // `aspect:` is a style token (the compiler files it under style): it's the crop's ratio here
    const aspect = ratio(evalValue(n.props.aspect ?? n.props.ratio ?? n.style.base.aspect, r.scope(ctx)))
    if (aspect) root.setAttribute("aspect-ratio", String(aspect))
    if (flag(n, "circle")) {
      root.setAttribute("shape", "circle")
      if (!aspect) root.setAttribute("aspect-ratio", "1")
    }
    if (flag(n, "frame")) root.setAttribute("mode", "frame")
    wireStates(r, n, ctx, root, ["disabled"])
    const vp = h("ui-image-cropper-viewport", `jot-crop-viewport ${partClass(n, "viewport")}`)
    const imgPart = h("ui-image-cropper-image")
    const img = h("img")
    img.alt = str(r, n, ctx, "alt") ?? r.label(n, ctx, "Image to crop")
    imgPart.append(img)
    const sel = h("ui-image-cropper-selection", `jot-crop-selection ${partClass(n, "selection")}`)
    sel.append(h("ui-image-cropper-grid", "jot-crop-grid"))
    vp.append(imgPart, sel)
    const corners = flag(n, "frame") ? [] : ["nw", "n", "ne", "e", "se", "s", "sw", "w"]
    for (const p of corners) {
      const hd = h("ui-image-cropper-handle", `jot-crop-handle ${partClass(n, "handle")}`)
      hd.setAttribute("position", p)
      vp.append(hd)
    }
    const bar = h("div", "jot-crop-bar")
    const zoom = h("ui-image-cropper-zoom", `jot-crop-zoom ${partClass(n, "zoom")}`)
    const range = h("input", "jot-crop-range")
    range.type = "range"
    range.setAttribute("aria-label", "Zoom")
    zoom.append(range)
    const zIcon = ficon("zoom-out", 15)
    zIcon.classList.add("jot-crop-zicon")
    const zIcon2 = ficon("zoom-in", 15)
    zIcon2.classList.add("jot-crop-zicon")
    const rot = h("ui-image-cropper-rotate")
    rot.append(textButton("rotate", "Rotate"))
    const flip = h("ui-image-cropper-flip")
    flip.append(textButton("flip", "Flip"))
    bar.append(zIcon, zoom, zIcon2, h("span", "jot-crop-gap"), rot, flip)
    root.append(vp, bar)
    const pickCrop = (e: Event) => {
      const c = (e as CustomEvent).detail?.value
      if (!c) return null
      const rd = (x: unknown) => Math.round(Number(x) || 0)
      return { x: rd(c.x), y: rd(c.y), width: rd(c.width), height: rd(c.height), rotation: rd(c.rotation), flipX: !!c.flipX, flipY: !!c.flipY }
    }
    let last: unknown
    r.bindValue(
      n,
      ctx,
      root,
      "cropcommit",
      () => last,
      (v) => {
        last = v
        const c = (root as any).crop
        if (v && typeof v === "object" && !sameList(pickCrop(new CustomEvent("x", { detail: { value: c } })), v)) (root as any).api?.setCrop?.(v)
      },
      pickCrop,
    )
    // the image's load (and fitting the crop to its ratio) set the starting crop: #id holds it
    root.addEventListener("cropchange", (e) => {
      const reason = (e as CustomEvent).detail?.reason
      if (reason !== "image-load" && reason !== "aspect-ratio-change") return
      requestAnimationFrame(() => {
        const v = pickCrop(new CustomEvent("crop", { detail: { value: (root as any).crop } }))
        if (!v) return
        last = v
        if (n.id && !ctx.item && !r.touched.has(n.id)) r.store.set(n.id, v)
      })
    })
    if (!n.text) return { el: root }
    const wrap = h("div", "jot-crop-field")
    const lab = h("span", "jot-flabel")
    r.text(lab, { ...n, value: undefined }, ctx)
    wrap.append(lab, root)
    return { el: wrap }
  },
})

// ------------------------------------------------------------------ field, fieldset, label

/** Is this a button that submits (`?submit`, `!submit`, `type:submit`)? */
function submits(n: IRNode) {
  return n.props.type === "submit" || n.events.some((e) => e.action === "submit" || e.action.startsWith("submit"))
}

const COMPOSITES = "ui-password-input, ui-number-input, ui-otp-input, ui-token-input, ui-file-input, ui-color-picker, ui-radio-group, ui-checkbox-group, ui-checkbox, ui-switch, ui-date-picker, ui-date-input, ui-time-input, ui-textarea"

/**
 * The controls a ui-field validates: each form-associated UI SDK element, or, for one that leaves its
 * validity to the native input inside it (password, textarea), that input.
 */
function controlsOf(f: Element): any[] {
  const mine = (c: Element) => c.closest("ui-field") === f
  const out: any[] = []
  for (const c of Array.from(f.querySelectorAll(COMPOSITES))) {
    if (!mine(c) || c.parentElement?.closest(COMPOSITES)) continue
    if (typeof (c as any).checkValidity === "function") out.push(c)
  }
  for (const c of Array.from(f.querySelectorAll("input, textarea, select"))) {
    if (!mine(c) || (c as HTMLInputElement).type === "hidden") continue
    const host = c.closest(COMPOSITES)
    if (host && typeof (host as any).checkValidity === "function") continue
    out.push(c)
  }
  return out.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
}

/** Validate every field in a scope: reveals their errors; resolves false and focuses the first bad one. */
function validateScope(scope: Element): boolean {
  let first: HTMLElement | null = null
  for (const f of Array.from(scope.querySelectorAll("ui-field"))) {
    let bad = (f as any).invalid === true
    for (const c of controlsOf(f)) if (!c.checkValidity()) bad = true
    if (bad && !first) first = (controlsOf(f)[0] as HTMLElement) ?? (f as HTMLElement)
  }
  if (first) {
    const target = (first.matches("input, textarea, select, button") ? first : first.querySelector<HTMLElement>("input, textarea, [tabindex], button")) ?? first
    target.focus?.()
    return false
  }
  return true
}

/** One capture listener per widget: a submit button waits until the fields around it are valid. */
function guardSubmits(r: WebRenderer) {
  if (r.shared.has("forms:guard")) return
  r.shared.set("forms:guard", true)
  r.el.addEventListener(
    "click",
    (e) => {
      const b = (e.target as Element | null)?.closest?.("button")
      if (!b || !r.el.contains(b) || b.closest("ui-field, ui-field-set")) return
      let node: IRNode | undefined
      for (const ent of r.entries().values()) {
        if (ent.node.type === "button" && (ent.el === b || ent.el.contains(b))) {
          node = ent.node
          break
        }
      }
      if (!node || !submits(node)) return
      const scope = b.closest(".jot-card, .jot-section, ui-field-set") ?? r.el
      if (validateScope(scope)) return
      e.preventDefault()
      e.stopImmediatePropagation()
    },
    true,
  )
}

/** Inside a field, a control is named by the field's label, not its own fallback name. */
function adoptControls(r: WebRenderer, n: IRNode, host: HTMLElement) {
  const required = flag(n, "required")
  for (const c of n.children) {
    const el = host.querySelector<HTMLElement>(`:scope > [data-key="${c.key}"]`)
    if (!el) continue
    const own = !!c.text || c.props.label !== undefined
    if (!own) {
      el.querySelectorAll<HTMLElement>("[data-jot-autoname]").forEach((x) => {
        if (x.closest("ui-field") === el.closest("ui-field")) x.removeAttribute("aria-label")
      })
      // the prototype's `input` names itself by its #id: the field's label does it here
      const native = el.matches("input.jot-input") ? (el as HTMLInputElement) : el.querySelector<HTMLInputElement>(":scope > input.jot-input")
      if (native && c.type === "input" && native.getAttribute("aria-label") === r.ariaName(c, { prefix: "" })) native.removeAttribute("aria-label")
    }
    // constraints the prototype's `input` doesn't read: `required`, `pattern:`, `min:`/`max:` lengths
    if (c.type === "input") {
      const native = (el.matches("input") ? el : el.querySelector("input")) as HTMLInputElement | null
      if (native) {
        if (!native.dataset.jotAdopted) {
          native.dataset.jotAdopted = ""
          dropFlagDefault(r, c, { prefix: "" }, native, native)
        }
        native.required = required || flag(c, "required")
        if (c.props.pattern !== undefined) native.pattern = String(c.props.pattern)
        if (c.props.min !== undefined) native.minLength = Number(c.props.min)
        if (c.props.max !== undefined) native.maxLength = Number(c.props.max)
      }
    } else if (required) {
      const ctl = controlsOf(el.closest("ui-field") ?? el)[0] as HTMLElement | undefined
      ctl?.setAttribute("required", "")
    }
  }
}

registerComponent("field", {
  build({ n, ctx, r }) {
    guardSubmits(r)
    const f = h("ui-field", `jot-ffield jot-field-root ${partClass(n, "field")}`)
    if (n.props.name !== undefined) f.setAttribute("name", String(n.props.name))
    if (n.text) {
      const lab = h("ui-field-label", `jot-flabel ${partClass(n, "label")}`)
      r.text(lab, { ...n, value: undefined }, ctx)
      f.append(lab)
    }
    const host = h("div", "jot-ffield-control")
    f.append(host)
    if (n.props.sub) {
      const d = h("ui-field-description", `jot-fdesc ${partClass(n, "description")}`)
      r.bindText(d, n.props.sub, ctx)
      f.append(d)
    }
    // the browser's message (required, kind:email …), and an error of the agent's own
    const native = h("ui-field-error", `jot-ferror ${partClass(n, "error")}`)
    f.append(native)
    const err = n.props.error
    if (err !== undefined) {
      const mine = h("ui-field-error", `jot-ferror ${partClass(n, "error")}`)
      mine.setAttribute("match", "true")
      r.watch(f, () => {
        const v = evalValue(err, r.scope(ctx))
        const msg = v === undefined || v === null || v === false ? "" : String(v)
        if (msg) {
          mine.textContent = msg
          if (!mine.isConnected) f.insertBefore(mine, native)
          ;(f as any).invalid = true
          f.setAttribute("invalid", "")
        } else {
          mine.remove()
          ;(f as any).invalid = undefined
          f.removeAttribute("invalid")
        }
      })
    }
    if (flag(n, "disabled") || n.props.disabled !== undefined) r.watch(f, () => f.toggleAttribute("disabled", flag(n, "disabled") || !!evalValue(n.props.disabled, r.scope(ctx))))
    // leaving a filled control shows what's wrong with it (an empty one waits for a submit)
    f.addEventListener("focusout", (e) => {
      if (f.contains((e as FocusEvent).relatedTarget as Node)) return
      for (const c of controlsOf(f)) {
        const v = (c as any).value
        if (v !== undefined && v !== null && String(v) !== "" && !(Array.isArray(v) && !v.length)) c.checkValidity()
      }
    })
    return { el: f, host }
  },
  reconcile({ entry, n, ctx, r }) {
    r.reconcile(entry.host!, n.children, ctx)
    adoptControls(r, n, entry.host!)
  },
})

registerComponent("fieldset", {
  build({ n, ctx, r }) {
    guardSubmits(r)
    const set = h("ui-field-set", `jot-fieldset-root ${partClass(n, "fieldset")}`)
    const fs = h("fieldset", "jot-fieldset")
    const legend = h("legend", `jot-legend ${partClass(n, "legend")}`)
    if (n.text) r.text(legend, { ...n, value: undefined }, ctx)
    else legend.className += " jot-sr"
    fs.append(legend)
    if (n.props.sub) {
      const d = h("ui-field-description", `jot-fdesc ${partClass(n, "description")}`)
      r.bindText(d, n.props.sub, ctx)
      fs.append(d)
    }
    const group = h("ui-field-group", "jot-field-group")
    fs.append(group)
    set.append(fs)
    if (flag(n, "disabled") || n.props.disabled !== undefined) r.watch(set, () => set.toggleAttribute("disabled", flag(n, "disabled") || !!evalValue(n.props.disabled, r.scope(ctx))))
    if (n.props.cols !== undefined || n.style.base.cols !== undefined) group.classList.add("jot-field-grid")
    return { el: set, host: group }
  },
})

registerComponent("label", {
  build({ n, ctx, r, cleanups }) {
    const el = h("ui-label", `jot-label ${partClass(n, "label")}`)
    r.text(el, n, ctx)
    const target = n.props.for
    const id = isExpr(target) && target.k === "state" ? target.id : typeof target === "string" ? target.replace(/^#/, "") : undefined
    if (!id) return { el }
    const want = `${r.scopeId}-c-${id}`
    el.setAttribute("for", want)
    // the prototype's controls carry no id: give the control bound to #id this one
    let tries = 0
    let raf = 0
    const find = () => {
      raf = 0
      if (document.getElementById(want)) return
      for (const ent of r.entries().values()) {
        if (ent.node.id !== id) continue
        const ctl = ent.el.matches("input, textarea, button, [role], ui-switch, ui-checkbox, ui-select, ui-slider") ? ent.el : ent.el.querySelector<HTMLElement>("input, textarea, ui-switch, ui-checkbox, ui-slider-thumb, ui-select-trigger button, button, [tabindex]")
        if (ctl) {
          ctl.id = want
          const own = ent.node.text !== undefined || ent.node.props.label !== undefined
          if (!own && ctl.getAttribute("aria-label") === r.ariaName(ent.node, { prefix: "" })) ctl.removeAttribute("aria-label")
          if (!own && ctl.getAttribute("aria-label") === null && !ctl.matches("input, textarea, select")) {
            if (!el.id) el.id = `${want}-label`
            ctl.setAttribute("aria-labelledby", el.id)
          }
          // re-point it now the target exists
          el.removeAttribute("for")
          el.setAttribute("for", want)
          return
        }
      }
      if (++tries < 30) raf = requestAnimationFrame(find)
    }
    raf = requestAnimationFrame(find)
    cleanups.push(() => raf && cancelAnimationFrame(raf))
    return { el }
  },
})

// ------------------------------------------------------------------ dates and times

/** Today's ISO date (local). */
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/** The calendar's parts, written out so they take the house look. */
function calendarParts(n: IRNode, months = 1) {
  const head = h("div", "jot-cal-head")
  const prev = h("ui-calendar-previous")
  const pb = h("button", "jot-ficon-btn jot-cal-nav")
  pb.type = "button"
  pb.setAttribute("aria-label", "Previous month")
  pb.append(ficon("chevron-left", 15))
  prev.append(pb)
  const next = h("ui-calendar-next")
  const nb = h("button", "jot-ficon-btn jot-cal-nav")
  nb.type = "button"
  nb.setAttribute("aria-label", "Next month")
  nb.append(icon("chevron-right", 15))
  next.append(nb)
  const heading = h("ui-calendar-heading", `jot-cal-heading ${partClass(n, "heading")}`)
  head.append(prev, heading, next)
  const grids = h("div", "jot-cal-grids")
  for (let i = 0; i < months; i++) {
    const grid = h("ui-calendar-grid", "jot-cal-grid")
    if (i) grid.setAttribute("offset", String(i))
    grid.innerHTML = `<ui-calendar-weekdays class="jot-cal-weekdays"><template><ui-calendar-weekday class="jot-cal-weekday"></ui-calendar-weekday></template></ui-calendar-weekdays><ui-calendar-weeks class="jot-cal-weeks"><template><ui-calendar-day class="jot-cal-day ${partClass(n, "day")}"></ui-calendar-day></template></ui-calendar-weeks>`
    grids.append(grid)
  }
  return [head, grids]
}

/** A date value in the store as the element wants it: "2026-10-16", "a,b", or null. */
function dateValue(v: unknown, mode: string): unknown {
  if (mode === "single") return typeof v === "string" && v ? v : null
  const list = toList(v)
  if (mode === "range") return list.length === 2 ? list : null
  return list
}

function setDateBounds(r: WebRenderer, n: IRNode, ctx: Ctx, el: HTMLElement) {
  for (const k of ["min", "max", "unavailable", "locale"]) {
    const v = str(r, n, ctx, k)
    if (v) el.setAttribute(k, v === "today" ? today() : v)
  }
  const ws = num(r, n, ctx, "week")
  if (ws !== undefined) el.setAttribute("week-starts-on", String(ws))
}

registerComponent("calendar", {
  build({ n, ctx, r }) {
    const el = h("ui-calendar", "jot-calendar")
    const mode = ["range", "multiple"].includes(String(n.props.mode)) ? String(n.props.mode) : flag(n, "range") ? "range" : flag(n, "multiple") ? "multiple" : "single"
    el.setAttribute("mode", mode)
    const months = Math.max(1, Math.min(3, num(r, n, ctx, "months") ?? 1))
    if (months > 1) {
      el.setAttribute("months", String(months))
      el.setAttribute("page-by", "page")
    }
    el.setAttribute("fixed-weeks", "")
    setDateBounds(r, n, ctx, el)
    wireStates(r, n, ctx, el, ["disabled", "readonly"])
    const cur = dateValue(r.valueOf(n, ctx), mode)
    if (cur) el.setAttribute("default-value", Array.isArray(cur) ? cur.join(",") : String(cur))
    if (mode !== "single") seedList(r, n, ctx, Array.isArray(cur) ? cur : [])
    const month = str(r, n, ctx, "month")
    if (month) el.setAttribute("default-month", month)
    el.append(...calendarParts(n, months))
    el.setAttribute("role", "group")
    bind(r, n, ctx, el, "valuechange", () => (el as any).value, (v) => ((el as any).value = v), (v) => (mode === "single" ? (v ?? "") : toList(v)))
    return { el: labelled(r, n, ctx, el) }
  },
})

registerComponent("date", {
  build({ n, ctx, r }) {
    const el = h("ui-date-picker", "jot-date")
    const range = flag(n, "range") || n.props.mode === "range"
    const mode = range ? "range" : "single"
    el.setAttribute("mode", mode)
    setDateBounds(r, n, ctx, el)
    wireStates(r, n, ctx, el, ["required", "disabled", "readonly"])
    dropFlagDefault(r, n, ctx, el)
    const cur = dateValue(r.valueOf(n, ctx), mode)
    if (cur) el.setAttribute("default-value", Array.isArray(cur) ? cur.join(",") : String(cur))
    if (range) seedList(r, n, ctx, Array.isArray(cur) ? cur : [])
    const box = h("div", `jot-date-box ${partClass(n, "input")}`)
    box.id = `${controlId(r, n, ctx)}-box`
    const mkInput = (end: boolean, ph: string) => {
      const part = h("ui-date-picker-input", "jot-date-input")
      if (end) part.setAttribute("end", "")
      const inp = h("input", "jot-date-native")
      inp.placeholder = ph
      if (!end) inp.id = controlId(r, n, ctx)
      part.append(inp)
      return { part, inp }
    }
    const a = mkInput(false, str(r, n, ctx, "placeholder") ?? (range ? "Start" : "mm/dd/yyyy"))
    box.append(a.part)
    if (range) {
      box.append(h("span", "jot-date-dash", "–"))
      const b = mkInput(true, "End")
      b.inp.setAttribute("aria-label", "End date")
      a.inp.setAttribute("aria-label", "Start date")
      box.append(b.part)
    }
    const trig = h("ui-date-picker-trigger", partClass(n, "trigger"))
    const tb = h("button", "jot-ficon-btn jot-date-trigger")
    tb.type = "button"
    tb.setAttribute("aria-label", "Choose date")
    tb.append(icon("calendar", 15))
    trig.append(tb)
    box.append(trig)
    const content = h("ui-date-picker-content", `jot-popup jot-date-popup ${partClass(n, "popup")}`)
    content.hidden = true
    content.setAttribute("anchor", `#${box.id}`)
    content.setAttribute("side", n.parts.popup?.placement ?? "bottom")
    content.setAttribute("align", "start")
    content.setAttribute("side-offset", "6")
    const months = range ? 2 : 1
    if (months > 1) {
      el.setAttribute("months", "2")
      el.setAttribute("page-by", "page")
    }
    el.setAttribute("fixed-weeks", "")
    content.append(...calendarParts(n, months))
    el.append(box, content)
    bind(r, n, ctx, el, "valuechange", () => (el as any).value, (v) => ((el as any).value = v), (v) => (range ? toList(v) : (v ?? "")))
    const named = a.inp
    if (!n.text && !range) {
      a.inp.setAttribute("aria-label", r.ariaName(n, ctx))
      a.inp.dataset.jotAutoname = ""
      return { el }
    }
    if (!n.text) {
      el.setAttribute("aria-label", r.ariaName(n, ctx))
      return { el }
    }
    return { el: labelled(r, n, ctx, el, named) }
  },
})

registerComponent(["dateinput", "time"], {
  build({ n, ctx, r }) {
    const isTime = n.type === "time"
    const el = h(isTime ? "ui-time-input" : "ui-date-input", `jot-segments ${partClass(n, "segment")}`)
    el.id = controlId(r, n, ctx)
    const gran = str(r, n, ctx, "granularity") ?? (isTime ? (flag(n, "seconds") ? "second" : undefined) : flag(n, "time") ? "minute" : undefined)
    if (gran) el.setAttribute("granularity", gran)
    const cycle = num(r, n, ctx, "cycle")
    if (cycle === 12 || cycle === 24) el.setAttribute("hour-cycle", String(cycle))
    setDateBounds(r, n, ctx, el)
    wireStates(r, n, ctx, el)
    dropFlagDefault(r, n, ctx, el)
    const cur = r.valueOf(n, ctx)
    if (typeof cur === "string" && cur) el.setAttribute("default-value", cur)
    bind(r, n, ctx, el, "valuechange", () => (el as any).value, (v) => ((el as any).value = v || null), (v) => (v === null || v === undefined ? "" : String(v)))
    return { el: labelled(r, n, ctx, el) }
  },
})
