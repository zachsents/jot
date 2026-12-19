// The widget IR: a platform-neutral JSON tree.
// Nothing in here knows about the DOM, gpui or SwiftUI. A renderer is one backend.

export type Expr =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "bool"; v: boolean }
  | { k: "field"; name: string } // ^field of the current collection item
  | { k: "state"; id: string } // #id of a stateful entity
  | { k: "bin"; op: "+" | "-" | "*" | "/"; a: Expr; b: Expr }
  | { k: "tpl"; parts: (string | Expr)[] } // "text with {interpolation}"

export type Value = string | number | boolean | Expr

export type StyleMap = Record<string, Value>

export interface Style {
  base: StyleMap
  /** state-driven styling: `:checked tone:accent` → states.checked.tone */
  states: Record<string, StyleMap>
}

export interface PartSpec {
  placement?: Placement
  style: Style
}

export type Placement = "top" | "bottom" | "left" | "right" | "start" | "end"

export interface EventSpec {
  /** after: fires once the change happened (UI SDK's after hook).
   *  before: vetoable, waits for the agent's approval (UI SDK's before hook). */
  kind: "after" | "before"
  action: string
}

export interface Escape {
  lang: string
  source: string
  /** false while the fence is still streaming */
  complete: boolean
}

export interface IRNode {
  /** stable key, derived from the source line; renderers reconcile on it */
  key: string
  type: string
  text?: Expr
  value?: Expr
  id?: string
  default?: string | number | boolean
  bind?: string
  options?: string[]
  range?: [number, number]
  props: Record<string, Value>
  traits: string[]
  events: EventSpec[]
  style: Style
  parts: Record<string, PartSpec>
  escape?: Escape
  children: IRNode[]
  /** expanded from this `def` */
  def?: string
  /** the source line is still streaming */
  partial?: boolean
  line: number
}

export interface StateEntity {
  id: string
  kind: "number" | "boolean" | "string" | "order" | "list" | "any"
  default: unknown
  node: string
}

export type Platform = "web" | "gpui" | "swiftui"
export type Support = "native" | "degraded" | "unsupported"

export interface PlatformNote {
  node: string
  type: string
  line: number
  platform: Platform
  support: Support
  note: string
}

export interface SubtreeReport {
  node: string
  type: string
  line: number
  constructs: string[]
  escapes: string[]
}

export interface Diagnostic {
  line: number
  level: "info" | "warn"
  message: string
}

export interface Report {
  subtrees: SubtreeReport[]
  platforms: PlatformNote[]
  diagnostics: Diagnostic[]
  constructs: Record<string, number>
}

export interface IR {
  version: 1
  nodes: IRNode[]
  state: Record<string, StateEntity>
  /** the data model: a list is a collection (`@rows`), an object or a scalar one value (`@line.label`, `@day`) */
  data: Record<string, unknown>
}
