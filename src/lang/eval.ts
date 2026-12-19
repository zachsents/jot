import type { Expr, Value } from "./ir"

export interface Scope {
  item?: Record<string, unknown>
  state: Record<string, unknown>
}

export function isExpr(v: unknown): v is Expr {
  return !!v && typeof v === "object" && "k" in (v as object)
}

export function evalExpr(e: Expr, s: Scope): unknown {
  switch (e.k) {
    case "num":
    case "str":
    case "bool":
      return e.v
    case "field":
      return s.item?.[e.name]
    case "state":
      return s.state[e.id]
    case "bin": {
      const a = Number(evalExpr(e.a, s))
      const b = Number(evalExpr(e.b, s))
      if (Number.isNaN(a) || Number.isNaN(b)) return undefined
      switch (e.op) {
        case "+":
          return a + b
        case "-":
          return a - b
        case "*":
          return a * b
        case "/":
          return b === 0 ? undefined : a / b
      }
      return undefined
    }
    case "tpl":
      return e.parts.map((p) => (typeof p === "string" ? p : fmt(evalExpr(p, s)))).join("")
  }
}

export function evalValue(v: Value | undefined, s: Scope): unknown {
  if (v === undefined) return undefined
  return isExpr(v) ? evalExpr(v, s) : v
}

export function fmt(v: unknown): string {
  if (v === undefined || v === null) return "–"
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "–"
    return v.toLocaleString("en-US", { maximumFractionDigits: Math.abs(v) < 10 ? 2 : Math.abs(v) < 1000 ? 1 : 0 })
  }
  if (typeof v === "boolean") return v ? "on" : "off"
  return String(v)
}

/** Does this expression read state (so it must update live)? */
export function readsState(v: unknown): boolean {
  if (!isExpr(v)) return false
  switch (v.k) {
    case "state":
      return true
    case "bin":
      return readsState(v.a) || readsState(v.b)
    case "tpl":
      return v.parts.some((p) => typeof p !== "string" && readsState(p))
    default:
      return false
  }
}
