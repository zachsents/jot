// The prototype's overlays: popover, menu, panel. (Dialogs, drawers, tooltips and the rest live in overlays.ts.)

import "@ui-sdk/web/popover"
import "@ui-sdk/web/menu"
import { bindLayer, position } from "@ui-sdk/core"
import type { IRNode } from "../../../lang/ir"
import { evalExpr, evalValue } from "../../../lang/eval"
import { registerComponent, type Ctx } from "../core/registry"
import type { WebRenderer } from "../core/renderer"
import { btn, h, icon, openHref, partClass, sideOf } from "./dom"

/** A trigger button for a popup component: its icon and text, or an accessible name. */
export function triggerButton(r: WebRenderer, n: IRNode, ctx: Ctx, fallbackName: string) {
  const b = btn(undefined, { icon: n.props.icon ? String(n.props.icon) : undefined, cls: partClass(n, "trigger"), iconOnly: false })
  const label = n.props.trigger ?? n.text
  if (label) {
    const s = h("span", "jot-btn-label")
    r.bindText(s, label, ctx)
    b.append(s)
  } else {
    b.classList.add("jot-btn-icon")
    b.setAttribute("aria-label", String(evalValue(n.props.label, r.scope(ctx)) ?? fallbackName))
  }
  if (n.props.chevron !== false && n.type === "menu" && label) b.append(icon("chevron", 14))
  // `href:` on an overlay: its trigger opens that page too, as it opens (Switch's Modal entry with an openUrl action)
  if (n.props.href !== undefined) b.addEventListener("click", () => openHref(r, n, ctx))
  return b
}

registerComponent("popover", {
  popup: "dialog",
  build({ n, ctx, r }) {
    const el = h("ui-popover")
    const trig = h("ui-popover-trigger")
    trig.append(triggerButton(r, n, ctx, "More"))
    const content = h("ui-popover-content", `jot-popup jot-body ${partClass(n, "popup")}`)
    content.setAttribute("side", sideOf(n))
    content.setAttribute("side-offset", "6")
    if (n.text) content.setAttribute("aria-label", String(evalExpr(n.text, r.scope(ctx))))
    el.append(trig, content)
    if (n.id) {
      if (r.store.get(n.id)) el.setAttribute("default-open", "")
      r.bindValue(n, ctx, el, "openchange", () => (el as any).open, (v) => ((el as any).open = !!v))
    }
    return { el, host: content }
  },
})

/** Menu items: `item "Copy" icon:copy !copy`, `divider`, `item "Share"` with nested items (a submenu), `checkbox`/`radio` items. */
function menuItems(r: WebRenderer, n: IRNode, ctx: Ctx, into: HTMLElement, byValue: Map<string, IRNode>) {
  for (const c of n.children) {
    if (c.type === "divider") {
      into.append(h("ui-menu-separator", "jot-menu-sep"))
      continue
    }
    const label = c.text ? String(evalExpr(c.text, r.scope(ctx))) : c.options?.[0] ?? c.type
    // an item still streaming in whose label hasn't started (`item "`) waits for it: a nameless item is nothing yet
    if (c.partial && !label.trim()) continue
    if (c.children.length && c.type === "item") {
      const sub = h("ui-menu-sub")
      const st = h("ui-menu-sub-trigger", `jot-menu-item ${partClass(n, "item")}`)
      if (c.props.icon) st.append(icon(String(c.props.icon), 14))
      st.append(h("span", "jot-grow", label), icon("chevron-right", 14))
      const sc = h("ui-menu-sub-content", `jot-popup ${partClass(n, "popup")}`)
      menuItems(r, c, ctx, sc, byValue)
      sub.append(st, sc)
      into.append(sub)
      continue
    }
    const tag = c.type === "checkbox" ? "ui-menu-checkbox-item" : "ui-menu-item"
    const it = h(tag, `jot-menu-item ${partClass(n, "item")}`)
    it.setAttribute("value", c.key)
    if (c.props.icon) it.append(icon(String(c.props.icon), 14))
    it.append(h("span", "jot-grow", label))
    if (c.type === "checkbox") {
      const ind = h("ui-menu-item-indicator")
      ind.append(icon("check", 14))
      it.append(ind)
      if (c.id && r.store.get(c.id)) it.setAttribute("default-checked", "")
      it.addEventListener("checkedchange", (e) => c.id && r.setState(c.id, !!(e as CustomEvent).detail?.value))
    }
    if (c.props.shortcut) it.append(h("ui-menu-shortcut", "jot-kbd-hint", String(c.props.shortcut)))
    if (c.style.base.tone) it.setAttribute("data-tone", String(c.style.base.tone))
    if (c.props.disabled) it.setAttribute("disabled", "")
    byValue.set(c.key, c)
    into.append(it)
  }
}

registerComponent("menu", {
  popup: "menu",
  ownsChildren: true,
  build({ n, ctx, r }) {
    const el = h("ui-menu")
    const trig = h("ui-menu-trigger")
    trig.append(triggerButton(r, n, ctx, "Menu"))
    const content = h("ui-menu-content", `jot-popup ${partClass(n, "popup")}`)
    content.setAttribute("side", sideOf(n))
    content.setAttribute("align", "start")
    content.setAttribute("side-offset", "6")
    const byValue = new Map<string, IRNode>()
    menuItems(r, n, ctx, content, byValue)
    el.addEventListener("action", (e) => {
      const c = byValue.get(String((e as CustomEvent).detail?.value))
      if (!c) return
      const set = c.props.set
      if (set && typeof set === "object" && (set as any).k === "state") r.setState((set as any).id, evalValue(c.props.to ?? c.props.value ?? true, r.scope(ctx)))
      void r.fire(c, ctx)
      void r.fire(n, ctx, c.text ? evalExpr(c.text, r.scope(ctx)) : c.key)
    })
    el.append(trig, content)
    return { el }
  },
})

registerComponent("panel", {
  build({ n, ctx, r, cleanups }) {
    const el = h("div", "jot-panel")
    el.setAttribute("role", n.props.role ? String(n.props.role) : "dialog")
    if (n.id) el.id = `${r.scopeId}-${n.id}`
    el.setAttribute("aria-label", String(evalValue(n.props.label, r.scope(ctx)) ?? (n.text ? evalExpr(n.text, r.scope(ctx)) : n.id ?? "panel")))
    const body = h("div", "jot-body")
    if (n.text) {
      const t = h("div", "jot-section-title")
      r.text(t, n, ctx)
      el.append(t)
    }
    el.append(body)
    const dismissable = n.traits.includes("dismissable")
    const placement = n.parts.popup?.placement
    let stopLayer: (() => void) | null = null
    let stopPos: (() => void) | null = null
    const close = () => n.id && r.setState(n.id, false)
    const sync = () => {
      const open = n.id ? !!r.store.get(n.id) : true
      el.hidden = !open
      el.toggleAttribute("data-open", open)
      // +dismissable on a panel binds its layer here (Escape or an outside press closes it), and ignores presses on its toggle
      if (open && !stopLayer && dismissable && el.isConnected) {
        stopLayer = bindLayer(el, {
          onDismiss: () => close(),
          contains: (t: Node) => !!(t as Element).closest?.(`[data-toggles="${n.id}"]`),
        } as any) as unknown as () => void
      }
      const anchor = n.id ? (r.shared.get(`anchor:${n.id}`) as HTMLElement | undefined) : undefined
      if (open && placement && anchor && !stopPos && el.isConnected) {
        // `> popup :below`: placed beside its trigger, flipping and shifting at the edges (UI SDK position)
        el.classList.add("jot-floating")
        stopPos = position(anchor, el, { side: placement as any, align: "end", sideOffset: 6, collisionPadding: 8 }) as unknown as () => void
      }
      if (!open) {
        stopLayer?.()
        stopLayer = null
        stopPos?.()
        stopPos = null
      }
    }
    r.watch(el, sync)
    requestAnimationFrame(sync)
    cleanups.push(() => {
      stopLayer?.()
      stopPos?.()
    })
    return { el, host: body }
  },
})
