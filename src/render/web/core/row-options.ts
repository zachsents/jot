// Options from a bound collection, shared by every control that offers a choice (select, segmented, radio,
// checks, toggles, combobox): each row is one option, read the same way everywhere.
import type { IRNode } from "../../../lang/ir"
import { evalExpr, evalValue, fmt } from "../../../lang/eval"
import type { Ctx } from "./registry"
import type { WebRenderer } from "./renderer"

/** The renderer gives rows without an id `r<i>`; that's no name for an option. */
export const ownId = (row: any) => (row?.id !== undefined && !/^r\d+$/.test(String(row.id)) ? String(row.id) : undefined)
const plain = (row: unknown) => typeof row === "string" || typeof row === "number" || typeof row === "boolean"
const text = (v: unknown) => (typeof v === "string" ? v : v === undefined || v === null ? "" : fmt(v))
/** A row's label: a plain row is its own label; else `^label`, `^name`, `^title`, `^value`, its own id. */
export const rowLabel = (row: any) => (plain(row) ? String(row) : text(row?.label ?? row?.name ?? row?.title ?? row?.value ?? ownId(row) ?? ""))
/** What picking a row writes, as data wrote it: `^value`, its own id, else its label (a number stays a number). */
export const rowRaw = (row: any): unknown => (plain(row) ? row : (row?.value ?? (ownId(row) !== undefined ? row.id : rowLabel(row))))
export const rowValue = (row: any) => String(rowRaw(row))

export interface RowOption {
  value: string
  label: string
  raw: unknown
  icon?: string
  sub?: unknown
  disabled?: boolean
  row: unknown
}

/** The child that says how each row reads (`select #a @genres` / `  item ^name value:^slug`), when there is one. */
function template(n: IRNode): IRNode | undefined {
  const kids = n.children.filter((c) => c.type !== "data" && c.type !== "def" && c.type !== "divider" && c.type !== "style" && c.type !== "logic")
  return kids.length === 1 ? kids[0] : undefined
}

/**
 * One option per row of the bound collection. A lone child is the row's template: its text (or `^field`) is the
 * label, its `value:` what a pick writes, its `icon:` the icon, read against each row in turn.
 */
export function rowOptions(r: WebRenderer, n: IRNode, ctx: Ctx, labelField?: string): RowOption[] {
  const t = template(n)
  return r.rows(n).map((row: any) => {
    const scope = r.scope({ ...ctx, item: () => row })
    const said = t ? (t.text ? evalExpr(t.text, scope) : t.value ? evalValue(t.value, scope) : undefined) : undefined
    const tv = t ? evalValue(t.props.value, scope) : undefined
    const ti = t ? evalValue(t.props.icon, scope) : undefined
    const label = said !== undefined && said !== null && said !== "" ? text(said) : labelField && !plain(row) ? text(row?.[labelField]) : rowLabel(row)
    const raw = tv !== undefined && tv !== null ? tv : rowRaw(row)
    return {
      value: String(raw),
      label,
      raw,
      icon: typeof ti === "string" ? ti : typeof row?.icon === "string" ? row.icon : undefined,
      sub: plain(row) ? undefined : (row?.sub ?? row?.description),
      disabled: !plain(row) && !!row?.disabled,
      row,
    }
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

/** A choice control's rebuild key (its sig): the rows its options come from. */
export const rowsKey = (n: IRNode, r: WebRenderer) => (n.bind ? JSON.stringify(r.rows(n)) : null)

/**
 * A choice control drawn from rows redraws when they change (rows the logic derives arrive after it's built):
 * its sig moved, so the next render rebuilds it with the new options.
 */
export function followRows(r: WebRenderer, n: IRNode, el: Element) {
  if (!n.bind) return
  let key = rowsKey(n, r)
  r.watch(el, () => {
    const k = rowsKey(n, r)
    if (k === key) return
    key = k
    r.redraw()
  })
}
