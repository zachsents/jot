// The IR on the wire: A2UI v1.0, the format Switch (and any A2UI client) already draws.
//
// A compiled Jot widget is one A2UI `createSurface` message: a flat list of components (each with an `id`,
// one `root`, children by id or a template over a list in the data model) and the surface's data model
// (every #id's value and every @collection). Components A2UI's basic catalog has (Text, Image, Icon, Row,
// Column, List, Card, Tabs, Divider, Button, TextField, CheckBox, Slider, ChoicePicker, DateTimeInput, Video,
// AudioPlayer) keep basic's names and props, so a plain A2UI client draws the core of any Jot widget. The
// Jot catalog is a superset: its other components, and a few extra fields on any component, which a client
// that doesn't know them ignores:
//
//   traits: ["sortable", "typeahead"]        behaviors (+trait)
//   events: [{ name, approve?: true }]       !after events; approve marks a ?before (vetoable) hook
//   style:  { tone: "accent", ":checked": { tone: "muted" } }   tokens, and tokens per state
//   parts:  { popup: { placement: "top", tone: "accent" } }     addressed parts
//   lang, code                               an escaped block (wgsl, js, vega-lite, css, html, json)
//
// Values are A2UI dynamic values: a literal, `{"@path": "/id"}` (a #id), `{"@path": "field"}` (a ^field,
// relative inside a template), or `{"@call": "formatString", "args": {"value": "Hi ${/name}"}}`. Arithmetic
// is the Jot catalog's one function, `{"@call": "math", "args": {"op": "*", "a": …, "b": …}}`, and an
// interpolation holding arithmetic is `{"@call": "concat", "args": {"values": [...]}}`.
//
// IR → A2UI (toA2UI, toSurface) is the compiler's (compiler/src/a2ui.rs, called through the wasm), so gpui and
// Swift write the same wire form natively; A2UI → IR (fromA2UI) is read here, for the renderers.

import type { Expr, IR, IRNode, PartSpec, StateEntity, Style, Value } from "./ir"
import { COMPONENTS } from "./vocab"
import vocab from "./vocab/vocab.json"
import { call } from "./wasm"

export const JOT_CATALOG: string = vocab.a2ui.catalog
export const BASIC_CATALOG: string = vocab.a2ui.basicCatalog

type J = Record<string, unknown>

const pascal = (s: string) => s.replace(/(^|[-_])([a-z0-9])/g, (_, __, c: string) => c.toUpperCase())

/** The A2UI component a Jot type is drawn as. */
export function a2uiName(type: string): string {
  return COMPONENTS[type]?.a2ui ?? pascal(type)
}

/** A2UI dynamic value → Jot expression (or a plain value). */
export function undyn(v: unknown): Value | undefined {
  if (v === undefined) return undefined
  if (v === null || typeof v !== "object" || Array.isArray(v)) return v as Value
  const o = v as J
  if (typeof o["@path"] === "string") {
    const p = o["@path"] as string
    // a JSON pointer's segments are a dotted name in Jot (`/line/label` is `@line.label`)
    return p.startsWith("/") ? { k: "state", id: p.slice(1).replace(/\//g, ".") } : { k: "field", name: p.replace(/\//g, ".") }
  }
  if (typeof o["@call"] === "string") {
    const args = (o.args ?? {}) as J
    if (o["@call"] === "math") return { k: "bin", op: args.op as "+", a: toExpr(undyn(args.a)), b: toExpr(undyn(args.b)) }
    if (o["@call"] === "concat") return { k: "tpl", parts: ((args.values as unknown[]) ?? []).map((x) => (typeof x === "string" ? x : toExpr(undyn(x)))) }
    if (o["@call"] === "formatString") return parseFormatString(String(args.value ?? ""))
  }
  return v as unknown as Value
}

function toExpr(v: Value | undefined): Expr {
  if (v === undefined) return { k: "str", v: "" }
  if (typeof v === "number") return { k: "num", v }
  if (typeof v === "string") return { k: "str", v }
  if (typeof v === "boolean") return { k: "bool", v }
  return v as Expr
}

function parseFormatString(s: string): Expr {
  const parts: (string | Expr)[] = []
  let i = 0
  let lit = ""
  while (i < s.length) {
    if (s[i] === "\\" && s.startsWith("${", i + 1)) {
      lit += "${"
      i += 3
      continue
    }
    if (s.startsWith("${", i)) {
      const end = s.indexOf("}", i)
      if (end < 0) break
      if (lit) parts.push(lit)
      lit = ""
      const p = s.slice(i + 2, end).trim()
      parts.push(p.startsWith("/") ? { k: "state", id: p.slice(1) } : { k: "field", name: p })
      i = end + 1
      continue
    }
    lit += s[i++]
  }
  if (lit) parts.push(lit)
  return { k: "tpl", parts }
}

function styleIn(o: unknown): Style {
  const s: Style = { base: {}, states: {} }
  if (!o || typeof o !== "object") return s
  for (const [k, v] of Object.entries(o as J)) {
    if (k.startsWith(":")) {
      const m: Record<string, Value> = {}
      for (const [kk, vv] of Object.entries((v ?? {}) as J)) m[kk] = undyn(vv)!
      s.states[k.slice(1)] = m
    } else s.base[k] = undyn(v)!
  }
  return s
}

// ------------------------------------------------------------------ IR → A2UI

export interface Surface {
  surfaceId: string
  catalogId: string
  dataModel: J
  components: J[]
}

/** The compiled widget as A2UI messages: one createSurface carrying its components and data model. */
export function toA2UI(ir: IR, opts: { surfaceId?: string } = {}): unknown[] {
  return [{ version: "1.0", createSurface: toSurface(ir, opts) }]
}

export function toSurface(ir: IR, opts: { surfaceId?: string } = {}): Surface {
  // the rows stay here: the compiler places each collection in the data model, and the rows go back in as they were
  const data = ir.data ?? {}
  const names = Object.keys(data)
  const held: Record<string, null> = {}
  for (const k of names) Object.defineProperty(held, k, { value: null, enumerable: true, writable: true, configurable: true })
  const s = call<Surface>("jot_to_surface", JSON.stringify({ nodes: ir.nodes, state: ir.state, data: held }), JSON.stringify(opts))
  for (const k of names) s.dataModel[k] = data[k]
  // a value element holding its own #id (`text "{#qty}" #qty`) says so (`state`), so it isn't read back as a read of
  // the host's data (`status @line` is the same path on the wire)
  const byKey = new Map<string, IRNode>()
  const walk = (n: IRNode) => (byKey.set(n.key, n), n.children.forEach(walk))
  ir.nodes.forEach(walk)
  for (const c of s.components) {
    const n = byKey.get(c.id === "root" ? (ir.nodes[0]?.key ?? "n1") : String(c.id))
    if (n?.id && !n.value && COMPONENTS[n.type]?.scalar && c.state === undefined) c.state = n.id
  }
  return s
}

// ------------------------------------------------------------------ A2UI → IR

const FROM_BASIC: Record<string, string> = {
  Text: "text",
  Image: "image",
  Icon: "icon",
  Row: "row",
  Column: "col",
  List: "list",
  Card: "card",
  Tabs: "tabs",
  Divider: "divider",
  Button: "button",
  TextField: "input",
  CheckBox: "checkbox",
  Slider: "slider",
  ChoicePicker: "radio",
  DateTimeInput: "date",
  Video: "video",
  AudioPlayer: "audio",
}

function typeOf(c: J): string {
  const name = String(c.component ?? "Column")
  if (name === "TextField") return c.variant === "longText" ? "textarea" : c.variant === "obscured" ? "password" : "input"
  if (name === "ChoicePicker") return c.variant === "multipleSelection" ? "checks" : "radio"
  if (FROM_BASIC[name]) return FROM_BASIC[name]
  for (const [k, d] of Object.entries(COMPONENTS)) if (d.a2ui === name) return k
  return name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()
}

/** fields the wire form gives a meaning; a prop of the same name goes as `prop_<name>` */
const HANDLED = new Set(vocab.a2ui.fields)

/** A2UI messages (or one surface) → the Jot IR the renderers draw. Unknown components keep their props. */
export function fromA2UI(input: unknown[] | Surface): IR {
  let surface: Partial<Surface> = {}
  const comps = new Map<string, J>()
  const data: J = {}
  const msgs = Array.isArray(input) ? input : [{ createSurface: input }]
  for (const m of msgs as J[]) {
    const cs = (m.createSurface ?? null) as Partial<Surface> | null
    if (cs) {
      surface = { ...surface, ...cs }
      Object.assign(data, cs.dataModel ?? {})
      for (const c of cs.components ?? []) comps.set(String(c.id), c)
    }
    const uc = m.updateComponents as { components?: J[] } | undefined
    for (const c of uc?.components ?? []) comps.set(String(c.id), c)
    const ud = m.updateDataModel as { path?: string; value?: unknown } | undefined
    if (ud) {
      const p = (ud.path ?? "/").replace(/^\//, "")
      if (!p) Object.assign(data, ud.value as J)
      else data[p] = ud.value
    }
  }
  const state: Record<string, StateEntity> = {}
  let line = 0
  const build = (id: string, seen: Set<string>): IRNode | null => {
    const c = comps.get(id)
    if (!c || seen.has(id)) return null
    seen = new Set(seen).add(id)
    const type = typeOf(c)
    const n: IRNode = { key: id === "root" ? "n1" : id, type, props: {}, traits: [], events: [], style: styleIn(c.style), parts: {}, children: [], line: ++line }
    if (c.text !== undefined) n.text = toExpr(undyn(c.text))
    if (c.label !== undefined && c.text === undefined) n.text = toExpr(undyn(c.label))
    if (type === "button" && typeof c.child === "string") {
      const lc = comps.get(c.child)
      if (lc && lc.component === "Text") n.text = toExpr(undyn(lc.text))
    }
    if (c.sub !== undefined) n.props.sub = typeof c.sub === "string" ? c.sub : toExpr(undyn(c.sub))
    const val = undyn(c.value)
    // a control's or a container's value at a top-level name is its #id (`slider #n`, `col #tip`); a value element's
    // is a read of the host's data (`status @line`, `title @day`) unless `state` names it its own (`text #qty`);
    // a path deeper into the data model (`@line.label`) is always a read
    const at = val && typeof val === "object" && (val as Expr).k === "state" ? (val as { id: string }).id : undefined
    if (at !== undefined && c.state === at) {
      // its own #id, set below
    } else if (at !== undefined && !c.state && !COMPONENTS[type]?.scalar && !at.includes(".")) n.id = at
    else if (val !== undefined) n.value = toExpr(val)
    if (typeof c.state === "string") n.id = c.state
    if (Array.isArray(c.options)) n.options = c.options.map((o) => (o && typeof o === "object" ? String((o as J).value ?? (o as J).label) : String(o)))
    if (typeof c.min === "number" && typeof c.max === "number") n.range = [c.min, c.max]
    if (Array.isArray(c.traits)) n.traits = c.traits.map(String)
    const act = c.action as J | string | undefined
    const ev = (act && typeof act === "object" ? act.event : undefined) as J | undefined
    if (ev?.name) n.events.push({ kind: "after", action: String(ev.name) })
    // Switch's house parts name their tool: `action: "todo_toggle"` is `action:todo_toggle` (a Feed's picture tool,
    // a Check's or a Pick's call), `action: {"@path": …}` is `action:^…`
    if (typeof act === "string" && act) n.props.action = act
    else if (act && typeof act === "object" && typeof act["@path"] === "string") n.props.action = toExpr(undyn(act))!
    // an event's context of same-named paths is the tool's body: `args:script,params`
    const context = ev?.context as J | undefined
    if (context && typeof context === "object" && c.args === undefined) {
      const keys = Object.entries(context).map(([k, v]) => (v && typeof v === "object" && String((v as J)["@path"] ?? "").split("/").pop() === k ? k : null))
      if (keys.length && keys.every(Boolean)) n.props.args = keys.join(",")
    }
    for (const e of (c.events as J[]) ?? []) n.events.push({ kind: e.approve ? "before" : "after", action: String(e.name) })
    if (c.parts && typeof c.parts === "object") {
      for (const [name, p] of Object.entries(c.parts as J)) {
        const { placement, ...rest } = (p ?? {}) as J
        const spec: PartSpec = { style: styleIn(rest) }
        if (placement) spec.placement = placement as PartSpec["placement"]
        n.parts[name] = spec
      }
    }
    if (typeof c.code === "string") n.escape = { lang: String(c.lang ?? "text"), source: c.code, complete: true }
    if (type === "image" && c.url !== undefined) n.props.src = undyn(c.url)!
    if (type === "icon" && typeof c.name === "string") n.options = [c.name]
    for (const [k, v] of Object.entries(c)) {
      if (HANDLED.has(k)) continue
      n.props[k === "ariaLabel" ? "label" : k.startsWith("prop_") ? k.slice(5) : k] = undyn(v)!
    }
    // children: ids, a template over a list, a basic Card's child, basic Tabs
    const ch = c.children
    if (Array.isArray(ch)) n.children = ch.map((x) => build(String(x), seen)).filter(Boolean) as IRNode[]
    else if (ch && typeof ch === "object") {
      const t = ch as { componentId: string; path: string }
      n.bind = String(t.path ?? "").replace(/^\//, "").replace(/\//g, ".")
      const tn = build(t.componentId, seen)
      if (tn) n.children = tn.type === "col" && t.componentId.endsWith(".item") ? tn.children : [tn]
    }
    if (type === "card" && typeof c.child === "string") {
      const b = build(c.child, seen)
      if (b) n.children = b.type === "col" && c.child.endsWith(".body") ? b.children : [b]
    }
    if (type === "tabs" && Array.isArray(c.tabs)) {
      n.children = (c.tabs as J[]).map((t) => {
        const body = typeof t.child === "string" ? comps.get(t.child) : undefined
        const tab: IRNode = { key: String(t.child ?? `tab${line}`), type: "tab", props: {}, traits: [], events: [], style: { base: {}, states: {} }, parts: {}, children: [], line: ++line, text: toExpr(undyn(t.title)) }
        if (body?.tabValue) tab.id = String(body.tabValue)
        if (body?.icon) tab.props.icon = body.icon as Value
        if (body && Array.isArray(body.children)) tab.children = body.children.map((x) => build(String(x), seen)).filter(Boolean) as IRNode[]
        return tab
      })
    }
    if (c.data && typeof c.data === "object" && typeof (c.data as J)["@path"] === "string") n.bind = String((c.data as J)["@path"]).replace(/^\//, "").replace(/\//g, ".")
    if (n.id && !state[n.id]) {
      const kind = (COMPONENTS[type]?.state ?? "any") as StateEntity["kind"]
      state[n.id] = { id: n.id, kind, default: n.id in data ? data[n.id] : null, node: n.key }
    }
    return n
  }
  const root = build("root", new Set())
  const nodes = root ? (root.key === "n1" && root.type === "col" && !comps.get("root")?.style && Object.keys(root.props).length === 0 && !root.text && (comps.get("root")?.children as unknown[])?.length > 1 ? root.children : [root]) : []
  // state that lives only in the data model (set by logic, read by text)
  // the data model: what a control binds (`#id`) is its state; the rest is the host's data, any JSON (`@name` reads it)
  const collections: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(data)) if (!state[k]) collections[k] = v
  return { version: 1, nodes, state, data: collections as IR["data"] }
}
