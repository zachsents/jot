// The group primitive: one UI SDK primitive (definePrimitive + createParts) whose root is a container
// and whose items are its children, or one per row of its @collection. Group behaviors (+roving,
// +typeahead, +sortable, +select …) are modules composed into its api: each one sets up a real
// @ui-sdk/core behavior on the shared context and handles its keys, presses, attributes and binding.
// A container with any group trait is drawn by this primitive; the core knows nothing else about them.

import { createChange, definePrimitive } from "@ui-sdk/core"
import { createParts } from "@ui-sdk/web"
import type { IRNode } from "../../../lang/ir"
import { evalValue, isExpr } from "../../../lang/eval"
import { cssKey } from "../core/style"
import { markGroupTrait, registerComponent, type Ctx } from "../core/registry"
import type { WebRenderer } from "../core/renderer"

export type Orientation = "vertical" | "horizontal" | "grid"

export interface GroupOptions {
  value?: string[]
  traits?: string[]
  orientation?: string
  jot?: { n: IRNode; r: WebRenderer; ctx: Ctx }
  onValueChange?: (value: string[], details: unknown) => void
}

/** What a module gets to build its behavior with. */
export interface GroupSetup {
  /** the primitive context (definePrimitive's), for @ui-sdk/core behaviors that take one */
  context: any
  /** createChange(context): request a state change through the UI SDK change pipeline */
  change: (key: string, value: unknown, details?: unknown) => void
  opts: () => GroupOptions
  has: (trait: string) => boolean
  orientation: () => Orientation
  /** the shared focus model (roving focus over the items), present on every group */
  focus: { items(): { key: string; el: HTMLElement }[]; focus(key: string): void; current(): string | null }
  /** the Jot node, its renderer and context (for props like `max:` and for firing !actions) */
  jot: () => { n: IRNode; r: WebRenderer; ctx: Ctx } | undefined
  /** the item's label (its visible text) */
  labelOf: (key: string) => string
  /** fire the node's events (`!action` / `?action`) with a value */
  fire: (value: unknown, action?: string) => Promise<boolean>
  /** other modules' handles, by trait name (set up before this one when they have a lower priority) */
  peers: Record<string, GroupHandlers>
}

export interface GroupHandlers {
  /** return true when the key was handled (stops the modules after it) */
  keydown?(event: KeyboardEvent, el: HTMLElement, key: string): boolean | void
  pointerdown?(event: PointerEvent, key: string, el: HTMLElement): boolean | void
  /** an item was pressed (click, Enter or Space on it) */
  press?(key: string, event?: Event): void
  itemAttrs?(state: any, part: any): Record<string, string | undefined>
  rootAttrs?(state: any, part: any): Record<string, string | undefined>
  itemBind?(el: HTMLElement, part: any): (() => void) | void
  rootBind?(el: HTMLElement, part: any): (() => void) | void
  /** anything else a peer may want (the reorder handle, the selection) */
  [k: string]: unknown
}

export interface GroupTraitModule {
  name: string
  /** keydown order: lower runs first (typeahead 10, sortable 20, select 30, focus 50) */
  priority?: number
  /** state keys this module adds to the primitive */
  state?: () => Record<string, unknown>
  setup(g: GroupSetup): GroupHandlers
  /** other trait names this one also answers to (`+multiselect` for select) */
  aliases?: string[]
}

const modules: GroupTraitModule[] = []

/** Register a group behavior module. Call at import time, before the first render. */
export function registerGroupTrait(m: GroupTraitModule) {
  modules.push(m)
  modules.sort((a, b) => (a.priority ?? 50) - (b.priority ?? 50))
  markGroupTrait(m.name)
  for (const a of m.aliases ?? []) markGroupTrait(a)
}

const orientationOf = (o: GroupOptions): Orientation => (o.orientation === "horizontal" ? "horizontal" : o.orientation === "grid" ? "grid" : "vertical")

export const groupPrimitive = definePrimitive({
  name: "jot-group",
  options: {
    value: "value",
    traits: "value",
    orientation: "string",
    jot: "value",
    onValueChange: "callback",
  },
  controlled: ["value"],
  state: (options: GroupOptions) => {
    const extra: Record<string, unknown> = {}
    for (const m of modules) Object.assign(extra, m.state?.() ?? {})
    return { value: (options.value ?? []) as string[], focused: null as string | null, moving: null as any, ...extra }
  },
  sync: (options: GroupOptions) => (options.value === undefined ? {} : { value: options.value }),
  api: (context: any) => {
    const change = createChange(context) as any
    const opts = () => context.options() as GroupOptions
    const has = (t: string) => {
      const list = opts().traits ?? []
      return list.includes(t)
    }
    const active = () => modules.filter((m) => has(m.name) || (m.aliases ?? []).some(has) || m.name === "__focus")
    const handlers: Record<string, GroupHandlers> = {}
    const itemEls = () => {
      const root = context.element?.("root") as HTMLElement | undefined
      const els = root ? (Array.from(root.querySelectorAll(":scope > jot-item")) as HTMLElement[]) : []
      return els.map((el) => ({ key: el.getAttribute("value") ?? "", el }))
    }
    const labelOf = (key: string) => {
      const el = itemEls().find((i) => i.key === key)?.el
      return (el?.getAttribute("aria-label") ?? el?.textContent ?? "").trim()
    }
    const setup: GroupSetup = {
      context,
      change: (k, v, d) => change(k, v, d),
      opts,
      has,
      orientation: () => orientationOf(opts()),
      focus: {
        items: itemEls,
        focus: (key) => (handlers.__focus as any)?.focus?.(key),
        current: () => context.store.get().focused ?? null,
      },
      jot: () => opts().jot,
      labelOf,
      fire: async (value, action) => {
        const j = opts().jot
        if (!j) return true
        return j.r.fire(j.n, j.ctx, value, action)
      },
      peers: handlers,
    }
    // every module is set up once per instance (a trait that's off stays inert)
    for (const m of modules) handlers[m.name] = m.setup(setup)
    const run = <K extends keyof GroupHandlers>(name: K, ...args: any[]) => {
      for (const m of active()) {
        const h = handlers[m.name]?.[name] as any
        if (typeof h === "function" && h(...args) === true) return true
      }
      return false
    }
    const merge = (name: "itemAttrs" | "rootAttrs", state: any, part: any) => {
      const out: Record<string, string | undefined> = {}
      for (const m of active()) Object.assign(out, (handlers[m.name]?.[name] as any)?.(state, part) ?? {})
      return out
    }
    const binds = (name: "itemBind" | "rootBind", el: HTMLElement, part: any) => {
      const stops = active().map((m) => (handlers[m.name]?.[name] as any)?.(el, part))
      return () => stops.forEach((s) => typeof s === "function" && s())
    }
    return {
      handlers,
      setup,
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (event.defaultPrevented) return
        // controls inside an item keep their own keys
        const t = event.target as HTMLElement
        if (t !== el && t.closest("input, textarea, select, [contenteditable], ui-slider, ui-select, ui-combobox")) return
        run("keydown", event, el, key)
      },
      pointerdown(event: PointerEvent, key: string, el: HTMLElement) {
        const t = event.target as HTMLElement
        if (t.closest("button, a, input, select, textarea, [role=checkbox], [role=switch], ui-checkbox, ui-switch, ui-slider, [data-no-drag]")) return
        run("pointerdown", event, key, el)
      },
      press(key: string, event?: Event) {
        for (const m of active()) (handlers[m.name]?.press as any)?.(key, event)
      },
      itemAttrs: (state: any, part: any) => merge("itemAttrs", state, part),
      rootAttrs: (state: any, part: any) => merge("rootAttrs", state, part),
      itemBind: (el: HTMLElement, part: any) => binds("itemBind", el, part),
      rootBind: (el: HTMLElement, part: any) => binds("rootBind", el, part),
    }
  },
  slots: (slot: any) => ({
    root: slot({
      role: "listbox",
      keys: { none: "Items handle the keys." },
      attrs: (state: any, part: any) => {
        const o = part.options?.() ?? {}
        return {
          "aria-orientation": orientationOf(o) === "horizontal" ? "horizontal" : undefined,
          ...(part.api?.rootAttrs?.(state, part) ?? {}),
        }
      },
      bind: (el: HTMLElement, part: any) => {
        // draw the draft order while an item moves, and the committed order otherwise
        const apply = () => {
          const reorder = part.api.handlers.sortable?.reorder as any
          const order: string[] = reorder ? reorder.order(part.store.get()) : part.store.get().value
          const items = new Map<string, HTMLElement>()
          for (const c of Array.from(el.children) as HTMLElement[]) {
            const v = c.getAttribute("value")
            if (v !== null) items.set(v, c)
          }
          let prev: HTMLElement | null = null
          for (const key of order ?? []) {
            const item = items.get(key)
            if (!item) continue
            const want: Element | null = prev ? prev.nextElementSibling : el.firstElementChild
            if (want !== item) el.insertBefore(item, want)
            prev = item
          }
        }
        const stop = part.store.subscribe(apply)
        const stopMods = part.api.rootBind(el, part)
        return () => {
          stop()
          stopMods()
        }
      },
    }),
    item: slot({
      role: "option",
      focus: "roving",
      press: ({ api, key }: any, event?: Event) => api.press(key, event),
      props: { value: "string" },
      attrs: (state: any, part: any) => ({
        "aria-selected": String(state.focused === part.key),
        ...(part.api?.itemAttrs?.(state, part) ?? {}),
      }),
      on: {
        keydown: (event: KeyboardEvent, { el, api, key }: any) => el && api.keydown(event, el, key),
        pointerdown: (event: PointerEvent, { el, api, key }: any) => api.pointerdown(event, key, el),
      },
      bind: (el: HTMLElement, part: any) => part.api.itemBind(el, part),
    }),
  }),
} as any)

let defined = false
export function defineGroup() {
  if (defined || typeof customElements === "undefined") return
  defined = true
  createParts(groupPrimitive as any, {
    root: { tag: "jot-group" },
    item: { tag: "jot-item" },
  } as any)
}

// ------------------------------------------------------------------ the container it draws

registerComponent("__group", {
  build({ n, ctx, r }) {
    defineGroup()
    const el = document.createElement("jot-group") as HTMLElement
    const orientation = String(
      (n.props.orient as string) ?? (n.type === "row" || n.type === "wrap" ? "horizontal" : n.type === "grid" ? "grid" : "vertical"),
    )
    el.className = `jot-group jot-${n.type === "list" ? "list" : n.type} jot-group-${orientation}`
    el.setAttribute("aria-label", String(evalValue(n.props.label, r.scope(ctx)) ?? (n.text ? r.label(n, ctx) : n.bind ?? "items")))
    if (n.traits.includes("sortable")) el.setAttribute("aria-roledescription", "sortable list")
    el.setAttribute("orientation", orientation)
    ;(el as any).traits = n.traits
    ;(el as any).jot = { n, r, ctx }
    el.addEventListener("valuechange", (e) => {
      if (e.target !== el) return
      const order = (e as CustomEvent).detail?.value as string[]
      if (!Array.isArray(order)) return
      if (n.bind) {
        const list = (r.store.get(n.bind) as any[]) ?? []
        const byKey = new Map(list.map((row) => [String(row?.id), row]))
        const shown = new Set(order)
        // rows not shown (filtered out) keep their place after the shown ones
        const next = [...order.map((k) => byKey.get(k)).filter(Boolean), ...list.filter((row) => !shown.has(String(row?.id)))]
        r.store.set(n.bind, next)
        const sortV = n.props.sort
        if (isExpr(sortV) && sortV.k === "state") r.shared.set(`sort:${n.key}`, r.store.get(sortV.id))
      } else {
        r.shared.set(`order:${ctx.prefix}${n.key}`, order)
      }
      void r.fire(n, ctx, order)
    })
    return { el }
  },
})

export { cssKey }
