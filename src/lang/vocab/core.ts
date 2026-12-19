// The vocabulary. The grammar is frozen; this file is the only thing that grows.

import type { Platform, Support } from "../ir"

export interface ComponentDef {
  /** the family module that defines it (layout, content, forms, overlays, …) */
  family?: string
  /** the UI SDK component it draws (ui-sdk.dev/docs/components/<sdk>), when it is one */
  sdk?: string
  /** its A2UI component name in the wire IR (PascalCase of the Jot name when omitted) */
  a2ui?: string
  /** A2UI's basic catalog has this component under the same name: the wire IR uses basic's props */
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
  parts?: string[]
  platforms?: Partial<Record<Platform, [Support, string]>>
  doc: string
}

const NATIVE: Partial<Record<Platform, [Support, string]>> = {}

export const COMPONENTS: Record<string, ComponentDef> = {
  // layout
  card: { doc: "a surface with an optional title", parts: ["title", "body"] },
  section: { doc: "a titled group inside a card", parts: ["title"] },
  row: { doc: "horizontal stack" },
  col: { doc: "vertical stack" },
  grid: { doc: "grid, `cols:3`" },
  divider: { doc: "a hairline" },
  spacer: { doc: "pushes siblings apart" },
  // content
  text: { doc: "text; `size:` `tone:` `weight:`" },
  title: { doc: "a heading" },
  badge: { doc: "a small label" },
  icon: { doc: "an icon from the uniform set: `icon bed`" },
  avatar: { doc: "an image url, emoji or initials" },
  image: { doc: "an image, `src:` or a value" },
  stat: { doc: "a label over a big value" },
  kbd: { doc: "a key cap" },
  link: { doc: "a link, `href:`; external links open in a new tab" },
  // controls (UI SDK components)
  button: { doc: "a button; `!action` or `?action`", parts: ["icon"] },
  toggle: { state: "boolean", doc: "a pressed/unpressed button" },
  switch: { state: "boolean", doc: "on/off switch", parts: ["thumb"] },
  checkbox: { state: "boolean", doc: "checkbox", parts: ["indicator"] },
  slider: { state: "number", doc: "slider, `1..14 =5`", parts: ["track", "thumb", "value"] },
  segmented: { state: "string", doc: "segmented control, `a | b | c`", parts: ["item", "indicator"] },
  select: { state: "string", doc: "select, `a | b | c`", parts: ["trigger", "popup", "item"] },
  tabs: { state: "string", doc: "tabs; children `tab \"Label\"`", parts: ["list", "tab", "panel"] },
  tab: { doc: "a tab and its panel" },
  input: { state: "string", doc: "a text field" },
  rating: { state: "number", doc: "stars, `=4`", parts: ["star"] },
  meter: { doc: "a meter; its value is an expression 0..1 or `max:`", parts: ["track", "indicator"] },
  progress: { doc: "progress; value 0..1", parts: ["track", "indicator"] },
  popover: { state: "boolean", doc: "a trigger and a popup; `> popup :above`", parts: ["trigger", "popup"] },
  menu: { state: "boolean", doc: "a menu button; children are items", parts: ["trigger", "popup", "item"] },
  item: { doc: "an item in a menu or list" },
  panel: { state: "boolean", doc: "a panel shown while its #id is true; pair with +dismissable" },
  list: { state: "order", collection: true, doc: "repeats its children per item of `@collection`", parts: ["item"] },
  // first-class escapes
  shader: {
    escape: ["wgsl"],
    doc: "a WGSL fragment shader: `fn frag(uv: vec2f) -> vec4f`; uniforms u.time u.mouse u.res + every numeric #id",
    platforms: {
      web: ["native", "WebGPU; a poster when WebGPU is unavailable"],
      swiftui: ["degraded", "WGSL must be translated to MSL (naga/tint) and drawn in an MTKView"],
      gpui: ["degraded", "upstream gpui has no custom shader API: needs offscreen wgpu rendering to a texture, or a gpui fork"],
    },
  },
  canvas: {
    escape: ["js", "javascript"],
    doc: "a sandboxed draw script with a tiny draw API",
    platforms: {
      web: ["native", "OffscreenCanvas in a sandboxed Worker"],
      swiftui: ["degraded", "Canvas view; the script runs in JavaScriptCore"],
      gpui: ["degraded", "gpui canvas() paints paths, but the script needs an embedded JS engine (QuickJS)"],
    },
  },
  chart: {
    escape: ["vega-lite", "vegalite", "json"],
    doc: "a Vega-Lite spec; `@collection` fills its data",
    platforms: {
      web: ["native", "Vega-Lite via vega-embed"],
      swiftui: ["degraded", "Swift Charts covers line/bar/area/point marks; other specs need Vega in a web view"],
      gpui: ["degraded", "no chart library: Vega renders to SVG offscreen and is shown as a static image"],
    },
  },
  data: { escape: ["json"], doc: "`data @name` + a JSON fence: a collection" },
  html: {
    escape: ["html"],
    doc: "raw HTML",
    platforms: {
      web: ["native", "sanitized HTML"],
      swiftui: ["degraded", "a WKWebView island"],
      gpui: ["unsupported", "gpui has no web view; shown as its text"],
    },
  },
  json: { escape: ["json"], doc: "a raw widget-IR node in JSON" },
  style: {
    escape: ["css"],
    doc: "CSS scoped to this widget",
    platforms: {
      web: ["native", "scoped stylesheet"],
      swiftui: ["degraded", "only declarations that map to tokens (color, padding, radius, gap) apply"],
      gpui: ["degraded", "only declarations that map to tokens (color, padding, radius, gap) apply"],
    },
  },
  logic: {
    escape: ["js", "javascript"],
    doc: "sandboxed JS that may only read and write this widget's state",
    platforms: {
      web: ["native", "a Worker with no DOM and no network"],
      swiftui: ["degraded", "JavaScriptCore context with the same API"],
      gpui: ["degraded", "needs an embedded JS engine (QuickJS); not in ui-sdk-gpui"],
    },
  },
}
void NATIVE

/** Add components to the vocabulary (family modules call this at import time). */
export function defineComponents(family: string, defs: Record<string, ComponentDef>) {
  for (const [k, v] of Object.entries(defs)) COMPONENTS[k] = { family, ...COMPONENTS[k], ...v }
}

/** Add behaviors to the vocabulary. */
export function defineTraits(defs: Record<string, TraitDef>) {
  for (const [k, v] of Object.entries(defs)) TRAITS[k] = { ...TRAITS[k], ...v }
}

/** Fence languages and what node type a stray fence becomes. */
export const FENCE_TYPES: Record<string, string> = {
  wgsl: "shader",
  "vega-lite": "chart",
  vegalite: "chart",
  css: "style",
  js: "logic",
  javascript: "logic",
  html: "html",
  json: "json",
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

export const TRAITS: Record<string, TraitDef> = {
  roving: {
    doc: "one Tab stop; arrows, Home and End move focus between children",
    sdk: "createRovingFocus",
    platforms: {
      web: ["native", "@ui-sdk/core createRovingFocus"],
      gpui: ["native", "ui-sdk-gpui RovingFocus"],
      swiftui: ["native", "focusable() + onKeyPress arrows"],
    },
  },
  typeahead: {
    doc: "type letters to jump to a child by its label",
    sdk: "createTypeahead",
    platforms: {
      web: ["native", "@ui-sdk/core createTypeahead"],
      gpui: ["native", "ui-sdk-gpui create_typeahead"],
      swiftui: ["degraded", "no native typeahead in custom stacks: onKeyPress + the same matcher"],
    },
  },
  sortable: {
    doc: "drag to reorder; Space picks up, arrows move, Space drops, Escape cancels",
    sdk: "createReorder",
    platforms: {
      web: ["native", "@ui-sdk/core createReorder"],
      gpui: ["native", "ui-sdk-gpui create_reorder"],
      swiftui: ["degraded", "List.onMove covers dragging; keyboard pick-up needs custom focus code"],
    },
  },
  dismissable: {
    doc: "Escape or a press outside closes it",
    sdk: "bindLayer",
    platforms: {
      web: ["native", "@ui-sdk/core bindLayer"],
      gpui: ["native", "ui-sdk-gpui push_layer"],
      swiftui: ["native", "popover/sheet dismissal"],
    },
  },
}

/** `:word` that are placements, not states */
export const PLACEMENTS: Record<string, "top" | "bottom" | "left" | "right" | "start" | "end"> = {
  above: "top",
  below: "bottom",
  top: "top",
  bottom: "bottom",
  left: "left",
  right: "right",
  start: "start",
  end: "end",
}

export const STATES = new Set([
  "checked",
  "unchecked",
  "open",
  "selected",
  "highlighted",
  "pressed",
  "hover",
  "focus",
  "disabled",
  "dragging",
  "moving",
  "empty",
])

/** style-token props (everything else is a component prop) */
export const STYLE_KEYS = new Set([
  "tone",
  "size",
  "weight",
  "variant",
  "w",
  "h",
  "minw",
  "maxw",
  "minh",
  "maxh",
  "gap",
  "pad",
  "padx",
  "pady",
  "radius",
  "align",
  "justify",
  "cols",
  "bg",
  "fg",
  "grow",
  "wrap",
  "mono",
  "border",
  "shadow",
  "aspect",
  "opacity",
  "center",
])

export const TONES = ["neutral", "accent", "positive", "warning", "danger", "info", "muted"]

/** bare words that are style flags, not options: `col grow`, `text "$4" mono` */
export const FLAGS = new Set(["grow", "wrap", "mono", "center"])

/** Bare words that are boolean props on any component (not options), when not part of an a | b list. */
export const GLOBAL_FLAGS = new Set(["multiple", "required", "disabled", "readonly", "vertical", "horizontal"])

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
