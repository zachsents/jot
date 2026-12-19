// Group behaviors, each a module of the group primitive (traits/group.ts) on a real @ui-sdk/core helper:
//   +select / +multiselect  createSelection     click, Space, Enter; Ctrl/Cmd-click, Shift ranges, Ctrl/Cmd+A
//   +grid                   createGridFocus     2D arrows over items wrapped in rows
//   +spatial                spatialMove         arrows to the visually nearest item
//   +transfer               createTransfer      drag or carry items between lists sharing `group:name`
//   +lasso                  createLasso         drag a rectangle from empty space to select
//   +virtual                createVirtualizer   render only the visible rows of a big @collection
//   +stick                  createStickToBottom a log that follows new rows, with a jump-to-latest button
//   +wheel                  bindScrollPicker    a wheel picker; the centered item is the value
//   +swipe                  createSwipeActions  swipe a row aside to its actions; a full swipe runs the first
//   +editable               createInlineEdit    Enter, F2 or double-click edits a row's field in place
//   +recover                createFocusRecovery the focused item leaves: its neighbor takes focus (on in every group)
//   +autoscroll             createAutoScroll    drags near a scroller's edge scroll it
// They all stack on one container. Keys run in priority order (lower first); whoever carries an item
// (+sortable, +transfer) owns every key while it's up.

import {
  announce,
  bindScrollPicker,
  createAutoScroll,
  createFocusRecovery,
  createGridFocus,
  createInlineEdit,
  createLasso,
  createSelection,
  createStickToBottom,
  createSwipeActions,
  createTransfer,
  createVirtualizer,
  definePrimitive,
  sourceOf,
  spatialMove,
} from "@ui-sdk/core"
import type { IRNode } from "../../../lang/ir"
import { evalValue } from "../../../lang/eval"
import { registerElementTrait, registeredTraits, type Ctx } from "../core/registry"
import { cssKey } from "../core/style"
import type { WebRenderer } from "../core/renderer"
import { registerGroupTrait, type GroupSetup } from "../traits/group"
import { h, icon } from "../components/dom"
import "./group-traits.css"

type Jot = { n: IRNode; r: WebRenderer; ctx: Ctx }
type Nav = { key: string; from: string | null } | null

const ARROWS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]
const NAV = [...ARROWS, "Home", "End", "PageUp", "PageDown"]
/** traits that keep a selection (the select module runs for any of them) */
const SELECTS = ["select", "multiselect", "wheel", "lasso"]

const rootOf = (g: GroupSetup) => g.context.element?.("root") as HTMLElement | undefined
/** every item key in order (the group's value; with +virtual, the rows that aren't rendered too) */
const orderOf = (g: GroupSetup) => (g.context.store.get().value ?? []) as string[]
const propOf = (g: GroupSetup, key: string): unknown => {
  const j = g.jot()
  if (!j) return undefined
  return evalValue(j.n.props[key] ?? j.n.style.base[key], j.r.scope(j.ctx))
}
const numProp = (g: GroupSetup, key: string, fallback: number) => {
  const v = Number(propOf(g, key))
  return Number.isFinite(v) && v > 0 ? v : fallback
}
const itemEl = (g: GroupSetup, key: string) => g.focus.items().find((i) => i.key === key)?.el
/** Focus an item by key (through roving focus, which keeps the tab stop; directly if it hasn't joined yet). */
function focusKey(g: GroupSetup, key: string) {
  const el = itemEl(g, key)
  g.focus.focus(key)
  if (el && document.activeElement !== el) {
    el.focus()
    g.context.store.set({ focused: key })
  }
}
const vertical = (g: GroupSetup) => g.orientation() === "vertical" && !g.has("grid") && !g.has("spatial")
const mods = (e: KeyboardEvent | MouseEvent) => e.ctrlKey || e.metaKey

/** Whether an item is up (sortable or transfer): the carrier owns every key while it is. */
function carrying(g: GroupSetup, key: string) {
  const st = g.context.store.get()
  const reorder = (g.peers.sortable as any)?.reorder
  if (g.has("sortable") && st.moving && reorder?.moving?.(st, key)) return true
  return !!(g.peers.transfer as any)?.carrying?.()
}

/** Where an arrow goes in this group, through whichever focus model is on: grid, spatial, virtual, roving. */
function nav(g: GroupSetup, event: KeyboardEvent, el: HTMLElement, key: string): Nav {
  for (const name of ["grid", "spatial", "virtual"]) {
    if (!g.has(name)) continue
    const r = (g.peers[name] as any)?.nav?.(event, el, key)
    if (r !== undefined) return r
  }
  const moved = (g.peers.__focus as any)?.roving?.keydown(event, el)
  return moved && typeof moved === "object" ? { key: moved.key, from: moved.from ?? key } : null
}

/**
 * The value an item stands for: a row's id (a number stays a number, so `#step` keeps the type the logic
 * gave it), or a static child's `value:`, else its label, else its key.
 */
function valueOfKey(j: Jot | undefined, key: string): string | number {
  if (j?.n.bind) {
    const rows = j.r.store.get(j.n.bind)
    const row = Array.isArray(rows) ? rows.find((x) => x && typeof x === "object" && String((x as any).id) === key) : undefined
    return typeof (row as any)?.id === "number" ? (row as any).id : key
  }
  if (!j) return key
  const child = j.n.children.find((c) => c.key === key)
  if (!child) return key
  const v = child.props.value !== undefined ? evalValue(child.props.value, j.r.scope(j.ctx)) : child.text ? j.r.label(child, j.ctx) : undefined
  return v === undefined || v === null || v === "" ? key : String(v)
}

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** The rendered elements for a template node inside one item. */
const partsIn = (item: HTMLElement, node: IRNode) => Array.from(item.querySelectorAll<HTMLElement>(`[data-key="${node.key}"]`))

/** An element the group manages besides its items (a lasso, a jump button): kept as the last child. */
function keepChild(root: HTMLElement, child: HTMLElement) {
  const put = () => {
    if (child.parentElement !== root || root.lastElementChild !== child) root.append(child)
  }
  put()
  const mo = new MutationObserver(() => {
    if (root.isConnected && (child.parentElement !== root || root.lastElementChild !== child)) put()
  })
  mo.observe(root, { childList: true })
  return () => {
    mo.disconnect()
    child.remove()
  }
}

// ------------------------------------------------------------------ +select / +multiselect (createSelection)

registerGroupTrait({
  name: "select",
  aliases: ["multiselect", "wheel", "lasso"],
  priority: 15,
  state: () => ({ selected: [] as string[] }),
  setup(g) {
    const on = () => SELECTS.some(g.has)
    const multi = () => g.has("multiselect") || (g.has("lasso") && !g.has("select") && !g.has("wheel"))
    /** the store id the selection binds to: `#id`, else `#<collection>_selected` */
    const storeId = () => {
      const j = g.jot()
      return j?.n.id ?? (j?.n.bind ? `${j.n.bind}_selected` : undefined)
    }
    const toValue = (keys: string[]) => {
      const j = g.jot()
      const vals = keys.map((k) => valueOfKey(j, k))
      return multi() ? vals : (vals[0] ?? null)
    }
    const fromValue = (v: unknown): string[] => {
      const j = g.jot()
      const arr = Array.isArray(v) ? v : v === null || v === undefined || v === "" ? [] : [v]
      const order = orderOf(g)
      if (!j || j.n.bind) {
        const have = new Set(order)
        return arr.map(String).filter((k) => have.has(k))
      }
      const byValue = new Map(order.map((k) => [String(valueOfKey(j, k)), k]))
      return arr.map((x) => byValue.get(String(x)) ?? (order.includes(String(x)) ? String(x) : undefined)).filter((k): k is string => !!k)
    }
    let approved = false
    const apply = (keys: string[], details: any, fire: boolean) => {
      const before = g.context.store.get().selected as string[]
      if (sameList(before, keys)) return false
      g.change("selected", keys, details)
      const j = g.jot()
      const id = storeId()
      const value = toValue(keys)
      if (j && id) j.r.setState(id, value)
      if (fire) void g.fire(value)
      return true
    }
    const commit = (keys: string[], details: any): boolean => {
      const j = g.jot()
      if (j && j.r.hasBefore(j.n) && !approved) {
        // the change waits for the agent; approved, it applies (and the after-hooks already went out)
        void g.fire(toValue(keys)).then((ok) => {
          if (ok) apply(keys, details, false)
        })
        return false
      }
      return apply(keys, details, true)
    }
    const sel = createSelection(g.context, {
      key: "selected",
      multiple: multi,
      order: () => orderOf(g),
      set: (keys: string[], details: any) => commit([...keys], details),
    } as any) as any
    let pressedFrom: string | null = null
    return {
      selection: sel,
      /** select one item, as the wheel and code do */
      pick: (key: string, event?: Event, reason = "imperative") => sel.choose(key, { reason, event: reason === "imperative" ? undefined : event }),
      /** replace the selection, as the lasso does */
      setKeys: (keys: string[], details: any) => commit(keys, details),
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (!on() || carrying(g, key) || event.altKey) return false
        const d = { reason: "item-press", event }
        if (event.key === " " || (event.key === "Enter" && !mods(event))) {
          if (g.has("wheel") && !g.has("select") && !g.has("multiselect")) return false
          event.preventDefault()
          if (multi() && event.shiftKey) sel.extend(key, { ...d, from: g.focus.current() })
          else if (multi()) sel.toggle(key, d)
          else sel.choose(key, d)
          return true
        }
        if (multi() && mods(event) && event.key.toLowerCase() === "a") {
          event.preventDefault()
          sel.toggleAll({ reason: "list-navigation", event })
          return true
        }
        if (multi() && event.shiftKey && NAV.includes(event.key)) {
          const moved = nav(g, event, el, key)
          if (moved && moved.key !== key) sel.extend(moved.key, { from: moved.from, reason: "list-navigation", event })
          return !!moved
        }
        if (event.key === "Escape" && multi() && (g.context.store.get().selected as string[]).length) {
          event.preventDefault()
          commit([], { reason: "escape-key", event })
          return true
        }
        return false
      },
      itemAttrs(state: any, part: any) {
        if (!on()) return {}
        const yes = (state.selected as string[]).includes(part.key)
        return { "aria-selected": String(yes), "data-selected": yes ? "" : undefined }
      },
      rootAttrs() {
        if (!on()) return {}
        return { "aria-multiselectable": multi() ? "true" : undefined, "data-selects": "" }
      },
      itemBind(el: HTMLElement, part: any) {
        const down = () => (pressedFrom = g.focus.current())
        const click = (e: MouseEvent) => {
          if (!on() || e.defaultPrevented || g.has("wheel")) return
          const t = e.target as HTMLElement
          if (t !== el && t.closest("button, a, input, select, textarea, [role=checkbox], [role=switch], ui-checkbox, ui-switch, ui-slider, .jot-swipe-tray, .jot-inline-input")) return
          const d = { reason: "item-press", event: e }
          if (multi() && e.shiftKey) sel.extend(part.key, { ...d, from: pressedFrom })
          else if (multi() && (mods(e) || sourceOf(e) === "touch")) sel.toggle(part.key, d)
          else sel.choose(part.key, d)
        }
        el.addEventListener("pointerdown", down)
        el.addEventListener("click", click)
        return () => {
          el.removeEventListener("pointerdown", down)
          el.removeEventListener("click", click)
        }
      },
      rootBind(el: HTMLElement) {
        const j = g.jot()
        if (!j) return
        // the store (and the agent, and the logic) can set the selection too
        const sync = () => {
          if (!on()) return
          const id = storeId()
          if (!id) return
          const keys = fromValue(j.r.store.get(id))
          if (!sameList(keys, g.context.store.get().selected)) g.context.store.set({ selected: keys })
        }
        queueMicrotask(sync)
        const off = j.r.store.subscribe(sync)
        const offGroup = g.context.store.subscribe(() => queueMicrotask(sync))
        void el
        return () => {
          off()
          offGroup()
        }
      },
    }
  },
})

// ------------------------------------------------------------------ Alt+Arrow moves a sortable item one place

registerGroupTrait({
  name: "__altmove",
  aliases: ["sortable"],
  priority: 19,
  setup(g) {
    return {
      keydown(event: KeyboardEvent, _el: HTMLElement, key: string) {
        if (!g.has("sortable") || g.has("transfer") || !event.altKey || mods(event) || !ARROWS.includes(event.key) || carrying(g, key)) return false
        const reorder = (g.peers.sortable as any)?.reorder
        const horizontal = g.orientation() !== "vertical"
        const back = event.key === "ArrowUp" || (horizontal && event.key === "ArrowLeft")
        const fwd = event.key === "ArrowDown" || (horizontal && event.key === "ArrowRight")
        if (!reorder || (!back && !fwd)) return false
        event.preventDefault()
        const order = orderOf(g)
        const i = order.indexOf(key)
        const to = Math.max(0, Math.min(order.length - 1, i + (back ? -1 : 1)))
        if (to !== i && reorder.move(key, to)) refocus(g, key)
        return true
      },
    }
  },
})

/** After a re-render moved an item's element, focus it again (when focus fell to the page). */
function refocus(g: GroupSetup, key: string) {
  const again = (n: number) => {
    const el = itemEl(g, key)
    if (el && (document.activeElement === document.body || !document.activeElement)) g.focus.focus(key)
    else if (!el && n > 0) requestAnimationFrame(() => again(n - 1))
  }
  queueMicrotask(() => queueMicrotask(() => again(4)))
}

// ------------------------------------------------------------------ +grid (createGridFocus)

const indexCache = new WeakMap<readonly string[], Map<string, number>>()
function indexIn(order: readonly string[], key: string) {
  let m = indexCache.get(order)
  if (!m) {
    m = new Map(order.map((k, i) => [k, i]))
    indexCache.set(order, m)
  }
  return m.get(key) ?? -1
}

registerGroupTrait({
  name: "grid",
  priority: 44,
  state: () => ({ cell: null as { row: number; col: number } | null }),
  setup(g) {
    const cols = () => {
      const c = Number(propOf(g, "cols"))
      if (Number.isFinite(c) && c > 0) return Math.floor(c)
      // measured: how many items share the first row
      const items = g.focus.items()
      if (!items.length) return 1
      const top = items[0].el.offsetTop
      let n = 0
      for (const it of items) {
        if (Math.abs(it.el.offsetTop - top) < 4) n++
        else break
      }
      return Math.max(1, n)
    }
    const count = () => g.focus.items().length
    const cellOf = (i: number) => ({ row: Math.floor(i / cols()), col: i % cols() })
    const keyAt = (cell: { row: number; col: number } | null) => (cell ? g.focus.items()[cell.row * cols() + cell.col]?.key : undefined)
    let last: Nav = null
    const grid = createGridFocus(g.context, {
      key: "cell",
      rows: () => Math.max(1, Math.ceil(count() / cols())),
      cols,
      pageSize: () => {
        const root = rootOf(g)
        const first = g.focus.items()[0]?.el
        return root && first && first.offsetHeight ? Math.max(1, Math.floor(root.clientHeight / first.offsetHeight)) : 10
      },
      disabled: (cell: { row: number; col: number }) => cell.row * cols() + cell.col >= count(),
      onMove: (cell: any, d: any) => {
        last = { key: keyAt(cell) ?? "", from: keyAt(d.from) ?? null }
      },
    } as any) as any
    const sync = () => {
      const items = g.focus.items()
      items.forEach((it, i) => grid.bind(it.el, cellOf(i)))
    }
    const syncActive = (key: string) => {
      const i = g.focus.items().findIndex((it) => it.key === key)
      if (i < 0) return
      const cell = cellOf(i)
      const cur = g.context.store.get().cell
      if (!cur || cur.row !== cell.row || cur.col !== cell.col) g.context.store.set({ cell })
    }
    const nav = (event: KeyboardEvent, _el: HTMLElement, key: string): Nav | undefined => {
      if (!NAV.includes(event.key)) return undefined
      sync()
      syncActive(key)
      last = null
      const handled = grid.keydown(event)
      if (!handled) return undefined
      return last ?? { key, from: key }
    }
    return {
      grid,
      nav,
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (!g.has("grid")) return false
        return nav(event, el, key) !== undefined
      },
      itemAttrs(state: any, part: any) {
        if (!g.has("grid")) return {}
        const i = indexIn(state.value ?? [], part.key)
        if (i < 0) return {}
        const c = cols()
        const cell = { row: Math.floor(i / c), col: i % c }
        const active = state.cell ?? (i === 0 ? cell : null)
        const on = !!active && active.row === cell.row && active.col === cell.col
        return { tabindex: on ? "0" : "-1", "data-focused": on && state.cell ? "" : undefined }
      },
      itemBind(el: HTMLElement, part: any) {
        if (!g.has("grid")) return
        const i = orderOf(g).indexOf(part.key)
        const stop = grid.bind(el, cellOf(Math.max(0, i)))
        const focus = () => syncActive(part.key)
        el.addEventListener("focus", focus)
        return () => {
          stop()
          el.removeEventListener("focus", focus)
        }
      },
      press(key: string) {
        if (!g.has("grid")) return
        sync()
        const i = g.focus.items().findIndex((it) => it.key === key)
        if (i >= 0) grid.focus(cellOf(i), { reason: "item-press" })
      },
    }
  },
})

// ------------------------------------------------------------------ +spatial (spatialMove / nearestInDirection)

registerGroupTrait({
  name: "spatial",
  priority: 45,
  setup(g) {
    const move = spatialMove() as any
    const nav = (event: KeyboardEvent, el: HTMLElement, key: string): Nav | undefined => {
      if (!NAV.slice(0, 6).includes(event.key) || event.altKey || mods(event)) return undefined
      const items = g.focus.items().map((i) => ({ key: i.key, el: i.el, props: {} }))
      const from = items.find((i) => i.key === key)
      if (!from) return undefined
      const to = move(event, { from, items, rtl: getComputedStyle(el).direction === "rtl" }) as string | undefined
      event.preventDefault()
      // nothing that way: stay put (the page doesn't scroll, the list doesn't wrap)
      if (to === undefined || to === key) return { key, from: key }
      g.focus.focus(to)
      return { key: to, from: key }
    }
    return {
      nav,
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (!g.has("spatial") || g.has("grid")) return false
        return nav(event, el, key) !== undefined
      },
    }
  },
})

// ------------------------------------------------------------------ +transfer (createTransfer, one per group name)

const SEP = "␟"
const tkey = (list: string, key: string) => `${list}${SEP}${key}`
const splitT = (t: string) => {
  const i = t.indexOf(SEP)
  return { list: t.slice(0, i), key: t.slice(i + 1) }
}

const boardPrimitive = definePrimitive({
  name: "jot-board",
  options: {},
  state: () => ({ lists: {} as Record<string, string[]>, moving: null as any }),
  api: (context: any) => ({ context }),
  slots: () => ({}),
} as any) as any

interface BoardList {
  g: GroupSetup
  el: HTMLElement
  coll: string
}

class Board {
  readonly lists = new Map<string, BoardList>()
  readonly items = new Map<string, HTMLElement>()
  readonly context: any
  readonly transfer: any
  private approved = false
  constructor(readonly r: WebRenderer) {
    const inst = boardPrimitive({})
    this.context = inst.api.context
    const self = this
    this.transfer = createTransfer(this.context, {
      key: "lists",
      draft: "moving",
      order: () => this.order(),
      listLabel: (list: string) => this.lists.get(list)?.el.getAttribute("aria-label") ?? list,
      set: (value: Record<string, string[]>, details: any) => this.commit(value, details),
      // on by default; a list with +autoscroll sets edge: and speed:
      get createAutoScroll() {
        for (const l of self.lists.values()) {
          if (!l.g.has("autoscroll")) continue
          return { edge: numProp(l.g, "edge", 48), speed: numProp(l.g, "speed", 18) }
        }
        return undefined
      },
    } as any)
    this.context.store.subscribe(() => this.arrange())
  }
  /** lists left to right, then top to bottom, as they're drawn */
  order() {
    return [...this.lists.entries()]
      .filter(([, l]) => l.el.isConnected)
      .map(([name, l]) => ({ name, b: l.el.getBoundingClientRect() }))
      .sort((a, b) => (Math.abs(a.b.left - b.b.left) > 8 ? a.b.left - b.b.left : a.b.top - b.b.top))
      .map((x) => x.name)
  }
  carrying() {
    const d = this.context.store.get().moving
    return !!d && (d.keys?.length ?? 0) > 0
  }
  /** the committed lists, from each group's shown order */
  sync() {
    const next: Record<string, string[]> = {}
    for (const [name, l] of this.lists) next[name] = orderOf(l.g).map((k) => tkey(name, k))
    const cur = this.context.store.get().lists as Record<string, string[]>
    const same = Object.keys(next).length === Object.keys(cur).length && Object.entries(next).every(([k, v]) => cur[k] && sameList(cur[k], v))
    if (!same) this.context.store.set({ lists: next })
  }
  /** draw the draft: each item element in the list (and place) it would land */
  arrange() {
    const st = this.context.store.get()
    const shown = this.transfer.lists(st) as Record<string, string[]>
    const up = this.carrying()
    for (const [list, keys] of Object.entries(shown)) {
      const l = this.lists.get(list)
      if (!l) continue
      let prev: Element | null = null
      for (const t of keys) {
        const el = this.items.get(t)
        if (!el) continue
        const want: Element | null = prev ? prev.nextElementSibling : l.el.firstElementChild
        if (want !== el) l.el.insertBefore(el, want)
        prev = el
      }
    }
    for (const [t, el] of this.items) {
      el.toggleAttribute("data-moving", this.transfer.moving(st, t))
      el.toggleAttribute("data-dragging", this.transfer.dragging(st, t))
    }
  }
  /** the drop: write both collections, fire the lists' events, put focus on the item in its new list */
  commit(value: Record<string, string[]>, details: any): boolean {
    const { r } = this
    const to = this.lists.get(details.to)
    const from = this.lists.get(details.from)
    if (!to || !from) return false
    const j = to.g.jot()
    const moved = splitT(details.key)
    const row = ((r.store.get(from.coll) as any[]) ?? []).find((x) => String(x?.id) === moved.key)
    const payload = { item: row, from: from.coll, to: to.coll, index: details.index }
    const nodes = [to.g.jot(), from.g.jot()].filter((x, i, a): x is Jot => !!x && a.findIndex((y) => y?.n === x.n) === i)
    if (!this.approved && nodes.some((x) => x.r.hasBefore(x.n))) {
      const key = details.key
      void Promise.all(nodes.map((x) => x.r.fire(x.n, x.ctx, payload))).then((oks) => {
        if (!oks.every(Boolean)) return
        this.approved = true
        try {
          this.transfer.move(key, details.to, details.index)
        } finally {
          this.approved = false
        }
      })
      return false
    }
    const hadFocus = this.items.get(details.key)?.contains(document.activeElement) ?? false
    const byT = new Map<string, any>()
    for (const [name, l] of this.lists) for (const x of (r.store.get(l.coll) as any[]) ?? []) byT.set(tkey(name, String(x?.id)), x)
    let newKey = moved.key
    for (const [name, keys] of Object.entries(value)) {
      const l = this.lists.get(name)
      if (!l) continue
      const all = ((r.store.get(l.coll) as any[]) ?? []) as any[]
      const shown = new Set(orderOf(l.g))
      const ids = new Set<string>()
      const rows = keys
        .map((t) => {
          let x = byT.get(t)
          if (!x) return undefined
          const { list } = splitT(t)
          // an id the list already has gets a fresh one (auto ids like r0 repeat across collections)
          if (list !== name && all.some((y) => String(y?.id) === String(x.id))) {
            let id = `${x.id}-${name}`
            while (all.some((y) => String(y?.id) === id) || ids.has(id)) id += "'"
            x = { ...x, id }
            if (t === details.key) newKey = id
          }
          ids.add(String(x.id))
          return x
        })
        .filter(Boolean)
      // rows the list doesn't show (filtered) keep their place after the shown ones
      const next = [...rows, ...all.filter((x) => !shown.has(String(x?.id)) && !ids.has(String(x?.id)))]
      if (!sameList(next.map((x) => String(x?.id)), all.map((x) => String(x?.id)))) r.setState(l.coll, next)
    }
    this.context.store.set({ lists: value })
    // after the collections re-render, the item is a new element in its list: focus follows it
    const target = to
    const focusNew = (n: number) => {
      const el = itemEl(target.g, newKey)
      if (el) {
        if (hadFocus || document.activeElement === document.body) target.g.focus.focus(newKey)
      } else if (n > 0) requestAnimationFrame(() => focusNew(n - 1))
    }
    queueMicrotask(() => focusNew(4))
    if (!this.approved) for (const x of nodes) void x.r.fire(x.n, x.ctx, payload)
    void j
    return true
  }
}

function boardFor(r: WebRenderer, name: string): Board {
  const k = `transfer:${name}`
  let b = r.shared.get(k) as Board | undefined
  if (!b) {
    b = new Board(r)
    r.shared.set(k, b)
  }
  return b
}

registerGroupTrait({
  name: "transfer",
  priority: 5,
  setup(g) {
    const board = () => {
      const j = g.jot()
      if (!j || !j.n.bind || !g.has("transfer")) return undefined
      return boardFor(j.r, String(propOf(g, "group") ?? "board"))
    }
    const listName = () => g.jot()?.n.bind ?? ""
    const tk = (el: HTMLElement, key: string) => (el.dataset.tkey ??= tkey(listName(), key))
    const claimsSpace = () => SELECTS.some(g.has) || !!(g.peers.typeahead as any)?.typeahead?.active?.()
    const claimsEnter = () => SELECTS.some(g.has) || g.has("editable")
    return {
      carrying: () => !!board()?.carrying(),
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        const b = board()
        if (!b) return false
        const t = tk(el, key)
        if (b.carrying()) return b.transfer.keydown(event, t)
        if (event.altKey && !mods(event) && ARROWS.includes(event.key)) {
          event.preventDefault()
          const shown = b.transfer.lists(b.context.store.get()) as Record<string, string[]>
          const list = Object.keys(shown).find((l) => shown[l].includes(t)) ?? listName()
          const at = shown[list]?.indexOf(t) ?? 0
          const order = b.order()
          const horizontal = g.orientation() === "horizontal"
          const along = horizontal ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"]
          if (along.includes(event.key)) {
            const i = at + (event.key === along[0] ? -1 : 1)
            if (i >= 0 && i < (shown[list]?.length ?? 0)) b.transfer.move(t, list, i)
          } else {
            const li = order.indexOf(list) + (event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1)
            const dest = order[li]
            if (dest) b.transfer.move(t, dest, Math.min(at, shown[dest]?.length ?? 0))
          }
          return true
        }
        if ((event.key === " " && !claimsSpace()) || (event.key === "Enter" && !claimsEnter())) return b.transfer.keydown(event, t)
        return false
      },
      pointerdown(event: PointerEvent, key: string, el: HTMLElement) {
        const b = board()
        if (!b || g.has("swipe")) return false
        b.transfer.pointerdown(event, tk(el, key))
        return true
      },
      /** start a drag (the swipe module calls this once a press turns out to be vertical) */
      drag(event: PointerEvent, key: string, el: HTMLElement) {
        board()?.transfer.pointerdown(event, tk(el, key))
      },
      itemBind(el: HTMLElement, part: any) {
        const b = board()
        if (!b) return
        const t = tk(el, part.key)
        b.items.set(t, el)
        const stop = b.transfer.bindItem(el, t)
        return () => {
          stop()
          if (b.items.get(t) === el) b.items.delete(t)
        }
      },
      rootBind(el: HTMLElement) {
        const b = board()
        const j = g.jot()
        if (!b || !j?.n.bind) return
        const name = j.n.bind
        el.dataset.transfer = String(propOf(g, "group") ?? "board")
        b.lists.set(name, { g, el, coll: j.n.bind })
        const stopList = b.transfer.bindList(el, name)
        b.sync()
        const off = g.context.store.subscribe(() => {
          if (b.carrying()) b.arrange()
          else b.sync()
        })
        return () => {
          off()
          stopList()
          if (b.lists.get(name)?.el === el) b.lists.delete(name)
        }
      },
    }
  },
})

// ------------------------------------------------------------------ +autoscroll (createAutoScroll)

registerGroupTrait({
  name: "autoscroll",
  // on by default for +sortable (and +transfer, through createTransfer)
  aliases: ["sortable"],
  priority: 61,
  setup(g) {
    return {
      rootAttrs: () => (g.has("autoscroll") || g.has("sortable") ? { "data-autoscroll": "" } : {}),
      // +sortable's drag (core createReorder, without a preview) doesn't scroll: follow it here
      rootBind(root: HTMLElement) {
        if (!g.has("sortable")) return
        let at: { x: number; y: number; id: number; target: Element } | null = null
        const scroll = createAutoScroll({
          edge: numProp(g, "edge", 48),
          speed: numProp(g, "speed", 18),
          // the pointer didn't move but the list did: let the drag find its slot again
          onScroll: () => {
            if (!at) return
            at.target.dispatchEvent(new PointerEvent("pointermove", { clientX: at.x, clientY: at.y, pointerId: at.id, isPrimary: true, bubbles: true, composed: true, buttons: 1 }))
          },
        })
        const move = (e: PointerEvent) => {
          if (!at || e.pointerId !== at.id || !e.isTrusted) return
          at.x = e.clientX
          at.y = e.clientY
          if (g.context.store.get().moving) scroll.update(e.clientX, e.clientY)
        }
        const end = (e: PointerEvent) => {
          if (at && e.pointerId !== at.id) return
          at = null
          scroll.stop()
          off()
        }
        const off = () => {
          document.removeEventListener("pointermove", move, true)
          document.removeEventListener("pointerup", end, true)
          document.removeEventListener("pointercancel", end, true)
        }
        const down = (e: PointerEvent) => {
          if (e.button !== 0 || !(e.target as Element).closest?.("jot-item")) return
          at = { x: e.clientX, y: e.clientY, id: e.pointerId, target: e.target as Element }
          document.addEventListener("pointermove", move, true)
          document.addEventListener("pointerup", end, true)
          document.addEventListener("pointercancel", end, true)
        }
        root.addEventListener("pointerdown", down, true)
        return () => {
          root.removeEventListener("pointerdown", down, true)
          off()
          scroll.stop()
        }
      },
      /** a scroller for one drag, or undefined when the group didn't ask for it */
      scroller: (onScroll?: () => void) => (g.has("autoscroll") ? createAutoScroll({ edge: numProp(g, "edge", 48), speed: numProp(g, "speed", 18), onScroll }) : undefined),
    }
  },
})

// ------------------------------------------------------------------ +lasso (createLasso)

registerGroupTrait({
  name: "lasso",
  priority: 16,
  state: () => ({ lasso: null as any }),
  setup(g) {
    const lasso = createLasso(g.context, {
      slot: "item",
      draft: "lasso",
      selected: () => g.context.store.get().selected ?? [],
      set: (keys: string[], details: any) => !!(g.peers.select as any)?.setKeys?.([...keys], details),
    } as any) as any
    return {
      lasso,
      rootAttrs: () => (g.has("lasso") ? { "data-lassos": "" } : {}),
      rootBind(root: HTMLElement) {
        if (!g.has("lasso")) return
        const rect = h("div", "jot-lasso")
        rect.setAttribute("aria-hidden", "true")
        let stopRect: (() => void) | undefined
        const onState = () => {
          const st = g.context.store.get()
          if (st.lasso) {
            stopRect ??= keepChild(root, rect)
            // drawn in the list's content, where it stood at the press
            rect.setAttribute("style", `${lasso.style(st)};translate:${rect.dataset.x0 ?? 0}px ${rect.dataset.y0 ?? 0}px`)
          } else if (stopRect) {
            stopRect()
            stopRect = undefined
          }
          for (const it of g.focus.items()) it.el.toggleAttribute("data-lassoed", !!st.lasso && lasso.touches(st, it.key))
        }
        const off = g.context.store.subscribe(onState)
        const onItem = (t: EventTarget | null) => !!(t as HTMLElement)?.closest?.("jot-item")
        const down = (e: PointerEvent) => {
          if (e.button !== 0 || onItem(e.target) || (e.target as HTMLElement).closest(".jot-stick-jump")) return
          rect.dataset.y0 = String(root.scrollTop)
          rect.dataset.x0 = String(root.scrollLeft)
          lasso.pointerdown(e, root)
          const scroll = (g.peers.autoscroll as any)?.scroller?.(() => again())
          if (!scroll) return
          // the lasso measures once, in the list's place at the press; when the list scrolls under it,
          // the pointer is fed to it shifted by how far the list has gone
          const s0 = { x: root.scrollLeft, y: root.scrollTop }
          const at = { x: e.clientX, y: e.clientY }
          const feed = () =>
            document.dispatchEvent(
              new PointerEvent("pointermove", { clientX: at.x + root.scrollLeft - s0.x, clientY: at.y + root.scrollTop - s0.y, pointerId: e.pointerId, isPrimary: true, bubbles: true, buttons: 1 }),
            )
          const again = () => feed()
          const move = (m: PointerEvent) => {
            if (!m.isTrusted || m.pointerId !== e.pointerId) return
            at.x = m.clientX
            at.y = m.clientY
            scroll.update(m.clientX, m.clientY)
            if (root.scrollTop !== s0.y || root.scrollLeft !== s0.x) {
              m.stopPropagation()
              feed()
            }
          }
          const end = () => {
            scroll.stop()
            window.removeEventListener("pointermove", move, true)
            window.removeEventListener("pointerup", end, true)
            window.removeEventListener("pointercancel", end, true)
          }
          window.addEventListener("pointermove", move, true)
          window.addEventListener("pointerup", end, true)
          window.addEventListener("pointercancel", end, true)
        }
        // a plain click on empty space clears (the click after a drag is swallowed)
        const click = (e: MouseEvent) => {
          if (e.target === root && !e.shiftKey && (g.context.store.get().selected ?? []).length) (g.peers.select as any)?.setKeys?.([], { reason: "lasso", event: e })
        }
        root.addEventListener("pointerdown", down)
        root.addEventListener("click", click)
        return () => {
          off()
          stopRect?.()
          root.removeEventListener("pointerdown", down)
          root.removeEventListener("click", click)
        }
      },
    }
  },
})

// ------------------------------------------------------------------ +virtual (createVirtualizer)

type VirtualRec = {
  v: any
  win: (all: any[]) => any[]
  keyIndex: () => Map<string, number>
  keys: () => string[]
}

/** The renderer draws a node's items through itemsOf; a virtual list narrows them to its window. */
function windowHook(r: WebRenderer): Map<string, VirtualRec> {
  const anyR = r as any
  if (!anyR.__jotWindows) {
    const windows = new Map<string, VirtualRec>()
    anyR.__jotWindows = windows
    const base = r.itemsOf.bind(r)
    anyR.itemsOf = (n: IRNode, ctx: Ctx) => {
      const all = base(n, ctx)
      const w = windows.get(ctx.prefix + n.key)
      return w && n.traits.includes("virtual") ? w.win(all) : all
    }
  }
  return anyR.__jotWindows
}

const virtualOf = (g: GroupSetup): VirtualRec | undefined => {
  const j = g.jot()
  return j ? ((j.r as any).__jotWindows as Map<string, VirtualRec> | undefined)?.get(j.ctx.prefix + j.n.key) : undefined
}

registerElementTrait("virtual", {
  attach({ el, n, ctx, r, entry }) {
    if (!n.bind) return
    const windows = windowHook(r)
    const id = ctx.prefix + n.key
    const est = (() => {
      const v = Number(evalValue(n.props.row, r.scope(ctx)))
      return Number.isFinite(v) && v > 0 ? v : 41
    })()
    let rowsCache: any[] = []
    let idx = new Map<string, number>()
    const rows = () => {
      const now = r.rows(entry.node)
      if (now !== rowsCache) {
        rowsCache = now
        idx = new Map(now.map((x, i) => [String(x?.id ?? i), i]))
      }
      return rowsCache
    }
    let focused: number | null = null
    const v = createVirtualizer({
      count: () => rows().length,
      estimate: () => est,
      key: (i: number) => String(rows()[i]?.id ?? i),
      overscan: 6,
      keep: () => (focused === null ? [] : [focused]),
    }) as any
    const place = () => {
      el.style.setProperty("--virtual-size", `${v.size()}px`)
      const at = new Map<number, number>((v.items() as any[]).map((it) => [it.index, it.start]))
      for (const li of Array.from(el.children) as HTMLElement[]) {
        const k = li.getAttribute("value")
        if (k === null) continue
        const i = idx.get(k)
        const start = i === undefined ? undefined : at.get(i)
        if (start !== undefined) li.style.setProperty("--virtual-y", `${start}px`)
      }
    }
    const rec: VirtualRec = {
      v,
      keys: () => rows().map((x, i) => String(x?.id ?? i)),
      keyIndex: () => (rows(), idx),
      win(all) {
        rows()
        const items = v.items() as any[]
        queueMicrotask(place)
        // before the scroller is measured, a first screenful
        if (!items.length) return all.slice(0, Math.min(all.length, 24))
        return items.map((it) => all[it.index]).filter(Boolean)
      },
    }
    windows.set(id, rec)
    el.dataset.virtual = ""
    // the group's value is every key (selection ranges, select-all and reorder see unrendered rows); the
    // element upgrades its own properties when it connects, so this goes on once it has
    const keepAllKeys = () => {
      let proto: any = Object.getPrototypeOf(el)
      let desc: PropertyDescriptor | undefined
      while (proto && !(desc = Object.getOwnPropertyDescriptor(proto, "value"))) proto = Object.getPrototypeOf(proto)
      if (!desc?.set || Object.getOwnPropertyDescriptor(el, "value")) return
      const set = desc.set
      const get = desc.get
      Object.defineProperty(el, "value", { configurable: true, get: () => get?.call(el), set: () => set.call(el, rec.keys()) })
      ;(el as any).value = rec.keys()
    }
    const offFocus = (() => {
      const f = (e: FocusEvent) => {
        const li = (e.target as HTMLElement).closest?.("jot-item")
        const k = li?.getAttribute("value")
        focused = k ? (idx.get(k) ?? null) : focused
      }
      el.addEventListener("focusin", f)
      return () => el.removeEventListener("focusin", f)
    })()
    const off = v.subscribe(() => {
      if (!el.isConnected) return
      // the renderer moves rows into place one by one; a moved row loses focus, so it gets it back
      const had = document.activeElement as HTMLElement | null
      r.reconcileItems(entry, entry.node, ctx)
      place()
      if (had && had !== document.activeElement && had.isConnected && el.contains(had)) had.focus({ preventScroll: true })
    })
    let disconnect: (() => void) | undefined
    const connect = () => {
      if (disconnect) return
      if (!el.isConnected) return void requestAnimationFrame(connect)
      keepAllKeys()
      disconnect = v.connect(el)
    }
    queueMicrotask(connect)
    // the collection changed (rows added, removed, sorted): read it again
    const offStore = r.store.subscribe((changed) => {
      if (changed.has(n.bind!)) queueMicrotask(() => v.refresh())
    })
    return () => {
      off()
      offStore()
      offFocus()
      disconnect?.()
      if (windows.get(id) === rec) windows.delete(id)
    }
  },
})

registerGroupTrait({
  name: "virtual",
  priority: 46,
  setup(g) {
    /** focus a row by index, scrolling it in (and waiting for it to render) when it isn't */
    const reach = (i: number) => {
      const rec = virtualOf(g)
      if (!rec) return
      const keys = rec.keys()
      const key = keys[Math.max(0, Math.min(keys.length - 1, i))]
      if (key === undefined) return
      const el = itemEl(g, key)
      if (el) return void focusKey(g, key)
      rec.v.scrollToIndex(i, { align: "auto" })
      let tries = 12
      const wait = () => {
        if (itemEl(g, key)) focusKey(g, key)
        else if (tries-- > 0) requestAnimationFrame(wait)
      }
      requestAnimationFrame(wait)
    }
    const nav = (event: KeyboardEvent, _el: HTMLElement, key: string): Nav | undefined => {
      const rec = virtualOf(g)
      if (!rec || !vertical(g) || event.altKey || !["ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) return undefined
      const keys = rec.keys()
      const i = rec.keyIndex().get(key) ?? 0
      const root = rootOf(g)
      const page = Math.max(1, Math.floor((root?.clientHeight ?? 400) / Math.max(1, itemEl(g, key)?.offsetHeight ?? 40)) - 1)
      const loop = propOf(g, "loop") !== false && !event.shiftKey
      let to = i
      if (event.key === "ArrowUp") to = i > 0 ? i - 1 : loop ? keys.length - 1 : 0
      else if (event.key === "ArrowDown") to = i < keys.length - 1 ? i + 1 : loop ? 0 : i
      else if (event.key === "Home") to = 0
      else if (event.key === "End") to = keys.length - 1
      else if (event.key === "PageUp") to = Math.max(0, i - page)
      else if (event.key === "PageDown") to = Math.min(keys.length - 1, i + page)
      event.preventDefault()
      reach(to)
      return { key: keys[to], from: key }
    }
    return {
      nav,
      reach,
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (!g.has("virtual") || g.has("grid") || g.has("spatial") || g.has("wheel")) return false
        return nav(event, el, key) !== undefined
      },
      // where a row sits among all of them, rendered or not: a grid's rows say it with aria-rowindex (and the grid
      // its aria-rowcount), an option or a listitem with aria-posinset of aria-setsize
      itemAttrs(state: any, part: any) {
        const rec = g.has("virtual") ? virtualOf(g) : undefined
        if (!rec) return {}
        const i = rec.keyIndex().get(part.key)
        const at = i === undefined ? undefined : String(i + 1)
        if (part.api?.shape?.(state) === "grid") return { "aria-rowindex": at }
        return { "aria-setsize": String(rec.keys().length), "aria-posinset": at }
      },
      rootAttrs(state: any, part: any) {
        const rec = g.has("virtual") ? virtualOf(g) : undefined
        if (!rec || part.api?.shape?.(state) !== "grid") return {}
        return { "aria-rowcount": String(rec.keys().length) }
      },
      itemBind(el: HTMLElement, part: any) {
        const rec = g.has("virtual") ? virtualOf(g) : undefined
        if (!rec) return
        const i = rec.keyIndex().get(part.key)
        return i === undefined ? undefined : rec.v.measure(i, el)
      },
    }
  },
})

// ------------------------------------------------------------------ +stick (createStickToBottom)

registerGroupTrait({
  name: "stick",
  // before the focus models: their keys call preventDefault, which hides them from the log's own key intent
  priority: 8,
  setup(g) {
    let stb: any
    return {
      // ArrowUp, PageUp and Home move focus up the list and scroll it: that's the reader scrolling up, so the log
      // lets go before the rows change (createStickToBottom's own keydown intent skips keys a widget inside handled,
      // and a +virtual list redraws its window before the scroll event, which would read as growth to follow)
      keydown(event: KeyboardEvent) {
        if (!g.has("stick") || !stb || event.altKey || mods(event)) return false
        if (["ArrowUp", "PageUp", "Home"].includes(event.key) && !carrying(g, g.focus.current() ?? "")) stb.release()
        return false
      },
      rootBind(el: HTMLElement) {
        if (!g.has("stick")) return
        el.dataset.stick = ""
        stb = createStickToBottom({ threshold: 24 }) as any
        const jump = h("button", "jot-btn jot-stick-jump")
        jump.type = "button"
        jump.append(icon("chevron", 14), h("span", "jot-btn-label", "Jump to latest"))
        jump.setAttribute("data-no-drag", "")
        // the pointer's way back (a listbox holds only options): keys use End, which scrolls and follows again
        jump.setAttribute("aria-hidden", "true")
        jump.tabIndex = -1
        jump.hidden = true
        jump.addEventListener("click", () => {
          stb.scrollToBottom({ behavior: "smooth" })
          // focus goes to the newest row, so the keyboard carries on from there
          const items = g.focus.items()
          const last = items[items.length - 1]
          if (last && el.contains(document.activeElement)) g.focus.focus(last.key)
        })
        const show = () => {
          const s = stb.get()
          jump.hidden = s.following || s.atBottom
          jump.toggleAttribute("data-unseen", !!s.unseen)
          jump.querySelector(".jot-btn-label")!.textContent = s.unseen ? "New messages" : "Jump to latest"
        }
        const stopKeep = keepChild(el, jump)
        const off = stb.subscribe(show)
        // a log reads out what arrives at its end (the list stays a listbox you can walk)
        let seen = new Set(orderOf(g))
        const offRows = g.context.store.subscribe(() => {
          const order = orderOf(g)
          const fresh = order.filter((k) => !seen.has(k))
          if (fresh.length && fresh.length < 6 && seen.size) {
            const last = fresh[fresh.length - 1]
            if (order.indexOf(last) === order.length - 1) announce(g.labelOf(last), { priority: "polite" })
          }
          seen = new Set(order)
        })
        let disconnect: (() => void) | undefined
        const connect = () => {
          if (!el.isConnected) return void requestAnimationFrame(connect)
          disconnect = stb.connect(el)
          show()
        }
        connect()
        return () => {
          off()
          offRows()
          disconnect?.()
          stopKeep()
          stb = undefined
        }
      },
    }
  },
})

// ------------------------------------------------------------------ +wheel (bindScrollPicker)

registerGroupTrait({
  name: "wheel",
  priority: 40,
  setup(g) {
    const pick = (key: string, event: Event | undefined, reason: string) => (g.peers.select as any)?.pick?.(key, event, reason)
    return {
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (!g.has("wheel") || event.altKey || mods(event)) return false
        const horizontal = g.orientation() === "horizontal"
        const back = horizontal ? "ArrowLeft" : "ArrowUp"
        const fwd = horizontal ? "ArrowRight" : "ArrowDown"
        if (![back, fwd, "Home", "End", " ", "Enter"].includes(event.key)) return false
        const order = g.focus.items().map((i) => i.key)
        const i = order.indexOf(key)
        let to = i
        if (event.key === back) to = Math.max(0, i - 1)
        else if (event.key === fwd) to = Math.min(order.length - 1, i + 1)
        else if (event.key === "Home") to = 0
        else if (event.key === "End") to = order.length - 1
        event.preventDefault()
        const k = order[to]
        if (k === undefined) return true
        pick(k, event, "list-navigation")
        // the wheel glides there; focus follows without a jump of its own
        itemEl(g, k)?.focus({ preventScroll: true })
        g.context.store.set({ focused: k })
        void el
        return true
      },
      rootBind(el: HTMLElement) {
        if (!g.has("wheel")) return
        el.dataset.wheel = ""
        let stop: (() => void) | undefined
        const bind = () => {
          if (!el.isConnected) return void requestAnimationFrame(bind)
          stop = bindScrollPicker(el, {
            orientation: g.orientation() === "horizontal" ? "horizontal" : "vertical",
            onSelect: (_i: number, d: any) => {
              const k = d.element?.getAttribute("value")
              if (k !== null && k !== undefined) {
                pick(k, d.event, d.event?.type === "keydown" ? "list-navigation" : "scroll")
                if (!el.contains(document.activeElement)) g.context.store.set({ focused: k })
              }
            },
          })
        }
        bind()
        return () => stop?.()
      },
      itemBind(el: HTMLElement, part: any) {
        if (!g.has("wheel")) return
        // a click on an option picks it (the picker glides there)
        const click = (e: MouseEvent) => pick(part.key, e, "item-press")
        el.addEventListener("click", click)
        return () => el.removeEventListener("click", click)
      },
    }
  },
})

// ------------------------------------------------------------------ +swipe (createSwipeActions)

/** The template nodes that are swipe actions: `row > actions` containers and `button … swipe` (by side). */
function actionNodes(nodes: IRNode[]): { node: IRNode; side: "start" | "end" }[] {
  const out: { node: IRNode; side: "start" | "end" }[] = []
  const walk = (list: IRNode[]) => {
    for (const c of list) {
      const part = c.parts.actions
      if (part) {
        out.push({ node: c, side: part.placement === "start" || part.placement === "left" ? "start" : "end" })
        continue
      }
      const flag = c.options?.includes("swipe") || c.props.swipe !== undefined
      if (flag) {
        out.push({ node: c, side: c.props.swipe === "start" || c.options?.includes("start") ? "start" : "end" })
        continue
      }
      walk(c.children)
    }
  }
  walk(nodes)
  return out
}

registerGroupTrait({
  name: "swipe",
  priority: 2,
  state: () => ({ swiped: null as any, swipe: null as any }),
  setup(g) {
    const trays = new Map<string, { item: HTMLElement; start: HTMLElement; end: HTMLElement; reals: Record<"start" | "end", HTMLButtonElement[]> }>()
    const templateFor = (key: string) => {
      const j = g.jot()
      if (!j) return []
      return j.n.bind ? j.n.children : j.n.children.filter((c) => c.key === key)
    }
    /** mirror the item's action buttons into its trays (the real ones stay put, hidden, and fire with the row) */
    const fill = (key: string) => {
      const t = trays.get(key)
      if (!t) return
      for (const side of ["start", "end"] as const) {
        t.reals[side] = []
        t[side].replaceChildren()
      }
      for (const { node, side } of actionNodes(templateFor(key))) {
        for (const src of partsIn(t.item, node)) {
          src.dataset.swipeSrc = ""
          const reals = (src.matches("button") ? [src] : Array.from(src.querySelectorAll("button"))) as HTMLButtonElement[]
          for (const real of reals) {
            const b = real.cloneNode(true) as HTMLButtonElement
            for (const a of ["data-key", "id", "data-swipe-src", "data-type", "aria-describedby"]) b.removeAttribute(a)
            b.classList.add("jot-swipe-action")
            b.tabIndex = -1
            // the tone and variant live on the node's outer element (a tooltip wraps icon-only buttons)
            const outer = real.closest<HTMLElement>("[data-key]")
            for (const a of ["data-tone", "data-variant", "data-size"]) {
              const v = outer?.getAttribute(a)
              if (v && !b.hasAttribute(a)) b.setAttribute(a, v)
            }
            if (outer && outer !== real && outer.style.cssText) b.style.cssText += outer.style.cssText
            b.addEventListener("click", (e) => {
              e.stopPropagation()
              swipe.close({ focus: true })
              real.click()
            })
            t[side].append(b)
            t.reals[side].push(real)
          }
        }
      }
      for (const side of ["start", "end"] as const) t[side].hidden = !t.reals[side].length
    }
    const swipe = createSwipeActions(g.context, {
      key: "swiped",
      draft: "swipe",
      fullSwipe: () => numProp(g, "full", 0.6),
      disabled: (key: string) => {
        const t = trays.get(key)
        return !t || (!t.reals.start.length && !t.reals.end.length)
      },
      onFullSwipe: (key: string, side: "start" | "end") => {
        const real = trays.get(key)?.reals[side][0]
        if (!real) return false
        // after the drag's swallowed click (it forgets on a timeout), so this one counts
        setTimeout(() => setTimeout(() => real.click()))
        return true
      },
    } as any) as any
    const paint = (key: string) => {
      const t = trays.get(key)
      if (!t) return
      const st = g.context.store.get()
      const body = t.item.querySelector<HTMLElement>(":scope > .jot-item-body")
      const c = swipe.contentAttrs(st, key)
      const x = swipe.offset(st, key)
      for (const el of [body, t.item]) {
        if (!el) continue
        el.style.setProperty("--swipe-x", `${x}px`)
        el.toggleAttribute("data-swiping", c["data-swiping"] !== undefined)
        el.toggleAttribute("data-full", c["data-full"] !== undefined)
        if (c["data-swipe"]) el.setAttribute("data-swipe", c["data-swipe"])
        else el.removeAttribute("data-swipe")
      }
      for (const side of ["start", "end"] as const) {
        const a = swipe.actionsAttrs(st, key, side)
        t[side].toggleAttribute("inert", a.inert !== undefined)
      }
    }
    /** a press that turns out vertical goes to the carrier (sortable or transfer) */
    const arbitrate = (event: PointerEvent, key: string, el: HTMLElement) => {
      const carrier = g.has("transfer") ? "transfer" : g.has("sortable") ? "sortable" : null
      if (!carrier) return
      const x0 = event.clientX
      const y0 = event.clientY
      const move = (m: PointerEvent) => {
        const dx = Math.abs(m.clientX - x0)
        const dy = Math.abs(m.clientY - y0)
        if (dx < 5 && dy < 5) return
        end()
        if (dy >= dx) {
          if (carrier === "transfer") (g.peers.transfer as any)?.drag?.(event, key, el)
          else (g.peers.sortable as any)?.reorder?.pointerdown(event, key)
        }
      }
      const end = () => {
        window.removeEventListener("pointermove", move, true)
        window.removeEventListener("pointerup", end, true)
        window.removeEventListener("pointercancel", end, true)
      }
      window.addEventListener("pointermove", move, true)
      window.addEventListener("pointerup", end, true)
      window.addEventListener("pointercancel", end, true)
    }
    return {
      swipe,
      keydown(event: KeyboardEvent, _el: HTMLElement, key: string) {
        if (!g.has("swipe")) return false
        const t = event.target as HTMLElement
        if (t.closest(".jot-swipe-tray")) {
          swipe.keydown(event, key)
          return true
        }
        if (carrying(g, key)) return false
        if (event.key === "Escape" && swipe.open()) {
          event.preventDefault()
          swipe.close({ focus: true })
          return true
        }
        if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && vertical(g)) {
          fill(key)
          return swipe.keydown(event, key)
        }
        return false
      },
      pointerdown(event: PointerEvent, key: string, el: HTMLElement) {
        if (!g.has("swipe") || event.button !== 0) return false
        fill(key)
        if (vertical(g)) swipe.pointerdown(event, key, el)
        arbitrate(event, key, el)
        return true
      },
      rootAttrs() {
        return g.has("swipe") ? { "data-swipe-list": "" } : {}
      },
      itemBind(el: HTMLElement, part: any) {
        if (!g.has("swipe")) return
        const key = part.key as string
        const start = h("div", "jot-swipe-tray")
        const end = h("div", "jot-swipe-tray")
        start.dataset.side = "start"
        end.dataset.side = "end"
        for (const tr of [start, end]) {
          tr.setAttribute("role", "group")
          tr.setAttribute("aria-label", "Actions")
        }
        el.append(start, end)
        trays.set(key, { item: el, start, end, reals: { start: [], end: [] } })
        fill(key)
        const stops = [swipe.bindRow(el, key), swipe.bindActions(start, key, "start"), swipe.bindActions(end, key, "end")]
        paint(key)
        const off = g.context.store.subscribe(() => paint(key))
        return () => {
          off()
          stops.forEach((s) => s())
          start.remove()
          end.remove()
          if (trays.get(key)?.item === el) trays.delete(key)
          if (swipe.open()?.key === key) swipe.close()
        }
      },
    }
  },
})

// ------------------------------------------------------------------ +editable (createInlineEdit)

/** The field an item edits: `field:`, else the first `^field` its template shows. */
function editField(j: Jot | undefined): { field: string; node?: IRNode } | undefined {
  if (!j?.n.bind) return undefined
  const named = evalValue(j.n.props.field, j.r.scope(j.ctx))
  let found: IRNode | undefined
  const walk = (list: IRNode[]) => {
    for (const c of list) {
      if (found) return
      const e = c.text ?? c.value
      const f = e?.k === "field" ? e.name : e?.k === "tpl" ? (e.parts.find((p) => typeof p !== "string" && p.k === "field") as any)?.name : undefined
      if (f && (!named || f === named) && c.type !== "button") found = c
      else walk(c.children)
    }
  }
  walk(j.n.children)
  const field = typeof named === "string" && named ? named : found ? ((found.text ?? found.value) as any).name ?? (((found.text ?? found.value) as any).parts?.find((p: any) => typeof p !== "string" && p.k === "field")?.name as string) : undefined
  return field ? { field, node: found } : undefined
}

registerGroupTrait({
  name: "editable",
  priority: 12,
  state: () => ({ editing: null as string | null }),
  setup(g) {
    const rowOf = (key: string) => {
      const j = g.jot()
      return j?.n.bind ? ((j.r.store.get(j.n.bind) as any[]) ?? []).find((x) => String(x?.id) === key) : undefined
    }
    const write = (key: string, field: string, text: string) => {
      const j = g.jot()
      if (!j?.n.bind) return
      const list = (j.r.store.get(j.n.bind) as any[]) ?? []
      j.r.setState(
        j.n.bind,
        list.map((x) => (String(x?.id) === key ? { ...x, [field]: text } : x)),
      )
    }
    const edit = createInlineEdit(g.context, {
      key: "editing",
      value: (key: string) => {
        const f = editField(g.jot())
        return f ? String(rowOf(key)?.[f.field] ?? "") : ""
      },
      disabled: (key: string) => !g.has("editable") || !editField(g.jot()) || !rowOf(key),
      commit: (key: string, text: string) => {
        const j = g.jot()
        const f = editField(j)
        if (!j || !f) return false
        const value = text.trim()
        if (!value) return false
        const payload = { id: key, field: f.field, value, item: { ...rowOf(key), [f.field]: value } }
        if (j.r.hasBefore(j.n)) {
          void g.fire(payload).then((ok) => ok && write(key, f.field, value))
          return true
        }
        write(key, f.field, value)
        void g.fire(payload)
        return true
      },
    } as any) as any
    return {
      edit,
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (!g.has("editable") || event.target !== el || carrying(g, key)) return false
        if ((event.key === "Enter" || event.key === "F2") && !mods(event) && !event.altKey && !event.shiftKey) return edit.keydown(event, key)
        return false
      },
      itemBind(el: HTMLElement, part: any) {
        if (!g.has("editable")) return
        const dbl = (e: MouseEvent) => {
          if ((e.target as HTMLElement).closest("button, a, input, .jot-swipe-tray")) return
          edit.dblclick(e, part.key)
        }
        el.addEventListener("dblclick", dbl)
        return () => el.removeEventListener("dblclick", dbl)
      },
      rootBind(root: HTMLElement) {
        if (!g.has("editable")) return
        let open: { key: string; input: HTMLInputElement; hidden?: HTMLElement; stop: () => void } | null = null
        const close = () => {
          if (!open) return
          const o = open
          open = null
          o.stop()
          o.input.remove()
          if (o.hidden) o.hidden.style.visibility = ""
        }
        const onState = () => {
          const key = edit.editing(g.context.store.get())
          if (open && open.key === key) return
          close()
          if (!key) return
          const item = itemEl(g, key)
          if (!item) return
          const f = editField(g.jot())
          const shown = f?.node ? partsIn(item, f.node)[0] : undefined
          const input = h("input", "jot-inline-input")
          input.type = "text"
          input.setAttribute("aria-label", `Edit ${f?.field ?? "item"}`)
          input.setAttribute("data-no-drag", "")
          // over the text it replaces (the item's own layout doesn't move)
          const ib = item.getBoundingClientRect()
          const tb = (shown ?? item).getBoundingClientRect()
          input.style.left = `${tb.left - ib.left - 5}px`
          input.style.top = `${tb.top - ib.top + tb.height / 2}px`
          input.style.width = `${Math.max(120, (shown ? ib.right - tb.left - 12 : ib.width - 24))}px`
          if (shown) {
            const cs = getComputedStyle(shown)
            input.style.font = cs.font
          }
          input.addEventListener("keydown", (e) => {
            edit.inputKeydown(e)
            e.stopPropagation()
          })
          input.addEventListener("focusout", (e) => {
            if (!edit.end("focus-out", e)) edit.cancel()
          })
          input.addEventListener("pointerdown", (e) => e.stopPropagation())
          item.append(input)
          if (shown) shown.style.visibility = "hidden"
          const stop = edit.bindInput(input)
          open = { key, input, hidden: shown, stop }
        }
        const off = g.context.store.subscribe(onState)
        void root
        return () => {
          off()
          close()
        }
      },
    }
  },
})

// ------------------------------------------------------------------ +recover (createFocusRecovery), on in every group

registerGroupTrait({
  name: "recover",
  // every group trait turns it on (`recover:false` turns it off)
  get aliases() {
    return registeredTraits().group.filter((t) => t !== "recover" && !t.startsWith("__"))
  },
  priority: 70,
  setup(g) {
    let snapshot: string[] = []
    const recovery = createFocusRecovery({
      fallback: (lost: any) => {
        // an item that moved (to another list, to a new place) wasn't lost
        if (lost.el.isConnected) return null
        const items = g.focus.items()
        if (!items.length) return null
        const here = new Map(items.map((i) => [i.key, i.el]))
        const at = snapshot.indexOf(lost.key)
        let key: string | undefined
        if (at >= 0) {
          for (let i = at + 1; i < snapshot.length && !key; i++) if (here.has(snapshot[i])) key = snapshot[i]
          for (let i = at - 1; i >= 0 && !key; i--) if (here.has(snapshot[i])) key = snapshot[i]
        }
        key ??= items[0].key
        g.focus.focus(key)
        return here.get(key)
      },
    })
    return {
      itemBind(el: HTMLElement, part: any) {
        if (propOf(g, "recover") === false) return
        const remember = () => (snapshot = g.focus.items().map((i) => i.key))
        el.addEventListener("focusin", remember)
        if (el.contains(document.activeElement)) remember()
        const stop = recovery.bind(el, part)
        return () => {
          el.removeEventListener("focusin", remember)
          stop()
        }
      },
    }
  },
})

export { cssKey }
