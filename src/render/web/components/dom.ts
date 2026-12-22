// Small DOM helpers shared by component modules.
import type { IRNode } from "../../../lang/ir"
import { evalValue } from "../../../lang/eval"
import { cssKey } from "../core/style"
import type { Ctx, WebComponent } from "../core/registry"
import { truthy, type WebRenderer } from "../core/renderer"
import { icon } from "../icons"

/** `href:` on a press (a button, a dialog's trigger): opens that address the way a link does, an http(s) one in a new
 *  tab, as the press happens; never a javascript: one. The address may come from data (`href:^url`). */
export function openHref(r: WebRenderer, n: IRNode, ctx: Ctx) {
  if (n.props.href === undefined) return
  const href = String(evalValue(n.props.href, r.scope(ctx)) ?? "").trim()
  if (!href || /^javascript:/i.test(href)) return
  const a = document.createElement("a")
  a.href = href
  if (/^https?:/i.test(href)) {
    a.target = "_blank"
    a.rel = "noopener noreferrer"
  }
  r.hooks.openUrl ? r.hooks.openUrl(a.href) : a.click()
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K]
export function h(tag: string, cls?: string, text?: string): HTMLElement
export function h(tag: string, cls?: string, text?: string): HTMLElement {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  if (text !== undefined) el.textContent = text
  return el
}

/** The class a part of a node gets, so `> popup :above tone:accent` styles it. */
export const partClass = (n: IRNode, part: string) => `k-${cssKey(n.key)}-${part}`

/** A native button with the house look. */
/** A button. It's icon-only (square, `jot-btn-icon`) only when it has an icon and will get no label:
 *  callers that append their label after pass `iconOnly: false`. */
export function btn(label?: string, opts: { icon?: string; cls?: string; aria?: string; iconOnly?: boolean } = {}) {
  const b = h("button", `jot-btn${opts.cls ? ` ${opts.cls}` : ""}`)
  b.type = "button"
  if (opts.icon) b.append(icon(opts.icon, 16))
  if (label) b.append(h("span", "jot-btn-label", label))
  if (!label && opts.aria) b.setAttribute("aria-label", opts.aria)
  if (opts.iconOnly ?? (!label && !!opts.icon)) b.classList.add("jot-btn-icon")
  return b
}

/** A label + control field (label above, optional description under). */
export function field(r: WebRenderer, n: IRNode, ctx: Ctx, control: HTMLElement, opts: { inline?: boolean } = {}) {
  const wrap = h("div", `jot-labelled${opts.inline ? " jot-labelled-inline" : ""}`)
  if (n.text) {
    const l = h("span", "jot-field-label")
    r.text(l, { ...n, value: undefined }, ctx)
    wrap.append(l)
  }
  wrap.append(control)
  if (n.props.sub) {
    const s = h("span", "jot-field-sub")
    r.bindSub(s, n, ctx)
    wrap.append(s)
  }
  return wrap
}

/** Wrap an element in a UI SDK tooltip (icon-only buttons always get one). */
export function withTooltip(target: HTMLElement, text: string) {
  const tip = h("ui-tooltip", "jot-tooltip-root")
  const trig = h("ui-tooltip-trigger")
  trig.append(target)
  const content = h("ui-tooltip-content", "jot-tooltip", text)
  content.setAttribute("side-offset", "6")
  tip.append(trig, content)
  return tip
}

/** Enter with no modifier and no IME composition in progress (Cmd/Ctrl+Enter is someone else's). */
export const isPlainEnter = (e: KeyboardEvent) => e.key === "Enter" && !e.isComposing && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey

/** A prop as a string now (or a fallback). */
export function propStr(r: WebRenderer, n: IRNode, ctx: Ctx, key: string, fallback = ""): string {
  const v = evalValue(n.props[key], r.scope(ctx))
  return v === undefined || v === null ? fallback : String(v)
}

/** A prop as a number now (or a fallback). */
export function propNum(r: WebRenderer, n: IRNode, ctx: Ctx, key: string, fallback: number): number {
  const v = Number(evalValue(n.props[key], r.scope(ctx)))
  return Number.isFinite(v) ? v : fallback
}

/** The placement a node's popup asked for (`> popup :above`), as a UI SDK side. */
export const sideOf = (n: IRNode, fallback = "bottom") => n.parts.popup?.placement ?? n.parts.content?.placement ?? fallback

/** `required` / `disabled` / `readonly` as flags or live expressions, mirrored onto an element. */
export function wireStates(r: WebRenderer, n: IRNode, ctx: Ctx, el: HTMLElement, names = ["required", "disabled", "readonly"]) {
  for (const name of names) {
    const attr = name === "readonly" && el.localName.startsWith("ui-") ? "read-only" : name
    if (n.options?.includes(name)) el.setAttribute(attr, "")
    else if (n.props[name] !== undefined) r.watch(el, () => el.toggleAttribute(attr, truthy(r.prop(n, ctx, name))))
  }
}

export { icon }

// When the control itself survives a render, its nested controls must still be reconciled.
const bodies = new WeakMap<Element, () => void>()
export const reconcileBodies: WebComponent["reconcile"] = ({ entry, n }) => {
  if (n.bind && n.children.some((c) => c.children.length)) {
    for (const body of entry.el.querySelectorAll(".jot-option-body")) bodies.get(body)?.()
  }
}

/** A choice can carry a body in addition to its label. Keep it in the item's scope. */
export function appendBody(r: WebRenderer, into: HTMLElement, { node, ctx }: { node?: IRNode; ctx?: Ctx }) {
  if (!ctx || !node?.children.length) return
  const body = h("span", "jot-col jot-option-body")
  const draw = () => r.reconcile(body, node.children, ctx)
  bodies.set(body, draw)
  draw()
  into.append(body)
}

/** A press on an item, but not on a control inside it. */
export function wireItem(r: WebRenderer, el: HTMLElement, n: IRNode, ctx: Ctx, label: HTMLElement) {
  if (!n.events.length) return
  el.setAttribute("role", "button")
  el.tabIndex = 0
  el.addEventListener("click", (e) => {
    if (!(e.target as Element).closest("button, a, input, textarea, select")) void r.fire(n, ctx, r.prop(n, ctx, "value") ?? label.textContent)
  })
  el.addEventListener("keydown", (e) => {
    if (e.target === el && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault()
      el.click()
    }
  })
}
