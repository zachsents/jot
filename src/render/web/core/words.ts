import type { Value } from "../../../lang/ir"
import { evalExpr, evalValue, fmt, isExpr, type Scope } from "../../../lang/eval"
import { formatAt, formatValue } from "../../../lang/format"

/** A value as the text shows it: formatted by the i-th format, else the house way. */
export const shown = (v: unknown, formats: string[], i: number) => {
  const f = formatAt(formats, i)
  return f ? formatValue(v, f) : typeof v === "string" ? v : fmt(v)
}

/** Apply a format to the values inside the words, before they become strings. */
export function words(v: Value, scope: Scope, formats: string[]): string {
  if (!isExpr(v) || v.k !== "tpl") return shown(evalValue(v, scope), formats, 0)
  let i = 0
  return v.parts.map((p) => typeof p === "string" ? p : shown(evalExpr(p, scope), formats, i++)).join("")
}
