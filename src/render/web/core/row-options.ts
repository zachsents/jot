// Options from a bound collection, shared by every control that offers a choice (select, segmented, radio,
// checks, toggles, combobox): each row is one option, read the same way everywhere.
import type { IRNode } from "../../../lang/ir"
import { evalValue, fmt, isExpr } from "../../../lang/eval"
import type { Ctx } from "./registry"
import { truthy, type WebRenderer } from "./renderer"
import { formatsOf } from "../../../lang/format"
import { words } from "./words"

/** The renderer gives rows without an id `r<i>`; that's no name for an option. */
export const ownId = (row: any) => (row?.id !== undefined && !/^r\d+$/.test(String(row.id)) ? String(row.id) : undefined)
const plain = (row: unknown) => typeof row === "string" || typeof row === "number" || typeof row === "boolean"
const text = (v: unknown) => (typeof v === "string" ? v : v === undefined || v === null ? "" : fmt(v))
/** A row's label: a plain row is its own label; else `^label`, `^name`, `^title`, `^value`, its own id. */
export const rowLabel = (row: any) => (plain(row) ? String(row) : text(row?.label ?? row?.name ?? row?.title ?? row?.value ?? ownId(row) ?? ""))
/** What picking a row writes, as data wrote it: `^value`, its own id, else its label (a number stays a number). */
export const rowRaw = (row: any): unknown => (plain(row) ? row : (row?.value ?? (ownId(row) !== undefined ? row.id : rowLabel(row))))
export const rowValue = (row: any) => String(rowRaw(row))
/** What it says beside its label: `^sub`, `^description` or `^detail`. A plain row has none (a word has a `sub` of its own, JavaScript's). */
const rowSub = (row: any) => (plain(row) ? undefined : (row?.sub ?? row?.description ?? row?.detail))

/** An item has two identities: its line in the template, and the row it was drawn for.
 * Keep the row's context all the way to its panel, any nested controls and the action. */
export interface Part {
  node: IRNode
  ctx: Ctx
  key: string
}

export function visible(r: WebRenderer, c: IRNode, ctx: Ctx) {
  return (c.props.when === undefined || truthy(r.prop(c, ctx, "when"))) && (c.props.unless === undefined || !truthy(r.prop(c, ctx, "unless")))
}

/** An unbound component gets its written items once. Over rows, each matching line is a template. */
export function partsOf(r: WebRenderer, n: IRNode, ctx: Ctx, kids: IRNode[]): Part[] {
  if (!n.bind) return kids.filter((node) => visible(r, node, ctx)).map((node) => ({ node, ctx, key: node.key }))
  return r.itemsOf(n, ctx).flatMap((it) => {
    const nodes = kids.length ? kids : [defaultPart(n, it.row)]
    return nodes.filter((node) => visible(r, node, it.ctx)).map((node) => ({ node, ctx: it.ctx, key: `${it.key}/${node.key}` }))
  })
}

/** With no template, use the same label and value fields as the choice controls. */
function defaultPart(n: IRNode, row: any): IRNode {
  const type = ({ stepper: "step", tabs: "tab", nav: "link", toolbar: "button" } as Record<string, string>)[n.type] ?? "item"
  const props: IRNode["props"] = { value: rowValue(row) }
  for (const name of ["icon", "href", "url", "disabled", "completed", "shortcut", "badge"]) {
    if (row?.[name] !== undefined) props[name] = { k: "field", name }
  }
  const sub = rowSub(row)
  if (sub != null) props.sub = text(sub)
  return {
    type, key: n.key + "/item", line: n.line, text: { k: "str", v: rowLabel(row) }, props,
    style: { base: {}, states: {} }, parts: {}, events: [], traits: [], children: [],
  }
}

export interface RowOption {
  value: string
  label: string
  raw: unknown
  icon?: string
  sub?: string
  disabled?: boolean
  row: any
  node?: IRNode
  ctx: Ctx
}

/** A plain row uses its usual fields. An item template supplies the words and the value to write.
 * The single-child spelling predates `item` and can also be a text or another label. */
export function rowOptions(r: WebRenderer, n: IRNode, ctx: Ctx, labelField?: string, nested = false): RowOption[] {
  const kids = n.children.filter((c) => !["data", "def", "divider", "style", "logic", "section", "group"].includes(c.type))
  const templates = kids.length === 1 ? kids : kids.filter((c) => c.type === "item")
  return r.itemsOf(n, ctx, nested ? "children" : undefined).flatMap((it) => {
    const row: any = it.row
    const scope = r.scope(it.ctx)
    return (templates.length ? templates : [undefined]).flatMap((node) => {
      if (node && !visible(r, node, it.ctx)) return []
      const prop = (k: string) => evalValue(node?.props[k], scope)
      const said = node && evalValue(node.text ?? node.value, scope)
      const label = said !== undefined && said !== null ? text(said) : labelField && !plain(row) ? text(row?.[labelField]) : rowLabel(row)
      const raw = prop("value") ?? (node && row?.value == null && ownId(row) === undefined ? label : rowRaw(row))
      const sub = node ? node.props.sub ?? (node.text ? node.value : undefined) : undefined
      const icon = prop("icon") ?? row?.icon
      return [{
        value: String(raw), label, raw,
        icon: typeof icon === "string" ? icon : undefined,
        sub: sub !== undefined ? words(sub, scope, formatsOf(prop("fmt"))) : rowSub(row),
        disabled: !!node?.options?.includes("disabled") || truthy(prop("disabled") ?? row?.disabled),
        row, node, ctx: it.ctx,
      }]
    })
  })
}

/** A written `item` as a choice: what it says, and what picking it writes. */
export function writtenOption(r: WebRenderer, node: IRNode, ctx: Ctx): RowOption {
  const prop = (k: string) => r.prop(node, ctx, k)
  const said = evalValue(node.text ?? node.value, r.scope(ctx))
  const label = said !== undefined && said !== null ? text(said) : node.options?.[0] ?? node.type
  const raw = prop("value") ?? node.id ?? label
  const icon = prop("icon")
  return {
    value: String(raw), label, raw, row: undefined, node, ctx,
    icon: icon !== undefined && icon !== null && icon !== "" ? String(icon) : undefined,
    sub: node.props.sub !== undefined ? r.sub(node, ctx) : undefined,
    disabled: !!node.options?.includes("disabled") || truthy(prop("disabled")),
  }
}

/** The items a control writes out, a section's among them. */
const items = (kids: IRNode[]): IRNode[] => kids.flatMap((c) => (c.type === "section" || c.type === "group" ? items(c.children) : [c]))
/** And everything a menu lists, its submenus' too. */
const listed = (n: IRNode): IRNode[] => (["menu", "menubar", "nav"].includes(n.type) ? n.children.flatMap((c) => [c, ...listed({ ...c, type: n.type })]) : items(n.children))

/** Selection by keyboard and pointer both go through the SDK's change event. Don't run an
 * item's own action for the initial value or an imperative update from the store. */
export function onChoice(r: WebRenderer, n: IRNode, ctx: Ctx, el: HTMLElement) {
  if (!items(n.children).some((c) => c.events.length)) return
  const list = (v: unknown) => (Array.isArray(v) ? v : v == null ? [] : [v]).map(String)
  let last = list(r.valueOf(n, ctx))
  el.addEventListener("valuechange", (e) => {
    if (e.target !== el) return
    const detail = (e as CustomEvent).detail
    const next = list(detail?.value)
    const changed = next.find((v) => !last.includes(v)) ?? last.find((v) => !next.includes(v))
    last = next
    if (detail?.reason === "imperative" || changed === undefined) return
    const opts = n.bind ? rowOptions(r, n, ctx) : items(n.children).filter((c) => visible(r, c, ctx)).map((c) => writtenOption(r, c, ctx))
    const opt = opts.find((o) => o.value === changed)
    if (opt?.node?.events.length) void r.fire(opt.node, opt.ctx, opt.raw)
  })
}

/** A tab's or a step's own action runs as it's reached, by its own button, the arrows or Next. */
export function onReached(r: WebRenderer, el: HTMLElement, parts: Part[], valueOf: (p: Part) => string) {
  if (!parts.some((p) => p.node.events.length)) return
  el.addEventListener("valuechange", (e) => {
    const detail = (e as CustomEvent).detail
    if (e.target !== el || detail?.reason === "imperative") return
    const p = parts.find((p) => valueOf(p) === String(detail?.value))
    if (p?.node.events.length) void r.fire(p.node, p.ctx, valueOf(p))
  })
}

/**
 * A single choice over rows starts on its first row, as one over written options starts on its first (the
 * compiler gives `select #a @rows` an empty default, and has no rows to take one from). Its #id says so, so the
 * logic reads what's shown. Returns the value to show.
 */
export function firstRow(r: WebRenderer, n: IRNode, ctx: Ctx, opts: { value: string; raw?: unknown }[]): unknown {
  const v = r.valueOf(n, ctx)
  if (!n.bind || !n.id || !opts.length || (v !== undefined && v !== null && v !== "") || n.props.placeholder !== undefined) return v
  const first = opts[0].raw ?? opts[0].value
  r.seedDefault(n, ctx, first)
  return first
}

/** A choice control's rebuild key (its sig): the rows its options come from, and the state that says which are there. */
export function rowsKey(n: IRNode, r: WebRenderer) {
  // A condition or a label can also read widget state, independently of the collection.
  const refs: unknown[] = []
  const read = (v: unknown) => {
    if (!isExpr(v)) return
    if (v.k === "state") refs.push(r.read(v.id))
    else if (v.k === "tpl") v.parts.forEach(read)
    else if (v.k === "bin") { read(v.a); read(v.b) }
  }
  if (!n.bind) {
    for (const c of listed(n)) [c.props.when, c.props.unless].forEach(read)
    return refs.length ? JSON.stringify(refs) : null
  }
  for (const c of n.children) [c.text, c.value, ...Object.values(c.props)].forEach(read)
  return JSON.stringify([r.rows(n), refs])
}

/**
 * A choice control drawn from rows redraws when they change (rows the logic derives arrive after it's built), and
 * a written one when an item comes or goes: its sig moved, so the next render rebuilds it with the new options.
 */
export function followRows(r: WebRenderer, n: IRNode, el: Element) {
  let key = rowsKey(n, r)
  if (key === null) return
  r.watch(el, () => {
    const k = rowsKey(n, r)
    if (k === key) return
    key = k
    r.redraw()
  })
}
