// Element traits: behaviors stacked on ONE element (`card #tip +float +dismissable`), each on the real
// @ui-sdk/core helper. Helpers that live in a primitive's api (createMove, createResize, createArea,
// createSpans, createPreview, createViewport, createConnect) get a small primitive of their own
// (definePrimitive) whose store holds their state and drafts; the trait syncs it with the widget's #id.
//
//   +dismissable bindLayer          +trap       self (Tab cycling, focus guard) + keepFocus
//   +float       position           +movable    createMove          +resizable  createResize
//   +hold        bindHold           +repeat     bindRepeat          +pad        createArea
//   +pan         createViewport     +connect    createConnect       +spans      createSpans
//   +preview     createPreview      +drag       bindDrag            +fling      gesture math
//   +shortcut    registerShortcut   +history    createInputHistory  +undo       createUndoStack
//   +persist     createLocalStorage +announce   announce            +findable   bindFindable
//   +collapse    bindPanel          +avoidkeyboard bindAvoidKeyboard

import "./element-traits.css"
import {
  announce,
  ariaKeyshortcuts,
  bindAvoidKeyboard,
  bindDrag,
  bindFindable,
  bindHold,
  bindLayer,
  bindPanel,
  bindRepeat,
  createArea,
  createConnect,
  createInputHistory,
  createLocalStorage,
  createMove,
  createPreview,
  createResize,
  createSpans,
  createUndoStack,
  createViewport,
  definePrimitive,
  dragThreshold,
  formatShortcut,
  hiddenAttrs,
  keepFocus,
  matchesShortcut,
  position,
} from "@ui-sdk/core"
import { registerShortcut } from "@ui-sdk/core/shortcuts"
import { createVelocityTracker, projectDistance, rubberBand, solveSpring } from "@ui-sdk/core/gesture"
import type { IRNode } from "../../../lang/ir"
import { TONES } from "../../../lang/vocab"
import { formatValue } from "../../../lang/format"
import { evalValue, fmt, isExpr } from "../../../lang/eval"
import { registerElementTrait, type Ctx } from "../core/registry"
import type { WebRenderer } from "../core/renderer"
import { h } from "../components/dom"

// ------------------------------------------------------------------ shared helpers

type Ctxt = any

/** One small primitive per trait instance: a real UI SDK store (and onDestroy) for the helpers that take a context. */
const traitPrimitive: any = definePrimitive({
  name: "jot-trait",
  options: { init: "value", setup: "value" },
  state: (o: any) => ({ ...(o.init ?? {}) }),
  api: (context: any) => (context.options() as any).setup(context),
  slots: (slot: any) => ({ root: slot({}) }),
} as any)

let seq = 0
function instance<A>(label: string, init: Record<string, unknown>, setup: (context: Ctxt) => A) {
  let ctxRef: Ctxt
  const inst = traitPrimitive({
    id: `jot-${label}-${++seq}`,
    init,
    setup: (context: Ctxt) => {
      ctxRef = context
      return setup(context)
    },
  })
  const api = inst.api as A
  return { api, store: ctxRef!.store as { get(): any; set(p: any): void; subscribe(l: () => void): () => void }, context: ctxRef!, destroy: () => inst.destroy() }
}

const listen = <K extends keyof HTMLElementEventMap>(el: EventTarget, type: K, fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions | boolean) => {
  el.addEventListener(type, fn as EventListener, opts)
  return () => el.removeEventListener(type, fn as EventListener, opts)
}

/** The element a person presses: the element itself when it's a control, else the control inside (a tooltip-wrapped button, an input's wrapper). */
function controlOf(el: HTMLElement): HTMLElement {
  if (el.matches("button, input, textarea, select, a[href], [tabindex]")) return el
  return (el.querySelector("button, input, textarea, select, a[href]") as HTMLElement | null) ?? el
}

const INTERACTIVE = "button, a[href], input, textarea, select, label, [contenteditable], [role=button], [role=slider], [role=switch], [role=checkbox], [tabindex]:not([tabindex='-1']), ui-slider, ui-switch, ui-checkbox, ui-select, [data-no-drag]"
const pressedInside = (e: Event, el: HTMLElement) => {
  const t = e.target as HTMLElement
  const hit = t.closest?.(INTERACTIVE)
  return !!hit && hit !== el && el.contains(hit)
}

/** Make an element focusable (without stealing a control's own focus). */
function focusable(el: HTMLElement) {
  const had = el.getAttribute("tabindex")
  if (!el.matches("button, input, textarea, select, a[href]") && had === null) el.tabIndex = 0
  return () => {
    if (had === null) el.removeAttribute("tabindex")
  }
}

function setAttr(el: HTMLElement, name: string, value: string) {
  const had = el.getAttribute(name)
  el.setAttribute(name, value)
  return () => (had === null ? el.removeAttribute(name) : el.setAttribute(name, had))
}

const stateId = (v: unknown) => (isExpr(v) && v.k === "state" ? v.id : undefined)
const num = (r: WebRenderer, n: IRNode, ctx: Ctx, key: string, fallback: number) => {
  const v = Number(evalValue(n.props[key], r.scope(ctx)))
  return Number.isFinite(v) ? v : fallback
}
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches

/** Whether the element shows: its #id isn't false (no #id: always). */
const shown = (r: WebRenderer, n: IRNode) => !n.id || r.store.get(n.id) !== false

/** Traits that own the element's `hidden` (a panel hides itself; +collapse/+findable animate or keep it searchable). */
const visibilityOwnedElsewhere = (n: IRNode) => n.type === "panel" || n.traits.includes("collapse") || n.traits.includes("findable")

/** Hide the element while its #id is false (for +dismissable, +float, +trap on anything but a panel). */
function hideWhileFalse(el: HTMLElement, n: IRNode, r: WebRenderer) {
  if (!n.id || visibilityOwnedElsewhere(n)) return
  r.watch(el, () => {
    const hide = !shown(r, n)
    if (el.hidden !== hide) el.hidden = hide
  })
}

/** The button that `toggles:` this node's #id, if one rendered. */
const anchorOf = (r: WebRenderer, n: IRNode) => (n.id ? (r.shared.get(`anchor:${n.id}`) as HTMLElement | undefined) : undefined)

/** What pressing a button does (`toggles:` `set:` `inc:` `dec:` and its `!action`), for +hold and +repeat, which decide when a press counts. */
function pressEffect(r: WebRenderer, n: IRNode, ctx: Ctx) {
  const tg = stateId(n.props.toggles) ?? stateId(n.props.opens)
  if (tg) r.setState(tg, !r.store.get(tg))
  const set = stateId(n.props.set)
  const inc = stateId(n.props.inc)
  const dec = stateId(n.props.dec)
  if (set) r.setState(set, evalValue(n.props.to ?? n.props.value ?? true, r.scope(ctx)))
  const step = Number(evalValue(n.props.step, r.scope(ctx)) ?? 1) || 1
  const lo = Number(evalValue(n.props.min, r.scope(ctx)))
  const hi = Number(evalValue(n.props.max, r.scope(ctx)))
  const clamp = (v: number) => Math.min(Number.isFinite(hi) ? hi : Infinity, Math.max(Number.isFinite(lo) ? lo : -Infinity, v))
  if (inc) r.setState(inc, clamp(Number(r.store.get(inc) ?? 0) + step))
  if (dec) r.setState(dec, clamp(Number(r.store.get(dec) ?? 0) - step))
}

/** Swallow the element's own clicks (the button component's handlers) so the trait decides when a press counts. */
function ownClicks(target: HTMLElement, onClick: (e: MouseEvent) => void) {
  return listen(
    target,
    "click",
    (e) => {
      e.stopImmediatePropagation()
      e.preventDefault()
      onClick(e)
    },
    { capture: true },
  )
}

// ------------------------------------------------------------------ +dismissable (bindLayer)

registerElementTrait("dismissable", {
  attach({ el, n, ctx, r, whenConnected }) {
    if (n.type === "panel") return // the panel binds its own layer
    hideWhileFalse(el, n, r)
    let stop: (() => void) | null = null
    const off = () => {
      stop?.()
      stop = null
    }
    const sync = () => {
      const open = shown(r, n) && el.isConnected && !el.hidden
      if (open && !stop) {
        stop = bindLayer(el, {
          onDismiss: (reason: string) => {
            const anchor = anchorOf(r, n)
            const inside = el.contains(document.activeElement)
            if (n.id) r.setState(n.id, false)
            void r.fire(n, ctx, reason)
            if (inside && anchor) keepFocus(() => anchor)
          },
          contains: (t: Node) => {
            const anchor = anchorOf(r, n)
            return !!anchor?.contains(t) || !!(t as Element).closest?.(`[data-toggles="${n.id}"]`)
          },
        } as any) as unknown as () => void
      } else if (!open) off()
    }
    r.watch(el, sync)
    whenConnected(() => sync())
    return () => off()
  },
})

// ------------------------------------------------------------------ +trap (self: Tab cycling + focus guard, keepFocus back)

const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, iframe, summary, [contenteditable]:not([contenteditable="false"]), [tabindex]'
function tabbablesIn(root: HTMLElement): HTMLElement[] {
  return (Array.from(root.querySelectorAll(FOCUSABLE)) as HTMLElement[]).filter(
    (e) => e.tabIndex >= 0 && !(e as any).disabled && !e.closest("[hidden], [inert]") && e.getClientRects().length > 0,
  )
}

registerElementTrait("trap", {
  attach({ el, n, ctx, r, whenConnected }) {
    hideWhileFalse(el, n, r)
    const undo: (() => void)[] = []
    if (!el.getAttribute("role")) undo.push(setAttr(el, "role", "dialog"))
    if (!el.getAttribute("aria-label")) undo.push(setAttr(el, "aria-label", r.ariaName(n, ctx)))
    let active = false
    let before: HTMLElement | null = null
    const first = () => tabbablesIn(el)[0] ?? el
    const activate = () => {
      active = true
      el.setAttribute("aria-modal", "true")
      el.dataset.trapped = ""
      before = document.activeElement as HTMLElement | null
      if (!el.contains(document.activeElement)) {
        if (!tabbablesIn(el).length && el.tabIndex < 0) el.tabIndex = -1
        first().focus()
      }
    }
    const deactivate = () => {
      active = false
      el.removeAttribute("aria-modal")
      delete el.dataset.trapped
      const back = before
      before = null
      // focus fell to the page when the region hid: put it back where it was (UI SDK keepFocus)
      if (back && back.isConnected) keepFocus(() => back)
    }
    const sync = () => {
      const on = el.isConnected && shown(r, n) && !el.hidden
      if (on && !active) activate()
      else if (!on && active) deactivate()
    }
    r.watch(el, sync)
    whenConnected(() => sync())
    undo.push(
      listen(el, "keydown", (e) => {
        if (!active || e.key !== "Tab" || e.defaultPrevented) return
        const list = tabbablesIn(el)
        if (!list.length) {
          e.preventDefault()
          return
        }
        const i = list.indexOf(document.activeElement as HTMLElement)
        if (e.shiftKey && (i <= 0)) {
          e.preventDefault()
          list[list.length - 1].focus()
        } else if (!e.shiftKey && i === list.length - 1) {
          e.preventDefault()
          list[0].focus()
        }
      }),
    )
    undo.push(
      listen(document, "focusin", (e) => {
        if (!active || !el.isConnected) return
        const t = e.target as Node
        // focus that wanders out (a click, a screen reader's virtual cursor) is brought back
        if (!el.contains(t) && !(t as Element).closest?.("[data-ui-sdk-announcer], ui-tooltip-content, [popover]")) first().focus()
      }),
    )
    return () => {
      if (active) deactivate()
      undo.forEach((u) => u())
    }
  },
})

// ------------------------------------------------------------------ +float (position)

registerElementTrait("float", {
  attach({ el, n, r, whenConnected }) {
    if (n.type === "panel") return // the panel places itself beside its toggle (`> popup :below`)
    hideWhileFalse(el, n, r)
    el.classList.add("jot-float")
    let stop: (() => void) | null = null
    const off = () => {
      stop?.()
      stop = null
      el.classList.remove("jot-floating-on")
    }
    const sync = () => {
      const open = el.isConnected && shown(r, n) && !el.hidden
      if (open && !stop) {
        const anchor = anchorOf(r, n) ?? (el.previousElementSibling as HTMLElement | null) ?? el.parentElement
        if (!anchor) return
        el.classList.add("jot-floating-on")
        const side = (n.parts.popup?.placement ?? "bottom") as any
        stop = position(anchor, el, { side, align: side === "left" || side === "right" ? "start" : "center", sideOffset: 8, collisionPadding: 8 }) as unknown as () => void
      } else if (!open && stop) off()
    }
    r.watch(el, sync)
    whenConnected(() => sync())
    return () => {
      off()
      el.classList.remove("jot-float")
    }
  },
})

// ------------------------------------------------------------------ +movable (createMove)

registerElementTrait("movable", {
  attach({ el, n, ctx, r }) {
    const label = r.ariaName(n, ctx)
    const read = () => {
      const v = n.id ? (r.store.get(n.id) as any) : undefined
      return v && typeof v === "object" ? { x: Number(v.x) || 0, y: Number(v.y) || 0 } : { x: 0, y: 0 }
    }
    const homeBounds = () => {
      const parent = el.parentElement
      if (!parent) return undefined
      const at = inst.store.get().positions.el ?? { x: 0, y: 0 }
      const pr = parent.getBoundingClientRect()
      const er = el.getBoundingClientRect()
      // the element's resting box (without its offset), kept inside its parent
      const left = er.left - at.x
      const top = er.top - at.y
      return { minX: Math.floor(pr.left - left), minY: Math.floor(pr.top - top), maxX: Math.ceil(pr.right - (left + er.width)), maxY: Math.ceil(pr.bottom - (top + er.height)) }
    }
    const step = () => Math.max(1, num(r, n, ctx, "step", 4))
    const inst = instance("move", { positions: { el: read() }, moving: null }, (context) =>
      createMove(context, {
        key: "positions",
        draft: "moving",
        step,
        largeStep: () => step() * 10,
        bounds: () => (n.props.bounded === false ? undefined : homeBounds()),
        label: () => label,
        set: (value: any) => {
          context.store.set({ positions: value })
          const p = value.el
          if (n.id) r.setState(n.id, { x: p.x, y: p.y })
          void r.fire(n, ctx, { x: p.x, y: p.y })
          return true
        },
      } as any),
    )
    const move = inst.api as any
    const prevPos = el.style.position
    if (getComputedStyle(el).position === "static" || !el.style.position) el.style.position = "relative"
    el.classList.add("jot-movable")
    const apply = () => {
      const s = inst.store.get()
      const p = s.positions.el ?? { x: 0, y: 0 }
      el.style.left = `${p.x}px`
      el.style.top = `${p.y}px`
      const d = s.moving
      el.style.translate = d ? `${d.dx}px ${d.dy}px` : ""
      el.toggleAttribute("data-dragging", !!d)
    }
    const unsub = inst.store.subscribe(apply)
    apply()
    if (n.id)
      r.watch(el, () => {
        const v = read()
        const cur = inst.store.get().positions.el
        if (!cur || cur.x !== v.x || cur.y !== v.y) inst.store.set({ positions: { el: v } })
      })
    const undo = [
      focusable(el),
      setAttr(el, "aria-roledescription", "movable"),
      setAttr(el, "aria-keyshortcuts", "ArrowUp ArrowDown ArrowLeft ArrowRight Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"),
      el.getAttribute("aria-label") ? () => {} : setAttr(el, "aria-label", label),
      listen(el, "keydown", (e) => {
        if (move.keydown(e, "el")) return
        // plain arrows on the element itself move it too (Alt+arrows is the UI SDK's key, for elements whose arrows are taken)
        const dirs: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
        const d = dirs[e.key]
        if (!d || e.target !== el || e.metaKey || e.ctrlKey) return
        e.preventDefault()
        const by = e.shiftKey ? step() * 10 : step()
        move.moveBy(["el"], d[0] * by, d[1] * by, { reason: "move-key", event: e })
      }),
      listen(el, "pointerdown", (e) => {
        if (pressedInside(e, el)) return
        move.pointerdown(e, "el", el)
      }),
    ]
    return () => {
      unsub()
      inst.destroy()
      undo.forEach((u) => u())
      el.classList.remove("jot-movable")
      el.style.position = prevPos
      el.style.left = el.style.top = el.style.translate = ""
    }
  },
})

// ------------------------------------------------------------------ +resizable (createResize)

const HANDLES: [string, string][] = [
  ["e", "Resize width"],
  ["s", "Resize height"],
  ["se", "Resize width and height"],
]

registerElementTrait("resizable", {
  attach({ el, n, ctx, r, own, whenConnected, claimStyle }) {
    const label = r.ariaName(n, ctx)
    const read = (): { width: number; height: number } | null => {
      const v = n.id ? (r.store.get(n.id) as any) : undefined
      return v && typeof v === "object" && Number(v.width) > 0 ? { width: Number(v.width), height: Number(v.height) } : null
    }
    const step = () => Math.max(1, num(r, n, ctx, "step", 8))
    const inst = instance("resize", { box: { x: 0, y: 0, width: 0, height: 0 }, draft: null }, (context) =>
      createResize(context, {
        boxes: (s: any) => ({ el: s.box }),
        draft: "draft",
        step,
        largeStep: () => step() * 8,
        min: () => ({ width: num(r, n, ctx, "minWidth", 96), height: num(r, n, ctx, "minHeight", 56) }),
        max: () => {
          const parent = el.parentElement
          const mw = num(r, n, ctx, "maxWidth", NaN)
          const pw = parent ? parent.getBoundingClientRect().right - el.getBoundingClientRect().left : Infinity
          return { width: Math.floor(Number.isFinite(mw) ? Math.min(mw, pw) : pw), height: num(r, n, ctx, "maxHeight", 2000) }
        },
        label: () => label,
        set: (value: any) => {
          const b = value.el
          context.store.set({ box: b })
          const size = { width: Math.round(b.width), height: Math.round(b.height) }
          if (n.id) r.setState(n.id, size)
          void r.fire(n, ctx, size)
          return true
        },
      } as any),
    )
    const rz = inst.api as any
    el.classList.add("jot-resizable")
    const prevPos = el.style.position
    if (!el.style.position) el.style.position = "relative"
    // once measured, the size is the trait's: the node's `w:`/`h:` tokens stop writing width and height
    let release: (() => void) | null = null
    const apply = () => {
      const s = inst.store.get()
      const b = s.draft?.box ?? s.box
      if (b.width > 0) {
        release ??= claimStyle("width", "height")
        el.style.width = `${Math.round(b.width)}px`
        el.style.height = `${Math.round(b.height)}px`
        el.setAttribute("data-sized", "")
      }
      el.toggleAttribute("data-resizing", !!s.draft)
    }
    const unsub = inst.store.subscribe(apply)
    const handles = h("div", "jot-resize-handles")
    for (const [hd, name] of HANDLES) {
      const b = h("button", "jot-resize-handle") as HTMLButtonElement
      b.type = "button"
      b.setAttribute("aria-label", `${name}: ${label}`)
      const attrs = rz.handleAttrs(hd)
      b.setAttribute("data-resize-handle", attrs["data-resize-handle"])
      b.setAttribute("style", attrs.style)
      b.addEventListener("pointerdown", (e) => {
        e.stopPropagation()
        rz.pointerdown(e, "el", hd, b)
      })
      b.addEventListener("keydown", (e) => rz.keydown(e, "el", hd))
      handles.append(b)
    }
    const stopOwn = own(handles)
    whenConnected(() => {
      const v = read()
      const box = v ? { x: 0, y: 0, ...v } : { x: 0, y: 0, width: Math.round(el.offsetWidth), height: Math.round(el.offsetHeight) }
      inst.store.set({ box })
      apply()
    })
    if (n.id)
      r.watch(el, () => {
        const v = read()
        const cur = inst.store.get().box
        if (v && (v.width !== cur.width || v.height !== cur.height)) {
          inst.store.set({ box: { x: 0, y: 0, ...v } })
          apply()
        }
      })
    return () => {
      unsub()
      inst.destroy()
      stopOwn()
      el.classList.remove("jot-resizable")
      el.style.position = prevPos
      el.style.removeProperty("width")
      el.style.removeProperty("height")
      el.removeAttribute("data-sized")
      release?.()
    }
  },
})

// ------------------------------------------------------------------ +hold (bindHold), +repeat (bindRepeat)

registerElementTrait("hold", {
  attach({ el, n, ctx, r }) {
    const target = controlOf(el)
    const delay = num(r, n, ctx, "delay", 700)
    target.classList.add("jot-hold")
    const hint = h("span", "jot-hold-hint", "Press and hold")
    hint.setAttribute("aria-hidden", "true")
    const undo = [
      setAttr(target, "aria-description", "Press and hold"),
      ownClicks(target, () => {
        // a short press (or a screen reader's click) asks for a longer one
        target.dataset.hint = ""
        announce("Press and hold to confirm")
        r.hooks.notify?.({ kind: "hint", text: "Press and hold" })
        setTimeout(() => delete target.dataset.hint, 1400)
      }),
      bindHold(target, {
        delay,
        onHold: () => {
          delete target.dataset.hint
          pressEffect(r, n, ctx)
          if (r.hasBefore(n)) target.toggleAttribute("data-pending", true)
          void r.fire(n, ctx, "hold").finally(() => target.removeAttribute("data-pending"))
        },
      }),
    ]
    target.append(hint)
    return () => {
      undo.forEach((u) => u())
      hint.remove()
      target.classList.remove("jot-hold")
    }
  },
})

registerElementTrait("repeat", {
  attach({ el, n, ctx, r }) {
    const target = controlOf(el)
    let keyClick = false
    let approved = false
    const step = (count: number) => {
      if (r.hasBefore(n)) {
        // a vetoable action asks once per press; the press repeats once it's approved
        if (count === 1) {
          approved = false
          void r.fire(n, ctx, count).then((ok) => {
            approved = ok
            if (ok) pressEffect(r, n, ctx)
          })
        } else if (approved) pressEffect(r, n, ctx)
        return
      }
      pressEffect(r, n, ctx)
      void r.fire(n, ctx, count)
    }
    const undo = [
      ownClicks(target, (e) => {
        // bindRepeat steps as a mouse or key goes down; a bare click (a screen reader's) steps once, and the
        // click a short key press sends doesn't step again
        if (e.detail === 0 && !keyClick && !target.matches(":disabled")) step(1)
      }),
      bindRepeat(target, {
        delay: num(r, n, ctx, "delay", 400),
        repeat: num(r, n, ctx, "every", 70),
        onStep: ({ count }: any) => step(count),
        onEnd: ({ input }: any) => {
          if (input === "keyboard") {
            keyClick = true
            queueMicrotask(() => (keyClick = false))
          }
        },
      } as any),
    ]
    target.classList.add("jot-repeat")
    return () => {
      undo.forEach((u) => u())
      target.classList.remove("jot-repeat")
    }
  },
})

// ------------------------------------------------------------------ +pad (createArea)

registerElementTrait("pad", {
  attach({ el, n, ctx, r, own }) {
    const label = r.ariaName(n, ctx)
    const read = () => {
      const v = n.id ? (r.store.get(n.id) as any) : undefined
      return v && typeof v === "object" ? { x: Number(v.x) || 0, y: Number(v.y) || 0 } : { x: 0.5, y: 0.5 }
    }
    const axis = (name: string) => () => ({ min: 0, max: 1, step: num(r, n, ctx, "step", 0.01), label: String(evalValue(n.props[`${name}label`], r.scope(ctx)) ?? name.toUpperCase()) })
    const inst = instance("area", { value: read() }, (context) =>
      createArea(context, {
        value: (s: any) => s.value,
        set: (value: any) => {
          context.store.set({ value })
          if (n.id) r.setState(n.id, { x: value.x, y: value.y })
          return true
        },
        onCommit: (value: any) => void r.fire(n, ctx, { x: value.x, y: value.y }),
        x: axis("x"),
        y: axis("y"),
        valueText: (v: any) => `${axis("x")().label} ${Math.round(v.x * 100)}%, ${axis("y")().label} ${Math.round(v.y * 100)}%`,
      } as any),
    )
    const area = inst.api as any
    el.classList.add("jot-pad")
    const thumb = h("div", "jot-pad-thumb")
    thumb.setAttribute("aria-label", label)
    const cross = h("div", "jot-pad-cross")
    cross.setAttribute("aria-hidden", "true")
    const apply = () => {
      const s = inst.store.get()
      const attrs = area.thumbAttrs(s)
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined) thumb.removeAttribute(k)
        else thumb.setAttribute(k, String(v))
      }
      thumb.setAttribute("style", area.thumbStyle(s))
      const f = area.fractions(s)
      el.style.setProperty("--pad-x", String(f.x))
      el.style.setProperty("--pad-y", String(f.y))
    }
    const unsub = inst.store.subscribe(apply)
    apply()
    if (n.id)
      r.watch(el, () => {
        const v = read()
        const cur = inst.store.get().value
        if (cur.x !== v.x || cur.y !== v.y) inst.store.set({ value: v })
      })
    thumb.addEventListener("keydown", (e) => area.keydown(e))
    const undo = [
      own(cross),
      own(thumb),
      listen(el, "pointerdown", (e) => {
        if (pressedInside(e, el) && e.target !== thumb) return
        area.pointerdown(e, el)
      }),
    ]
    return () => {
      unsub()
      inst.destroy()
      undo.forEach((u) => u())
      el.classList.remove("jot-pad")
    }
  },
})

// ------------------------------------------------------------------ +pan (createViewport)

registerElementTrait("pan", {
  attach({ el, n, ctx, r, entry, own, whenConnected }) {
    const world = entry.host ?? el
    const read = () => {
      const v = n.id ? (r.store.get(n.id) as any) : undefined
      return v && typeof v === "object" ? { x: Number(v.x) || 0, y: Number(v.y) || 0, zoom: Number(v.zoom) || 1 } : { x: 0, y: 0, zoom: 1 }
    }
    let fireTimer = 0
    const inst = instance("viewport", { viewport: read() }, (context) =>
      createViewport(context, {
        key: "viewport",
        surface: () => el,
        minZoom: () => num(r, n, ctx, "minZoom", 0.25),
        maxZoom: () => num(r, n, ctx, "maxZoom", 4),
        set: (value: any) => {
          context.store.set({ viewport: value })
          if (n.id) r.setState(n.id, { x: Math.round(value.x), y: Math.round(value.y), zoom: Math.round(value.zoom * 1000) / 1000 })
          clearTimeout(fireTimer)
          fireTimer = window.setTimeout(() => void r.fire(n, ctx, r.plain(context.store.get().viewport)), 350)
          return true
        },
      } as any),
    )
    const vp = inst.api as any
    el.classList.add("jot-pan")
    if (world !== el) world.classList.add("jot-pan-world")
    // the content moves as one world: each child is translated and scaled about the frame's origin
    const apply = () => {
      const { x, y, zoom } = inst.store.get().viewport
      for (const c of Array.from(world.children) as HTMLElement[]) {
        if (c.dataset.panSkip !== undefined) continue
        c.style.transformOrigin = `${-c.offsetLeft}px ${-c.offsetTop}px`
        c.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`
      }
      el.style.setProperty("--pan-zoom", String(zoom))
    }
    const unsub = inst.store.subscribe(apply)
    const mo = new MutationObserver(apply)
    mo.observe(world, { childList: true })
    if (n.id)
      r.watch(el, () => {
        const v = read()
        const cur = inst.store.get().viewport
        if (Math.round(cur.x) !== v.x || Math.round(cur.y) !== v.y || Math.abs(cur.zoom - v.zoom) > 0.001) inst.store.set({ viewport: v })
      })
    const zoomLabel = h("div", "jot-pan-zoom")
    zoomLabel.dataset.panSkip = ""
    zoomLabel.setAttribute("aria-hidden", "true")
    const showZoom = () => (zoomLabel.textContent = `${Math.round(inst.store.get().viewport.zoom * 100)}%`)
    const unsubZoom = inst.store.subscribe(showZoom)
    showZoom()
    const undo = [
      focusable(el),
      setAttr(el, "aria-roledescription", "pannable area"),
      setAttr(el, "aria-keyshortcuts", "+ - 0 ArrowUp ArrowDown ArrowLeft ArrowRight"),
      el.getAttribute("aria-label") ? () => {} : setAttr(el, "aria-label", r.ariaName(n, ctx)),
      own(zoomLabel),
      listen(el, "wheel", (e) => vp.wheel(e), { passive: false }),
      listen(el, "pointerdown", (e) => {
        if (pressedInside(e, el)) return
        vp.pointerdown(e)
      }),
      listen(el, "keydown", (e) => {
        if (e.target !== el) return
        if (vp.keydown(e)) return
        const dirs: Record<string, [number, number]> = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [1, 0], ArrowRight: [-1, 0] }
        const d = dirs[e.key]
        if (!d || e.altKey || e.metaKey || e.ctrlKey) return
        e.preventDefault()
        const by = e.shiftKey ? 160 : 40
        vp.panBy(d[0] * by, d[1] * by, { reason: "imperative", event: e })
      }),
      vp.bindPan(el),
    ]
    whenConnected(() => apply())
    return () => {
      clearTimeout(fireTimer)
      unsub()
      unsubZoom()
      mo.disconnect()
      inst.destroy()
      undo.forEach((u) => u())
      for (const c of Array.from(world.children) as HTMLElement[]) {
        c.style.transform = ""
        c.style.transformOrigin = ""
      }
      el.classList.remove("jot-pan")
      world.classList.remove("jot-pan-world")
    }
  },
})

// ------------------------------------------------------------------ +connect (createConnect)

function portNodes(n: IRNode, out: IRNode[] = []) {
  for (const c of n.children) {
    if (c.options?.includes("port") || c.props.port === true) out.push(c)
    portNodes(c, out)
  }
  return out
}

registerElementTrait("connect", {
  attach({ el, n, ctx, r, entry, own, whenConnected }) {
    const ports = () => {
      const node = entry.node
      return portNodes(node)
        .map((p) => {
          const pel = el.querySelector(`[data-key="${CSS.escape(p.key)}"]`) as HTMLElement | null
          const key = p.id ?? r.label(p, ctx, p.key)
          return pel ? { key, el: pel, node: p } : null
        })
        .filter(Boolean) as { key: string; el: HTMLElement; node: IRNode }[]
    }
    const links = (): { from: string; to: string }[] => {
      const v = n.id ? r.store.get(n.id) : undefined
      return Array.isArray(v) ? (v as any[]).filter((x) => x && typeof x.from === "string" && typeof x.to === "string") : []
    }
    const write = (next: { from: string; to: string }[]) => {
      if (n.id) r.setState(n.id, next)
      else local = next
      draw()
    }
    let local: { from: string; to: string }[] = []
    const all = () => (n.id ? links() : local)
    const inst = instance("connect", { connecting: null }, (context) =>
      createConnect({ ...context, parts: () => ports().map((p) => ({ slot: "port", key: p.key, el: p.el, props: {} })) } as any, {
        slot: "port",
        draft: "connecting",
        label: (k: string) => k,
        connect: (from: string, to: string) => {
          const list = all()
          const i = list.findIndex((l) => (l.from === from && l.to === to) || (l.from === to && l.to === from))
          // connecting a wired pair again unplugs it, like a patch bay
          write(i >= 0 ? list.filter((_, j) => j !== i) : [...list, { from, to }])
          void r.fire(n, ctx, { from, to, connected: i < 0 })
          return true
        },
      } as any),
    )
    const cn = inst.api as any
    el.classList.add("jot-connect")
    const svgNS = "http://www.w3.org/2000/svg"
    const svg = document.createElementNS(svgNS, "svg") as unknown as HTMLElement
    svg.setAttribute("class", "jot-connect-wires")
    svg.setAttribute("aria-hidden", "true")
    const edge = (a: DOMRect, b: { x: number; y: number }, base: DOMRect) => {
      const right = b.x >= a.left + a.width / 2
      return { x: (right ? a.right : a.left) - base.left, y: a.top + a.height / 2 - base.top, dir: right ? 1 : -1 }
    }
    const curve = (p: { x: number; y: number; dir: number }, q: { x: number; y: number; dir: number }) => {
      const k = Math.max(30, Math.abs(q.x - p.x) / 2)
      return `M${p.x},${p.y} C${p.x + k * p.dir},${p.y} ${q.x + k * q.dir},${q.y} ${q.x},${q.y}`
    }
    function draw() {
      if (!el.isConnected) return
      const base = el.getBoundingClientRect()
      const byKey = new Map(ports().map((p) => [p.key, p]))
      const paths: string[] = []
      for (const l of all()) {
        const a = byKey.get(l.from)?.el.getBoundingClientRect()
        const b = byKey.get(l.to)?.el.getBoundingClientRect()
        if (!a || !b) continue
        const p = edge(a, { x: b.left + b.width / 2, y: 0 }, base)
        const q = edge(b, { x: a.left + a.width / 2, y: 0 }, base)
        paths.push(`<path class="jot-wire" d="${curve(p, q)}"/>`)
      }
      const d = inst.store.get().connecting
      if (d) {
        const a = byKey.get(d.from)?.el.getBoundingClientRect()
        const t = d.to ? byKey.get(d.to)?.el.getBoundingClientRect() : undefined
        if (a) {
          const endPt = t ? { x: t.left + t.width / 2, y: t.top + t.height / 2 } : { x: d.x, y: d.y }
          const p = edge(a, endPt, base)
          const q = t ? edge(t, { x: a.left + a.width / 2, y: 0 }, base) : { x: d.x - base.left, y: d.y - base.top, dir: -p.dir }
          paths.push(`<path class="jot-wire jot-wire-draft" d="${curve(p, q)}"/>`)
          if (!t) paths.push(`<circle class="jot-wire-end" cx="${q.x}" cy="${q.y}" r="4"/>`)
        }
      }
      svg.innerHTML = paths.join("")
      // what each port is wired to, in words (the lines are for the eyes)
      const s = inst.store.get()
      for (const p of byKey.values()) {
        const to = all().flatMap((l) => (l.from === p.key ? [l.to] : l.to === p.key ? [l.from] : []))
        p.el.setAttribute("aria-description", to.length ? `Connected to ${to.join(", ")}. Enter to connect, Delete to unplug.` : "Not connected. Enter to connect.")
        const role = cn.role(s, p.key)
        if (role) p.el.setAttribute("data-connect", role)
        else p.el.removeAttribute("data-connect")
      }
    }
    const unsub = inst.store.subscribe(draw)
    const portAt = (t: EventTarget | null) => {
      const node = t as HTMLElement
      return ports().find((p) => p.el === node || p.el.contains(node))
    }
    const decorate = () => {
      for (const p of ports()) {
        p.el.dataset.port = ""
        if (!p.el.matches("button, input, a[href]") && p.el.getAttribute("tabindex") === null) p.el.tabIndex = 0
        if (!p.el.getAttribute("aria-label")) p.el.setAttribute("aria-label", p.key)
        p.el.setAttribute("aria-roledescription", "port")
      }
      draw()
    }
    r.watch(el, () => requestAnimationFrame(decorate))
    const ro = new ResizeObserver(() => draw())
    whenConnected(() => {
      decorate()
      ro.observe(el)
      return () => ro.disconnect()
    })
    const undo = [
      own(svg),
      listen(el, "pointerdown", (e) => {
        const p = portAt(e.target)
        if (!p || pressedInside(e, p.el)) return
        cn.pointerdown(e, p.key, p.el)
      }),
      listen(el, "keydown", (e) => {
        if (cn.keydown(e)) return
        const p = portAt(e.target)
        if (!p || e.target !== p.el) return
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          cn.start(p.key)
        } else if (e.key === "Delete" || e.key === "Backspace") {
          const list = all()
          const gone = list.filter((l) => l.from === p.key || l.to === p.key)
          if (!gone.length) return
          e.preventDefault()
          write(list.filter((l) => !gone.includes(l)))
          announce(`Unplugged ${p.key}.`)
          void r.fire(n, ctx, { from: p.key, to: null, connected: false })
        }
      }),
      listen(window, "resize", () => draw()),
    ]
    return () => {
      unsub()
      inst.destroy()
      undo.forEach((u) => u())
      el.classList.remove("jot-connect")
    }
  },
})

// ------------------------------------------------------------------ +spans (createSpans)

type SpanRow = { id: string; track: string; start: number; end: number; title?: string; tone?: string }

registerElementTrait("spans", {
  attach({ el, n, ctx, r, entry, own }) {
    const tracks = () => (n.options?.length ? n.options : ["Track"])
    const min = () => num(r, n, ctx, "min", 0)
    const max = () => num(r, n, ctx, "max", 10)
    const step = () => num(r, n, ctx, "step", 1)
    const unit = String(evalValue(n.props.unit, r.scope(ctx)) ?? "")
    // `readonly`: a view of the ranges (no drawing, moving or focus stops); `mark:#v` a line across the tracks at v
    const ro = n.props.readonly === true
    const fmtSpec = n.props.fmt !== undefined ? String(evalValue(n.props.fmt, r.scope(ctx))) : ""
    const f = (v: number) => fmtSpec ? formatValue(v, fmtSpec) : (unit === "h" ? `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, "0")}` : `${fmt(Math.round(v * 100) / 100)}${unit && unit !== "h" ? unit : ""}`)
    const source = (): SpanRow[] => {
      const v = n.bind ? r.store.get(n.bind) : n.id ? r.store.get(n.id) : undefined
      return Array.isArray(v) ? (v as any[]).filter((s) => s && typeof s === "object" && s.track !== undefined).map((s, i) => ({ ...s, id: String(s.id ?? `s${i}`), track: String(s.track), start: Number(s.start), end: Number(s.end) })) : []
    }
    let made = 0
    // the name starts with what the range shows (its title, then its time as drawn), so speech matches sight
    const labelOf = (s: SpanRow) => `${s.title || "Span"} ${f(s.start)}–${f(s.end)}, ${s.track}`
    const inst = instance("spans", { spans: source(), draft: null }, (context) =>
      createSpans(context, {
        key: "spans",
        draft: "draft",
        axis: "x",
        min,
        max,
        step,
        minSize: () => num(r, n, ctx, "minSize", step()),
        size: () => (n.props.size !== undefined ? num(r, n, ctx, "size", step()) : undefined),
        overlap: n.props.overlap === true,
        tracks,
        label: labelOf,
        create: (span: any) => ({ ...span, id: `new-${Date.now().toString(36)}-${++made}`, title: String(evalValue(n.props.title, r.scope(ctx)) ?? "New") }),
        set: (value: any[], details: any) => {
          context.store.set({ spans: value })
          if (n.bind) {
            r.touched.add(n.bind)
            r.store.set(n.bind, value)
          } else if (n.id) r.setState(n.id, value)
          void r.fire(n, ctx, { id: details.id, action: details.action, span: value.find((s) => s.id === details.id) ?? null })
          return true
        },
      } as any),
    )
    const sp = inst.api as any
    const wrap = h("div", "jot-spans")
    wrap.setAttribute("role", "group")
    if (ro) wrap.dataset.readonly = ""
    wrap.setAttribute("aria-label", r.ariaName(n, ctx))
    // the scale: a tick per unit (or per two when crowded)
    const scale = h("div", "jot-spans-scale")
    scale.setAttribute("aria-hidden", "true")
    const scaleTrack = h("div", "jot-spans-scale-track")
    scale.append(h("span", "jot-spans-label"), scaleTrack)
    const span = Math.max(1e-9, max() - min())
    // a read-only view labels fewer ticks (quarters of a day): it has no grid to drag along
    const every = ro && span > 8 ? Math.ceil(span / 4) : span <= 12 ? 1 : span <= 24 ? 2 : Math.ceil(span / 10)
    for (let v = Math.ceil(min()); v <= max(); v += every) {
      const t = h("span", "jot-spans-tick", f(v))
      t.style.insetInlineStart = `${((v - min()) / span) * 100}%`
      scaleTrack.append(t)
    }
    wrap.append(scale)
    const trackEls = new Map<string, HTMLElement>()
    const unbinds: (() => void)[] = []
    for (const name of tracks()) {
      const row = h("div", "jot-spans-row")
      const lab = h("span", "jot-spans-label", name)
      const track = h("div", "jot-spans-track")
      track.setAttribute("role", ro ? "list" : "group")
      track.setAttribute("aria-label", name)
      if (!ro) {
        track.addEventListener("pointerdown", (e) => {
          if ((e.target as HTMLElement).closest(".jot-span")) return
          sp.trackPointerdown(e, name)
        })
        unbinds.push(sp.bindTrack(track, name))
      }
      row.append(lab, track)
      wrap.append(row)
      trackEls.set(name, track)
    }
    const spanEls = new Map<string, { el: HTMLElement; text: HTMLElement; time: HTMLElement; unbind: () => void }>()
    const render = () => {
      const s = inst.store.get()
      const list: SpanRow[] = sp.spans(s)
      const live = new Set(list.map((x) => x.id))
      for (const [id, rec] of spanEls) {
        if (!live.has(id)) {
          rec.unbind()
          rec.el.remove()
          spanEls.delete(id)
        }
      }
      for (const row of list) {
        let rec = spanEls.get(row.id)
        if (!rec && ro) {
          const sel = h("div", "jot-span")
          sel.setAttribute("role", "listitem")
          const text = h("span", "jot-span-title")
          const time = h("span", "jot-span-time")
          sel.append(text, " ", time)
          rec = { el: sel, text, time, unbind: () => {} }
          spanEls.set(row.id, rec)
        }
        if (!rec) {
          const sel = h("div", "jot-span")
          sel.tabIndex = 0
          sel.setAttribute("role", "button")
          sel.setAttribute("aria-roledescription", "range")
          sel.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight ArrowUp ArrowDown Delete")
          const a = h("span", "jot-span-edge")
          a.dataset.spanEdge = "start"
          const b = h("span", "jot-span-edge")
          b.dataset.spanEdge = "end"
          const text = h("span", "jot-span-title")
          const time = h("span", "jot-span-time")
          // a space between title and time (a flex column drops it from the layout): text read off the range is
          // "Standup 9:30–11:00", not "Standup9:30–11:00"
          sel.append(a, text, " ", time, b)
          const id = row.id
          sel.addEventListener("pointerdown", (e) => sp.spanPointerdown(e, id))
          sel.addEventListener("keydown", (e) => sp.keydown(e, id))
          rec = { el: sel, text, time, unbind: sp.bindSpan(sel, id) }
          spanEls.set(id, rec)
        }
        const track = trackEls.get(row.track)
        if (track && rec.el.parentElement !== track) {
          const had = document.activeElement === rec.el
          track.append(rec.el)
          if (had) {
            const target = rec.el
            keepFocus(() => target)
          }
        }
        rec.el.setAttribute("style", sp.spanStyle(row))
        // a row's `tone` colors its range
        if (row.tone && TONES.includes(String(row.tone))) rec.el.dataset.tone = String(row.tone)
        else rec.el.removeAttribute("data-tone")
        for (const [k, v] of Object.entries(sp.spanAttrs(s, row.id))) {
          if (v === undefined) rec.el.removeAttribute(k)
          else rec.el.setAttribute(k, String(v))
        }
        rec.el.setAttribute("aria-label", labelOf(row))
        rec.text.textContent = row.title ?? ""
        rec.time.textContent = `${f(row.start)}–${f(row.end)}`
      }
    }
    const unsub = inst.store.subscribe(render)
    render()
    if (n.props.mark !== undefined) {
      const marks = [...trackEls.values()].map((t) => {
        const m = h("span", "jot-spans-mark")
        m.setAttribute("aria-hidden", "true")
        t.append(m)
        return m
      })
      r.watch(wrap, () => {
        const v = Number(evalValue(n.props.mark, r.scope(ctx)))
        const p = Number.isFinite(v) ? Math.max(0, Math.min(1, (v - min()) / span)) : -1
        for (const m of marks) {
          m.hidden = p < 0
          m.style.insetInlineStart = `${p * 100}%`
        }
      })
    }
    r.watch(el, () => {
      const src = source()
      const cur = inst.store.get().spans as SpanRow[]
      if (!inst.store.get().draft && JSON.stringify(src) !== JSON.stringify(cur)) inst.store.set({ spans: src })
    })
    const stopKeep = own(wrap, entry.host ?? el)
    // a read-only view fits its labels to its width: a scale label that would touch the one before it hides
    // (the last one wins over its neighbor), and a range too narrow for its text shows none
    let fitter: ResizeObserver | undefined
    if (ro) {
      const fit = () => {
        const ticks = [...scaleTrack.children] as HTMLElement[]
        ticks.forEach((t) => (t.style.visibility = ""))
        let prev: DOMRect | undefined
        ticks.forEach((t, i) => {
          const b = t.getBoundingClientRect()
          const last = ticks.at(-1)!.getBoundingClientRect()
          if ((prev && b.left < prev.right + 6) || (i < ticks.length - 1 && i > 0 && b.right > last.left - 6)) t.style.visibility = "hidden"
          else prev = b
        })
        for (const rec of spanEls.values()) {
          rec.el.removeAttribute("data-tight")
          if (rec.el.scrollWidth > rec.el.clientWidth + 1) rec.el.setAttribute("data-tight", "")
        }
      }
      fitter = new ResizeObserver(() => fit())
      fitter.observe(wrap)
      inst.store.subscribe(() => requestAnimationFrame(fit))
    }
    return () => {
      fitter?.disconnect()
      unsub()
      for (const rec of spanEls.values()) rec.unbind()
      unbinds.forEach((u) => u())
      inst.destroy()
      stopKeep()
    }
  },
})

// ------------------------------------------------------------------ +preview (createPreview)

registerElementTrait("preview", {
  attach({ el, n, ctx, r, entry, own }) {
    const opts = n.options ?? []
    if (!opts.length) return
    const id = n.id
    const initial = id ? (r.store.get(id) as string | undefined) : undefined
    const inst = instance("preview", { value: initial ?? n.default ?? null, preview: null }, (context) =>
      createPreview({ ...context, parts: () => chips.map((c) => ({ slot: "option", key: c.dataset.value!, el: c, props: {} })) } as any, {
        key: "preview",
        slot: "option",
        value: () => context.store.get().value,
        label: (k: string) => k,
        set: (value: string | null) => {
          context.store.set({ preview: value })
          // the widget reads the preview while it's showing, and the choice again once it ends
          if (id) r.store.set(id, value ?? context.store.get().value ?? undefined)
          return true
        },
        choose: (key: string) => {
          context.store.set({ value: key })
          if (id) r.setState(id, key)
          void r.fire(n, ctx, key)
          return true
        },
      } as any),
    )
    const pv = inst.api as any
    const group = h("div", "jot-preview")
    group.setAttribute("role", "radiogroup")
    group.setAttribute("aria-label", r.ariaName(n, ctx))
    const chips = opts.map((o) => {
      const c = h("span", "jot-preview-option", o)
      c.dataset.value = o
      c.setAttribute("role", "radio")
      c.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "mouse" && !pv.dragging()) pv.show(o, { reason: "item-hover", event: e })
      })
      c.addEventListener("pointerleave", (e) => {
        if (e.pointerType === "mouse" && !pv.dragging()) pv.clear({ reason: "item-hover", event: e })
      })
      c.addEventListener("pointerdown", (e) => {
        c.focus({ preventScroll: true })
        pv.pointerdown(e, o, group)
      })
      c.addEventListener("click", (e) => {
        if (e.detail === 0) pv.choose(o, { event: e })
      })
      c.addEventListener("keydown", (e) => {
        if (pv.keydown(e, o)) return
        const i = chips.indexOf(c)
        const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % chips.length : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i - 1 + chips.length) % chips.length : e.key === "Home" ? 0 : e.key === "End" ? chips.length - 1 : -1
        if (to < 0) return
        e.preventDefault()
        chips[to].focus()
        pv.show(chips[to].dataset.value, { reason: "list-navigation", event: e })
      })
      return c
    })
    group.append(...chips)
    group.addEventListener("focusout", (e) => {
      if (pv.dragging() || group.contains(e.relatedTarget as Node)) return
      pv.clear({ reason: "focus-out", event: e })
    })
    const apply = () => {
      const s = inst.store.get()
      const focusKey = s.value ?? opts[0]
      for (const c of chips) {
        const v = c.dataset.value!
        c.setAttribute("aria-checked", String(s.value === v))
        c.toggleAttribute("data-previewing", s.preview === v)
        c.tabIndex = v === focusKey ? 0 : -1
      }
    }
    const unsub = inst.store.subscribe(apply)
    apply()
    if (id)
      r.watch(el, () => {
        const s = inst.store.get()
        const v = r.store.get(id) as string | undefined
        // a change from elsewhere (the agent, logic) becomes the choice
        if (s.preview === null && v !== undefined && v !== s.value) inst.store.set({ value: v })
      })
    const stopKeep = own(group, entry.host ?? el)
    return () => {
      if (inst.store.get().preview !== null && id) r.store.set(id, inst.store.get().value ?? undefined)
      unsub()
      inst.destroy()
      stopKeep()
    }
  },
})

// ------------------------------------------------------------------ +drag (bindDrag)

registerElementTrait("drag", {
  attach({ el, n, ctx, r }) {
    let stopDrag: (() => void) | null = null
    const emit = (dx: number, dy: number) => {
      const v = { dx: Math.round(dx), dy: Math.round(dy) }
      if (n.id) r.setState(n.id, v)
      void r.fire(n, ctx, v)
    }
    const settle = () => {
      el.classList.add("jot-drag-settle")
      el.style.translate = ""
      el.removeAttribute("data-dragging")
      setTimeout(() => el.classList.remove("jot-drag-settle"), 220)
    }
    el.classList.add("jot-draggable")
    const undo = [
      focusable(el),
      setAttr(el, "aria-roledescription", "draggable"),
      setAttr(el, "aria-keyshortcuts", "ArrowUp ArrowDown ArrowLeft ArrowRight"),
      el.getAttribute("aria-label") ? () => {} : setAttr(el, "aria-label", r.ariaName(n, ctx)),
      listen(el, "pointerdown", (down) => {
        if (down.button !== 0 || pressedInside(down, el)) return
        const x0 = down.clientX
        const y0 = down.clientY
        stopDrag?.()
        let started = false
        stopDrag = bindDrag(el, down, {
          threshold: dragThreshold,
          cancelOnEscape: true,
          onStart: () => {
            started = true
            el.setAttribute("data-dragging", "")
          },
          onMove: ({ x, y }: any) => {
            el.style.translate = `${x - x0}px ${y - y0}px`
          },
          onEnd: (end: PointerEvent, canceled: boolean) => {
            stopDrag = null
            settle()
            // a press that never passed the threshold is a click, not a drag
            if (started && !canceled) emit(end.clientX - x0, end.clientY - y0)
          },
        } as any)
      }),
      listen(el, "keydown", (e) => {
        const dirs: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
        const d = dirs[e.key]
        if (!d || e.target !== el || e.altKey || e.metaKey || e.ctrlKey) return
        e.preventDefault()
        const by = e.shiftKey ? 50 : 10
        emit(d[0] * by, d[1] * by)
      }),
    ]
    return () => {
      stopDrag?.()
      undo.forEach((u) => u())
      el.classList.remove("jot-draggable")
      el.style.translate = ""
    }
  },
})

// ------------------------------------------------------------------ +fling (gesture: velocity, projection, spring, rubber band)

registerElementTrait("fling", {
  attach({ el, n, ctx, r }) {
    let x = 0
    let frame = 0
    let side: "left" | "right" | null = null
    let stopDrag: (() => void) | null = null
    const tracker = createVelocityTracker()
    const width = () => Math.max(120, el.getBoundingClientRect().width)
    const limit = () => num(r, n, ctx, "limit", width() * 0.5)
    const show = () => {
      el.style.translate = `${x}px 0`
      el.style.rotate = `${(x / width()) * 8}deg`
      el.style.opacity = String(Math.max(0, 1 - Math.max(0, Math.abs(x) - width() * 0.6) / (width() * 0.6)))
    }
    const springTo = (target: number, v: number, done?: () => void) => {
      cancelAnimationFrame(frame)
      if (reduced()) {
        x = target
        show()
        done?.()
        return
      }
      const spring = solveSpring(0.42, 0.82, x - target, v)
      const t0 = performance.now()
      const tick = () => {
        const t = performance.now() - t0
        const p = spring.position(t)
        if (Math.abs(p) < 0.5 && Math.abs(spring.velocity(t)) < 0.02) {
          x = target
          show()
          done?.()
          return
        }
        x = target + p
        show()
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }
    const flingTo = (to: "left" | "right", v: number) => {
      side = to
      el.setAttribute("data-flung", to)
      const out = (width() + 80) * (to === "left" ? -1 : 1)
      springTo(out, v)
      if (n.id) r.setState(n.id, to)
      void r.fire(n, ctx, to)
      announce(`Flung ${to}.`)
    }
    const release = (v: number) => {
      // where the throw would carry it decides: far enough flies off, else it springs home
      const target = x + projectDistance(v, 0.994)
      if (Math.abs(target) > limit()) flingTo(target < 0 ? "left" : "right", v)
      else springTo(0, v)
    }
    // the card comes back when its #id is cleared
    if (n.id)
      r.watch(el, () => {
        const v = r.store.get(n.id!)
        if (side && !v) {
          side = null
          el.removeAttribute("data-flung")
          springTo(0, 0)
        } else if (!side && (v === "left" || v === "right")) {
          side = v
          el.setAttribute("data-flung", v)
          x = (width() + 80) * (v === "left" ? -1 : 1)
          show()
        }
      })
    el.classList.add("jot-fling")
    const undo = [
      focusable(el),
      setAttr(el, "aria-roledescription", "swipeable card"),
      setAttr(el, "aria-keyshortcuts", "ArrowLeft ArrowRight"),
      el.getAttribute("aria-label") ? () => {} : setAttr(el, "aria-label", r.ariaName(n, ctx)),
      listen(el, "pointerdown", (down) => {
        if (down.button !== 0 || side || pressedInside(down, el)) return
        cancelAnimationFrame(frame)
        const start = x
        const x0 = down.clientX
        tracker.reset()
        tracker.add(down.timeStamp, down.clientX)
        stopDrag?.()
        stopDrag = bindDrag(el, down, {
          threshold: dragThreshold,
          cancelOnEscape: true,
          onStart: () => el.setAttribute("data-dragging", ""),
          onMove: ({ x: px, event }: any) => {
            tracker.add(event.timeStamp, px)
            const raw = start + (px - x0)
            const edge = limit() * 1.6
            // past the edge it resists, more the farther it goes
            x = Math.abs(raw) <= edge ? raw : Math.sign(raw) * (edge + rubberBand(Math.abs(raw) - edge, width() * 0.25))
            show()
          },
          onEnd: (end: PointerEvent, canceled: boolean) => {
            stopDrag = null
            el.removeAttribute("data-dragging")
            if (canceled) return springTo(0, 0)
            release(tracker.velocity(end.timeStamp))
          },
        } as any)
      }),
      listen(el, "keydown", (e) => {
        if (e.target !== el || e.altKey || e.metaKey || e.ctrlKey) return
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          if (side) return
          e.preventDefault()
          flingTo(e.key === "ArrowLeft" ? "left" : "right", e.key === "ArrowLeft" ? -2 : 2)
        } else if (e.key === "Escape" && !side && x !== 0) springTo(0, 0)
      }),
    ]
    return () => {
      cancelAnimationFrame(frame)
      stopDrag?.()
      undo.forEach((u) => u())
      el.classList.remove("jot-fling")
      el.style.translate = el.style.rotate = el.style.opacity = ""
    }
  },
})

// ------------------------------------------------------------------ +shortcut (registerShortcut)

registerElementTrait("shortcut", {
  attach({ el, n, ctx, r, own }) {
    const keys = String(evalValue(n.props.key ?? n.props.keys, r.scope(ctx)) ?? "").trim()
    if (!keys || /\+$/.test(keys)) return // still streaming
    const target = controlOf(el)
    const kbd = h("kbd", "jot-shortcut-hint", formatShortcut(keys))
    kbd.setAttribute("aria-hidden", "true")
    const pressable = target.matches("button, a[href], input[type=checkbox], input[type=radio], ui-switch, ui-checkbox, [role=button]")
    const run = () => {
      if (pressable) target.click()
      else if (target.matches("input, textarea, select, [tabindex]")) target.focus()
      else void r.fire(n, ctx, keys)
    }
    // only while it's shown and enabled: two keys may share a shortcut (Preview, then Send in its place), and the one
    // hidden by `when:` or disabled steps aside for the one you can see
    const live = () =>
      el.isConnected && !el.closest(".jot-off, [hidden]") && !target.matches(":disabled, [aria-disabled=true]") && (el.checkVisibility?.() ?? true)
    let stop: () => void = () => {}
    try {
      stop = registerShortcut(keys, run, { description: r.ariaName(n, ctx), when: live } as any) as unknown as () => void
    } catch {
      // a half-written key name: nothing to register yet
    }
    // a text field's own Enter handler would take (and prevent) a modified Enter before the page-wide registry
    // hears it: in a field, the shortcut runs first
    const inField = listen(
      document,
      "keydown",
      (e) => {
        const t = e.target as HTMLElement
        if (!t?.matches?.("input, textarea") || !live() || !matchesShortcut(e, keys)) return
        if (!/(^|\s|\+)(enter|return)$/i.test(keys.split(" ").find((k) => matchesShortcut(e, k)) ?? "")) return
        e.preventDefault()
        e.stopPropagation()
        run()
      },
      { capture: true },
    )
    // the keys show inside a button, after a wrapped field (its icon wrapper), or in a field's placeholder
    const showKeys = (): (() => void) => {
      if (target.matches("button, a[href]")) {
        target.append(kbd)
        return () => kbd.remove()
      }
      if (el !== target) return own(kbd)
      if (target.matches("input, textarea")) {
        const ph = target.getAttribute("placeholder") ?? ""
        return setAttr(target, "placeholder", ph ? `${ph}  ${formatShortcut(keys)}` : formatShortcut(keys))
      }
      return own(kbd)
    }
    const undo = [setAttr(target, "aria-keyshortcuts", ariaKeyshortcuts(keys)), showKeys(), inField]
    return () => {
      stop()
      undo.forEach((u) => u())
    }
  },
})

// ------------------------------------------------------------------ +history (createInputHistory)

registerElementTrait("history", {
  attach({ el, n, ctx, r }) {
    const input = (el.matches("input, textarea") ? el : el.querySelector("input, textarea")) as HTMLInputElement | null
    if (!input) return
    const k = `history:${ctx.prefix}${n.key}`
    const entries = (): string[] => {
      let list = r.shared.get(k) as string[] | undefined
      if (!list) r.shared.set(k, (list = []))
      return list
    }
    const history = createInputHistory<string>({
      entries: () => entries(),
      read: () => input.value,
      write: (value: string) => {
        input.value = value
        r.putValue(n, ctx, value)
      },
    }) as any
    const undo = [
      setAttr(input, "aria-keyshortcuts", "ArrowUp ArrowDown"),
      listen(input, "keydown", (e) => {
        if (history.keydown(e)) return
        if (e.key === "Enter" && !e.isComposing && !e.shiftKey) {
          const v = input.value.trim()
          if (!v) return
          const list = entries()
          if (list[list.length - 1] !== v) r.shared.set(k, [...list, v].slice(-100))
          history.reset()
          // the input's own Enter handler already fired its events with the value
          queueMicrotask(() => {
            input.value = ""
            r.putValue(n, ctx, "")
          })
        }
      }),
    ]
    return () => undo.forEach((u) => u())
  },
})

// ------------------------------------------------------------------ +undo (createUndoStack)

function idsInside(n: IRNode, out = new Set<string>()) {
  for (const c of n.children) {
    if (c.id) out.add(c.id)
    if (c.bind && c.type !== "data") out.add(c.bind)
    for (const v of Object.values(c.props)) {
      const s = stateId(v)
      if (s && (c.type === "button" || c.type === "item")) out.add(s)
    }
    idsInside(c, out)
  }
  return out
}

registerElementTrait("undo", {
  attach({ el, n, ctx, r, entry }) {
    const ids = () => [...idsInside(entry.node)]
    const snap = () => {
      const o: Record<string, unknown> = {}
      for (const id of ids()) o[id] = r.plain(r.store.get(id))
      return o
    }
    const stack = createUndoStack<Record<string, unknown>>(snap(), { limit: 100, groupDelay: 600 })
    let applying = false
    const unsub = r.store.subscribe((changed) => {
      if (applying) return
      const mine = ids().filter((id) => changed.has(id))
      if (!mine.length) return
      // a run of changes to one value (a slider drag, typing) is one step
      stack.record(snap(), { group: mine.join(",") })
    })
    const apply = (s: Record<string, unknown> | undefined, what: "undo" | "redo") => {
      if (!s) {
        announce(`Nothing to ${what}.`)
        return
      }
      applying = true
      for (const [id, v] of Object.entries(s)) {
        if (JSON.stringify(r.store.get(id)) !== JSON.stringify(v)) r.setState(id, r.plain(v))
      }
      queueMicrotask(() => (applying = false))
      stack.seal()
      announce(what === "undo" ? "Undone." : "Redone.")
      void r.fire(n, ctx, what)
    }
    const undo = [
      setAttr(el, "aria-keyshortcuts", `${ariaKeyshortcuts("mod+z")} ${ariaKeyshortcuts("mod+shift+z mod+y")}`),
      listen(el, "keydown", (e) => {
        const t = e.target as HTMLElement
        // text fields keep their own undo for typing
        if (t.matches("input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable]")) return
        if (matchesShortcut(e, "mod+shift+z mod+y")) {
          e.preventDefault()
          apply(stack.redo(), "redo")
        } else if (matchesShortcut(e, "mod+z")) {
          e.preventDefault()
          apply(stack.undo(), "undo")
        }
      }),
      listen(el, "focusout", () => stack.seal()),
    ]
    return () => {
      unsub()
      undo.forEach((u) => u())
    }
  },
})

// ------------------------------------------------------------------ +persist (createLocalStorage)

registerElementTrait("persist", {
  attach({ el: _el, n, ctx, r, entry }) {
    const own = [n.id, n.bind].filter(Boolean) as string[]
    const ids = own.length ? own : [...idsInside(entry.node)]
    const prefix = String(evalValue(n.props.persist, r.scope(ctx)) ?? "")
    const stops: (() => void)[] = []
    for (const id of ids) {
      const storage = createLocalStorage(`jot:${prefix ? `${prefix}:` : ""}${id}`)
      const load = (raw: string | null) => {
        if (raw === null) return
        try {
          const v = JSON.parse(raw)
          if (JSON.stringify(r.store.get(id)) !== raw) r.setState(id, v)
        } catch {}
      }
      // the saved value wins once per widget (a rebuild while streaming doesn't reload it)
      const flag = `persisted:${id}`
      if (!r.shared.get(flag)) {
        r.shared.set(flag, true)
        load(storage.get())
      }
      stops.push(storage.subscribe(load))
      stops.push(
        r.store.subscribe((changed) => {
          if (!changed.has(id)) return
          const raw = JSON.stringify(r.store.get(id) ?? null)
          if (storage.get() !== raw) storage.set(raw)
        }),
      )
    }
    return () => stops.forEach((s) => s())
  },
})

// ------------------------------------------------------------------ +announce (announce)

registerElementTrait("announce", {
  attach({ el, n, ctx, r, whenConnected }) {
    let last: string | null = null
    let timer = 0
    const urgent = () => evalValue(n.props.urgent, r.scope(ctx)) === true || String(evalValue(n.style.base.tone, r.scope(ctx)) ?? "") === "danger"
    const check = () => {
      const t = (el.textContent ?? "").replace(/\s+/g, " ").trim()
      if (last === null) {
        last = t
        return
      }
      if (t === last) return
      last = t
      if (t) announce(t, { priority: urgent() ? "assertive" : "polite" })
    }
    const mo = new MutationObserver(() => {
      clearTimeout(timer)
      // a burst of edits (a counter ticking, streamed text) is read out once, when it settles
      timer = window.setTimeout(check, 150)
    })
    mo.observe(el, { subtree: true, childList: true, characterData: true })
    whenConnected(() => {
      last = (el.textContent ?? "").replace(/\s+/g, " ").trim()
    })
    return () => {
      clearTimeout(timer)
      mo.disconnect()
    }
  },
})

// ------------------------------------------------------------------ +findable (bindFindable + hiddenAttrs)

registerElementTrait("findable", {
  attach({ el, n, ctx, r }) {
    if (n.type === "panel" || n.traits.includes("collapse") || !n.id) return // +collapse runs find-in-page through bindPanel
    const id = n.id
    const isShown = () => r.store.get(id) !== false
    const write = () => {
      const { hidden } = hiddenAttrs(isShown(), true)
      if (hidden === undefined) el.removeAttribute("hidden")
      else if (el.getAttribute("hidden") !== hidden) el.setAttribute("hidden", hidden)
    }
    write()
    const f = bindFindable(el, {
      shown: isShown,
      findable: () => true,
      reveal: (e: Event) => {
        r.setState(id, true)
        void r.fire(n, ctx, "found")
        void e
      },
    })
    r.watch(el, () => {
      write()
      f.check()
    })
    return () => {
      f()
      el.removeAttribute("hidden")
    }
  },
})

// ------------------------------------------------------------------ +collapse (bindPanel)

registerElementTrait("collapse", {
  attach({ el, n, ctx, r, whenConnected }) {
    if (n.type === "panel" || !n.id) return
    const id = n.id
    const findable = n.traits.includes("findable")
    const inst = instance("panel", { open: r.store.get(id) !== false, exiting: false, opening: "mount" }, (c) => c)
    const st = inst.store
    el.classList.add("jot-collapse")
    const writeHidden = () => {
      const s = st.get()
      const { hidden } = hiddenAttrs(s.open || s.exiting, findable)
      if (hidden === undefined) el.removeAttribute("hidden")
      else if (el.getAttribute("hidden") !== hidden) el.setAttribute("hidden", hidden)
    }
    const unsubHidden = st.subscribe(writeHidden)
    writeHidden()
    r.watch(el, () => {
      const open = r.store.get(id) !== false
      const s = st.get()
      if (open === s.open) return
      st.set(open ? { open, exiting: false, opening: s.opening === "instant" ? "instant" : "animate" } : { open, exiting: !reduced(), opening: s.opening })
    })
    let stop: (() => void) | null = null
    whenConnected(() => {
      stop = bindPanel(el, {
        size: (e: HTMLElement, height: string) => e.style.setProperty("--jot-collapse-h", height),
        isOpen: () => st.get().open,
        isExiting: () => st.get().exiting,
        isFindable: () => findable,
        opening: () => st.get().opening,
        reveal: () => {
          st.set({ opening: "instant" })
          r.setState(id, true)
          void r.fire(n, ctx, "found")
        },
        trigger: () => anchorOf(r, n) ?? (el.previousElementSibling as HTMLElement | undefined),
        subscribe: st.subscribe,
        settled: (open: boolean) => {
          if (st.get().opening === "instant") st.set({ opening: "animate" })
          void open
        },
        exited: () => st.set({ exiting: false }),
      } as any) as unknown as () => void
      return () => stop?.()
    })
    return () => {
      unsubHidden()
      inst.destroy()
      el.classList.remove("jot-collapse")
      el.removeAttribute("hidden")
      el.style.removeProperty("--jot-collapse-h")
    }
  },
})

// ------------------------------------------------------------------ +avoidkeyboard (bindAvoidKeyboard)

registerElementTrait("avoidkeyboard", {
  attach({ el }) {
    el.classList.add("jot-avoid-keyboard")
    return () => el.classList.remove("jot-avoid-keyboard")
  },
  // it measures the element against the visual viewport, so it binds once the element is on the page
  connected: ({ el }) => bindAvoidKeyboard(el) as unknown as () => void,
})

