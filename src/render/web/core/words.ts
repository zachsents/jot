import type { Value } from "../../../lang/ir"
import { evalExpr, evalValue, fmt, isExpr, type Scope } from "../../../lang/eval"
import { formatAt, formatValue } from "../../../lang/format"

/** A value as the text shows it: formatted by the i-th format, else the house way. */
export const shown = (v: unknown, formats: string[], i: number) => {
  const f = formatAt(formats, i)
  return f ? formatValue(v, f) : typeof v === "string" ? v : fmt(v)
}

/** A list from a prop: a list from data, or one written out (`ticks:[0,50,100]`, `ticks:0,50,100`, `labels:[Mon,Tue]`). */
export function listOf(v: unknown): unknown[] | undefined {
  if (Array.isArray(v)) return v
  if (v === undefined || v === null || v === "" || v === false || v === true) return undefined
  if (typeof v !== "string") return [v]
  const s = v.trim()
  const inner = s.startsWith("[") && s.endsWith("]") ? s.slice(1, -1) : s
  try {
    const j = JSON.parse(`[${inner}]`)
    if (Array.isArray(j)) return j
  } catch {}
  return inner.split(",").map((p) => {
    const t = p.trim().replace(/^(["'])(.*)\1$/, "$2")
    return t === "null" ? null : t !== "" && Number.isFinite(Number(t)) ? Number(t) : t
  })
}

/** What `options:` gives: a list from data, or one written out (`[S,M,L]`, `"S, M, L"`, `"S | M | L"`). */
export const choicesOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : typeof v === "string" ? (listOf(v.replace(/\|/g, ",")) ?? []) : [])

/** Apply a format to the values inside the words, before they become strings. */
export function words(v: Value, scope: Scope, formats: string[]): string {
  if (!isExpr(v) || v.k !== "tpl") return shown(evalValue(v, scope), formats, 0)
  let i = 0
  return v.parts.map((p) => typeof p === "string" ? p : shown(evalExpr(p, scope), formats, i++)).join("")
}
