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
  /** replace the current row (copied on the way up, nested rows included): how a control writes a `^field` */
  update?: (fn: (row: Record<string, unknown>) => Record<string, unknown>) => void
}

export interface Entry {
  sig: string
  el: HTMLElement
  /** the element placed in the parent when a prop wrapper wrapped `el` (`tip:`); else `el` is */
  outer?: HTMLElement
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
  /**
   * where its look tokens land when `el` only wraps it (an icon button inside its tooltip): radius, variant,
   * tone, colors go here; size tokens (w h min/max grow) go on both, so the wrapper takes the space too
   */
  styleEl?: HTMLElement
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
  /**
   * What kind of popup it is when its #id opens it (`aria-haspopup` on a `button toggles:#id`): a dialog, a
   * menu, a listbox. Omitted for anything else (a panel, a card): the button is a plain disclosure.
   */
  popup?: "dialog" | "menu" | "listbox" | "tree" | "grid"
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

// ------------------------------------------------------------------ prop wrappers

export interface PropWrapArgs {
  /** the element built so far (the component's, or an earlier wrapper's) */
  el: HTMLElement
  n: IRNode
  ctx: Ctx
  r: WebRenderer
  /** run when the node is rebuilt or leaves the tree */
  cleanups: (() => void)[]
}

/**
 * A prop any element can carry that wraps the element it's on (`tip:"..."` wraps it in a tooltip). The core
 * calls `wrap` after the build, whatever the component; it returns the element to place in the parent
 * (a new wrapper, or `el` itself when it decorated it in place). The node's own element stays `entry.el`.
 */
export interface PropWrapper {
  wrap(a: PropWrapArgs): HTMLElement
}

const propWrappers = new Map<string, PropWrapper>()

export function registerPropWrapper(prop: string, impl: PropWrapper) {
  propWrappers.set(prop, impl)
}
export function propWrappersFor(n: IRNode): [string, PropWrapper][] {
  if (!propWrappers.size) return []
  return [...propWrappers].filter(([prop]) => n.props[prop] !== undefined)
}
export function registeredPropWrappers(): string[] {
  return [...propWrappers.keys()].sort()
}

// ------------------------------------------------------------------ element traits

export interface TraitArgs {
  /** the node's own element (inside any prop wrapper) */
  el: HTMLElement
  n: IRNode
  ctx: Ctx
  r: WebRenderer
  entry: Entry
  /**
   * Run `fn` once the element is in the document (traits attach before the core inserts it). Its cleanup
   * runs when the node is rebuilt or leaves.
   */
  whenConnected(fn: () => (() => void) | void): void
  /**
   * Append an element of the trait's own (a handle, a label, an overlay) to `host` (default: `el`). The core's
   * reconcile leaves it in place. Returns a function that removes it.
   */
  own(child: Element, host?: HTMLElement): () => void
  /**
   * The trait owns these CSS properties on `el` from now on (`width`, `height`): the node's style tokens
   * stop writing them. Returns a function that hands them back.
   */
  claimStyle(...props: string[]): () => void
}

/**
 * A behavior stacked on one element (`+dismissable`, `+movable`, `+hold`). Attached after the element is
 * built and attached again when it's rebuilt. Returns its cleanup. `connected` runs once the element is in
 * the document (returns its own cleanup).
 */
export interface ElementTrait {
  kind: "element"
  attach(a: TraitArgs): (() => void) | void
  connected?(a: TraitArgs): (() => void) | void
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
