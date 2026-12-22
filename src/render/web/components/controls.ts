// The prototype's controls, on @ui-sdk/web: button toggle switch checkbox slider segmented select tabs
// input rating meter progress. Other controls live in their family modules. A prop may be a value from data
// anywhere (`max:^total`, `min:@lo`, `unit:^unit`, `options:^choices`): each is evaluated, live.

import "@ui-sdk/web/switch"
import "@ui-sdk/web/checkbox"
import "@ui-sdk/web/slider"
import "@ui-sdk/web/segmented-control"
import "@ui-sdk/web/select"
import "@ui-sdk/web/meter"
import "@ui-sdk/web/progress"
import "@ui-sdk/web/tabs"
import "@ui-sdk/web/toggle"
import "@ui-sdk/web/tooltip"
import "@ui-sdk/web/rating"

import type { Expr, IRNode } from "../../../lang/ir"
import { evalExpr, evalValue, fmt, isExpr } from "../../../lang/eval"
import { formatsOf } from "../../../lang/format"
import { fillRefs, shown } from "./rich"
import { glyph, numOf, seenAt, ticker } from "../families/status"
import { announce } from "@ui-sdk/core"
import { TONES } from "../../../lang/vocab"
import { componentImpl, registerComponent, type Ctx } from "../core/registry"
import { truthy, type WebRenderer } from "../core/renderer"
import { firstRow, followRows, rowOptions, rowsKey, partsOf, onChoice, type Part } from "../core/row-options"
import { appendBody, reconcileBodies, btn, field, h, icon, isPlainEnter, openHref, partClass, wireStates, withTooltip } from "./dom"

/** A prop's value now: a literal, or what its `^field`, `@name` or `#id` holds. */
const pv = (r: WebRenderer, n: IRNode, ctx: Ctx, key: string) => evalValue(n.props[key], r.scope(ctx))
/** A prop as a number now (`max:100`, `max:^total`, `max:@cores`), or undefined. */
const pnum = (r: WebRenderer, n: IRNode, ctx: Ctx, key: string) => numOf(pv(r, n, ctx, key))
/** A prop as a string now, or undefined (absent, null). */
const pstr = (r: WebRenderer, n: IRNode, ctx: Ctx, key: string) => {
  const v = pv(r, n, ctx, key)
  return v === undefined || v === null ? undefined : typeof v === "string" ? v : fmt(v)
}

/**
 * `toggles:#id` flips a boolean; the button is remembered as that id's anchor (a panel places itself beside
 * it). It says what it opens (`aria-haspopup`) when the target is a popup (its component declares a dialog, a
 * menu, a listbox); a plain disclosure (a panel, a card) has none.
 */
export function wireToggles(r: WebRenderer, n: IRNode, b: HTMLElement) {
  const toggles = n.props.toggles ?? n.props.opens
  if (!(isExpr(toggles) && toggles.k === "state")) return
  b.dataset.toggles = toggles.id
  r.shared.set(`anchor:${toggles.id}`, b)
  // aria-controls names an element that's there: an overlay's content carries `<scope>-<id>` already, any other
  // target (a panel, a card) gets it on its element; with nothing drawn yet, the button names nothing
  const controls = () => {
    const want = `${r.scopeId}-${toggles.id}`
    let el: Element | null = document.getElementById(want)
    const node = el ? undefined : r.nodeById(toggles.id)
    if (!el && node) {
      el = r.el.querySelector(`[data-key="${CSS.escape(node.key)}"]`)
      if (el && !el.id) el.id = want
    }
    if (el?.id) {
      if (b.getAttribute("aria-controls") !== el.id) b.setAttribute("aria-controls", el.id)
    } else b.removeAttribute("aria-controls")
  }
  r.watch(b, () => {
    b.setAttribute("aria-expanded", String(!!r.store.get(toggles.id)))
    controls()
    queueMicrotask(controls)
    // the target may stream in after the button: this runs again on each render
    const target = r.nodeById(toggles.id)
    const popup = target ? componentImpl(target.type)?.popup : undefined
    if (popup) {
      if (b.getAttribute("aria-haspopup") !== popup) b.setAttribute("aria-haspopup", popup)
    } else b.removeAttribute("aria-haspopup")
  })
  b.addEventListener("click", () => r.setState(toggles.id, !r.store.get(toggles.id)))
}

/** `set:#id value:x` on a button writes a value; `inc:#id` / `dec:#id` step a number. */
function wireSetters(r: WebRenderer, n: IRNode, ctx: Ctx, b: HTMLElement) {
  const target = (k: string) => (isExpr(n.props[k]) && (n.props[k] as any).k === "state" ? (n.props[k] as any).id : undefined)
  const set = target("set")
  const inc = target("inc")
  const dec = target("dec")
  if (!set && !inc && !dec) return
  b.addEventListener("click", () => {
    if (set) r.setState(set, evalValue(n.props.to ?? n.props.value ?? true, r.scope(ctx)))
    const step = Number(evalValue(n.props.step, r.scope(ctx)) ?? 1) || 1
    if (inc) r.setState(inc, clampStep(r, n, ctx, Number(r.store.get(inc) ?? 0) + step))
    if (dec) r.setState(dec, clampStep(r, n, ctx, Number(r.store.get(dec) ?? 0) - step))
  })
  // a stepper at its bound says so (aria-disabled, so a keyboard user's focus stays on it), unless `disabled:` decides
  if ((inc || dec) && n.props.disabled === undefined && (n.props.min !== undefined || n.props.max !== undefined))
    r.watch(b, () => {
      const id = (inc ?? dec)!
      const v = Number(r.store.get(id) ?? 0)
      const { lo, hi } = bounds(r, n, ctx)
      const stuck = (inc && v >= hi) || (dec && v <= lo)
      if (stuck) b.setAttribute("aria-disabled", "true")
      else b.removeAttribute("aria-disabled")
    })
}

/** A button's `min:` / `max:` (either may be absent). */
function bounds(r: WebRenderer, n: IRNode, ctx: Ctx) {
  const num = (k: string) => {
    const v = n.props[k] === undefined ? undefined : Number(evalValue(n.props[k], r.scope(ctx)))
    return v === undefined || !Number.isFinite(v) ? undefined : v
  }
  return { lo: num("min") ?? -Infinity, hi: num("max") ?? Infinity }
}

/** `inc:` / `dec:` stay within the button's `min:` and `max:`. */
export function clampStep(r: WebRenderer, n: IRNode, ctx: Ctx, v: number) {
  const { lo, hi } = bounds(r, n, ctx)
  return Math.min(hi, Math.max(lo, v))
}

registerComponent("button", {
  build({ n, ctx, r }) {
    const iconName = n.props.icon !== undefined ? String(evalValue(n.props.icon, r.scope(ctx))) : undefined
    const b = btn(undefined, { icon: iconName, iconOnly: false })
    // with children, they are its face (a picture, a line or two): drawn inside it, its text names it
    const face = n.children.length > 0
    if (face) {
      b.classList.add("jot-btn-face")
      if (n.text) b.setAttribute("aria-label", r.label(n, ctx))
    } else if (n.text) {
      const s = h("span", "jot-btn-label")
      r.text(s, n, ctx)
      b.append(s)
      if (n.props.sub !== undefined) {
        const detail = h("small")
        r.bindSub(detail, n, ctx)
        b.append(detail)
      }
    }
    // `confirm:"Confirm"` asks for a second press: the first relabels it for 3 s
    const confirmText = n.props.confirm !== undefined ? pstr(r, n, ctx, "confirm") || "Confirm" : undefined
    let armed: ReturnType<typeof setTimeout> | undefined
    const disarm = () => {
      clearTimeout(armed)
      armed = undefined
      b.removeAttribute("data-confirming")
    }
    if (confirmText !== undefined) {
      b.append(h("span", "jot-btn-confirm", confirmText))
      b.addEventListener("blur", disarm)
      b.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && b.hasAttribute("data-confirming")) {
          e.stopPropagation()
          disarm()
        }
      })
    }
    const trailing = pstr(r, n, ctx, "trailing")
    if (trailing) b.append(icon(trailing, 14))
    const iconOnly = !!iconName && !n.text
    if (iconOnly) {
      b.classList.add("jot-btn-icon")
      b.setAttribute("aria-label", String(evalValue(n.props.label, r.scope(ctx)) ?? iconName))
    }
    if (r.hasBefore(n)) b.dataset.approval = ""
    if (n.props.disabled !== undefined) r.watch(b, () => (b.disabled = !!evalValue(n.props.disabled, r.scope(ctx))))
    wireToggles(r, n, b)
    wireSetters(r, n, ctx, b)
    let busy = false
    // `copy:"text"` (or `copy:#id`, or a string reading `{#id}`) puts that text on the clipboard on a press
    let copied: ReturnType<typeof setTimeout> | undefined
    const copy = () => {
      const raw = evalValue(n.props.copy, r.scope(ctx))
      const text = typeof raw === "string" ? fillRefs(raw, r.scope(ctx)) : Array.isArray(raw) ? raw.map((x) => (typeof x === "string" ? x : fmt(x))).join("\n") : fmt(raw)
      void navigator.clipboard
        ?.writeText(text)
        .then(() => {
          b.dataset.copied = ""
          announce("Copied")
          clearTimeout(copied)
          copied = setTimeout(() => b.removeAttribute("data-copied"), 1600)
        })
        .catch(() => b.setAttribute("data-copied", "failed"))
    }
    b.addEventListener("click", () => {
      if (busy || b.getAttribute("aria-disabled") === "true" || r.callState(n, ctx).pending) return
      if (confirmText !== undefined && !b.hasAttribute("data-confirming")) {
        b.setAttribute("data-confirming", "")
        announce(`${confirmText}? Press again`)
        armed = setTimeout(disarm, 3000)
        return
      }
      disarm()
      if (n.props.copy !== undefined) copy()
      openHref(r, n, ctx)
      busy = true
      // waiting for approval dims it here; a tool call in flight is marked by the core (data-pending) until it settles
      const approval = r.hasBefore(n)
      if (approval) b.setAttribute("data-pending", "")
      void r.call(n, ctx, { value: r.prop(n, ctx, "value") }).finally(() => {
        busy = false
        if (approval && !r.callState(n, ctx).pending) b.removeAttribute("data-pending")
      })
    })
    // a call that failed marks the <button> itself (an icon-only one sits in a tooltip wrapper, which is what the core
    // marks): a red ring, the host's words in its tooltip (or its title), said once to a screen reader
    const watchCall = (tipText: Element | null) => {
      const label = b.getAttribute("aria-label") ?? ""
      let said: string | undefined
      r.watch(b, () => {
        const error = r.callState(n, ctx).error
        b.toggleAttribute("data-failed", !!error)
        if (error) b.dataset.error = error
        else delete b.dataset.error
        if (tipText) tipText.textContent = error ? `${label}: ${error}` : label
        else if (error) b.title = error
        else b.removeAttribute("title")
        if (error && error !== said) announce(error)
        said = error
      })
    }
    if (face) {
      watchCall(null)
      return { el: b, host: b }
    }
    // icon-only buttons always get a tooltip
    if (!iconOnly) {
      watchCall(null)
      return { el: b }
    }
    const tip = withTooltip(b, b.getAttribute("aria-label") ?? "")
    watchCall(tip.querySelector("ui-tooltip-content"))
    return { el: tip, styleEl: b }
  },
})

registerComponent("toggle", {
  build({ n, ctx, r }) {
    const el = h("ui-toggle")
    const iconName = pstr(r, n, ctx, "icon") || undefined
    const b = btn(undefined, { icon: iconName, iconOnly: !n.text && !!iconName })
    if (n.text) {
      const s = h("span", "jot-btn-label")
      r.text(s, n, ctx)
      b.append(s)
    } else b.setAttribute("aria-label", r.ariaName(n, ctx))
    b.classList.add("jot-toggle")
    el.append(b)
    if (r.valueOf(n, ctx)) el.setAttribute("default-pressed", "")
    r.bindValue(n, ctx, el, "pressedchange", () => (el as any).pressed, (v) => ((el as any).pressed = !!v))
    return { el }
  },
})

registerComponent(["switch", "checkbox"], {
  build({ n, ctx, r }) {
    const wrap = h("label", `jot-field jot-${n.type}-field`)
    const ctl = h(n.type === "switch" ? "ui-switch" : "ui-checkbox", `jot-${n.type}`)
    if (n.type === "switch") ctl.append(h("ui-switch-thumb"))
    else {
      const ind = h("ui-checkbox-indicator")
      ind.setAttribute("aria-hidden", "true")
      ind.append(icon("check", 12))
      ctl.append(ind)
    }
    const field = n.value?.k === "field" ? n.value.name : undefined
    if (r.valueOf(n, ctx)) ctl.setAttribute("default-checked", "")
    const textBox = h("span", "jot-field-text")
    if (n.text) {
      const t = h("span", "jot-field-label")
      r.text(t, { ...n, value: undefined }, ctx)
      textBox.append(t)
      if (n.props.sub) {
        const s = h("span", "jot-field-sub")
        r.bindSub(s, n, ctx)
        textBox.append(s)
      }
    } else {
      const it = ctx.item?.()
      ctl.setAttribute("aria-label", field ? `${field}: ${fmt(it?.title ?? it?.name ?? it?.label ?? "")}` : r.ariaName(n, ctx))
    }
    if (n.type === "switch") wrap.append(textBox, ctl)
    else wrap.append(ctl, textBox)
    if (!n.text) textBox.remove()
    if (n.props.disabled !== undefined) r.watch(ctl, () => ctl.toggleAttribute("disabled", !!evalValue(n.props.disabled, r.scope(ctx))))
    if (callsTool(n)) authoritative(r, n, ctx, ctl, wrap)
    else r.bindValue(n, ctx, ctl, "checkedchange", () => (ctl as any).checked, (v) => ((ctl as any).checked = !!v))
    return { el: wrap }
  },
})

/** A control that calls a tool: it has a body (`args:`) and an action to send it to (`!name`, or `action:` from data). */
const callsTool = (n: IRNode) => n.props.args !== undefined && (n.events.some((e) => e.kind === "after") || n.props.action !== undefined)

/**
 * A checkbox or switch that calls a tool (`args:`) is the tool's: a press calls it with the value it asks for and
 * never flips on its own; it shows what the data says once the host answers. While the call runs it's dimmed
 * (the core marks it pending) and takes no second press; a failure shows its words under it and is announced.
 */
function authoritative(r: WebRenderer, n: IRNode, ctx: Ctx, ctl: HTMLElement, wrap: HTMLElement) {
  const err = h("span", "jot-field-error")
  err.setAttribute("aria-live", "polite")
  err.hidden = true
  wrap.append(err)
  ctl.addEventListener("checkedchange", (e) => {
    if (e.target !== ctl) return
    e.preventDefault()
    if (r.callState(n, ctx).pending) return
    const want = !!(e as CustomEvent).detail?.value
    void r.call(n, ctx, { value: want }).then((res) => {
      err.hidden = res.ok || !res.fired
      err.textContent = res.ok ? "" : res.error ?? "failed"
    })
  })
  r.watch(ctl, () => {
    const v = !!r.valueOf(n, ctx)
    if ((ctl as any).checked !== v) (ctl as any).checked = v
  })
}

/** Does a template read this control's own value (`"Nights: {#n}"`, `"{^value} mm"`)? Then it is the readout. */
function readsOwnValue(n: IRNode): boolean {
  const own = (e: Expr): boolean => {
    if (e.k === "state") return e.id === n.id || (n.value?.k === "state" && e.id === n.value.id)
    if (e.k === "field") return n.value?.k === "field" && e.name === n.value.name
    if (e.k === "bin") return own(e.a) || own(e.b)
    if (e.k === "tpl") return e.parts.some((p) => typeof p !== "string" && own(p))
    return false
  }
  return !!n.text && n.text.k === "tpl" && own(n.text)
}

/** A unit after a number: a word gets a space ("40 mm"), a sign doesn't ("40%", "20°C"). */
const spaced = (u: string) => (/^\p{L}/u.test(u) ? ` ${u}` : u)

registerComponent("slider", {
  build({ n, ctx, r }) {
    const el = h("div", "jot-slider-field")
    const head = h("div", "jot-slider-head")
    const lab = h("span", "jot-field-label")
    const val = h("span", "jot-slider-value")
    if (n.text) r.text(lab, { ...n, value: undefined }, ctx)
    // a label that shows the value itself ("Text size {#scale}%") is its readout; one that reads anything
    // else ("{^label}") keeps the value beside it
    head.append(lab)
    if (!readsOwnValue(n)) head.append(val)
    const s = h("ui-slider")
    // the range: `1..14`, or `min:` `max:` (numbers or values from data); `step:`, or `steps:` (a count)
    const limits = () => {
      const lo = n.range?.[0] ?? pnum(r, n, ctx, "min") ?? 0
      let hi = n.range?.[1] ?? pnum(r, n, ctx, "max") ?? 100
      if (!(hi > lo)) hi = lo + 1
      let step = pnum(r, n, ctx, "step")
      const steps = pnum(r, n, ctx, "steps")
      if ((step === undefined || step <= 0) && steps !== undefined && steps > 0) step = (hi - lo) / steps
      return { lo, hi, step: step !== undefined && step > 0 ? step : undefined }
    }
    const lim = limits()
    s.setAttribute("min", String(lim.lo))
    s.setAttribute("max", String(lim.hi))
    if (lim.step !== undefined) s.setAttribute("step", String(lim.step))
    let cur = r.valueOf(n, ctx)
    if (Array.isArray(cur)) cur = cur[0]
    if (cur !== undefined && cur !== null) s.setAttribute("default-value", String(cur))
    s.innerHTML = `<ui-slider-control><ui-slider-track><ui-slider-indicator></ui-slider-indicator><ui-slider-thumb></ui-slider-thumb></ui-slider-track></ui-slider-control>`
    const thumb = s.querySelector("ui-slider-thumb")!
    r.watch(thumb, () => thumb.setAttribute("aria-label", (pstr(r, n, ctx, "label") ?? r.label(n, ctx, n.id ?? "value")).replace(/\s*\{.*$/, "")))
    if (n.text || !n.style.base.w) el.append(head)
    el.append(s)
    r.bindValue(n, ctx, s, "valuechange", () => (s as any).value, (v) => ((s as any).value = Array.isArray(v) ? v[0] : v))
    // the value as shown: `prefix:` + the value in its `fmt:` + `suffix:` (or `unit:`)
    const formats = formatsOf(n.props.fmt)
    const affixes = () => {
      const suffix = pstr(r, n, ctx, "suffix")
      const unit = pstr(r, n, ctx, "unit")
      return { pre: pstr(r, n, ctx, "prefix") ?? "", post: suffix ?? (unit ? spaced(unit) : "") }
    }
    r.watch(val, () => {
      const { pre, post } = affixes()
      let v = r.valueOf(n, ctx)
      if (Array.isArray(v)) v = v[0]
      val.textContent = `${pre}${shown(v, formats, 0)}${post}`
      if (pre || post || formats.length) thumb.setAttribute("aria-valuetext", val.textContent)
    })
    // `ticks:1,30,60,100` labels those values under the track; `ticks:5` five, evenly from min to max
    const ticks = n.props.ticks !== undefined && n.props.ticks !== false ? h("div", "jot-slider-ticks") : undefined
    const drawTicks = (lo: number, hi: number) => {
      if (!ticks) return
      const raw = pv(r, n, ctx, "ticks")
      const list = typeof raw === "number" || /^\d+$/.test(String(raw)) ? undefined : String(raw).split(/[,|\s]+/).filter(Boolean).map(Number).filter(Number.isFinite)
      const count = list ? 0 : Math.max(2, Math.min(21, Number(raw) || 2))
      const at = list ?? Array.from({ length: count }, (_, i) => lo + ((hi - lo) * i) / (count - 1))
      // a unit glued to the number (`%`, `°`, `B`) labels the ticks too; a spaced word (` people`) only the value
      const { pre, post } = affixes()
      const tickUnit = /^\S/.test(post) ? post : ""
      const span = hi - lo || 1
      ticks.replaceChildren(
        ...at.map((t) => {
          const tick = h("span", "jot-slider-tick", `${pre}${shown(Math.round(t * 1000) / 1000, formats, 0)}${tickUnit}`)
          tick.style.setProperty("--at", String(Math.max(0, Math.min(1, (t - lo) / span))))
          return tick
        }),
      )
    }
    if (ticks) {
      ticks.setAttribute("aria-hidden", "true")
      drawTicks(lim.lo, lim.hi)
      el.append(ticks)
    }
    // limits that come from data follow it (a row's min and max change)
    let drawn = JSON.stringify(lim)
    r.watch(s, () => {
      const l = limits()
      const key = JSON.stringify(l)
      if (key === drawn) return
      drawn = key
      s.setAttribute("min", String(l.lo))
      s.setAttribute("max", String(l.hi))
      if (l.step !== undefined) s.setAttribute("step", String(l.step))
      else s.removeAttribute("step")
      drawTicks(l.lo, l.hi)
    })
    return { el }
  },
})

/** An option from data: a word or a number, or an object (`{ label, value }`, or its `name`, `title`, `id`). */
function optionFrom(x: unknown, i: number): Option | undefined {
  if (x === null || x === undefined || x === "") return undefined
  if (typeof x !== "object") return { value: String(x), label: typeof x === "string" ? x : fmt(x), raw: x }
  if (Array.isArray(x)) return undefined
  const o = x as Record<string, unknown>
  const raw = o.value ?? o.id ?? o.key ?? o.label ?? o.name ?? o.title ?? i
  const label = o.label ?? o.name ?? o.title ?? raw
  return { value: String(raw), label: typeof label === "string" ? label : fmt(label), raw, icon: typeof o.icon === "string" ? o.icon : undefined }
}

export interface Option {
  value: string
  label: string
  /** the value as data wrote it (a number stays a number when it's written back) */
  raw?: unknown
  sub?: string
  ctx?: Ctx
  disabled?: boolean
  icon?: string
  node?: IRNode
  tone?: string
}

/**
 * A list of options: `options:` (a list from data, `options:^choices` / `options:@sizes`, of words or
 * `{ label, value }`; or a literal "a,b"), `a | b | c`, children `item "Label" value:x`, or a bound
 * `@collection` (`^label`/`^name`).
 */
export function optionsOf(r: WebRenderer, n: IRNode, ctx: Ctx): Option[] {
  if (n.props.options !== undefined) {
    const v = pv(r, n, ctx, "options")
    const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(/\s*[,|]\s*/) : []
    return list.map(optionFrom).filter((o): o is Option => !!o)
  }
  if (n.options?.length) return n.options.map((o) => ({ value: o, label: o }))
  if (n.bind) return rowOptions(r, n, ctx, pstr(r, n, ctx, "labelField"))
  return n.children
    .filter((c) => c.type !== "divider")
    .map((c) => {
      const label = c.text ? String(evalExpr(c.text, r.scope(ctx))) : c.options?.[0] ?? c.type
      const v = evalValue(c.props.value, r.scope(ctx))
      const ic = evalValue(c.props.icon, r.scope(ctx))
      return { value: v !== undefined ? String(v) : c.id ?? label, label, icon: ic ? String(ic) : undefined, node: c, tone: c.style.base.tone as string | undefined }
    })
}

registerComponent("segmented", {
  ownsChildren: true,
  reconcile: reconcileBodies,
  sig: rowsKey,
  build({ n, ctx, r }) {
    const el = h("ui-segmented-control", "jot-segmented")
    followRows(r, n, el)
    onChoice(r, n, ctx, el)
    r.watch(el, () => el.setAttribute("aria-label", r.ariaName(n, ctx)))
    let opts = optionsOf(r, n, ctx)
    // the picked item's value as its option wrote it; a value bound to a list shows its first
    const typed = (s: unknown) => opts.find((o) => o.value === s)?.raw ?? s
    const first = (v: unknown) => (Array.isArray(v) ? v[0] : v)
    const cur = first(firstRow(r, n, ctx, opts)) ?? opts[0]?.value
    if (cur !== undefined && cur !== null) el.setAttribute("default-value", String(cur))
    el.append(h("ui-segmented-control-indicator"))
    const draw = () => {
      el.querySelectorAll(":scope > ui-segmented-control-item").forEach((x) => x.remove())
      for (const o of opts) {
        const it = h("ui-segmented-control-item", partClass(n, "item"))
        it.setAttribute("value", o.value)
        if (o.disabled) it.setAttribute("disabled", "")
        if (!o.ctx && TONES.includes(o.value)) {
          const sw = h("span", "jot-swatch")
          sw.style.setProperty("--swatch", `var(--c-${o.value})`)
          it.append(sw)
          it.setAttribute("aria-label", o.label)
        } else {
          if (o.icon) it.append(icon(o.icon, 14))
          it.append(h("span", undefined, o.label))
          if (o.sub) it.append(h("small", undefined, o.sub))
        }
        appendBody(r, it, o)
        el.append(it)
      }
    }
    draw()
    // options from data follow it; the value stays, shown again once it's an option
    if (n.props.options !== undefined) {
      const keyOf = (os: Option[]) => JSON.stringify(os.map((o) => [o.value, o.label, o.icon]))
      let key = keyOf(opts)
      r.watch(el, () => {
        const next = optionsOf(r, n, ctx)
        const k = keyOf(next)
        if (k === key) return
        key = k
        opts = next
        draw()
        const v = first(r.valueOf(n, ctx))
        if (v !== undefined && v !== null) (el as any).value = String(v)
      })
    }
    r.bindValue(
      n,
      ctx,
      el,
      "valuechange",
      () => typed((el as any).value),
      (v) => ((el as any).value = first(v) === undefined || first(v) === null ? null : String(first(v))),
      (e) => typed((e as CustomEvent).detail?.value),
    )
    return { el: n.text ? field(r, n, ctx, el) : el }
  },
})

registerComponent("select", {
  ownsChildren: true,
  reconcile: reconcileBodies,
  sig: rowsKey,
  build({ n, ctx, r }) {
    const el = h("ui-select", "jot-select")
    followRows(r, n, el)
    onChoice(r, n, ctx, el)
    const opts = optionsOf(r, n, ctx)
    const multiple = n.props.multiple === true || n.options?.includes("multiple")
    if (multiple) el.setAttribute("multiple", "")
    const cur = multiple ? r.valueOf(n, ctx) : (firstRow(r, n, ctx, opts) ?? opts[0]?.value)
    if (cur !== undefined) el.setAttribute("default-value", Array.isArray(cur) ? cur.join(",") : String(cur))
    const wrap = h("div", "jot-select-field")
    if (n.text) {
      const lab = h("ui-select-label", "jot-field-label")
      r.text(lab, { ...n, value: undefined }, ctx)
      el.append(lab)
    }
    // the trigger draws no box of its own: its part's styles go on the key you see
    const trig = h("ui-select-trigger")
    const b = btn(undefined, { cls: `jot-select-btn ${partClass(n, "trigger")}` })
    if (!n.text) b.setAttribute("aria-label", r.ariaName(n, ctx))
    // a select that grows or spans its line fills that space, key and all (otherwise it's as wide as its words)
    const sized = n.style.base
    if ((sized.grow !== undefined && sized.grow !== false) || sized.w === "full") wrap.classList.add("jot-select-fill")
    // `disabled:` locks it like any control: the key can't open while it holds
    if (n.props.disabled !== undefined)
      r.watch(b, () => {
        const off = !!evalValue(n.props.disabled, r.scope(ctx))
        b.disabled = off
        el.toggleAttribute("disabled", off)
      })
    const value = h("ui-select-value")
    const placeholder = pstr(r, n, ctx, "placeholder")
    if (placeholder) value.setAttribute("placeholder", placeholder)
    b.append(value, icon("chevron", 14))
    trig.append(b)
    const content = h("ui-select-content", `jot-popup ${partClass(n, "popup")}`)
    content.setAttribute("side", n.parts.popup?.placement ?? "bottom")
    content.setAttribute("align", "start")
    content.setAttribute("side-offset", "6")
    for (const o of opts) {
      const it = h("ui-select-item", `jot-select-item ${partClass(n, "item")}`)
      it.setAttribute("value", o.value)
      if (o.icon) it.append(icon(o.icon, 14))
      if (o.disabled) it.setAttribute("disabled", "")
      it.append(h("ui-select-item-text", undefined, o.label))
      if (o.sub) it.append(h("small", undefined, o.sub))
      appendBody(r, it, o)
      const ind = h("ui-select-item-indicator")
      ind.append(icon("check", 14))
      it.append(ind)
      content.append(it)
    }
    el.append(trig, content)
    // a pick writes its option's value as data wrote it (rows with numeric ids give a number back)
    const typed = (s: unknown): unknown => (Array.isArray(s) ? s.map(typed) : (opts.find((o) => o.value === s)?.raw ?? s))
    const shownAs = (v: unknown) => (Array.isArray(v) ? v.map(String) : v === undefined || v === null ? v : String(v))
    r.bindValue(
      n,
      ctx,
      el,
      "valuechange",
      () => typed((el as any).value),
      (v) => ((el as any).value = shownAs(v)),
      (e) => typed((e as CustomEvent).detail?.value),
    )
    wrap.append(el)
    return { el: wrap }
  },
})

registerComponent("tabs", {
  build({ n, ctx, r }) {
    const el = h("ui-tabs", "jot-tabs")
    const tabs = partsOf(r, n, ctx, n.children.filter((c) => c.type === "tab" || !!c.text))
    followRows(r, n, el)
    const valueOf = ({ node: c, ctx, key }: Part) => String(r.prop(c, ctx, "value") ?? c.id ?? evalValue(c.text ?? c.value, r.scope(ctx)) ?? key)
    // `tabs #view =telemetry` over `tab "Telemetry"`: a value matches its tab whatever the case
    const match = (v: unknown) => (v == null || v === "" ? undefined : tabs.map(valueOf).find((t) => t.toLowerCase() === String(v).toLowerCase()))
    const raw = r.valueOf(n, ctx)
    // no default (the compiler gives `tabs #view` an empty one) or none that matches: the first tab, and #view
    // says so, so a later state change (the logic starting) doesn't write the empty value back over it
    const cur = match(raw) ?? (tabs[0] ? valueOf(tabs[0]) : "")
    el.setAttribute("default-value", cur)
    if (cur && raw !== cur) r.seedDefault(n, ctx, cur)
    if (n.options?.includes("vertical")) el.setAttribute("orientation", "vertical")
    const list = h("ui-tabs-list", `jot-tabs-list ${partClass(n, "list")}`)
    list.setAttribute("aria-label", r.ariaName(n, ctx))
    list.append(h("ui-tabs-indicator"))
    el.append(list)
    for (const tab of tabs) {
      const { node: c, ctx } = tab
      const t = h("ui-tabs-tab")
      t.setAttribute("value", valueOf(tab))
      // the part class sits on the button, which carries aria-selected (`> tab :selected tone:accent`)
      const b = h("button", partClass(n, "tab"))
      b.type = "button"
      const tabIcon = pstr(r, c, ctx, "icon")
      if (tabIcon) b.append(icon(tabIcon, 14))
      b.append(h("span", undefined, String(evalValue(c.text ?? c.value, r.scope(ctx)) ?? c.type)))
      if (c.props.sub !== undefined) b.append(h("small", undefined, r.sub(c, ctx)))
      if (c.events.length) b.addEventListener("click", () => void r.fire(c, ctx, valueOf(tab)))
      const badge = pstr(r, c, ctx, "badge")
      if (badge !== undefined) b.append(h("span", "jot-badge jot-badge-sm", badge))
      t.append(b)
      list.append(t)
      const p = h("ui-tabs-panel", `jot-body ${partClass(n, "panel")}`)
      p.setAttribute("value", valueOf(tab))
      el.append(p)
    }
    r.bindValue(n, ctx, el, "valuechange", () => (el as any).value, (v) => {
      const t = match(v)
      if (t !== undefined && (el as any).value !== t) (el as any).value = t
    })
    return { el }
  },
  sig: (n, r) => [rowsKey(n, r), n.children.map((c) => [c.key, c.id, JSON.stringify(c.text), c.props, c.events])],
  reconcile({ entry, n, ctx, r }) {
    const panels = Array.from(entry.el.querySelectorAll(":scope > ui-tabs-panel")) as HTMLElement[]
    const tabs = partsOf(r, n, ctx, n.children.filter((c) => c.type === "tab" || !!c.text))
    tabs.forEach(({ node: c, ctx }, i) => panels[i] && r.reconcile(panels[i], c.children, ctx))
  },
})

registerComponent("tab", { build: () => { const el = h("div", "jot-col"); return { el, host: el } } })

registerComponent("input", {
  build({ n, ctx, r }) {
    const el = h("input", "jot-input")
    const kind = pstr(r, n, ctx, "kind") ?? pstr(r, n, ctx, "type") ?? "text"
    el.type = ["email", "url", "tel", "search", "text"].includes(kind) ? kind : "text"
    el.placeholder = String(evalValue(n.props.placeholder, r.scope(ctx)) ?? r.label(n, ctx, ""))
    el.setAttribute("aria-label", r.ariaName(n, ctx))
    if (kind === "email") el.autocomplete = "email"
    wireStates(r, n, ctx, el)
    el.addEventListener("input", () => r.putValue(n, ctx, el.value))
    // a tool's entry (`args:`): Enter calls it with the words as `field:` (`value`), waits, and clears on success;
    // a failure keeps the words and says why under it
    const submits = callsTool(n)
    const err = submits ? h("span", "jot-field-error") : undefined
    if (err) {
      err.setAttribute("aria-live", "polite")
      err.hidden = true
    }
    el.addEventListener("keydown", (e) => {
      // only a plain Enter is the input's own action: Cmd/Ctrl+Enter (and other chords) bubble on, to a
      // form or a page shortcut
      if (!isPlainEnter(e)) return
      e.preventDefault()
      if (!submits) return void r.fire(n, ctx, el.value)
      const words = el.value.trim()
      if (!words || r.callState(n, ctx).pending) return
      const key = pstr(r, n, ctx, "field") || "value"
      void r.call(n, ctx, { value: words, extra: { [key]: words } }).then((res) => {
        err!.hidden = res.ok || !res.fired
        err!.textContent = res.ok ? "" : res.error ?? "failed"
        if (res.ok && el.value.trim() === words) {
          el.value = ""
          r.putValue(n, ctx, "")
        }
      })
    })
    // bound (`#id`, `^field`, `@name`), it shows its value; unbound, its words are its own (a redraw keeps them)
    if (n.id || n.value)
      r.watch(el, () => {
        const v = String(r.valueOf(n, ctx) ?? "")
        if (el.value !== v) el.value = v
      })
    const inputIcon = pstr(r, n, ctx, "icon")
    let out: HTMLElement = el
    if (inputIcon) {
      out = h("div", "jot-input-wrap")
      out.append(icon(inputIcon, 16), el)
    }
    if (err) {
      const box = h("div", "jot-input-entry")
      box.append(out, err)
      return { el: box, styleEl: el }
    }
    return { el: out }
  },
})

registerComponent("rating", {
  build({ n, ctx, r }) {
    const el = h("ui-rating", "jot-rating")
    el.setAttribute("aria-label", r.ariaName(n, ctx))
    const max = Math.max(1, Math.round(pnum(r, n, ctx, "max") ?? n.range?.[1] ?? 5))
    el.setAttribute("max", String(max))
    const cur = r.valueOf(n, ctx)
    if (cur !== undefined) el.setAttribute("default-value", String(cur))
    if (n.props.readonly || (n.value && n.value.k !== "field" && !n.id)) el.setAttribute("read-only", "")
    const tpl = h("template")
    tpl.innerHTML = `<ui-rating-item>${icon("star", 18).outerHTML}</ui-rating-item>`
    el.append(tpl)
    r.bindValue(n, ctx, el, "valuechange", () => (el as any).value, (v) => ((el as any).value = v))
    return { el }
  },
})

/**
 * meter and progress. The fill is the value's place between `min:` and `max:` (a meter's range is 0..1 without
 * a `max:`; progress reads a value over 1 as a percentage). A meter's options are levels in order
 * (`normal | warn | critical`: the value's place among them), `segments:N` draws N cells (any value above
 * zero lights one), `alert:` turns the lit part red with a triangle by the label. The label and the figure
 * sit in a head row above the bar (Switch's vitals): the figure is `figure:` when it isn't the value, shown
 * when there's a `figure:`, `fmt:`, `prefix:` or `suffix:` (`unit:`), the suffix smaller and quieter.
 * Progress runs live with `at:` ms of `of:` ms from `asof:` while `running:` (Switch's Playing).
 */
registerComponent(["meter", "progress"], {
  build({ n, ctx, r, cleanups }) {
    const meter = n.type === "meter"
    const wrap = h("div", `jot-${n.type}-field`)
    const el = h(meter ? "ui-meter" : "ui-progress", `jot-${n.type}`) as HTMLElement & Record<string, any>
    r.watch(el, () => el.setAttribute("aria-label", r.ariaName(n, ctx)))
    const words = (n.options ?? []).filter((o) => o !== "value")
    const levels = meter && words.length >= 2 ? words : undefined
    const showPct = !!n.options?.includes("value") && n.props.show !== false
    const live = !meter && (n.props.at !== undefined || n.props.of !== undefined)
    const formats = formatsOf(n.props.fmt)
    const has = (k: string) => n.props[k] !== undefined
    const figured = has("figure") || showPct || (!levels && (has("fmt") || has("prefix") || has("suffix") || has("unit")))

    // the head: a triangle while alerting, the label, the figure (its unit smaller)
    let figure: HTMLElement | undefined
    let figureText = ""
    if (n.text || figured) {
      const head = h("div", "jot-meter-head")
      const warn = h("span", "jot-meter-warn")
      warn.append(glyph("warn", { label: "alert" }))
      const l = h("span", "jot-meter-label")
      if (n.text) r.text(l, { ...n, value: undefined }, ctx)
      head.append(warn, l)
      if (figured) {
        figure = h("span", "jot-meter-figure")
        head.append(figure)
      }
      wrap.append(head)
    }

    // the bar: a track and its indicator, or cells
    const cells = h("div", `jot-meter-cells ${partClass(n, "track")}`)
    let segs = -1
    const drawBar = (count: number) => {
      if (count === segs) return
      segs = count
      if (count > 0) {
        cells.style.setProperty("--segments", String(count))
        cells.replaceChildren(...Array.from({ length: count }, () => h("span", `jot-meter-cell ${partClass(n, "indicator")}`)))
        el.replaceChildren(cells)
      } else el.innerHTML = `<ui-${n.type}-track class="${partClass(n, "track")}"><ui-${n.type}-indicator class="${partClass(n, "indicator")}"></ui-${n.type}-indicator></ui-${n.type}-track>`
      wrap.toggleAttribute("data-segmented", count > 0)
    }
    const segments = () => (meter ? Math.max(0, Math.min(120, Math.round(pnum(r, n, ctx, "segments") ?? 0))) : 0)
    drawBar(segments())
    wrap.append(el)

    // what it reads now: the fill (0..1), the value as given, the level's name
    const seen = seenAt()
    const read = (now: number) => {
      if (live) {
        const at = pnum(r, n, ctx, "at") ?? 0
        const of = pnum(r, n, ctx, "of")
        const running = n.props.running !== undefined && truthy(pv(r, n, ctx, "running"))
        const asof = numOf(pv(r, n, ctx, "asof")) ?? seen(`${at}:${of}:${running}`)
        const ran = running ? Math.max(0, now - asof) : 0
        const fill = of !== undefined && of > 0 ? Math.max(0, Math.min(1, (at + ran) / of)) : 0
        return { fill, raw: fill * 100, lo: 0, hi: 100, v: fill * 100, running: running && fill < 1 }
      }
      const raw = n.id && !n.value ? r.store.get(n.id) : evalValue(n.value ?? n.props.value, r.scope(ctx))
      if (levels) {
        const i = levels.findIndex((x) => x.toLowerCase() === String(raw ?? "").trim().toLowerCase())
        return { fill: i < 0 ? 0 : (i + 1) / levels.length, raw, lo: 0, hi: levels.length, v: i + 1, level: i < 0 ? undefined : levels[i] }
      }
      const v = numOf(raw)
      const lo = n.range?.[0] ?? pnum(r, n, ctx, "min") ?? 0
      // no max: 0..1 for a meter; progress reads a value over 1 as a percentage
      const hi = n.range?.[1] ?? pnum(r, n, ctx, "max") ?? (has("max") ? NaN : !meter && v !== undefined && v > 1 ? 100 : 1)
      const fill = v === undefined || !(hi > lo) ? 0 : Math.max(0, Math.min(1, (v - lo) / (hi - lo)))
      return { fill, raw, lo, hi: hi > lo ? hi : lo + 1, v: v ?? lo }
    }

    // a screen reader hears the figure (or the level) when there's one, else the percentage
    el.getValueLabel = (_v: number | null, d: { formatted?: string }) => figureText || d?.formatted || ""
    const indeterminate = !meter && !live && !n.value && n.props.value === undefined && !n.id
    const draw = (now: number) => {
      drawBar(segments())
      const st = read(now)
      if (indeterminate) {
        el.removeAttribute("value")
        el.value = null
      } else {
        if (el.getAttribute("min") !== String(st.lo)) el.setAttribute("min", String(st.lo))
        if (el.getAttribute("max") !== String(st.hi)) el.setAttribute("max", String(st.hi))
        const v = Math.max(st.lo, Math.min(st.hi, st.v))
        el.value = v
        el.setAttribute("value", String(v))
      }
      wrap.style.setProperty("--fill", String(st.fill))
      // cells: any value above zero lights at least one
      if (segs > 0) {
        const lit = st.fill > 0 ? Math.max(1, Math.round(st.fill * segs)) : 0
        cells.querySelectorAll<HTMLElement>(":scope > .jot-meter-cell").forEach((c, i) => c.toggleAttribute("data-lit", i < lit))
        cells.dataset.lit = String(lit)
      }
      // the figure: `figure:`, else the value (a percentage of the fill with the `value` flag)
      figureText = "level" in st ? st.level ?? "" : ""
      if (figure) {
        const pre = pstr(r, n, ctx, "prefix") ?? ""
        const unit = showPct && !has("figure") ? "%" : (pstr(r, n, ctx, "suffix") ?? pstr(r, n, ctx, "unit") ?? "").trim()
        const fv = has("figure") ? pv(r, n, ctx, "figure") : showPct ? Math.round(st.fill * 100) : st.raw
        const num = `${pre}${shown(fv, formats, 0)}`
        figureText = `${num}${spaced(unit)}`
        const key = `${num}\u0000${unit}`
        if (figure.dataset.shown !== key) {
          figure.dataset.shown = key
          figure.replaceChildren(document.createTextNode(num), ...(unit ? [h("span", "jot-meter-unit", unit)] : []))
        }
      }
      return "running" in st && st.running ? 1000 : undefined
    }
    if (live) {
      // the fill runs on from `asof` while it plays, redrawn each second (eased between, linearly)
      wrap.dataset.live = ""
      const run = ticker(cleanups)
      let last = ""
      r.watch(el, () => {
        const key = JSON.stringify(["at", "of", "asof", "running"].map((k) => pv(r, n, ctx, k)))
        if (key === last) return
        last = key
        run(draw)
      })
    } else r.watch(el, () => void draw(Date.now()))
    return { el: wrap }
  },
})
