// The lists family on @ui-sdk/web: combobox (ui-combobox), autocomplete (ui-autocomplete), listbox
// (ui-listbox), command (ui-command), tree (ui-tree, +sortable on createTreeReorder), mention
// (ui-trigger-menu), waterfall (ui-waterfall), pagination (ui-pagination), timeline (ui-timeline) and
// stepper (ui-stepper). Every one keeps the UI SDK element's own keyboard model and roles; Jot adds the
// options (`a | b`, `item` / `section` children, `@rows`), the two-way #id binding and the !action events.

import "@ui-sdk/web/combobox"
import "@ui-sdk/web/autocomplete"
import "@ui-sdk/web/listbox"
import "@ui-sdk/web/command"
import "@ui-sdk/web/tree"
import "@ui-sdk/web/trigger-menu"
import "@ui-sdk/web/waterfall"
import "@ui-sdk/web/pagination"
import "@ui-sdk/web/timeline"
import "@ui-sdk/web/stepper"
import { createTreeReorder, definePrimitive } from "@ui-sdk/core"
import { createParts } from "@ui-sdk/web"
import "./lists.css"

import type { IRNode } from "../../../lang/ir"
import { evalExpr, evalValue, fmt, isExpr } from "../../../lang/eval"
import { registerComponent, type Ctx } from "../core/registry"
import type { WebRenderer } from "../core/renderer"
import { cssKey } from "../core/style"
import { rowLabel, rowValue, rowOptions, rowsKey, partsOf, followRows, onChoice, onReached, visible, type Part, type RowOption } from "../core/row-options"
import { appendBody, reconcileBodies, h, icon, partClass, sideOf } from "../components/dom"

// ------------------------------------------------------------------ shared: options, groups, binding

/** Bare words that switch a behavior on rather than name an option (`combobox a | b multiple`). */
const FLAG_WORDS = new Set(["multiple", "creatable", "checks", "horizontal", "vertical", "open", "disabled", "free", "inline"])

const truthy = (v: unknown) => v === true || v === "true" || v === "on" || v === "yes"

/** A flag: a bare word (`multiple`) or a prop (`multiple:true`). */
function flag(r: WebRenderer, n: IRNode, ctx: Ctx, name: string) {
  return !!n.options?.includes(name) || truthy(r.prop(n, ctx, name))
}

const str = (r: WebRenderer, ctx: Ctx, v: unknown, fallback = "") => {
  const x = isExpr(v) ? evalExpr(v, r.scope(ctx)) : v
  return x === undefined || x === null ? fallback : typeof x === "string" ? x : fmt(x)
}

const textOf = (r: WebRenderer, n: IRNode, ctx: Ctx) => (n.text ? str(r, ctx, n.text) : (n.options?.find((o) => !FLAG_WORDS.has(o)) ?? ""))


export interface Opt {
  value: string
  label: string
  sub?: string
  icon?: string
  shortcut?: string
  disabled?: boolean
  tone?: string
  node?: IRNode
  row?: unknown
  ctx?: Ctx
}
export interface Group {
  label?: string
  items: Opt[]
}

function optOfNode(r: WebRenderer, c: IRNode, ctx: Ctx): Opt {
  const label = textOf(r, c, ctx)
  const v = r.prop(c, ctx, "value")
  return {
    value: v !== undefined && v !== null ? String(v) : (c.id ?? label),
    label,
    sub: c.props.sub !== undefined ? r.sub(c, ctx) : undefined,
    icon: c.props.icon !== undefined ? str(r, ctx, c.props.icon) : undefined,
    shortcut: c.props.shortcut !== undefined ? str(r, ctx, c.props.shortcut) : undefined,
    disabled: !!c.options?.includes("disabled") || truthy(r.prop(c, ctx, "disabled")),
    tone: c.style.base.tone !== undefined ? String(c.style.base.tone) : undefined,
    node: c,
  }
}

function optOfRow(r: WebRenderer, o: RowOption): Opt {
  const { node, ctx, row } = o
  return {
    ...o,
    sub: node ? o.sub : row?.sub ?? row?.detail ?? row?.description,
    shortcut: node?.props.shortcut !== undefined ? str(r, ctx, node.props.shortcut) : row?.shortcut,
    tone: node?.style.base.tone !== undefined ? str(r, ctx, node.style.base.tone) : row?.tone,
  }
}

/**
 * The options of a list component, in groups: `a | b | c`, a bound `@collection` (grouped by `^group`),
 * or children: `item "Label"` (value:, icon:, sub, shortcut:) and `section "Group"` holding items.
 */
export function groupsOf(r: WebRenderer, n: IRNode, ctx: Ctx): Group[] {
  const words = (n.options ?? []).filter((o) => !FLAG_WORDS.has(o))
  if (words.length) return [{ items: words.map((o) => ({ value: o, label: o })) }]
  if (n.bind) {
    const groups: Group[] = []
    for (const o of rowOptions(r, n, ctx)) {
      const row = o.row
      const g = typeof row === "object" && row && "group" in row ? String((row as any).group) : undefined
      let grp = groups.find((x) => x.label === g)
      if (!grp) groups.push((grp = { label: g, items: [] }))
      grp.items.push(optOfRow(r, o))
    }
    return groups
  }
  const groups: Group[] = []
  let loose: Group | null = null
  for (const c of n.children) {
    if (!visible(r, c, ctx)) continue
    if (c.type === "section" || c.type === "group") {
      loose = null
      const items = c.children.filter((x) => x.type !== "divider" && x.type !== "data" && x.type !== "def" && visible(r, x, ctx)).map((x) => optOfNode(r, x, ctx))
      groups.push({ label: textOf(r, c, ctx), items })
    } else if (c.type === "divider") {
      loose = null
    } else if (c.type !== "data" && c.type !== "def" && c.type !== "style" && c.type !== "logic") {
      if (!loose) groups.push((loose = { items: [] }))
      loose.items.push(optOfNode(r, c, ctx))
    }
  }
  return groups.filter((g) => g.items.length || g.label)
}

const allOpts = (groups: Group[]) => groups.flatMap((g) => g.items)

/** Unique values: a second "Apple" becomes "Apple 2", so the UI SDK's keys never collide. */
function dedupe(groups: Group[]) {
  const seen = new Map<string, number>()
  for (const o of allOpts(groups)) {
    const k = seen.get(o.value) ?? 0
    seen.set(o.value, k + 1)
    if (k) o.value = `${o.value} ${k + 1}`
  }
  return groups
}

const same = (a: unknown, b: unknown) => Object.is(a, b) || (typeof a === "object" && typeof b === "object" && JSON.stringify(a) === JSON.stringify(b))

/**
 * r.bindValue for a UI SDK element whose value may be a list: writes from the store don't come back as
 * a person's change, and an equal list isn't written again.
 */
function bindSdk(r: WebRenderer, n: IRNode, ctx: Ctx, el: HTMLElement, event: string, get: () => unknown, set: (v: unknown) => void, list = false) {
  // a list value written as `=a` or "a,b" reads as a list
  const norm = (v: unknown) => (list && typeof v === "string" ? v.split(",").map((x) => x.trim()).filter(Boolean) : list && (v === null || v === undefined) ? [] : v)
  let writing = false
  el.addEventListener(event, (e) => {
    if (writing || (e as CustomEvent).detail?.reason === "imperative") e.stopImmediatePropagation()
  })
  r.bindValue(
    n,
    ctx,
    el,
    event,
    () => {
      const cur = get()
      const want = r.valueOf(n, ctx)
      return same(cur, norm(want)) ? want : cur
    },
    (v) => {
      writing = true
      try {
        set(norm(v))
      } finally {
        writing = false
      }
    },
  )
}

let uid = 0
const nextId = (r: WebRenderer, what: string) => `${r.scopeId}-${what}-${++uid}`

function labelAbove(r: WebRenderer, n: IRNode, ctx: Ctx, tag = "span") {
  const l = h(tag, "jot-field-label")
  r.text(l, { ...n, value: undefined }, ctx)
  return l
}

function subUnder(r: WebRenderer, n: IRNode, ctx: Ctx) {
  if (n.props.sub === undefined) return null
  const s = h("span", "jot-field-sub")
  r.bindSub(s, n, ctx)
  return s
}

/** An option's look inside any list: icon, label (in the element's text part when it has one), sub, shortcut. */
function optBody(r: WebRenderer, o: Opt, into: HTMLElement, parts: { icon?: string; text?: string; indicator?: string; shortcut?: string }) {
  if (o.icon) {
    const ic = h(parts.icon ?? "span", "jot-opt-icon")
    ic.append(icon(o.icon, 15))
    into.append(ic)
  }
  const text = h("span", "jot-opt-text")
  const main = h(parts.text ?? "span", "jot-opt-label", o.label)
  text.append(main)
  if (o.sub) text.append(h("span", "jot-opt-sub", o.sub))
  appendBody(r, text, o)
  into.append(text)
  if (parts.shortcut && o.shortcut) into.append(h(parts.shortcut, "jot-opt-shortcut"))
  if (parts.indicator) {
    const ind = h(parts.indicator, "jot-opt-check")
    ind.append(icon("check", 14))
    into.append(ind)
  }
  if (o.tone) into.setAttribute("data-tone", o.tone)
}

/** Call `fill` when what's listed changes: a bound collection's rows (edited by logic, a reorder, an agent), or a written item's `when:`. */
function onRows(r: WebRenderer, n: IRNode, el: HTMLElement, fill: () => void) {
  let last = rowsKey(n, r)
  if (last === null) return
  r.watch(el, () => {
    const now = rowsKey(n, r)
    if (now === last) return
    last = now
    fill()
  })
}

/** Extra signature for components whose children are read at build: a bound collection's rows. */
const rowsSig = (n: IRNode, r: WebRenderer) => (n.bind ? r.rows(n).length : null)

// ------------------------------------------------------------------ combobox

registerComponent("combobox", {
  ownsChildren: true,
  reconcile: reconcileBodies,
  sig: rowsSig,
  build({ n, ctx, r }) {
    const multiple = flag(r, n, ctx, "multiple")
    const creatable = flag(r, n, ctx, "creatable")
    const wrap = h("div", `jot-cbx-field${multiple ? " jot-cbx-multiple" : ""}`)
    const el = h("ui-combobox", "jot-combobox")
    if (multiple) el.setAttribute("multiple", "")
    el.setAttribute("auto-highlight", "true")
    const created = (r.shared.get(`created:${ctx.prefix}${n.key}`) as Opt[] | undefined) ?? []
    const groups = () => {
      const g = dedupe(groupsOf(r, n, ctx))
      if (created.length) g.push({ items: created.filter((c) => !allOpts(g).some((o) => o.value === c.value)) })
      return g
    }
    const cur = r.valueOf(n, ctx)
    if (cur !== undefined && cur !== null && cur !== "") el.setAttribute("default-value", Array.isArray(cur) ? cur.join(",") : String(cur))
    const input = h("input", "jot-cbx-input")
    input.placeholder = str(r, ctx, n.props.placeholder, multiple ? "Add…" : "Search…")
    input.setAttribute("autocomplete", "off")
    if (n.text) el.append(labelAbove(r, n, ctx, "ui-combobox-label"))
    else input.setAttribute("aria-label", r.ariaName(n, ctx))
    const control = h("div", `jot-cbx-control ${partClass(n, "input")}`)
    const inputPart = h("ui-combobox-input")
    inputPart.append(input)
    if (multiple) {
      const chips = h("ui-combobox-chips", "jot-cbx-chips")
      chips.append(inputPart)
      control.append(chips)
    } else control.append(inputPart)
    const trig = h("ui-combobox-trigger")
    const tb = h("button", "jot-cbx-trigger")
    tb.type = "button"
    tb.tabIndex = -1
    tb.setAttribute("aria-label", "Show options")
    tb.append(icon("chevron", 14))
    trig.append(tb)
    control.append(trig)
    el.append(control)
    const content = h("ui-combobox-content", `jot-popup jot-list-popup ${partClass(n, "popup")}`)
    content.setAttribute("side", sideOf(n))
    content.setAttribute("align", "start")
    content.setAttribute("side-offset", "6")
    content.hidden = true
    const empty = h("ui-combobox-empty", "jot-list-empty", "No matches")
    const list = h("ui-combobox-list", "jot-list-list")
    const itemEl = (o: Opt) => {
      const it = h("ui-combobox-item", `jot-opt ${partClass(n, "item")}`)
      it.setAttribute("value", o.value)
      it.setAttribute("label", o.label)
      if (o.disabled) it.setAttribute("disabled", "")
      optBody(r, o, it, { icon: "ui-combobox-item-icon", text: "ui-combobox-item-text", indicator: "ui-combobox-item-indicator" })
      return it
    }
    const createEl = creatable ? h("ui-combobox-create", `jot-opt jot-opt-create ${partClass(n, "item")}`) : null
    createEl?.setAttribute("min-length", "1")
    const fill = () => {
      list.replaceChildren()
      groups().forEach((g, i) => {
        if (i > 0) list.append(h("ui-combobox-separator", "jot-list-sep"))
        if (g.label) {
          const grp = h("ui-combobox-group", "jot-list-group")
          grp.append(h("ui-combobox-group-label", "jot-list-group-label", g.label), ...g.items.map(itemEl))
          list.append(grp)
        } else list.append(...g.items.map(itemEl))
      })
      if (createEl) list.append(createEl)
    }
    fill()
    onRows(r, n, el, fill)
    content.append(empty, list)
    el.append(content)
    onChoice(r, n, ctx, el)
    if (multiple) {
      const tpl = h("template")
      const chip = h("ui-combobox-chip", `jot-chip ${partClass(n, "chip")}`)
      const rm = h("ui-combobox-chip-remove")
      const rb = h("button", "jot-chip-x")
      rb.type = "button"
      rb.append(icon("x", 11))
      rm.append(rb)
      chip.append(rm)
      tpl.content.append(chip)
      el.append(tpl)
    }
    bindSdk(r, n, ctx, el, "valuechange", () => (el as any).value, (v) => ((el as any).value = v ?? (multiple ? [] : null)), multiple)
    // `creatable`: Create "…" adds the query as an option and chooses it (after approval with ?before)
    el.addEventListener("create", (e) => {
      const d = (e as CustomEvent).detail
      const q = String(d?.value ?? "").trim()
      if (!q) return
      const was = r.valueOf(n, ctx)
      const next = multiple ? [...(Array.isArray(was) ? was : []), q] : q
      const run = r.fire(n, ctx, next).then((ok) => {
        if (!ok) return
        if (!created.some((c) => c.value === q)) created.push({ value: q, label: q })
        r.shared.set(`created:${ctx.prefix}${n.key}`, created)
        createEl?.before(itemEl({ value: q, label: q }))
        r.putValue(n, ctx, next)
        ;(el as any).value = next
      })
      d?.waitUntil?.(run)
    })
    wrap.append(el)
    const sub = subUnder(r, n, ctx)
    if (sub) wrap.append(sub)
    return { el: wrap }
  },
})

// ------------------------------------------------------------------ autocomplete

registerComponent("autocomplete", {
  ownsChildren: true,
  reconcile: reconcileBodies,
  sig: rowsSig,
  build({ n, ctx, r }) {
    const wrap = h("div", "jot-cbx-field")
    const el = h("ui-autocomplete", "jot-autocomplete")
    const input = h("input", "jot-cbx-input")
    input.placeholder = str(r, ctx, n.props.placeholder, "")
    input.setAttribute("autocomplete", "off")
    if (n.text) el.append(labelAbove(r, n, ctx, "ui-autocomplete-label"))
    else input.setAttribute("aria-label", r.ariaName(n, ctx))
    const cur = r.valueOf(n, ctx)
    if (typeof cur === "string" && cur) el.setAttribute("default-value", cur)
    if (flag(r, n, ctx, "inline")) el.setAttribute("inline-complete", "")
    const control = h("div", `jot-cbx-control ${partClass(n, "input")}`)
    if (n.props.icon !== undefined) {
      const ic = h("span", "jot-cbx-lead")
      ic.append(icon(str(r, ctx, n.props.icon), 15))
      control.append(ic)
    }
    const ip = h("ui-autocomplete-input")
    ip.append(input)
    control.append(ip)
    el.append(control)
    const content = h("ui-autocomplete-content", `jot-popup jot-list-popup ${partClass(n, "popup")}`)
    content.setAttribute("side", sideOf(n))
    content.setAttribute("align", "start")
    content.setAttribute("side-offset", "6")
    content.hidden = true
    const list = h("ui-autocomplete-list", "jot-list-list")
    const fill = () => {
      list.replaceChildren()
      dedupe(groupsOf(r, n, ctx)).forEach((g, i) => {
        if (i > 0) list.append(h("ui-autocomplete-separator", "jot-list-sep"))
        const items = g.items.map((o) => {
          const it = h("ui-autocomplete-item", `jot-opt ${partClass(n, "item")}`)
          // the value is the text: an item fills the field with its label
          it.setAttribute("value", o.label)
          if (o.disabled) it.setAttribute("disabled", "")
          optBody(r, o, it, { icon: "ui-autocomplete-item-icon", text: "ui-autocomplete-item-text" })
          return it
        })
        if (g.label) {
          const grp = h("ui-autocomplete-group", "jot-list-group")
          grp.append(h("ui-autocomplete-group-label", "jot-list-group-label", g.label), ...items)
          list.append(grp)
        } else list.append(...items)
      })
    }
    fill()
    onRows(r, n, el, fill)
    content.append(list)
    el.append(content)
    // the text follows every keystroke; the agent hears a chosen suggestion or Enter
    let approving = false
    el.addEventListener("valuechange", (e) => {
      const d = (e as CustomEvent).detail
      const v = String(d?.value ?? "")
      if (d?.reason === "imperative" || approving) return
      if (d?.reason === "item-press") {
        const picked = allOpts(groupsOf(r, n, ctx)).find((o) => o.label === v)
        if (picked?.node?.events.length) void r.fire(picked.node, picked.ctx ?? ctx, picked.value)
        if (r.hasBefore(n)) {
          e.preventDefault()
          approving = true
          void r.fire(n, ctx, v).then((ok) => {
            if (ok) {
              r.putValue(n, ctx, v)
              ;(el as any).value = v
            }
            approving = false
          })
          return
        }
        r.putValue(n, ctx, v)
        void r.fire(n, ctx, v)
        return
      }
      r.putValue(n, ctx, v)
    })
    el.addEventListener("submit", (e) => {
      e.preventDefault()
      void r.fire(n, ctx, String((e as CustomEvent).detail?.value ?? input.value))
    })
    r.watch(el, () => {
      const v = r.valueOf(n, ctx)
      const s = v === undefined || v === null ? "" : String(v)
      if ((el as any).value !== s && !approving) (el as any).value = s
    })
    wrap.append(el)
    const sub = subUnder(r, n, ctx)
    if (sub) wrap.append(sub)
    return { el: wrap }
  },
})

// ------------------------------------------------------------------ listbox

registerComponent("listbox", {
  ownsChildren: true,
  reconcile: reconcileBodies,
  sig: rowsSig,
  build({ n, ctx, r }) {
    const multiple = flag(r, n, ctx, "multiple")
    const wrap = h("div", "jot-listbox-field")
    const el = h("ui-listbox", `jot-listbox ${partClass(n, "list")}`)
    if (multiple) el.setAttribute("multiple", "")
    if (flag(r, n, ctx, "horizontal")) el.setAttribute("orientation", "horizontal")
    if (n.text) {
      const l = labelAbove(r, n, ctx)
      l.id = nextId(r, "lb")
      el.setAttribute("aria-labelledby", l.id)
      wrap.append(l)
    } else el.setAttribute("aria-label", r.ariaName(n, ctx))
    const cur = r.valueOf(n, ctx)
    if (cur !== undefined && cur !== null && cur !== "") el.setAttribute("default-value", Array.isArray(cur) ? cur.join(",") : String(cur))
    const itemEl = (o: Opt) => {
      const it = h("ui-listbox-item", `jot-opt ${partClass(n, "item")}`)
      it.setAttribute("value", o.value)
      it.setAttribute("label", o.label)
      if (o.disabled) it.setAttribute("disabled", "")
      optBody(r, o, it, { icon: "ui-listbox-item-icon", indicator: "ui-listbox-item-indicator" })
      return it
    }
    const fill = () => {
      el.querySelectorAll(":scope > *").forEach((c) => c.remove())
      dedupe(groupsOf(r, n, ctx)).forEach((g, i) => {
        if (i > 0) el.append(h("ui-listbox-separator", "jot-list-sep"))
        if (g.label) {
          const grp = h("ui-listbox-group", `jot-list-group ${partClass(n, "group")}`)
          grp.append(h("ui-listbox-group-label", "jot-list-group-label", g.label), ...g.items.map(itemEl))
          el.append(grp)
        } else el.append(...g.items.map(itemEl))
      })
    }
    fill()
    onRows(r, n, el, fill)
    bindSdk(r, n, ctx, el, "valuechange", () => (el as any).value, (v) => ((el as any).value = v ?? (multiple ? [] : null)), multiple)
    onChoice(r, n, ctx, el)
    wrap.append(el)
    const sub = subUnder(r, n, ctx)
    if (sub) wrap.append(sub)
    return { el: wrap }
  },
})

// ------------------------------------------------------------------ command

registerComponent("command", {
  ownsChildren: true,
  reconcile: reconcileBodies,
  sig: rowsSig,
  build({ n, ctx, r }) {
    const el = h("ui-command", "jot-command")
    const search = h("div", `jot-cmd-search ${partClass(n, "input")}`)
    search.append(icon("search", 16))
    const ip = h("ui-command-input")
    const input = h("input", "jot-cmd-input")
    const name = r.label(n, ctx, "Search commands…")
    input.placeholder = str(r, ctx, n.props.placeholder, name)
    input.setAttribute("aria-label", String(evalValue(n.props.label, r.scope(ctx)) ?? name.replace(/[.…]+$/, "")))
    ip.append(input)
    search.append(ip)
    el.append(search)
    el.append(h("ui-command-empty", "jot-list-empty", str(r, ctx, n.props.empty, "No results")))
    const list = h("ui-command-list", "jot-cmd-list")
    const byValue = new Map<string, Opt>()
    const fill = () => {
      list.replaceChildren()
      byValue.clear()
      groupsOf(r, n, ctx).forEach((g, i) => {
        if (i > 0) list.append(h("ui-command-separator", "jot-list-sep"))
        const items = g.items.map((o) => {
          const it = h("ui-command-item", `jot-opt jot-cmd-item ${partClass(n, "item")}`)
          // children are keyed by their line, rows by their value: unique either way
          const value = o.node ? (o.ctx?.prefix ?? "") + o.node.key : `${o.value}`
          byValue.set(value, o)
          it.setAttribute("value", value)
          it.setAttribute("label", o.label)
          if (o.shortcut) it.setAttribute("shortcut", o.shortcut)
          if (o.disabled) it.setAttribute("disabled", "")
          optBody(r, o, it, { icon: "ui-command-item-icon", text: "ui-command-item-text", shortcut: "ui-command-shortcut" })
          return it
        })
        if (g.label) {
          const grp = h("ui-command-group", `jot-list-group ${partClass(n, "group")}`)
          grp.append(h("ui-command-group-label", "jot-list-group-label", g.label), ...items)
          list.append(grp)
        } else list.append(...items)
      })
    }
    fill()
    onRows(r, n, el, fill)
    el.append(list)
    // running a command: its own !action (and set:#id), then the palette's with the command's value
    el.addEventListener("action", (e) => {
      const d = (e as CustomEvent).detail
      const o = byValue.get(String(d?.value))
      if (!o) return
      const run = (async () => {
        if (o.node) {
          const c = o.node
          const ok = await r.fire(c, o.ctx ?? ctx, o.value)
          if (!ok) return
          const set = c.props.set
          if (isExpr(set) && set.k === "state") r.setState(set.id, evalValue(c.props.to ?? true, r.scope(o.ctx ?? ctx)))
        }
        await r.fire(n, o.row ? { ...ctx, item: () => o.row as Record<string, unknown> } : ctx, o.value)
      })()
      d?.waitUntil?.(run)
    })
    // #id holds the search text
    if (n.id) {
      el.addEventListener("querychange", (e) => r.putValue(n, ctx, String((e as CustomEvent).detail?.value ?? "")))
      r.watch(el, () => {
        const v = r.valueOf(n, ctx)
        const s = typeof v === "string" ? v : ""
        if ((el as any).query !== s && document.activeElement !== input) (el as any).query = s
      })
    }
    return { el }
  },
})

// ------------------------------------------------------------------ tree

interface TNode {
  /** stable key: the child's node key, or the row's path */
  key: string
  /** what selection and events report */
  value: string
  label: string
  sub?: string
  icon?: string
  tone?: string
  disabled?: boolean
  open?: boolean
  branch: boolean
  children: TNode[]
  node?: IRNode
  row?: any
  ctx?: Ctx
}

interface TRow {
  key: string
  depth: number
}

/** The tree's nodes: nested `item` children, or `@rows` with `children`. Values are labels, made unique by their path. */
function treeOf(r: WebRenderer, n: IRNode, ctx: Ctx): TNode[] {
  const fromNode = (c: IRNode): TNode => {
    const o = optOfNode(r, c, ctx)
    const kids = c.children.filter((x) => (x.type === "item" || x.type === "section" || !!x.text) && visible(r, x, ctx))
    return {
      key: c.key,
      value: o.value,
      label: o.label,
      sub: o.sub,
      icon: o.icon,
      tone: o.tone,
      disabled: o.disabled,
      open: !!c.options?.includes("open"),
      branch: kids.length > 0,
      children: kids.map(fromNode),
      node: c,
    }
  }
  const fromRow = (option: RowOption): TNode => {
    const o = optOfRow(r, option)
    const { row, ctx: scope, node } = option
    const branch = Array.isArray(row?.children)
    return {
      ...o, key: scope.prefix + (node?.key ?? ""), row,
      open: node?.props.open !== undefined ? truthy(r.prop(node, scope, "open")) : !!row?.open,
      branch,
      children: branch ? rowOptions(r, n, scope, undefined, true).map(fromRow) : [],
    }
  }
  let nodes: TNode[]
  if (n.bind) nodes = rowOptions(r, n, ctx).map(fromRow)
  else {
    nodes = n.children.filter((c) => (c.type === "item" || c.type === "section" || (!!c.text && c.type !== "data")) && visible(r, c, ctx)).map(fromNode)
    // a static tree someone reordered keeps its shape
    const shape = r.shared.get(`tree:${ctx.prefix}${n.key}`) as TRow[] | undefined
    if (shape) nodes = reshape(nodes, shape)
  }
  // unique values: a repeated label takes its parent's path (`src/index.ts`)
  const count = new Map<string, number>()
  const walk = (xs: TNode[]) => xs.forEach((x) => (count.set(x.value, (count.get(x.value) ?? 0) + 1), walk(x.children)))
  walk(nodes)
  const fix = (xs: TNode[], parent: string) =>
    xs.forEach((x) => {
      const path = parent ? `${parent}/${x.label}` : x.label
      if ((count.get(x.value) ?? 0) > 1 && !x.node?.props.value && !x.node?.id && x.value === x.label) x.value = path
      fix(x.children, path)
    })
  fix(nodes, "")
  return nodes
}

const flatten = (nodes: TNode[], depth = 0, out: TRow[] = []) => {
  for (const x of nodes) {
    out.push({ key: x.key, depth })
    flatten(x.children, depth + 1, out)
  }
  return out
}

/** Nest flat `{key, depth}` rows back into nodes (the order a reorder committed). */
function nest(rows: TRow[], byKey: Map<string, TNode>): TNode[] {
  const top: TNode[] = []
  const stack: TNode[] = []
  for (const row of rows) {
    const src = byKey.get(row.key)
    if (!src) continue
    const x: TNode = { ...src, children: [] }
    stack.length = row.depth
    const parent = stack[row.depth - 1]
    if (parent) {
      parent.children.push(x)
      parent.branch = true
    } else top.push(x)
    stack[row.depth] = x
  }
  return top
}

/** Apply a remembered shape to fresh nodes (streaming may have added some: they keep their place). */
function reshape(nodes: TNode[], shape: TRow[]): TNode[] {
  const byKey = new Map<string, TNode>()
  const all = (xs: TNode[]) => xs.forEach((x) => (byKey.set(x.key, x), all(x.children)))
  all(nodes)
  const known = new Set(shape.map((s) => s.key))
  if (![...byKey.keys()].every((k) => known.has(k))) return nodes
  return nest(
    shape.filter((s) => byKey.has(s.key)),
    byKey,
  )
}

/** The reorder primitive: createTreeReorder's state (rows + draft) for a ui-tree drawn by this module. */
const treeSort = definePrimitive({
  name: "jot-tree-sort",
  options: { hub: "value" },
  state: () => ({ rows: [] as TRow[], moving: null as unknown }),
  api: (context: any) => {
    const hub = () => context.options().hub as TreeHub | undefined
    const tree = createTreeReorder(context, {
      key: "rows",
      draft: "moving",
      preview: true,
      indent: () => 20,
      label: (key: string) => hub()?.labelOf(key),
      set: (value: TRow[], details: any) => {
        context.store.set({ rows: value })
        hub()?.commit(value, details)
        return true
      },
    } as any) as any
    return { tree }
  },
  slots: (slot: any) => ({
    root: slot({
      bind: (el: HTMLElement, part: any) => {
        const hub = (el as any).hub as TreeHub | undefined
        hub?.ready(part.api.tree, part.store)
        return () => hub?.ready(null, null)
      },
    }),
  }),
} as any)

interface TreeHub {
  labelOf(key: string): string
  commit(rows: TRow[], details: any): void
  ready(tree: any, store: any): void
}

let sortDefined = false
function defineTreeSort() {
  if (sortDefined || typeof customElements === "undefined") return
  sortDefined = true
  createParts(treeSort as any, { root: { tag: "jot-tree-sort", display: "block" } } as any)
}

registerComponent("tree", {
  ownsChildren: true,
  reconcile: reconcileBodies,
  sig: rowsSig,
  build({ n, ctx, r, cleanups }) {
    const checks = flag(r, n, ctx, "checks")
    const multiple = flag(r, n, ctx, "multiple")
    const sortable = n.traits.includes("sortable")
    const wrap = h("div", "jot-tree-field")
    const el = h("ui-tree", `jot-tree${checks ? " jot-tree-checks" : ""}`)
    if (n.text) {
      const l = labelAbove(r, n, ctx)
      l.id = nextId(r, "tree")
      el.setAttribute("aria-labelledby", l.id)
      wrap.append(l)
    } else el.setAttribute("aria-label", r.ariaName(n, ctx))
    // with checks, the checkboxes are the value: no separate selection (the UI SDK asks for mode=none)
    el.setAttribute("mode", multiple ? "multiple" : checks ? "none" : "single")
    if (checks) el.setAttribute("checkable", "")
    let nodes = treeOf(r, n, ctx)
    const byKey = new Map<string, TNode>()
    const byValue = new Map<string, TNode>()
    const index = () => {
      byKey.clear()
      byValue.clear()
      const all = (xs: TNode[]) => xs.forEach((x) => (byKey.set(x.key, x), byValue.set(x.value, x), all(x.children)))
      all(nodes)
    }
    index()
    const expanded: string[] = []
    const allOpen = flag(r, n, ctx, "open")
    const seedOpen = (xs: TNode[]) =>
      xs.forEach((x) => {
        if (x.branch && (x.open || allOpen)) expanded.push(x.value)
        seedOpen(x.children)
      })
    seedOpen(nodes)
    if (expanded.length) el.setAttribute("default-expanded", expanded.join(","))
    const cur = r.valueOf(n, ctx)
    if (cur !== undefined && cur !== null && cur !== "") {
      if (checks) el.setAttribute("default-checked", Array.isArray(cur) ? cur.join(",") : String(cur))
      else el.setAttribute("default-value", Array.isArray(cur) ? cur.join(",") : String(cur))
    }
    const items = new Map<string, HTMLElement>()
    const labels = new Map<string, HTMLElement>()
    const itemEl = (x: TNode): HTMLElement => {
      const it = h("ui-tree-item", `jot-tree-item ${partClass(n, "item")}`)
      it.setAttribute("value", x.value)
      it.setAttribute("label", x.label)
      if (x.disabled) it.setAttribute("disabled", "")
      if (x.branch) it.setAttribute("branch", "")
      const row = h("ui-tree-item-label", `jot-tree-row ${partClass(n, "label")}`)
      if (x.branch) {
        const ind = h("ui-tree-item-indicator", "jot-tree-chevron")
        ind.append(icon("chevron-right", 14))
        row.append(ind)
      } else row.append(h("span", "jot-tree-chevron jot-tree-leaf"))
      if (checks) {
        const cb = h("ui-tree-item-checkbox", "jot-tree-check")
        cb.append(icon("check", 11), icon("minus", 11))
        row.append(cb)
      }
      if (x.icon) {
        const ic = h("span", "jot-tree-icon")
        ic.append(icon(x.icon, 15))
        row.append(ic)
      }
      row.append(h("span", "jot-tree-text", x.label))
      if (x.sub) row.append(h("span", "jot-tree-sub", x.sub))
      appendBody(r, row, x)
      if (x.tone) it.setAttribute("data-tone", x.tone)
      it.append(row)
      // +sortable: createTreeReorder keeps the treeitem focused, but measures only its row (not its children)
      if (sortable) (it as any).getBoundingClientRect = () => row.getBoundingClientRect()
      if (x.branch) {
        const g = h("ui-tree-group", "jot-tree-group")
        g.append(...x.children.map(itemEl))
        it.append(g)
      }
      items.set(x.key, it)
      labels.set(x.key, row)
      return it
    }
    /** the value of the item to focus after the next redraw */
    let focusKey: string | null = null
    let openKey: string | null = null
    const draw = () => {
      // focus inside the tree stays on the same item (or the one that just moved) across a redraw
      const active = document.activeElement?.closest?.("ui-tree-item")
      const had = active && el.contains(active) ? active.getAttribute("value") : null
      items.clear()
      labels.clear()
      el.replaceChildren(...nodes.map(itemEl))
      const want = focusKey ?? had
      focusKey = null
      if (want === null) return
      // new items take focus once the tree has registered them
      const open = openKey
      openKey = null
      const go = () => {
        // the branch an item was dropped into opens, so the item stays in view
        if (open && (el as any).api && !(el as any).api.isExpanded(open)) (el as any).api.expand(open)
        const it = [...items.values()].find((x) => x.getAttribute("value") === want)
        if (it && document.activeElement !== it && (!document.activeElement || document.activeElement === document.body || el.contains(document.activeElement))) it.focus()
      }
      queueMicrotask(go)
      requestAnimationFrame(go)
      setTimeout(go, 40)
    }
    draw()
    if (checks) bindSdk(r, n, ctx, el, "checkedchange", () => (el as any).checked, (v) => ((el as any).checked = v ?? []), true)
    else bindSdk(r, n, ctx, el, "valuechange", () => (el as any).value, (v) => ((el as any).value = v ?? (multiple ? [] : null)), multiple)
    // an item's own `!action` runs on Enter or a press, like opening a file
    el.addEventListener("action", (e) => {
      const x = byValue.get(String((e as CustomEvent).detail?.value))
      if (x?.node?.events.length) (e as CustomEvent).detail?.waitUntil?.(r.fire(x.node, x.ctx ?? ctx, x.value))
    })
    const rebuildFromData = () => {
      nodes = treeOf(r, n, ctx)
      index()
      draw()
      sort?.sync()
    }
    onRows(r, n, el, rebuildFromData)
    let sort: { sync(): void } | null = null
    if (!sortable) {
      wrap.append(el)
    } else {
      defineTreeSort()
      const host = h("jot-tree-sort", "jot-tree-sort")
      host.setAttribute("aria-roledescription", "sortable tree")
      let tree: any = null
      let store: any = null
      const stops: (() => void)[] = []
      const binds: (() => void)[] = []
      let visible = new Set<string>()
      /** createTreeReorder takes the rows on screen: bind each visible row, unbind the ones in closed branches */
      const rebind = () => {
        if (!tree) return
        binds.splice(0).forEach((s) => s())
        visible = new Set()
        for (const [key, row] of labels) {
          if (row.closest("ui-tree-group[hidden]") || !row.isConnected) continue
          visible.add(key)
          binds.push(tree.bind(items.get(key)!, key))
        }
      }
      /** draw the draft's order and depths by moving the existing elements (a drag keeps its element) */
      const apply = (rows: TRow[]) => {
        const stack: HTMLElement[] = []
        const want = new Map<HTMLElement, HTMLElement[]>()
        want.set(el, [])
        for (const row of rows) {
          const it = items.get(row.key)
          if (!it) continue
          stack.length = row.depth
          const parentItem = stack[row.depth - 1]
          let container: HTMLElement = el
          if (parentItem) {
            // a leaf taking its first child gets a plain draft group until the drop redraws the tree
            let g = parentItem.querySelector(":scope > ui-tree-group, :scope > .jot-tree-draft") as HTMLElement | null
            if (!g) {
              g = h("div", "jot-tree-group jot-tree-draft")
              parentItem.append(g)
            }
            container = g
            // an item steered into a closed branch opens it
            const pv = parentItem.getAttribute("value")
            if (pv && (el as any).api && !(el as any).api.isExpanded(pv)) (el as any).api.expand(pv)
          }
          if (!want.has(container)) want.set(container, [])
          want.get(container)!.push(it)
          stack[row.depth] = it
        }
        for (const [container, kids] of want) {
          kids.forEach((kid, i) => {
            const at = container.children[i]
            if (at !== kid) container.insertBefore(kid, at ?? null)
          })
        }
      }
      const hub: TreeHub = {
        labelOf: (key) => byKey.get(key)?.label ?? key,
        ready(t, s) {
          tree = t
          store = s
          if (!t) return
          s.set({ rows: flatten(nodes) })
          let lastDraft: unknown = null
          stops.push(
            s.subscribe(() => {
              const st = s.get()
              const draft = st.moving
              if (draft === lastDraft) return
              lastDraft = draft
              apply(tree.rows(st))
              for (const [key, it] of items) {
                it.toggleAttribute("data-moving", !!tree.moving(st, key))
                it.toggleAttribute("data-dragging", !!tree.dragging(st, key))
              }
            }),
          )
          requestAnimationFrame(rebind)
        },
        commit(rows, details) {
          const before = flatten(nodes)
          const next = nest(rows, byKey)
          const value = { moved: byKey.get(details?.key)?.value ?? details?.key, parent: details?.parent ? (byKey.get(details.parent)?.value ?? null) : null, index: details?.index ?? 0 }
          const write = (shape: TRow[], tree2: TNode[]) => {
            if (n.bind) {
              const toRow = (x: TNode): any => {
                const { children: _c, ...rest } = (x.row ?? {}) as any
                return x.branch || x.children.length ? { ...rest, children: x.children.map(toRow) } : rest
              }
              r.store.set(n.bind, tree2.map(toRow))
            } else {
              r.shared.set(`tree:${ctx.prefix}${n.key}`, shape)
              nodes = tree2
              index()
              draw()
              sort?.sync()
            }
          }
          focusKey = byKey.get(details?.key)?.value ?? null
          openKey = details?.parent ? (byKey.get(details.parent)?.value ?? null) : null
          write(rows, next)
          void r.fire(n, ctx, value).then((ok) => {
            if (!ok) write(before, nest(before, byKey))
          })
        },
      }
      ;(host as any).hub = hub
      sort = {
        sync() {
          store?.set({ rows: flatten(nodes) })
          requestAnimationFrame(rebind)
        },
      }
      // Space picks a row up (Enter still runs it); while it's up the reorder owns every key
      host.addEventListener(
        "keydown",
        (e) => {
          if (!tree || !store) return
          const it = (e.target as HTMLElement).closest?.("ui-tree-item") as HTMLElement | null
          const key = it ? [...items].find(([, v]) => v === it)?.[0] : undefined
          if (!key) return
          const up = !!store.get().moving
          if (!up && e.key !== " ") return
          if (!up && (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)) return
          if (tree.keydown(e, key)) {
            e.stopPropagation()
            e.preventDefault()
          }
        },
        true,
      )
      // capture: the treeitem's own press handling marks the event handled
      host.addEventListener("pointerdown", (e) => {
        if (!tree) return
        const t = e.target as HTMLElement
        if (t.closest("ui-tree-item-indicator, ui-tree-item-checkbox")) return
        const row = t.closest("ui-tree-item-label") as HTMLElement | null
        const key = row ? [...labels].find(([, v]) => v === row)?.[0] : undefined
        if (key && visible.has(key)) tree.pointerdown(e, key)
      }, true)
      el.addEventListener("expandedchange", () => requestAnimationFrame(rebind))
      cleanups.push(() => [...stops.splice(0), ...binds.splice(0)].forEach((s) => s()))
      host.append(el)
      wrap.append(host)
    }
    return { el: wrap }
  },
})

// ------------------------------------------------------------------ mention

registerComponent("mention", {
  ownsChildren: true,
  sig: rowsSig,
  build({ n, ctx, r }) {
    const wrap = h("div", "jot-mention-field")
    const el = h("ui-trigger-menu", "jot-mention")
    const ip = h("ui-trigger-menu-input")
    const ta = h("textarea", `jot-textarea ${partClass(n, "input")}`)
    ta.rows = Number(r.prop(n, ctx, "rows") ?? 3) || 3
    const char = str(r, ctx, n.props.trigger, "@") || "@"
    ta.placeholder = str(r, ctx, n.props.placeholder, `Type ${char} to mention someone…`)
    if (n.text) {
      const l = labelAbove(r, n, ctx)
      l.id = nextId(r, "mention")
      ta.setAttribute("aria-labelledby", l.id)
      wrap.append(l)
    } else ta.setAttribute("aria-label", r.ariaName(n, ctx))
    ip.append(ta)
    el.append(ip)
    const status = h("ui-trigger-menu-status", "jot-sr-only")
    el.append(status)
    const content = h("ui-trigger-menu-content", `jot-popup jot-list-popup ${partClass(n, "popup")}`)
    content.setAttribute("side", sideOf(n))
    content.setAttribute("align", "start")
    content.setAttribute("side-offset", "6")
    content.append(h("ui-trigger-menu-empty", "jot-list-empty", "No matches"), h("ui-trigger-menu-list", "jot-list-list"))
    el.append(content)
    const byChar = new Map<string, Opt[]>()
    const triggers = () => {
      byChar.clear()
      const main: Opt[] = n.bind ? allOpts(groupsOf(r, n, ctx)) : n.children.filter((c) => c.type !== "section" && c.type !== "data").map((c) => optOfNode(r, c, ctx))
      const out: any[] = []
      const add = (c: string, opts: Opt[], boundary?: string) => {
        if (!c) return
        byChar.set(c, opts)
        out.push({ char: c, items: opts.map((o) => ({ value: o.value, label: o.label, disabled: o.disabled || undefined })), maxVisible: 8, ...(boundary ? { boundary } : {}) })
      }
      add(char, main)
      for (const s of n.children.filter((c) => c.type === "section")) {
        const c = textOf(r, s, ctx).trim()
        add(c, s.children.map((x) => optOfNode(r, x, ctx)), c === "/" ? "start" : undefined)
      }
      ;(el as any).triggers = out
    }
    triggers()
    onRows(r, n, el, triggers)
    ta.addEventListener("input", () => r.putValue(n, ctx, ta.value))
    el.addEventListener("itemselect", (e) => {
      const d = (e as CustomEvent).detail
      const c = String(d?.trigger ?? (el as any).api?.getMatch?.()?.trigger ?? char)
      const o = (byChar.get(c) ?? [...byChar.values()].flat()).find((x) => x.value === String(d?.value))
      queueMicrotask(() => r.putValue(n, ctx, ta.value))
      if (o?.node?.events.length) void r.fire(o.node, o.ctx ?? ctx, o.value)
      void r.fire(n, o?.row ? { ...ctx, item: () => o.row as Record<string, unknown> } : ctx, { value: o?.value ?? d?.value, label: o?.label, trigger: c })
    })
    r.watch(ta, () => {
      const v = r.valueOf(n, ctx)
      const s = v === undefined || v === null ? "" : String(v)
      if (ta.value !== s && document.activeElement !== ta) ta.value = s
    })
    wrap.append(el)
    const sub = subUnder(r, n, ctx)
    if (sub) wrap.append(sub)
    return { el: wrap }
  },
})

// ------------------------------------------------------------------ waterfall

registerComponent("waterfall", {
  ownsChildren: true,
  sig: rowsSig,
  build({ n, ctx, r }) {
    const el = h("ui-waterfall", "jot-waterfall")
    el.setAttribute("aria-label", String(evalValue(n.props.label, r.scope(ctx)) ?? (n.text ? r.label(n, ctx) : "Timing")))
    ;(el as any).format = { style: "unit", unit: "millisecond", unitDisplay: "narrow", maximumFractionDigits: 0 }
    // a bar's name starts with the duration it shows ("182 ms"), so what's read matches what's drawn
    ;(el as any).getBarLabel = (item: any) => `${fmt(Math.round(Number(item?.duration) || 0))} ms, starts at ${fmt(Math.round(Number(item?.start) || 0))} ms`
    const head = h("ui-waterfall-header-row", "jot-wf-head")
    const nameH = h("ui-waterfall-column-header", "jot-wf-colname", str(r, ctx, n.props.name, n.text ? r.label(n, ctx) : "Span"))
    const timeH = h("ui-waterfall-column-header", "jot-wf-coltime")
    const axis = h("ui-waterfall-axis", `jot-wf-axis ${partClass(n, "axis")}`)
    axis.setAttribute("max-ticks", String(r.prop(n, ctx, "ticks") ?? 8))
    timeH.append(axis)
    const mark = r.prop(n, ctx, "mark")
    if (mark !== undefined && Number.isFinite(Number(mark))) {
      const m = h("ui-waterfall-mark", "jot-wf-mark")
      m.setAttribute("time", String(Number(mark)))
      timeH.append(m)
    }
    head.append(nameH, timeH)
    const fill = () => {
      const rows = r.rows(n) as any[]
      // spans nest by `^parent` (a span's value) or a `children` field
      type Span = { value: string; label: string; start: number; duration: number; children?: Span[]; tone?: string }
      const toSpan = (row: any): Span => {
        const start = Number(row?.start ?? 0) || 0
        const end = Number(row?.end ?? (row?.duration !== undefined ? start + Number(row.duration) : start))
        const s: Span = { value: rowValue(row), label: rowLabel(row), start, duration: Math.max(0, (Number.isFinite(end) ? end : start) - start) }
        if (row?.tone) s.tone = String(row.tone)
        if (Array.isArray(row?.children)) s.children = row.children.map(toSpan)
        return s
      }
      const spans = rows.map((row) => ({ row, span: toSpan(row) }))
      const byValue = new Map(spans.map((x) => [x.span.value, x.span]))
      const top: Span[] = []
      for (const { row, span } of spans) {
        const parent = row?.parent !== undefined ? byValue.get(String(row.parent)) : undefined
        if (parent && parent !== span) (parent.children ??= []).push(span)
        else top.push(span)
      }
      const flat: { span: Span; depth: number }[] = []
      const walk = (xs: Span[], d: number) => xs.forEach((s) => (flat.push({ span: s, depth: d }), s.children && walk(s.children, d + 1)))
      walk(top, 0)
      el.replaceChildren(head)
      ;(el as any).items = top
      const branches = flat.filter((x) => x.span.children?.length).map((x) => x.span.value)
      if (branches.length) (el as any).expanded = branches
      for (const { span } of flat) {
        const row = h("ui-waterfall-row", `jot-wf-row ${partClass(n, "row")}`)
        row.setAttribute("value", span.value)
        if (span.tone) row.setAttribute("data-tone", span.tone)
        const rh = h("ui-waterfall-row-header", "jot-wf-name")
        if (span.children?.length) {
          const ind = h("ui-waterfall-indicator", "jot-tree-chevron")
          ind.append(icon("chevron-right", 13))
          rh.append(ind)
        } else rh.append(h("span", "jot-tree-chevron jot-tree-leaf"))
        rh.append(h("span", "jot-wf-label", span.label))
        const bar = h("ui-waterfall-bar", `jot-wf-bar ${partClass(n, "bar")}`)
        bar.append(h("span", "jot-wf-dur", `${fmt(Math.round(span.duration))} ms`))
        row.append(rh, bar)
        el.append(row)
      }
    }
    el.append(head)
    fill()
    onRows(r, n, el, fill)
    bindSdk(r, n, ctx, el, "valuechange", () => (el as any).value, (v) => ((el as any).value = v ?? null))
    return { el }
  },
})

// ------------------------------------------------------------------ pagination

registerComponent("pagination", {
  build({ n, ctx, r }) {
    const el = h("ui-pagination", "jot-pagination")
    el.setAttribute("aria-label", String(evalValue(n.props.label, r.scope(ctx)) ?? (n.text ? r.label(n, ctx) : "Pagination")))
    const total = r.prop(n, ctx, "total")
    const pages = r.prop(n, ctx, "pages") ?? (n.range ? n.range[1] : undefined)
    if (total !== undefined) {
      el.setAttribute("total", String(Number(total) || 0))
      el.setAttribute("page-size", String(Number(r.prop(n, ctx, "size") ?? 10) || 10))
    } else el.setAttribute("page-count", String(Math.max(1, Number(pages ?? 1) || 1)))
    el.setAttribute("siblings", String(Number(r.prop(n, ctx, "siblings") ?? 1)))
    el.setAttribute("boundaries", "1")
    // the page starts at 1 when nothing says otherwise
    if (n.id && !(Number(r.store.get(n.id)) >= 1)) r.seedDefault(n, ctx, Number(n.default) >= 1 ? Number(n.default) : 1)
    const cur = Number(r.valueOf(n, ctx))
    el.setAttribute("default-page", String(cur >= 1 ? cur : 1))
    const list = h("ui-pagination-list", "jot-page-list")
    const step = (tag: string, label: string, ic: string) => {
      const item = h("ui-pagination-item")
      const part = h(tag)
      const b = h("button", `jot-page jot-page-step`)
      b.type = "button"
      b.setAttribute("aria-label", label)
      b.append(icon(ic, 14))
      part.append(b)
      item.append(part)
      return item
    }
    const tpl = h("template")
    tpl.innerHTML = `<ui-pagination-item><ui-pagination-link><button type="button" class="jot-page ${partClass(n, "item")}"></button></ui-pagination-link></ui-pagination-item>`
    const gap = h("template")
    gap.setAttribute("data-ellipsis", "")
    gap.innerHTML = `<ui-pagination-item><ui-pagination-ellipsis class="jot-page-gap">…</ui-pagination-ellipsis></ui-pagination-item>`
    const prev = step("ui-pagination-previous", "Previous page", "chevron-right")
    prev.classList.add("jot-page-prev")
    list.append(prev, tpl, gap, step("ui-pagination-next", "Next page", "chevron-right"))
    el.append(list)
    bindSdk(r, n, ctx, el, "pagechange", () => (el as any).page, (v) => ((el as any).page = Number(v) >= 1 ? Number(v) : 1))
    return { el }
  },
})

// ------------------------------------------------------------------ timeline

const STATUSES = new Set(["complete", "current", "upcoming"])

registerComponent("timeline", {
  sig: (n, r) => [rowsSig(n, r), n.children.map((c) => [c.key, JSON.stringify(c.text), JSON.stringify(c.props), c.style.base.tone, c.events.length])],
  build({ n, ctx, r }) {
    const el = h("ui-timeline", `jot-timeline ${flag(r, n, ctx, "horizontal") ? "jot-timeline-h" : ""}`)
    el.setAttribute("aria-label", String(evalValue(n.props.label, r.scope(ctx)) ?? (n.text ? r.label(n, ctx) : "Timeline")))
    if (flag(r, n, ctx, "horizontal")) el.setAttribute("orientation", "horizontal")
    return { el }
  },
  reconcile({ entry, n, ctx, r }) {
    const el = entry.el
    const d = entry.data!
    type Ev = { key: string; title: string; detail?: string; time?: string; status?: string; icon?: string; tone?: string; node?: IRNode; row?: any; ctx?: Ctx; value?: unknown }
    const templates = n.children.filter((c) => c.type === "event" || c.type === "item" || c.type === "step")
    const events = (): Ev[] =>
      n.bind && !templates.length
        ? r.rows(n).map((row: any, i) => ({
            key: String(row?.id ?? i),
            title: String(row?.title ?? row?.label ?? row?.name ?? ""),
            detail: row?.detail ?? row?.description ?? row?.sub ?? undefined,
            time: row?.time !== undefined ? String(row.time) : undefined,
            status: row?.status,
            icon: row?.icon,
            tone: row?.tone,
            row,
          }))
        : partsOf(r, n, ctx, templates)
            .map(({ node: c, key, ctx }) => ({
              key, ctx, value: r.prop(c, ctx, "value"),
              title: textOf(r, c, ctx),
              detail: c.props.sub !== undefined ? r.sub(c, ctx) : undefined,
              time: c.props.time !== undefined ? str(r, ctx, c.props.time) : undefined,
              status: c.props.status !== undefined ? str(r, ctx, c.props.status) : c.options?.find((o) => STATUSES.has(o)),
              icon: c.props.icon !== undefined ? str(r, ctx, c.props.icon) : undefined,
              tone: c.style.base.tone !== undefined ? str(r, ctx, c.style.base.tone) : undefined,
              node: c,
            }))
    const draw = () => {
      const evs = events()
      const els = evs.map((ev) => {
        const it = h("ui-timeline-item", `jot-tl-item ${partClass(n, "item")}`)
        it.setAttribute("value", ev.key)
        if (ev.status && STATUSES.has(ev.status)) it.setAttribute("status", ev.status)
        if (ev.tone) it.setAttribute("data-tone", ev.tone)
        const marker = h("ui-timeline-marker", `jot-tl-marker ${partClass(n, "marker")}`)
        if (ev.icon) marker.append(icon(ev.icon, 12))
        else if (ev.status === "complete") marker.append(icon("check", 11))
        it.append(marker, h("ui-timeline-connector", "jot-tl-line"))
        const head = h("div", "jot-tl-head")
        head.append(h("ui-timeline-title", "jot-tl-title", ev.title))
        if (ev.time) {
          const tm = h("ui-timeline-time", "jot-tl-time")
          const t = h("time", undefined, ev.time)
          if (/^\d{4}-\d\d/.test(ev.time) || /^\d{1,2}:\d\d$/.test(ev.time)) t.setAttribute("datetime", ev.time)
          tm.append(t)
          head.append(tm)
        }
        it.append(head)
        if (ev.detail) it.append(h("ui-timeline-description", "jot-tl-desc", ev.detail))
        const body = h("div", "jot-tl-body")
        it.append(body)
        // an event (or the timeline) with an !action runs it on Enter or a press
        const acts = !!ev.node?.events.length || n.events.length > 0
        if (acts) {
          it.classList.add("jot-tl-actionable")
          const run = () => {
            const ictx = ev.ctx ?? (ev.row ? { ...ctx, item: () => ev.row } : ctx)
            if (ev.node?.events.length) void r.fire(ev.node, ictx, ev.value ?? ev.title)
            if (n.events.length) void r.fire(n, ictx, ev.value ?? ev.title)
          }
          it.addEventListener("keydown", (e) => {
            if (e.target === it && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault()
              run()
            }
          })
          it.addEventListener("click", (e) => {
            if (!(e.target as HTMLElement).closest("button, a, input, textarea, select")) run()
          })
        }
        if (ev.node?.children.length) r.reconcile(body, ev.node.children, ev.ctx ?? ctx)
        else body.remove()
        return it
      })
      el.replaceChildren(...els)
    }
    // rebuild when the events change; otherwise keep the elements and refresh their bodies
    const sig = JSON.stringify(events().map(({ node, row, ctx, ...rest }) => ({ ...rest, kids: node?.children.map((c) => c.key) })))
    if (d.sig !== sig || !el.children.length) {
      d.sig = sig
      draw()
    } else {
      events().forEach((ev, i) => {
        const body = el.children[i]?.querySelector<HTMLElement>(":scope > .jot-tl-body")
        if (body && ev.node) r.reconcile(body, ev.node.children, ev.ctx ?? ctx)
      })
    }
    if (!d.watching) {
      d.watching = true
      onRows(r, n, el, () => {
        d.sig = ""
        draw()
      })
    }
  },
})

registerComponent("event", {
  build({ n, ctx, r }) {
    // an event outside a timeline still reads: title, time, detail
    const el = h("div", "jot-tl-loose")
    el.append(h("strong", undefined, textOf(r, n, ctx)))
    if (n.props.time !== undefined) el.append(h("span", "jot-tl-time", str(r, ctx, n.props.time)))
    if (n.props.sub !== undefined) el.append(h("span", "jot-tl-desc", r.sub(n, ctx)))
    const body = h("div", "jot-col")
    el.append(body)
    return { el, host: body }
  },
})

// ------------------------------------------------------------------ stepper

registerComponent("stepper", {
  sig: (n, r) => [rowsKey(n, r), n.children.map((c) => [c.key, c.type, c.id, JSON.stringify(c.text), c.props, c.options, c.events])],
  build({ n, ctx, r }) {
    const el = h("ui-stepper", "jot-stepper")
    el.setAttribute("aria-label", String(evalValue(n.props.label, r.scope(ctx)) ?? (n.text ? r.label(n, ctx) : "Steps")))
    const vertical = flag(r, n, ctx, "vertical")
    if (vertical) el.setAttribute("orientation", "vertical")
    if (flag(r, n, ctx, "free") || r.prop(n, ctx, "linear") === false) el.setAttribute("linear", "false")
    const steps = partsOf(r, n, ctx, n.children.filter((c) => c.type === "step" || (c.type !== "data" && !!c.text)))
    followRows(r, n, el)
    const valueOf = ({ node: c, ctx, key }: Part) => {
      const v = r.prop(c, ctx, "value")
      return v !== undefined && v !== null ? String(v) : (c.id ?? textOf(r, c, ctx) ?? key) || key
    }
    const cur = r.valueOf(n, ctx)
    if (cur !== undefined && cur !== null && cur !== "") el.setAttribute("default-value", String(cur))
    const list = h("ui-stepper-list", "jot-step-list")
    steps.forEach((step, i) => {
      const { node: c, ctx } = step
      const it = h("ui-stepper-item", `jot-step ${partClass(n, "item")}`)
      it.setAttribute("value", valueOf(step))
      if (c.options?.includes("disabled") || truthy(r.prop(c, ctx, "disabled"))) it.setAttribute("disabled", "")
      if (c.options?.includes("completed") || c.options?.includes("done") || truthy(r.prop(c, ctx, "completed"))) it.setAttribute("completed", "")
      const trig = h("ui-stepper-trigger")
      const b = h("button", "jot-step-btn")
      b.type = "button"
      const ind = h("ui-stepper-indicator", `jot-step-ind ${partClass(n, "indicator")}`)
      // the button shows the step's number, so its name is that number and the title beside it ("2 Team"):
      // speech input can say what it sees
      const sid = `${r.scopeId}-${n.key}${ctx.itemKey ? `-${ctx.itemKey}` : ""}-step${i}`
      const num = h("span", "jot-step-num", c.props.icon ? "" : String(i + 1))
      num.id = `${sid}-num`
      b.setAttribute("aria-labelledby", c.props.icon ? `${sid}-title` : `${sid}-num ${sid}-title`)
      ind.append(num)
      if (c.props.icon) ind.firstElementChild!.append(icon(str(r, ctx, c.props.icon), 13))
      ind.append(icon("check", 13))
      b.append(ind)
      trig.append(b)
      const text = h("div", "jot-step-text")
      const title = h("ui-stepper-title", "jot-step-title", textOf(r, c, ctx))
      title.id = `${sid}-title`
      text.append(title)
      if (c.props.sub !== undefined) text.append(h("ui-stepper-description", "jot-step-desc", r.sub(c, ctx)))
      it.append(trig, text)
      if (i < steps.length - 1) it.append(h("ui-stepper-separator", "jot-step-sep"))
      list.append(it)
    })
    el.append(list)
    for (const step of steps) {
      const p = h("ui-stepper-panel", `jot-step-panel jot-body ${partClass(n, "panel")}`)
      p.setAttribute("value", valueOf(step))
      p.setAttribute("keep-mounted", "")
      el.append(p)
    }
    const nav = h("div", "jot-step-nav")
    const prev = h("ui-stepper-previous")
    const pb = h("button", "jot-btn")
    pb.type = "button"
    pb.textContent = str(r, ctx, n.props.back, "Back")
    prev.append(pb)
    const next = h("ui-stepper-next")
    const nb = h("button", "jot-btn")
    nb.type = "button"
    nb.setAttribute("data-tone", "accent")
    nb.style.setProperty("--tone", "var(--c-accent)")
    nb.textContent = str(r, ctx, n.props.next, "Next")
    next.append(nb)
    nav.append(prev, h("span", "jot-spacer"), next)
    // `finish:"Place order"` replaces Next on the last step and fires the stepper's !action with "finish"
    if (n.props.finish !== undefined && steps.length) {
      const fb = h("button", "jot-btn jot-step-finish")
      fb.type = "button"
      fb.setAttribute("data-tone", "accent")
      fb.style.setProperty("--tone", "var(--c-accent)")
      fb.textContent = str(r, ctx, n.props.finish, "Finish")
      if (r.hasBefore(n)) fb.dataset.approval = ""
      fb.addEventListener("click", () => void r.fire(n, ctx, "finish"))
      nav.append(fb)
      const last = valueOf(steps[steps.length - 1])
      const sync = () => {
        const at = ((el as any).value ?? (steps[0] ? valueOf(steps[0]) : null)) === last
        fb.hidden = !at
        next.toggleAttribute("hidden", at)
        nb.hidden = at
      }
      el.addEventListener("valuechange", () => queueMicrotask(sync))
      r.watch(fb, sync)
      requestAnimationFrame(sync)
    }
    el.append(nav)
    onReached(r, el, steps, valueOf)
    bindSdk(r, n, ctx, el, "valuechange", () => (el as any).value ?? (steps[0] ? valueOf(steps[0]) : null), (v) => ((el as any).value = v))
    return { el }
  },
  reconcile({ entry, n, ctx, r }) {
    const panels = Array.from(entry.el.querySelectorAll(":scope > ui-stepper-panel")) as HTMLElement[]
    const steps = partsOf(r, n, ctx, n.children.filter((c) => c.type === "step" || (c.type !== "data" && !!c.text)))
    steps.forEach(({ node: c, ctx }, i) => panels[i] && r.reconcile(panels[i], c.children, ctx))
  },
})

registerComponent("step", {
  build({ n, ctx, r }) {
    // a step outside a stepper: its title over its panel
    const el = h("div", "jot-col")
    el.append(h("div", "jot-section-title", textOf(r, n, ctx)))
    const body = h("div", "jot-col")
    el.append(body)
    return { el, host: body }
  },
})

export { cssKey }
