// The vocabulary, as data: vocab.json holds every component and behavior. It is the one source: the Rust
// compiler embeds it at build time (compiler/build.rs), and the renderer, the MCP server, the A2UI catalog
// and the spec read it through this module. The grammar is frozen; vocab.json is the only thing that grows.

import type { Placement, Platform, Support } from "../ir"
import vocab from "./vocab.json"

export interface ComponentDef {
  /** the family that defines it (layout, content, forms, overlays, …) */
  family?: string
  /** the UI SDK component it draws (ui-sdk.dev/docs/components/<sdk>), when it is one */
  sdk?: string
  /** its A2UI component name in the wire IR (PascalCase of the Jot name when omitted) */
  a2ui?: string
  /** A2UI's basic catalog has this component (as `a2ui`): the wire IR uses basic's props */
  basic?: boolean
  /** what kind of state an #id on it holds (list: several picked values, [] by default) */
  state?: "number" | "boolean" | "string" | "order" | "list"
  /** bare words it reads as boolean props (`multiple`, `creatable`), never as options */
  flags?: string[]
  /** built on the UI SDK's own element ("package"), or by Jot ("self") */
  impl?: "package" | "self"
  /** the @ui-sdk/core behaviors it uses */
  behaviors?: string[]
  /** a fenced block in an existing language is its body */
  escape?: string[]
  /** collection component: children are the per-item template */
  collection?: boolean
  /** it shows one value: `@name` in its head reads that value of the data model (`title @day`), not a collection */
  scalar?: boolean
  parts?: string[]
  platforms?: Partial<Record<Platform, [Support, string]>>
  doc: string
}

export interface TraitDef {
  doc: string
  /** the @ui-sdk/core helper(s) it's built on, or "self" when Jot implements it */
  sdk: string
  /** group: applies to a container's items; element: to the element itself */
  kind?: "group" | "element"
  /** implemented on the package (`sdk`) or by Jot itself, and why */
  impl?: "package" | "self"
  platforms: Record<Platform, [Support, string]>
}

/** A prop any element takes (`when:`, `args:`, a state name as a prop), documented in the spec. */
export interface PropDef {
  doc: string
}

export const COMPONENTS = vocab.components as unknown as Record<string, ComponentDef>
export const PROPS = (vocab as unknown as { props: Record<string, PropDef> }).props
export const TRAITS = vocab.traits as unknown as Record<string, TraitDef>

/** Fence languages and what node type a stray fence becomes. */
export const FENCE_TYPES: Record<string, string> = vocab.fenceTypes

/** `:word` that are placements, not states */
export const PLACEMENTS = vocab.placements as Record<string, Placement>

export const STATES = new Set(vocab.states)

/** style-token props (everything else is a component prop) */
export const STYLE_KEYS = new Set(vocab.styleKeys)

export const TONES: string[] = vocab.tones

/** bare words that are style flags, not options: `col grow`, `text "$4" mono` */
export const FLAGS = new Set(vocab.flags)

/** Bare words that are boolean props on any component (not options), when not part of an a | b list. */
export const GLOBAL_FLAGS = new Set(vocab.globalFlags)

const pascal = (s: string) => s.replace(/(^|-)([a-z])/g, (_, __, c: string) => c.toUpperCase())

/**
 * How each platform draws a component: its own notes, else the defaults. A UI SDK component is native on
 * gpui through ui-sdk-gpui (the port has every one); SwiftUI has no port, so its note says what it maps to.
 */
export function componentPlatforms(type: string): Partial<Record<Platform, [Support, string]>> {
  const d = COMPONENTS[type]
  if (!d) return { gpui: ["unsupported", `unknown component '${type}'`], swiftui: ["unsupported", `unknown component '${type}'`] }
  const out: Partial<Record<Platform, [Support, string]>> = { ...(d.platforms ?? {}) }
  if (d.sdk && !out.gpui) out.gpui = ["native", `ui-sdk-gpui ${pascal(d.sdk)}`]
  return out
}
