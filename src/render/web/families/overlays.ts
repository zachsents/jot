// The overlays family on @ui-sdk/web: dialog alert drawer tooltip hovercard toast accordion collapsible
// carousel nav menubar toolbar scroll split (+ pane). Every one is a UI SDK element; Jot only maps the IR
// onto its composition, binds its state to the store and sends its events to the agent.

import "@ui-sdk/web/dialog"
import "@ui-sdk/web/alert-dialog"
import "@ui-sdk/web/drawer"
import "@ui-sdk/web/tooltip"
import "@ui-sdk/web/hover-card"
import "@ui-sdk/web/accordion"
import "@ui-sdk/web/collapsible"
import "@ui-sdk/web/carousel"
import "@ui-sdk/web/navigation-menu"
import "@ui-sdk/web/menu"
import "@ui-sdk/web/menubar"
import "@ui-sdk/web/toolbar"
import "@ui-sdk/web/scroll-area"
import "@ui-sdk/web/resizable"
import { createToaster } from "@ui-sdk/web/toast"
import "./overlays.css"

import type { IRNode } from "../../../lang/ir"
import { evalExpr, evalValue, isExpr } from "../../../lang/eval"
import { registerComponent, registerPropWrapper, type Ctx } from "../core/registry"
import type { WebRenderer } from "../core/renderer"
import { appendBody, reconcileBodies, btn, h, icon, partClass, sideOf, withTooltip } from "../components/dom"
import { partsOf, followRows, rowsKey, visible, type Part } from "../core/row-options"
import { triggerButton } from "../components/overlays-base"

type AnyEl = HTMLElement & Record<string, any>

// ------------------------------------------------------------------ helpers

const str = (r: WebRenderer, v: unknown, ctx: Ctx, fallback = "") => {
  const x = evalValue(v as any, r.scope(ctx))
  return x === undefined || x === null ? fallback : String(x)
}
const has = (n: IRNode, flag: string) => !!n.options?.includes(flag) || n.props[flag] === true
const kids = (n: IRNode) => n.children.filter((c) => c.type !== "data" && c.type !== "def")
const textOf = (r: WebRenderer, n: IRNode, ctx: Ctx, fallback = "") => (n.text ? String(evalExpr(n.text, r.scope(ctx)) ?? "") : fallback)

/** A node in this subtree by its key (the `data-key` every built element carries). */
function findNode(n: IRNode, key: string | undefined): IRNode | undefined {
  if (!key) return undefined
  if (n.key === key) return n
  for (const c of n.children) {
    const f = findNode(c, key)
    if (f) return f
  }
  return undefined
}

/** A plain house button (not a node), e.g. a dialog's own Close. */
function iconButton(name: string, label: string, cls = "") {
  const b = btn(undefined, { icon: name, aria: label, cls: `jot-btn-icon ${cls}`.trim() })
  b.dataset.variant = "ghost"
  return b
}

/**
 * Title, description and a Close button for a dialog-like popup (`owner` is the element prefix:
 * ui-dialog, ui-drawer, ui-alert-dialog). Without a title the content gets an aria-label instead.
 */
function popupHead(r: WebRenderer, n: IRNode, ctx: Ctx, owner: string, content: HTMLElement, close?: () => void) {
  const head = h("div", "jot-dlg-head")
  const titles = h("div", "jot-dlg-titles")
  if (n.text) {
    const t = h(`${owner}-title`, `jot-dlg-title ${partClass(n, "title")}`)
    r.text(t, { ...n, value: undefined }, ctx)
    titles.append(t)
  } else content.setAttribute("aria-label", r.ariaName(n, ctx))
  if (n.props.sub !== undefined) {
    const d = h(`${owner}-description`, "jot-dlg-desc")
    r.bindSub(d, n, ctx)
    titles.append(d)
  }
  head.append(titles)
  if (!close) return [head]
  // the Close button comes last in focus order (focus starts on the body's first control), drawn top-right
  const x = iconButton("x", "Close", "jot-dlg-x")
  x.addEventListener("click", close)
  const xw = withTooltip(x, "Close")
  xw.classList.add("jot-dlg-xwrap")
  return [head, xw]
}

/**
 * Buttons inside a dialog-like popup close it: a `close` flag or an `!action` closes it at once (the button
 * fires its own events); a `?action` waits for the agent's approval first and closes only when approved.
 */
function wireCloses(r: WebRenderer, n: IRNode, ctx: Ctx, content: HTMLElement, close: () => void) {
  const ownerSel = "ui-dialog-content, ui-drawer-content, ui-alert-dialog-content"
  const pressed = (e: Event) => {
    const t = e.target as Element | null
    const b = t?.closest?.('[data-type="button"]') as HTMLElement | null
    if (!b || b.closest(ownerSel) !== content) return null
    const c = findNode(n, b.dataset.key)
    return c && c.type === "button" ? { b, c } : null
  }
  // ?approval buttons: take the press over so the popup can wait for the answer
  content.addEventListener(
    "click",
    (e) => {
      const p = pressed(e)
      if (!p || !p.c.events.some((x) => x.kind === "before")) return
      e.stopPropagation()
      e.preventDefault()
      const real = (p.b.matches("button") ? p.b : p.b.querySelector("button")) as HTMLButtonElement | null
      if (real?.hasAttribute("data-pending")) return
      real?.setAttribute("data-pending", "")
      real?.setAttribute("aria-busy", "true")
      void r.fire(p.c, ctx).then((ok) => {
        real?.removeAttribute("data-pending")
        real?.removeAttribute("aria-busy")
        if (ok) close()
      })
    },
    true,
  )
  content.addEventListener("click", (e) => {
    const p = pressed(e)
    if (!p || p.c.events.some((x) => x.kind === "before")) return
    if (has(p.c, "close") || p.c.events.length) close()
  })
}

/**
 * `#id` ↔ the popup's `open`, with ?before approval and !after events on each change: a change of its own (a
 * dismissal, its trigger) and one from the store (a `button toggles:#id`, logic, the agent) alike.
 */
function bindOpen(r: WebRenderer, n: IRNode, ctx: Ctx, el: AnyEl) {
  if (!n.id) {
    if (n.default === true) el.setAttribute("default-open", "")
    return
  }
  if (r.store.get(n.id)) el.setAttribute("default-open", "")
  let mounted = false
  let asking: boolean | null = null
  r.bindValue(n, ctx, el, "openchange", () => !!el.open, (v) => {
    const open = !!v
    if (!!el.open === open || asking === open) return
    if (!mounted) {
      el.open = open
      return
    }
    // opened or closed from the store: the UI SDK element doesn't announce a programmatic change, so its
    // events fire here (a ?before hook decides first; refused, the store goes back)
    if (!r.hasBefore(n)) {
      el.open = open
      void r.fire(n, ctx, open)
      return
    }
    asking = open
    void r.fire(n, ctx, open).then((ok) => {
      asking = null
      if (ok) el.open = open
      else r.putValue(n, ctx, !open)
    })
  })
  mounted = true
}

function closer(r: WebRenderer, n: IRNode, el: AnyEl) {
  return () => {
    if (el.api?.close) el.api.close()
    else el.open = false
    if (n.id && r.store.get(n.id)) r.setState(n.id, false)
  }
}

/** Child nodes drawn one per wrapper (a toolbar's parts, a flyout's links): `wrap` picks each wrapper's tag. */
function placeChildren(
  r: WebRenderer,
  container: HTMLElement,
  parts: Part[],
  cache: Map<string, HTMLElement>,
  wrap: (c: IRNode) => { tag: string; cls?: string; leaf?: boolean },
) {
  const els: HTMLElement[] = []
  const live = new Set<string>()
  for (const { node: c, ctx, key } of parts) {
    if (c.type === "data" || c.type === "def") continue
    const w = wrap(c)
    const k = `${key}:${w.tag}`
    live.add(k)
    let el = cache.get(k)
    if (!el) {
      el = h(w.tag, w.cls ?? "jot-slot")
      cache.set(k, el)
    }
    if (!w.leaf) r.reconcile(el, [c], ctx)
    els.push(el)
  }
  for (const k of [...cache.keys()]) if (!live.has(k)) cache.delete(k)
  r.place(container, els)
}

function safeHref(v: string) {
  return /^\s*javascript:/i.test(v) ? "#" : v || "#"
}
function setHref(a: HTMLAnchorElement, href: string) {
  a.href = safeHref(href)
  if (/^https?:/.test(href)) {
    a.target = "_blank"
    a.rel = "noopener noreferrer"
  }
}

// ------------------------------------------------------------------ dialog

registerComponent("dialog", {
  popup: "dialog",
  build({ n, ctx, r }) {
    const el = h("ui-dialog", "jot-dialog") as AnyEl
    if (n.props.trigger !== undefined || !n.id) {
      const t = h("ui-dialog-trigger")
      t.append(triggerButton(r, n, ctx, "Open"))
      el.append(t)
    }
    const backdrop = h("ui-dialog-backdrop", `jot-backdrop ${partClass(n, "backdrop")}`)
    const content = h("ui-dialog-content", `jot-dlg ${partClass(n, "popup")}`)
    backdrop.hidden = true
    content.hidden = true
    if (n.id) content.id = `${r.scopeId}-${n.id}`
    if (n.props.modal === false) el.setAttribute("modal", "false")
    if (n.props.dismissible === false) el.setAttribute("dismissible", "false")
    const close = closer(r, n, el)
    const body = h("div", `jot-body jot-dlg-body ${partClass(n, "body")}`)
    const [head, x] = popupHead(r, n, ctx, "ui-dialog", content, close)
    content.append(head, body)
    if (x) content.append(x)
    el.append(backdrop, content)
    bindOpen(r, n, ctx, el)
    wireCloses(r, n, ctx, content, close)
    return { el, host: body }
  },
})

// ------------------------------------------------------------------ alert

registerComponent("alert", {
  popup: "dialog",
  build({ n, ctx, r }) {
    const el = h("ui-alert-dialog", "jot-dialog") as AnyEl
    if (n.props.trigger !== undefined || !n.id) {
      const t = h("ui-alert-dialog-trigger")
      const b = triggerButton(r, n, ctx, "Open")
      const tone = evalValue(n.style.base.tone, r.scope(ctx))
      if (tone) b.dataset.variant = "soft"
      t.append(b)
      el.append(t)
    }
    const backdrop = h("ui-alert-dialog-backdrop", `jot-backdrop ${partClass(n, "backdrop")}`)
    const content = h("ui-alert-dialog-content", `jot-dlg jot-alert ${partClass(n, "popup")}`)
    backdrop.hidden = true
    content.hidden = true
    if (n.id) content.id = `${r.scopeId}-${n.id}`
    const body = h("div", `jot-body jot-dlg-body ${partClass(n, "body")}`)
    const foot = h("div", "jot-dlg-foot")
    const cancel = h("ui-alert-dialog-close", partClass(n, "cancel"))
    cancel.setAttribute("value", "cancel")
    const cb = btn(str(r, n.props.cancel, ctx, "Cancel"))
    cancel.append(cb)
    const confirm = h("ui-alert-dialog-close", partClass(n, "confirm"))
    confirm.setAttribute("value", "confirm")
    confirm.setAttribute("action", "")
    const ok = btn(str(r, n.props.confirm, ctx, "Confirm"))
    ok.dataset.tone = String(evalValue(n.style.base.tone, r.scope(ctx)) ?? "accent")
    if (r.hasBefore(n)) ok.dataset.approval = ""
    confirm.append(ok)
    // confirming fires the alert's events; a ?before hook keeps it open (pending) until the agent answers,
    // and a refusal keeps it open
    confirm.addEventListener("action", (e) => {
      const d = (e as CustomEvent).detail
      const p = r.fire(n, ctx, "confirm").then((yes) => {
        if (!yes) throw new Error("declined")
      })
      if (d?.waitUntil) d.waitUntil(p)
    })
    foot.append(cancel, confirm)
    content.append(popupHead(r, n, ctx, "ui-alert-dialog", content)[0], body, foot)
    el.append(backdrop, content)
    if (n.id) {
      if (r.store.get(n.id)) el.setAttribute("default-open", "")
      el.addEventListener("openchange", (e) => {
        if (e.target === el) r.putValue(n, ctx, !!(e as CustomEvent).detail?.value)
      })
      r.watch(el, () => {
        const v = !!r.valueOf(n, ctx)
        if (!!el.open !== v) el.open = v
      })
    }
    return { el, host: body }
  },
})

// ------------------------------------------------------------------ drawer

/** `snap:[0.5,1]` / `snap:0.5` → the drawer's snap-points attribute. */
function snapPoints(v: unknown): string[] {
  if (v === undefined || v === null || v === true) return []
  return String(v)
    .replace(/^\[|\]$/g, "")
    .split(/[,\s|]+/)
    .map((s) => s.trim())
    .filter((s) => /^(\d+(\.\d+)?(px|rem|%)?|content)$/.test(s))
}

registerComponent("drawer", {
  popup: "dialog",
  build({ n, ctx, r }) {
    const el = h("ui-drawer", "jot-dialog") as AnyEl
    const side = str(r, n.props.side, ctx, "bottom")
    el.setAttribute("side", ["top", "bottom", "left", "right", "start", "end"].includes(side) ? side : "bottom")
    const snaps = snapPoints(evalValue(n.props.snap, r.scope(ctx)))
    if (snaps.length) {
      el.setAttribute("snap-points", snaps.join(","))
      el.setAttribute("default-snap-point", snaps[0])
    }
    if (n.props.modal === false) el.setAttribute("modal", "false")
    if (n.props.dismissible === false) el.setAttribute("dismissible", "false")
    if (n.props.trigger !== undefined || !n.id) {
      const t = h("ui-drawer-trigger")
      t.append(triggerButton(r, n, ctx, "Open"))
      el.append(t)
    }
    const backdrop = h("ui-drawer-backdrop", `jot-backdrop ${partClass(n, "backdrop")}`)
    const content = h("ui-drawer-content", `jot-sheet ${partClass(n, "popup")}`)
    backdrop.hidden = true
    content.hidden = true
    if (n.id) content.id = `${r.scopeId}-${n.id}`
    if (snaps.length > 1) {
      const handle = h("ui-drawer-handle", `jot-sheet-handle ${partClass(n, "handle")}`)
      const hb = h("button", "jot-sheet-grip")
      ;(hb as HTMLButtonElement).type = "button"
      hb.setAttribute("aria-label", "Resize")
      handle.append(hb)
      content.append(handle)
    } else content.append(h("div", "jot-sheet-grip jot-sheet-grip-bar"))
    const close = closer(r, n, el)
    const body = h("div", `jot-body jot-dlg-body ${partClass(n, "body")}`)
    const [head, x] = popupHead(r, n, ctx, "ui-drawer", content, close)
    content.append(head, body)
    if (x) content.append(x)
    el.append(backdrop, content)
    bindOpen(r, n, ctx, el)
    wireCloses(r, n, ctx, content, close)
    return { el, host: body }
  },
})

// ------------------------------------------------------------------ tooltip

const iconOnlyButton = (c: IRNode | undefined) => !!c && c.type === "button" && !c.text && c.props.icon !== undefined

registerComponent("tooltip", {
  build({ n, ctx, r }) {
    const first = kids(n)[0]
    if (iconOnlyButton(first)) {
      // an icon button already carries a UI SDK tooltip: it gets this text as its name and tip
      const el = h("span", "jot-tip-host")
      return { el }
    }
    const el = h("ui-tooltip", "jot-tooltip-root") as AnyEl
    if (n.props.delay !== undefined) el.setAttribute("delay", str(r, n.props.delay, ctx))
    const trig = h("ui-tooltip-trigger")
    const content = h("ui-tooltip-content", `jot-tooltip ${partClass(n, "popup")}`)
    content.setAttribute("side", sideOf(n, "top"))
    content.setAttribute("side-offset", "6")
    content.setAttribute("collision-padding", "8")
    r.text(content, { ...n, value: undefined }, ctx)
    el.append(trig, content)
    return { el, host: trig }
  },
  sig: (n) => iconOnlyButton(kids(n)[0]),
  reconcile({ entry, n, ctx, r }) {
    const first = kids(n)[0]
    if (iconOnlyButton(first)) {
      r.reconcile(entry.el, [{ ...first, props: { ...first.props, label: n.text ?? first.props.label } } as IRNode], ctx)
      const c = entry.el.querySelector("ui-tooltip-content")
      if (c && c.getAttribute("side") !== sideOf(n, "top")) c.setAttribute("side", sideOf(n, "top"))
      return
    }
    const trig = entry.host!
    if (!first) {
      // alone, it's an info button that holds the hint
      if (!trig.querySelector(".jot-tip-info")) {
        trig.replaceChildren(iconButton("info", "More info", "jot-tip-info"))
      }
      return
    }
    r.reconcile(trig, [first], ctx)
    const target = trig.firstElementChild as HTMLElement | null
    if (target) reachable(target, () => r.label(n, ctx, "hint"))
  },
})

/** A tip's target has to be reachable from the keyboard: one that can't take focus gets a tab stop and a name. */
function reachable(target: HTMLElement, fallbackName: () => string) {
  if (target.matches("button, a[href], input, select, textarea, [tabindex]") || target.querySelector("button, a[href], input, select, textarea")) return
  target.tabIndex = 0
  target.classList.add("jot-tip-target")
  // a focusable thing needs a name: a group named by what it shows (the tip then describes it)
  if (!target.getAttribute("role")) target.setAttribute("role", "group")
  if (!target.hasAttribute("aria-label")) target.setAttribute("aria-label", (target.textContent ?? "").trim() || fallbackName())
}

/**
 * `tip:"..."` on any element: a tooltip around it, shown on hover and keyboard focus (the `tooltip`
 * component's behavior, through the core's prop-wrapper registry). An icon-only button already wears a
 * tooltip: the tip becomes its text, and its name unless it has a `label:`.
 */
registerPropWrapper("tip", {
  wrap({ el, n, ctx, r }) {
    const tip = n.props.tip
    if (el.matches("ui-tooltip")) {
      const content = el.querySelector<HTMLElement>(":scope > ui-tooltip-content")
      if (content) r.bindText(content, tip, ctx)
      const b = el.querySelector("button")
      if (b && n.props.label === undefined) r.watch(b, () => b.setAttribute("aria-label", str(r, tip, ctx)))
      return el
    }
    const root = h("ui-tooltip", "jot-tip-wrap")
    if (n.props.delay !== undefined) root.setAttribute("delay", str(r, n.props.delay, ctx))
    const trig = h("ui-tooltip-trigger")
    const content = h("ui-tooltip-content", `jot-tooltip ${partClass(n, "tip")}`)
    content.setAttribute("side", n.parts.tip?.placement ?? "top")
    content.setAttribute("side-offset", "6")
    content.setAttribute("collision-padding", "8")
    r.bindText(content, tip, ctx)
    trig.append(el)
    root.append(trig, content)
    reachable(el, () => str(r, tip, ctx, "hint"))
    return root
  },
})

// ------------------------------------------------------------------ hovercard

registerComponent("hovercard", {
  build({ n, ctx, r }) {
    const el = h("ui-hover-card", "jot-hovercard") as AnyEl
    if (n.props.delay !== undefined) el.setAttribute("delay", str(r, n.props.delay, ctx))
    const trig = h("ui-hover-card-trigger")
    const a = h("a", `jot-link jot-hovercard-link ${partClass(n, "trigger")}`) as HTMLAnchorElement
    const href = str(r, n.props.href ?? n.props.url, ctx, "")
    setHref(a, href)
    r.text(a, { ...n, value: undefined }, ctx, "link")
    a.addEventListener("click", (e) => {
      if (!href || href === "#") e.preventDefault()
      if (n.events.length) void r.fire(n, ctx)
    })
    trig.append(a)
    const content = h("ui-hover-card-content", `jot-popup jot-hovercard-card ${partClass(n, "popup")}`)
    content.setAttribute("side", sideOf(n))
    content.setAttribute("align", "start")
    content.setAttribute("side-offset", "8")
    content.setAttribute("collision-padding", "8")
    const body = h("div", "jot-body")
    content.append(body)
    el.append(trig, content)
    return { el, host: body }
  },
})

// ------------------------------------------------------------------ toast

const TOAST_TYPE: Record<string, string> = { positive: "success", danger: "error", warning: "warning", info: "info" }
const TOAST_ICON: Record<string, string> = { success: "check", error: "x", warning: "info", info: "info", default: "bell" }

/** One toast region per widget, shared by its toasts; it leaves with the last of them. */
function toastRegion(r: WebRenderer) {
  let reg = r.shared.get("toast:region") as { el: AnyEl; toaster: any; refs: number } | undefined
  if (!reg) {
    const el = h("ui-toast-region", "jot-toasts") as AnyEl
    el.setAttribute("side", "bottom")
    el.setAttribute("align", "end")
    el.setAttribute("aria-label", "Notifications")
    const tpl = h("template")
    const toast = h("ui-toast", "jot-toast")
    for (const [type, name] of Object.entries(TOAST_ICON)) {
      const i = h("span", "jot-toast-icon")
      i.dataset.show = type
      i.append(icon(name, 16))
      toast.append(i)
    }
    const text = h("div", "jot-toast-text")
    text.append(h("ui-toast-title", "jot-toast-title"), h("ui-toast-description", "jot-toast-desc"))
    const action = h("ui-toast-action", "jot-toast-action")
    const ab = btn()
    ab.dataset.size = "sm"
    action.append(ab)
    const close = h("ui-toast-close")
    const cb = btn(undefined, { icon: "x", cls: "jot-toast-x" })
    cb.setAttribute("aria-label", "Dismiss")
    cb.dataset.variant = "ghost"
    close.append(cb)
    toast.append(text, action, close)
    tpl.content.append(toast)
    el.append(tpl)
    const toaster = createToaster()
    el.toaster = toaster
    ;(r.el.parentElement ?? document.body).append(el)
    reg = { el, toaster, refs: 0 }
    r.shared.set("toast:region", reg)
  }
  reg.refs++
  const held = reg
  return {
    toaster: reg.toaster,
    release() {
      held.refs--
      // a rebuild releases and takes it again in the same pass: only a region nobody took back goes
      queueMicrotask(() => {
        if (held.refs > 0 || r.shared.get("toast:region") !== held) return
        held.toaster.dismiss?.()
        held.el.remove()
        r.shared.delete("toast:region")
      })
    },
  }
}

registerComponent("toast", {
  build({ n, ctx, r, cleanups }) {
    const el = h("span", "jot-toast-anchor")
    el.hidden = true
    const reg = toastRegion(r)
    cleanups.push(() => reg.release())
    const show = () => {
      const title = textOf(r, n, ctx, "Done")
      const tone = String(evalValue(n.style.base.tone, r.scope(ctx)) ?? "")
      const type = TOAST_TYPE[tone] ?? "default"
      const description = n.props.sub !== undefined ? str(r, n.props.sub, ctx) : undefined
      const label = n.props.action !== undefined ? str(r, n.props.action, ctx) : ""
      const sticky = has(n, "sticky")
      const duration = sticky ? Infinity : Number(evalValue(n.props.duration, r.scope(ctx))) || 5000
      const opts: Record<string, unknown> = { description, type, duration, id: `${r.scopeId}-${n.key}` }
      if (label) opts.action = { label, onAction: () => r.fire(n, ctx, "action") }
      reg.toaster(title, opts)
      r.hooks.notify?.({ kind: "toast", text: description ? `${title}: ${description}` : title, tone: tone || undefined })
      if (!label) void r.fire(n, ctx, "shown")
    }
    if (n.id) {
      const id = n.id
      r.watch(el, () => {
        if (r.store.get(id) !== true) return
        // reset first, so a change during show can't re-enter
        r.store.set(id, false)
        show()
      })
    }
    return { el }
  },
})

// ------------------------------------------------------------------ accordion

const sameList = (a: unknown, b: unknown) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i])
const asList = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : v === undefined || v === null || v === "" || v === false ? [] : [String(v)])

function itemValue(r: WebRenderer, c: IRNode, ctx: Ctx) {
  const v = evalValue(c.props.value, r.scope(ctx))
  return v !== undefined ? String(v) : c.id ?? (c.text ? textOf(r, c, ctx) : c.key)
}

registerComponent("accordion", {
  build({ n, ctx, r }) {
    const el = h("ui-accordion", "jot-accordion") as AnyEl
    if (has(n, "multiple")) el.setAttribute("multiple", "")
    el.setAttribute("hidden-until-found", "")
    if (n.props.label !== undefined) el.setAttribute("aria-label", r.ariaName(n, ctx))
    followRows(r, n, el)
    for (const { node: c, ctx: row } of partsOf(r, n, ctx, kids(n))) {
      const it = h("ui-accordion-item", `jot-acc-item ${partClass(n, "item")}`)
      it.setAttribute("value", itemValue(r, c, row))
      if (r.prop(c, row, "disabled")) it.setAttribute("disabled", "")
      const head = h("ui-accordion-header")
      const h3 = h("h3", "jot-acc-heading")
      const trig = h("ui-accordion-trigger")
      const b = h("button", `jot-acc-trigger ${partClass(n, "trigger")}`) as HTMLButtonElement
      b.type = "button"
      const name = r.prop(c, row, "icon")
      if (name) b.append(icon(String(name), 16))
      if (c.events.length) b.addEventListener("click", () => void r.fire(c, row, itemValue(r, c, row)))
      const lab = h("span", "jot-acc-label")
      const t = h("span", "jot-acc-title")
      r.text(t, c, row, c.type)
      lab.append(t)
      if (c.props.sub !== undefined) {
        const s = h("span", "jot-acc-sub")
        r.bindSub(s, c, row)
        lab.append(s)
      }
      b.append(lab, icon("chevron", 16))
      trig.append(b)
      h3.append(trig)
      head.append(h3)
      const panel = h("ui-accordion-panel", `jot-acc-panel ${partClass(n, "panel")}`)
      panel.append(h("div", "jot-body jot-acc-body"))
      it.append(head, panel)
      el.append(it)
    }
    const init = asList(r.valueOf(n, ctx) ?? n.default)
    if (init.length) el.value = has(n, "multiple") ? init : init.slice(0, 1)
    r.bindValue(n, ctx, el, "valuechange", () => el.value, (v) => {
      const next = has(n, "multiple") ? asList(v) : asList(v).slice(0, 1)
      if (!sameList(el.value, next)) el.value = next
    })
    return { el }
  },
  sig: (n, r) => [rowsKey(n, r), n.children.map((c) => [c.key, c.type, c.id, JSON.stringify(c.text), c.props, c.events])],
  reconcile({ entry, n, ctx, r }) {
    const bodies = Array.from(entry.el.querySelectorAll(":scope > ui-accordion-item > ui-accordion-panel > .jot-acc-body")) as HTMLElement[]
    partsOf(r, n, ctx, kids(n)).forEach(({ node, ctx: row }, i) => bodies[i] && r.reconcile(bodies[i], node.children, row))
  },
})

// ------------------------------------------------------------------ collapsible

registerComponent("collapsible", {
  build({ n, ctx, r }) {
    const el = h("ui-collapsible", "jot-collapsible") as AnyEl
    const trig = h("ui-collapsible-trigger")
    const b = h("button", `jot-coll-trigger ${partClass(n, "trigger")}`) as HTMLButtonElement
    b.type = "button"
    b.append(icon("chevron-right", 14))
    if (n.props.icon) b.append(icon(String(n.props.icon), 16))
    const t = h("span", "jot-coll-label")
    r.text(t, { ...n, value: undefined }, ctx, "Details")
    b.append(t)
    if (n.props.sub !== undefined) {
      const s = h("span", "jot-coll-sub")
      r.bindSub(s, n, ctx)
      b.append(s)
    }
    trig.append(b)
    const panel = h("ui-collapsible-panel", `jot-coll-panel ${partClass(n, "panel")}`)
    panel.setAttribute("hidden-until-found", "")
    const body = h("div", "jot-body jot-coll-body")
    panel.append(body)
    el.append(trig, panel)
    if (n.id) {
      if (r.store.get(n.id)) el.setAttribute("default-open", "")
      r.bindValue(n, ctx, el, "openchange", () => !!el.open, (v) => {
        if (!!el.open !== !!v) el.open = !!v
      })
    } else if (n.default === true) el.setAttribute("default-open", "")
    return { el, host: body }
  },
})

// ------------------------------------------------------------------ carousel

registerComponent("carousel", {
  build({ n, ctx, r }) {
    const el = h("ui-carousel", "jot-carousel") as AnyEl
    el.setAttribute("aria-label", r.ariaName(n, ctx))
    const secs = Number(evalValue(n.props.play, r.scope(ctx)))
    const auto = n.props.play !== undefined && n.props.play !== false
    if (auto) {
      el.setAttribute("interval", String((Number.isFinite(secs) && secs > 0 ? secs : 5) * 1000))
      el.setAttribute("default-playing", "")
    }
    if (has(n, "loop") || auto) el.setAttribute("loop", "")
    const per = Number(evalValue(n.props.per, r.scope(ctx)))
    if (per > 1) el.setAttribute("slides-per-page", String(per))
    if (has(n, "vertical")) el.setAttribute("orientation", "vertical")
    const page = Number(r.valueOf(n, ctx))
    if (page >= 1) el.setAttribute("default-page", String(page))
    const viewport = h("ui-carousel-viewport", "jot-car-viewport")
    const content = h("ui-carousel-content", "jot-car-content")
    viewport.append(content)
    const prev = h("ui-carousel-previous", `jot-car-nav jot-car-prev ${partClass(n, "prev")}`)
    const pb = iconButton("chevron-right", "Previous slide")
    pb.classList.add("jot-flip")
    prev.append(pb)
    const next = h("ui-carousel-next", `jot-car-nav jot-car-next ${partClass(n, "next")}`)
    next.append(iconButton("chevron-right", "Next slide"))
    const stage = h("div", "jot-car-stage")
    stage.append(viewport)
    const bar = h("div", "jot-car-bar")
    const dots = h("ui-carousel-indicator-group", "jot-car-dots")
    dots.setAttribute("aria-label", "Slides")
    bar.append(prev, dots, next)
    if (auto) {
      const play = h("ui-carousel-play-toggle", "jot-car-play")
      const b = iconButton("pause", "Pause")
      play.append(b)
      // the toggle's button shows what pressing it does
      const sync = () => {
        const playing = !!el.playing
        b.replaceChildren(icon(playing ? "pause" : "play", 14))
        b.setAttribute("aria-label", playing ? "Stop slide rotation" : "Start slide rotation")
      }
      el.addEventListener("playingchange", () => queueMicrotask(sync))
      requestAnimationFrame(sync)
      bar.prepend(play)
    }
    el.append(stage, bar)
    r.bindValue(n, ctx, el, "pagechange", () => el.page, (v) => {
      const p = Number(v)
      if (p >= 1 && el.page !== p) el.page = p
    })
    return { el }
  },
  reconcile({ entry, n, ctx, r }) {
    const d = entry.data!
    const sync = () => {
      const node = entry.node
      const content = entry.el.querySelector(".jot-car-content") as HTMLElement
      const dots = entry.el.querySelector(".jot-car-dots") as HTMLElement
      if (!content || !dots) return
      const items = r.itemsOf(node, ctx)
      const slides = (d.slides ??= new Map<string, HTMLElement>()) as Map<string, HTMLElement>
      const els: HTMLElement[] = []
      for (const it of items) {
        let s = slides.get(it.key)
        if (!s) {
          s = h("ui-carousel-item", `jot-car-slide ${partClass(node, "slide")}`)
          slides.set(it.key, s)
        }
        r.reconcile(s, it.nodes, it.ctx)
        els.push(s)
      }
      const live = new Set(items.map((i) => i.key))
      for (const k of [...slides.keys()]) if (!live.has(k)) slides.delete(k)
      r.place(content, els)
      // one indicator per page
      const per = Math.max(1, Number(evalValue(node.props.per, r.scope(ctx))) || 1)
      const pages = Math.ceil(els.length / per)
      if (dots.children.length !== pages) {
        dots.replaceChildren(
          ...Array.from({ length: pages }, (_, p) => {
            const ind = h("ui-carousel-indicator", `jot-car-dot ${partClass(node, "indicator")}`)
            const b = h("button") as HTMLButtonElement
            b.type = "button"
            b.setAttribute("aria-label", `Slide ${p + 1} of ${pages}`)
            ind.append(b)
            return ind
          }),
        )
      }
      entry.el.toggleAttribute("data-single", pages < 2)
    }
    sync()
    if (!d.watching) {
      d.watching = true
      let last: unknown = undefined
      r.watch(entry.el, () => {
        const rows = entry.node.bind ? r.store.get(entry.node.bind) : null
        if (rows !== last) {
          last = rows
          sync()
        }
      })
    }
  },
})

// ------------------------------------------------------------------ nav

function navLink(r: WebRenderer, c: IRNode, ctx: Ctx, cls: string) {
  const wrap = h("ui-navigation-menu-link")
  if (has(c, "current")) wrap.setAttribute("current", "")
  const a = h("a", cls) as HTMLAnchorElement
  const href = str(r, c.props.href ?? c.props.url, ctx, "")
  setHref(a, href)
  if (r.prop(c, ctx, "icon")) {
    const i = h("ui-navigation-menu-link-icon")
    i.append(icon(String(r.prop(c, ctx, "icon")), 16))
    a.append(i)
  }
  const t = h("span", "jot-nav-link-title")
  r.text(t, c, ctx, href || "link")
  if (c.props.sub !== undefined) {
    const col = h("span", "jot-nav-link-text")
    const s = h("span", "jot-nav-link-sub")
    r.bindSub(s, c, ctx)
    col.append(t, s)
    a.append(col)
  } else a.append(t)
  appendBody(r, a, { node: c, ctx })
  a.addEventListener("click", (e) => {
    if (!href || href === "#") e.preventDefault()
    if (c.events.length) void r.fire(c, ctx, r.prop(c, ctx, "value"))
  })
  wrap.append(a)
  return wrap
}

registerComponent("nav", {
  ownsChildren: true,
  reconcile: reconcileBodies,
  sig: rowsKey,
  build({ n, ctx, r }) {
    const el = h("ui-navigation-menu", "jot-nav") as AnyEl
    el.setAttribute("aria-label", r.ariaName(n, ctx) === "nav" ? "Main" : r.ariaName(n, ctx))
    if (has(n, "vertical")) el.setAttribute("orientation", "vertical")
    if (n.props.hover === false) el.setAttribute("open-on-hover", "false")
    const list = h("ui-navigation-menu-list", "jot-nav-list")
    followRows(r, n, el)
    const parts = partsOf(r, n, ctx, kids(n))
    for (const { node: c, ctx } of parts) {
      const item = h("ui-navigation-menu-item", "jot-nav-item")
      item.setAttribute("value", itemValue(r, c, ctx))
      const sub = kids(c).filter((s) => visible(r, s, ctx))
      if (c.type === "link" || !sub.length) {
        if (c.type === "link" || c.type === "item") item.append(navLink(r, c, ctx, `jot-nav-top ${partClass(n, "link")}`))
        else r.reconcile(item, [c], ctx)
        list.append(item)
        continue
      }
      const trig = h("ui-navigation-menu-trigger")
      const b = h("button", `jot-nav-top ${partClass(n, "trigger")}`) as HTMLButtonElement
      b.type = "button"
      if (r.prop(c, ctx, "icon")) b.append(icon(String(r.prop(c, ctx, "icon")), 16))
      const t = h("span")
      r.text(t, c, ctx, c.type)
      if (c.events.length) b.addEventListener("click", () => void r.fire(c, ctx, itemValue(r, c, ctx)))
      b.append(t, icon("chevron", 14))
      trig.append(b)
      const content = h("ui-navigation-menu-content", `jot-popup jot-nav-panel ${partClass(n, "popup")}`)
      content.setAttribute("side", sideOf(n, has(n, "vertical") ? "right" : "bottom"))
      content.setAttribute("align", "start")
      content.setAttribute("side-offset", "8")
      content.setAttribute("collision-padding", "8")
      const grid = h("ul", "jot-nav-grid")
      const rich = sub.some((s) => s.props.sub !== undefined)
      if (rich && sub.length > 3) grid.dataset.cols = "2"
      for (const s of sub) {
        const li = h("li")
        if (s.type === "link" || s.type === "item") li.append(navLink(r, s, ctx, `jot-nav-link ${partClass(n, "link")}`))
        else if (s.type === "divider") {
          li.className = "jot-nav-sep"
          li.setAttribute("role", "separator")
        } else r.reconcile(li, [s], ctx)
        grid.append(li)
      }
      content.append(grid)
      item.append(trig, content)
      list.append(item)
    }
    el.append(list)
    return { el }
  },
})

// ------------------------------------------------------------------ menubar

/** Items of one menu: `item`, `divider`, `checkbox`, nested `item` children as a submenu. */
function barItems(r: WebRenderer, owner: IRNode, menu: IRNode, ctx: Ctx, into: HTMLElement, byValue: Map<string, IRNode>) {
  for (const c of kids(menu)) {
    if (!visible(r, c, ctx)) continue
    if (c.type === "divider") {
      into.append(h("ui-menu-separator", "jot-menu-sep"))
      continue
    }
    const label = textOf(r, c, ctx, c.options?.[0] ?? c.type)
    // an item still streaming in whose label hasn't started (`item "`) waits for it: a nameless item is nothing yet
    if (c.partial && !label.trim()) continue
    if (c.type === "item" && kids(c).length) {
      const sub = h("ui-menu-sub")
      const st = h("ui-menu-sub-trigger", `jot-menu-item ${partClass(owner, "item")}`)
      if (c.props.icon) st.append(icon(String(c.props.icon), 14))
      st.append(h("span", "jot-grow", label), icon("chevron-right", 14))
      const sc = h("ui-menu-sub-content", `jot-popup ${partClass(owner, "popup")}`)
      barItems(r, owner, c, ctx, sc, byValue)
      sub.append(st, sc)
      into.append(sub)
      continue
    }
    const tag = c.type === "checkbox" ? "ui-menu-checkbox-item" : "ui-menu-item"
    const it = h(tag, `jot-menu-item ${partClass(owner, "item")}`)
    it.setAttribute("value", c.key)
    if (c.props.icon) it.append(icon(String(c.props.icon), 14))
    else if (c.type === "checkbox") {
      const ind = h("ui-menu-item-indicator", "jot-menu-check")
      ind.append(icon("check", 14))
      it.append(ind)
    }
    it.append(h("span", "jot-grow", label))
    if (c.type === "checkbox") {
      if (c.id && r.store.get(c.id)) it.setAttribute("default-checked", "")
      it.addEventListener("checkedchange", (e) => {
        if (c.id) r.setState(c.id, !!(e as CustomEvent).detail?.value)
      })
    }
    if (c.props.shortcut !== undefined) it.append(h("ui-menu-shortcut", "jot-kbd-hint", str(r, c.props.shortcut, ctx)))
    if (c.style.base.tone) it.setAttribute("data-tone", String(c.style.base.tone))
    if (c.props.disabled) it.setAttribute("disabled", "")
    byValue.set(c.key, c)
    into.append(it)
  }
}

registerComponent("menubar", {
  ownsChildren: true,
  sig: rowsKey,
  build({ n, ctx, r }) {
    const el = h("ui-menubar", "jot-menubar") as AnyEl
    el.setAttribute("aria-label", r.ariaName(n, ctx) === "menubar" ? "Menu bar" : r.ariaName(n, ctx))
    if (has(n, "vertical")) el.setAttribute("orientation", "vertical")
    followRows(r, n, el)
    for (const m of kids(n)) {
      if ((m.type !== "menu" && m.type !== "item") || !visible(r, m, ctx)) continue
      const menu = h("ui-menu", "jot-bar-menu")
      const trig = h("ui-menu-trigger")
      const b = triggerButton(r, { ...m, props: { ...m.props, chevron: false } }, ctx, "Menu")
      b.dataset.variant = "ghost"
      b.classList.add("jot-bar-trigger")
      trig.append(b)
      const content = h("ui-menu-content", `jot-popup ${partClass(n, "popup")}`)
      content.setAttribute("side", sideOf(n, has(n, "vertical") ? "right" : "bottom"))
      content.setAttribute("align", "start")
      content.setAttribute("side-offset", "4")
      const byValue = new Map<string, IRNode>()
      barItems(r, n, m, ctx, content, byValue)
      menu.addEventListener("action", (e) => {
        const c = byValue.get(String((e as CustomEvent).detail?.value))
        if (!c) return
        const set = c.props.set
        if (isExpr(set) && set.k === "state") r.setState(set.id, evalValue(c.props.to ?? c.props.value ?? true, r.scope(ctx)))
        const label = textOf(r, c, ctx, c.key)
        void r.fire(c, ctx)
        void r.fire(m, ctx, label)
        void r.fire(n, ctx, `${textOf(r, m, ctx)} › ${label}`)
      })
      menu.append(trig, content)
      el.append(menu)
    }
    return { el }
  },
})

// ------------------------------------------------------------------ toolbar

const TOOLBAR_WRAP: Record<string, string> = {
  button: "ui-toolbar-button",
  menu: "ui-toolbar-button",
  select: "ui-toolbar-button",
  popover: "ui-toolbar-button",
  input: "ui-toolbar-input",
  link: "ui-toolbar-link",
}

registerComponent("toolbar", {
  sig: (n, r) => (n.bind ? rowsKey(n, r) : null),
  build({ n, ctx, r }) {
    const el = h("ui-toolbar", "jot-toolbar") as AnyEl
    followRows(r, n, el)
    el.setAttribute("aria-label", r.ariaName(n, ctx) === "toolbar" ? "Toolbar" : r.ariaName(n, ctx))
    if (has(n, "vertical")) el.setAttribute("orientation", "vertical")
    if (n.props.loop === false) el.setAttribute("loop", "false")
    return { el }
  },
  reconcile({ entry, n, ctx, r }) {
    const cache = ((entry.data!.slots as Map<string, HTMLElement>) ??= new Map())
    entry.data!.slots = cache
    placeChildren(r, entry.el, partsOf(r, n, ctx, n.children), cache, (c) => {
      if (c.type === "divider") return { tag: "ui-toolbar-separator", cls: `jot-toolbar-sep ${partClass(n, "separator")}`, leaf: true }
      const tag = TOOLBAR_WRAP[c.type]
      return tag ? { tag, cls: "jot-slot" } : { tag: "span", cls: "jot-slot" }
    })
  },
})

// ------------------------------------------------------------------ scroll

registerComponent("scroll", {
  build({ n, ctx, r }) {
    const el = h("ui-scroll-area", "jot-scroll") as AnyEl
    el.setAttribute("type", has(n, "always") ? "always" : "hover")
    if (has(n, "stick")) el.setAttribute("stick-to-end", "")
    const vp = h("ui-scroll-area-viewport", "jot-scroll-vp")
    if (n.text || n.props.label !== undefined) {
      vp.setAttribute("role", "region")
      vp.setAttribute("aria-label", r.ariaName(n, ctx))
    }
    const content = h("ui-scroll-area-content", "jot-scroll-content")
    vp.append(content)
    el.append(vp)
    for (const o of ["vertical", "horizontal"]) {
      const bar = h("ui-scroll-area-scrollbar", `jot-scrollbar ${partClass(n, "scrollbar")}`)
      bar.setAttribute("orientation", o)
      bar.append(h("ui-scroll-area-thumb", `jot-scroll-thumb ${partClass(n, "thumb")}`))
      el.append(bar)
    }
    el.append(h("ui-scroll-area-corner"))
    return { el, host: content }
  },
})

// ------------------------------------------------------------------ split

const sizeOf = (r: WebRenderer, c: IRNode, ctx: Ctx) => {
  const v = Number(evalValue(c.style.base.size ?? c.props.size, r.scope(ctx)))
  return Number.isFinite(v) && v > 0 ? v : undefined
}

registerComponent("split", {
  build({ n, ctx, r }) {
    const el = h("ui-resizable", "jot-split") as AnyEl
    const vertical = has(n, "vertical")
    if (vertical) el.setAttribute("orientation", "vertical")
    if (n.props.step !== undefined) el.setAttribute("step", str(r, n.props.step, ctx))
    const panes = kids(n)
    // sizes the author gave, the rest share what's left
    const given = panes.map((c) => sizeOf(r, c, ctx))
    const used = given.reduce<number>((s, v) => s + (v ?? 0), 0)
    const free = given.filter((v) => v === undefined).length
    const stored = n.id ? r.store.get(n.id) : undefined
    const layout = Array.isArray(stored) && stored.length === panes.length ? (stored as number[]) : given.map((v) => v ?? Math.max(5, (100 - used) / Math.max(1, free)))
    panes.forEach((c, i) => {
      if (i > 0) {
        const hd = h("ui-resizable-handle", `jot-split-handle ${partClass(n, "handle")}`)
        hd.setAttribute("aria-label", `Resize ${r.label(panes[i - 1], ctx, `pane ${i}`)}`)
        hd.append(h("span", "jot-split-grip"))
        el.append(hd)
      }
      const p = h("ui-resizable-panel", `jot-pane ${partClass(n, "pane")}`)
      p.setAttribute("default-size", String(Math.round(layout[i] * 100) / 100))
      const min = Number(evalValue(c.props.min, r.scope(ctx)))
      if (min > 0) p.setAttribute("min-size", String(min))
      const max = Number(evalValue(c.props.max, r.scope(ctx)))
      if (max > 0) p.setAttribute("max-size", String(max))
      if (has(c, "collapse")) p.setAttribute("collapsible", "")
      if (c.type === "pane" && c.text) {
        const t = h("div", "jot-pane-title")
        r.text(t, { ...c, value: undefined }, ctx)
        p.append(t)
      }
      p.append(h("div", "jot-body jot-pane-body"))
      el.append(p)
    })
    el.addEventListener("layoutcommit", (e) => {
      const v = (e as CustomEvent).detail?.value
      if (!Array.isArray(v)) return
      const sizes = v.map((x: number) => Math.round(x * 10) / 10)
      if (n.id) r.setState(n.id, sizes)
      void r.fire(n, ctx, sizes)
    })
    return { el }
  },
  sig: (n) => n.children.map((c) => [c.key, c.type, JSON.stringify(c.text), c.style.base.size, JSON.stringify(c.props), c.options]),
  reconcile({ entry, n, ctx, r }) {
    const bodies = Array.from(entry.el.querySelectorAll(":scope > ui-resizable-panel > .jot-pane-body")) as HTMLElement[]
    kids(n).forEach((c, i) => {
      if (!bodies[i]) return
      // a `pane` holds its children; any other child is the pane's content itself
      r.reconcile(bodies[i], c.type === "pane" ? c.children : [c], ctx)
    })
  },
})

registerComponent("pane", {
  build({ n, ctx, r }) {
    const el = h("div", "jot-col jot-pane-alone")
    if (n.text) {
      const t = h("div", "jot-pane-title")
      r.text(t, { ...n, value: undefined }, ctx)
      el.append(t)
    }
    const body = h("div", "jot-body jot-pane-body")
    el.append(body)
    return { el, host: body }
  },
})

