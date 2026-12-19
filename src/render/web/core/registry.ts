// The web backend's registries. A component or a behavior is a module that registers itself here;
// the renderer core knows none of them by name. Add vocabulary by adding a module, never by editing the core.

import type { IRNode } from "../../../lang/ir"
import type { WebRenderer } from "./renderer"

/** Where a node is being drawn: inside which collection item, under which key prefix. */
export interface Ctx {
  prefix: string
  /** the current collection item, read live (fields stay reactive without a rebuild) */
  item?: () => Record<string, unknown> | undefined
  itemKey?: string
  itemIndex?: number
  collection?: string
}

export interface Entry {
  sig: string
  el: HTMLElement
  host?: HTMLElement
  cleanups: (() => void)[]
  node: IRNode
  /** free slot for a component's own bookkeeping between renders */
  data?: Record<string, unknown>
}

export interface BuildArgs {
  n: IRNode
  ctx: Ctx
  r: WebRenderer
  /** run when the element is rebuilt or leaves the tree */
  cleanups: (() => void)[]
}

export interface Built {
  el: HTMLElement
  /** where the node's children are reconciled (omit for a leaf) */
  host?: HTMLElement
}

export interface WebComponent {
  build(a: BuildArgs): Built
  /**
   * The build reads its children itself (a menu's items, a select's options): any change to a child
   * rebuilds the node, and the core doesn't reconcile them into `host`.
   */
  ownsChildren?: boolean
  /** Runs on every render after build, for components that place children themselves (tabs, accordion, table). */
  reconcile?(a: { entry: Entry; n: IRNode; ctx: Ctx; r: WebRenderer }): void
  /** Extra signature: anything not in the node that should rebuild it when it changes. */
  sig?(n: IRNode, r: WebRenderer): unknown
}

const components = new Map<string, WebComponent>()

export function registerComponent(names: string | string[], impl: WebComponent) {
  for (const name of Array.isArray(names) ? names : [names]) components.set(name, impl)
}
export function componentImpl(type: string): WebComponent | undefined {
  return components.get(type)
}
export function registeredComponents(): string[] {
  return [...components.keys()].sort()
}

// ------------------------------------------------------------------ element traits

export interface TraitArgs {
  /** the element the node rendered (its outer element) */
  el: HTMLElement
  n: IRNode
  ctx: Ctx
  r: WebRenderer
  entry: Entry
}

/**
 * A behavior stacked on one element (`+dismissable`, `+movable`, `+hold`). Attached after the element is
 * built and attached again when it's rebuilt. Returns its cleanup.
 */
export interface ElementTrait {
  kind: "element"
  attach(a: TraitArgs): (() => void) | void
}

/**
 * A behavior on a group of items (`+roving`, `+sortable`, `+select`). Group traits are composed into one
 * UI SDK primitive (traits/group.ts) whose root is the container and whose items are its children (or one
 * per item of its `@collection`). See GroupTraitModule in traits/group.ts.
 */
export interface GroupTrait {
  kind: "group"
}

const elementTraits = new Map<string, ElementTrait>()
const groupTraitNames = new Set<string>()

export function registerElementTrait(name: string, impl: Omit<ElementTrait, "kind">) {
  elementTraits.set(name, { kind: "element", ...impl })
}
export function elementTrait(name: string) {
  return elementTraits.get(name)
}
export function markGroupTrait(name: string) {
  groupTraitNames.add(name)
}
export function isGroupTrait(name: string) {
  return groupTraitNames.has(name)
}
export function registeredTraits(): { element: string[]; group: string[] } {
  return { element: [...elementTraits.keys()].sort(), group: [...groupTraitNames].sort() }
}
