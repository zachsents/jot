// The prototype's controls, on @ui-sdk/web: button toggle switch checkbox slider segmented select tabs
// input rating meter progress. Other controls live in their family modules.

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

import type { IRNode } from "../../../lang/ir"
import { evalExpr, evalValue, fmt, isExpr } from "../../../lang/eval"
import { formatsOf } from "../../../lang/format"
import { fillRefs, shown } from "./rich"
import { announce } from "@ui-sdk/core"
import { TONES } from "../../../lang/vocab"
import { componentImpl, registerComponent, type Ctx } from "../core/registry"
import type { WebRenderer } from "../core/renderer"
import { btn, field, h, icon, isPlainEnter, partClass, withTooltip } from "./dom"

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
    if (n.text) {
      const s = h("span", "jot-btn-label")
      r.text(s, n, ctx)
      b.append(s)
    }
    if (n.props.trailing) b.append(icon(String(n.props.trailing), 14))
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
      if (busy || b.getAttribute("aria-disabled") === "true") return
      if (n.props.copy !== undefined) copy()
      busy = true
      b.toggleAttribute("data-pending", r.hasBefore(n))
      void r.fire(n, ctx).finally(() => {
        busy = false
        b.removeAttribute("data-pending")
      })
    })
    // icon-only buttons always get a tooltip
    if (!iconOnly) return { el: b }
    return { el: withTooltip(b, b.getAttribute("aria-label") ?? ""), styleEl: b }
  },
})

registerComponent("toggle", {
  build({ n, ctx, r }) {
    const el = h("ui-toggle")
    const b = btn(undefined, { icon: n.props.icon ? String(n.props.icon) : undefined, iconOnly: !n.text && !!n.props.icon })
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
        r.bindText(s, n.props.sub, ctx)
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
    r.bindValue(n, ctx, ctl, "checkedchange", () => (ctl as any).checked, (v) => ((ctl as any).checked = !!v))
    return { el: wrap }
  },
})

registerComponent("slider", {
  build({ n, ctx, r }) {
    const el = h("div", "jot-slider-field")
    const head = h("div", "jot-slider-head")
    const lab = h("span", "jot-field-label")
    const val = h("span", "jot-slider-value")
    if (n.text) r.text(lab, { ...n, value: undefined }, ctx)
    const textHasValue = n.text?.k === "tpl" && n.text.parts.some((p) => typeof p !== "string")
    head.append(lab)
    if (!textHasValue) head.append(val)
    const s = h("ui-slider")
    const [min, max] = n.range ?? [Number(n.props.min ?? 0), Number(n.props.max ?? 100)]
    s.setAttribute("min", String(min))
    s.setAttribute("max", String(max))
    if (n.props.step !== undefined) s.setAttribute("step", String(n.props.step))
    const cur = r.valueOf(n, ctx)
    if (cur !== undefined) s.setAttribute("default-value", String(cur))
    s.innerHTML = `<ui-slider-control><ui-slider-track><ui-slider-indicator></ui-slider-indicator><ui-slider-thumb></ui-slider-thumb></ui-slider-track></ui-slider-control>`
    s.querySelector("ui-slider-thumb")!.setAttribute("aria-label", (n.props.label ? String(n.props.label) : r.label(n, ctx, n.id ?? "value")).replace(/\s*\{.*$/, ""))
    if (n.text || !n.style.base.w) el.append(head)
    el.append(s)
    r.bindValue(n, ctx, s, "valuechange", () => (s as any).value, (v) => ((s as any).value = v))
    // the value as shown: `prefix:` + the value in its `fmt:` + `suffix:` (or `unit:`)
    const formats = formatsOf(n.props.fmt)
    const pre = n.props.prefix !== undefined ? String(n.props.prefix) : ""
    const post = n.props.suffix ?? n.props.unit
    const unit = post !== undefined ? String(post) : ""
    const thumb = s.querySelector("ui-slider-thumb")!
    r.watch(val, () => {
      const v = r.valueOf(n, ctx)
      val.textContent = `${pre}${shown(v, formats, 0)}${unit}`
      if (pre || formats.length) thumb.setAttribute("aria-valuetext", val.textContent)
    })
    // `ticks:1,30,60,100` labels those values under the track; `ticks:5` five, evenly from min to max
    if (n.props.ticks !== undefined && n.props.ticks !== false) {
      const raw = n.props.ticks
      const list = typeof raw === "number" || /^\d+$/.test(String(raw)) ? undefined : String(raw).split(/[,|\s]+/).filter(Boolean).map(Number).filter(Number.isFinite)
      const count = list ? 0 : Math.max(2, Math.min(21, Number(raw) || 2))
      const at = list ?? Array.from({ length: count }, (_, i) => min + ((max - min) * i) / (count - 1))
      // a unit glued to the number (`%`, `°`, `B`) labels the ticks too; a spaced word (` people`) only the value
      const tickUnit = /^\S/.test(unit) ? unit : ""
      const row = h("div", "jot-slider-ticks")
      row.setAttribute("aria-hidden", "true")
      const span = max - min || 1
      for (const t of at) {
        const tick = h("span", "jot-slider-tick", `${pre}${shown(Math.round(t * 1000) / 1000, formats, 0)}${tickUnit}`)
        const p = Math.max(0, Math.min(1, (t - min) / span))
        tick.style.setProperty("--at", String(p))
        row.append(tick)
      }
      el.append(row)
    }
    return { el }
  },
})

/** A list of options: `a | b | c`, or children `item "Label" value:x`, or a bound `@collection` (`^label`/`^name`). */
export function optionsOf(r: WebRenderer, n: IRNode, ctx: Ctx): { value: string; label: string; icon?: string; node?: IRNode; tone?: string }[] {
  if (n.options?.length) return n.options.map((o) => ({ value: o, label: o }))
  if (n.bind) {
    const rows = r.rows(n)
    const lf = String(n.props.labelField ?? "")
    return rows.map((row: any, i) => {
      const value = String(row?.value ?? row?.id ?? i)
      const label = String(lf ? row?.[lf] : row?.label ?? row?.name ?? row?.title ?? value)
      return { value, label, icon: row?.icon }
    })
  }
  return n.children
    .filter((c) => c.type !== "divider")
    .map((c) => {
      const label = c.text ? String(evalExpr(c.text, r.scope(ctx))) : c.options?.[0] ?? c.type
      const v = evalValue(c.props.value, r.scope(ctx))
      return { value: v !== undefined ? String(v) : c.id ?? label, label, icon: c.props.icon ? String(c.props.icon) : undefined, node: c, tone: c.style.base.tone as string | undefined }
    })
}

registerComponent("segmented", {
  ownsChildren: true,
  build({ n, ctx, r }) {
    const el = h("ui-segmented-control", "jot-segmented")
    el.setAttribute("aria-label", r.ariaName(n, ctx))
    const opts = optionsOf(r, n, ctx)
    const cur = r.valueOf(n, ctx) ?? opts[0]?.value
    if (cur !== undefined) el.setAttribute("default-value", String(cur))
    el.append(h("ui-segmented-control-indicator"))
    for (const o of opts) {
      const it = h("ui-segmented-control-item", partClass(n, "item"))
      it.setAttribute("value", o.value)
      if (TONES.includes(o.value)) {
        const sw = h("span", "jot-swatch")
        sw.style.setProperty("--swatch", `var(--c-${o.value})`)
        it.append(sw)
        it.setAttribute("aria-label", o.label)
      } else {
        if (o.icon) it.append(icon(o.icon, 14))
        it.append(h("span", undefined, o.label))
      }
      el.append(it)
    }
    r.bindValue(n, ctx, el, "valuechange", () => (el as any).value, (v) => ((el as any).value = v))
    return { el: n.text ? field(r, n, ctx, el) : el }
  },
})

registerComponent("select", {
  ownsChildren: true,
  build({ n, ctx, r }) {
    const el = h("ui-select", "jot-select")
    const opts = optionsOf(r, n, ctx)
    const multiple = n.props.multiple === true || n.options?.includes("multiple")
    if (multiple) el.setAttribute("multiple", "")
    const cur = r.valueOf(n, ctx) ?? (multiple ? undefined : opts[0]?.value)
    if (cur !== undefined) el.setAttribute("default-value", Array.isArray(cur) ? cur.join(",") : String(cur))
    const wrap = h("div", "jot-select-field")
    if (n.text) {
      const lab = h("ui-select-label", "jot-field-label")
      r.text(lab, { ...n, value: undefined }, ctx)
      el.append(lab)
    }
    const trig = h("ui-select-trigger", partClass(n, "trigger"))
    const b = btn(undefined, { cls: "jot-select-btn" })
    if (!n.text) b.setAttribute("aria-label", r.ariaName(n, ctx))
    const value = h("ui-select-value")
    if (n.props.placeholder) value.setAttribute("placeholder", String(n.props.placeholder))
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
      it.append(h("ui-select-item-text", undefined, o.label))
      const ind = h("ui-select-item-indicator")
      ind.append(icon("check", 14))
      it.append(ind)
      content.append(it)
    }
    el.append(trig, content)
    r.bindValue(n, ctx, el, "valuechange", () => (el as any).value, (v) => ((el as any).value = v))
    wrap.append(el)
    return { el: wrap }
  },
})

registerComponent("tabs", {
  build({ n, ctx, r }) {
    const el = h("ui-tabs", "jot-tabs")
    const tabs = n.children.filter((c) => c.type === "tab" || !!c.text)
    const valueOf = (c: IRNode) => (c.id ?? (c.text ? String(evalExpr(c.text, r.scope(ctx))) : c.key))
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
    for (const c of tabs) {
      const t = h("ui-tabs-tab")
      t.setAttribute("value", valueOf(c))
      // the part class sits on the button, which carries aria-selected (`> tab :selected tone:accent`)
      const b = h("button", partClass(n, "tab"))
      b.type = "button"
      if (c.props.icon) b.append(icon(String(c.props.icon), 14))
      b.append(h("span", undefined, c.text ? String(evalExpr(c.text, r.scope(ctx))) : c.type))
      if (c.props.badge !== undefined) b.append(h("span", "jot-badge jot-badge-sm", String(c.props.badge)))
      t.append(b)
      list.append(t)
      const p = h("ui-tabs-panel", `jot-body ${partClass(n, "panel")}`)
      p.setAttribute("value", valueOf(c))
      el.append(p)
    }
    r.bindValue(n, ctx, el, "valuechange", () => (el as any).value, (v) => {
      const t = match(v)
      if (t !== undefined && (el as any).value !== t) (el as any).value = t
    })
    return { el }
  },
  sig: (n) => n.children.map((c) => [c.key, c.id, JSON.stringify(c.text), c.props.icon, c.props.badge]),
  reconcile({ entry, n, ctx, r }) {
    const panels = Array.from(entry.el.querySelectorAll(":scope > ui-tabs-panel")) as HTMLElement[]
    const tabs = n.children.filter((c) => c.type === "tab" || !!c.text)
    tabs.forEach((c, i) => panels[i] && r.reconcile(panels[i], c.children, ctx))
  },
})

registerComponent("tab", { build: () => { const el = h("div", "jot-col"); return { el, host: el } } })

registerComponent("input", {
  build({ n, ctx, r }) {
    const el = h("input", "jot-input")
    const kind = String(n.props.kind ?? n.props.type ?? "text")
    el.type = ["email", "url", "tel", "search", "text"].includes(kind) ? kind : "text"
    el.placeholder = String(evalValue(n.props.placeholder, r.scope(ctx)) ?? r.label(n, ctx, ""))
    el.setAttribute("aria-label", r.ariaName(n, ctx))
    if (kind === "email") el.autocomplete = "email"
    if (n.props.required) el.required = true
    el.addEventListener("input", () => r.putValue(n, ctx, el.value))
    el.addEventListener("keydown", (e) => {
      // only a plain Enter is the input's own action: Cmd/Ctrl+Enter (and other chords) bubble on, to a
      // form or a page shortcut
      if (isPlainEnter(e)) {
        e.preventDefault()
        void r.fire(n, ctx, el.value)
      }
    })
    r.watch(el, () => {
      const v = String(r.valueOf(n, ctx) ?? "")
      if (el.value !== v) el.value = v
    })
    if (n.props.icon) {
      const wrap = h("div", "jot-input-wrap")
      wrap.append(icon(String(n.props.icon), 16), el)
      return { el: wrap }
    }
    return { el }
  },
})

registerComponent("rating", {
  build({ n, ctx, r }) {
    const el = h("ui-rating", "jot-rating")
    el.setAttribute("aria-label", r.ariaName(n, ctx))
    const max = Number(n.props.max ?? n.range?.[1] ?? 5)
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

registerComponent(["meter", "progress"], {
  build({ n, ctx, r }) {
    const wrap = h("div", `jot-${n.type}-field`)
    const el = h(n.type === "meter" ? "ui-meter" : "ui-progress", `jot-${n.type}`)
    const max = Number(n.props.max ?? 1)
    el.setAttribute("min", "0")
    el.setAttribute("max", String(max))
    el.innerHTML = `<ui-${n.type}-track><ui-${n.type}-indicator class="${partClass(n, "indicator")}"></ui-${n.type}-indicator></ui-${n.type}-track>`
    el.setAttribute("aria-label", r.ariaName(n, ctx))
    if (n.text) {
      const head = h("div", "jot-slider-head")
      const l = h("span", "jot-field-label")
      r.text(l, { ...n, value: undefined }, ctx)
      head.append(l)
      if (n.props.show !== false && n.options?.includes("value")) {
        const v = h("span", "jot-slider-value")
        r.watch(v, () => (v.textContent = `${Math.round((Number(evalValue(n.value ?? n.props.value, r.scope(ctx))) / max) * 100)}%`))
        head.append(v)
      }
      wrap.append(head)
    }
    wrap.append(el)
    const indeterminate = n.type === "progress" && !n.value && n.props.value === undefined && !n.id
    if (indeterminate) el.removeAttribute("value")
    else
      r.watch(el, () => {
        const v = Number(n.id && !n.value ? r.store.get(n.id) : evalValue(n.value ?? n.props.value, r.scope(ctx)))
        // no max: 0..1, unless the value is clearly a percentage
        const m = n.props.max === undefined && v > 1 ? 100 : max
        if (el.getAttribute("max") !== String(m)) el.setAttribute("max", String(m))
        const clamped = Number.isFinite(v) ? Math.max(0, Math.min(m, v)) : 0
        ;(el as any).value = clamped
        el.setAttribute("value", String(clamped))
      })
    return { el: wrap }
  },
})
