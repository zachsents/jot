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

import type { Expr, IR, IRNode, PartSpec, StateEntity, Style, Value } from "./ir"
import { COMPONENTS } from "./vocab"

export const JOT_CATALOG = "https://jotui.sents.dev/catalog/v1.json"
export const BASIC_CATALOG = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json"

type J = Record<string, unknown>

/** Jot types drawn as A2UI basic components, and how. */
const BASIC: Record<string, string> = {
  text: "Text",
  image: "Image",
  icon: "Icon",
  row: "Row",
  col: "Column",
  list: "List",
  card: "Card",
  tabs: "Tabs",
  divider: "Divider",
  button: "Button",
  input: "TextField",
  textarea: "TextField",
  password: "TextField",
  checkbox: "CheckBox",
  slider: "Slider",
  radio: "ChoicePicker",
  checks: "ChoicePicker",
  date: "DateTimeInput",
  video: "Video",
  audio: "AudioPlayer",
}

const pascal = (s: string) => s.replace(/(^|[-_])([a-z0-9])/g, (_, __, c: string) => c.toUpperCase())

export function a2uiName(type: string): string {
  return BASIC[type] ?? COMPONENTS[type]?.a2ui ?? pascal(type)
}

// ------------------------------------------------------------------ values

function tplPart(e: Expr): string | null {
  if (e.k === "state") return `\${/${e.id}}`
  if (e.k === "field") return `\${${e.name}}`
  return null
}

export function dyn(v: Value | undefined): unknown {
  if (v === undefined) return undefined
  if (typeof v !== "object" || v === null) return v
  const e = v as Expr
  switch (e.k) {
    case "num":
    case "str":
    case "bool":
      return e.v
    case "state":
      return { "@path": `/${e.id}` }
    case "field":
      return { "@path": e.name }
    case "bin":
      return { "@call": "math", args: { op: e.op, a: dyn(e.a), b: dyn(e.b) } }
    case "tpl": {
      if (e.parts.every((p) => typeof p === "string")) return e.parts.join("")
      const simple = e.parts.every((p) => typeof p === "string" || tplPart(p) !== null)
      if (simple)
        return {
          "@call": "formatString",
          args: { value: e.parts.map((p) => (typeof p === "string" ? p.replace(/\$\{/g, "\\${") : tplPart(p))).join("") },
        }
      return { "@call": "concat", args: { values: e.parts.map((p) => (typeof p === "string" ? p : dyn(p))) } }
    }
  }
}

/** A2UI dynamic value → Jot expression (or a plain value). */
export function undyn(v: unknown): Value | undefined {
  if (v === undefined) return undefined
  if (v === null || typeof v !== "object" || Array.isArray(v)) return v as Value
  const o = v as J
  if (typeof o["@path"] === "string") {
    const p = o["@path"] as string
    return p.startsWith("/") ? { k: "state", id: p.slice(1) } : { k: "field", name: p }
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

function styleOut(s: Style): J | undefined {
  const o: J = {}
  for (const [k, v] of Object.entries(s.base)) o[k] = dyn(v)
  for (const [st, m] of Object.entries(s.states)) {
    const x: J = {}
    for (const [k, v] of Object.entries(m)) x[k] = dyn(v)
    o[`:${st}`] = x
  }
  return Object.keys(o).length ? o : undefined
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
  const s = toSurface(ir, opts)
  return [{ version: "1.0", createSurface: s }]
}

export function toSurface(ir: IR, opts: { surfaceId?: string } = {}): Surface {
  const comps: J[] = []
  const used = new Set<string>()
  const idFor = (n: IRNode) => {
    let id = n.key
    while (used.has(id)) id += "_"
    used.add(id)
    return id
  }
  const dataModel: J = {}
  // state in a stable order (by id), so a round trip writes the same bytes
  for (const [id, st] of Object.entries(ir.state).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) if (st.default !== null && st.default !== undefined) dataModel[id] = st.default
  for (const [name, rows] of Object.entries(ir.data)) dataModel[name] = rows

  const emit = (n: IRNode, forcedId?: string): string => {
    const id = forcedId ?? idFor(n)
    const c: J = { id, component: a2uiName(n.type) }
    comps.push(c) // parent before children: reads top-down like the source
    const basic = BASIC[n.type]
    const text = dyn(n.text)
    const kids = n.children.filter((k) => k.type !== "data")
    // the label: basic components each name it their own way
    if (text !== undefined) {
      if (n.type === "button") {
        const lid = `${id}.label`
        used.add(lid)
        c.child = lid
        comps.push({ id: lid, component: "Text", text })
      } else if (basic && basic !== "Text" && basic !== "Card" && basic !== "Image" && basic !== "Icon") c.label = text
      else c.text = text
    }
    if (n.props.sub !== undefined) c.sub = dyn(n.props.sub)
    // the value: a #id is a binding to its place in the data model
    if (n.id && !n.value) c.value = { "@path": `/${n.id}` }
    else if (n.value) c.value = dyn(n.value)
    if (n.id && n.value) c.state = n.id
    if (n.type === "textarea") c.variant = "longText"
    if (n.type === "password") c.variant = "obscured"
    if (n.type === "radio") c.variant = "mutuallyExclusive"
    if (n.type === "checks") c.variant = "multipleSelection"
    if (n.type === "date") c.enableDate = true
    if (n.type === "image" && n.props.src !== undefined) c.url = dyn(n.props.src)
    if (n.type === "icon" && n.options?.[0]) c.name = n.options[0]
    if (n.options) c.options = basic === "ChoicePicker" ? n.options.map((o) => ({ label: o, value: o })) : n.options
    if (n.range) {
      c.min = n.range[0]
      c.max = n.range[1]
    }
    for (const [k, v] of Object.entries(n.props)) {
      if (k === "sub" || (n.type === "image" && k === "src")) continue
      // Jot's label: is the accessible name; A2UI's label is visible text
      const key = k === "label" ? "ariaLabel" : HANDLED.has(k) ? `prop_${k}` : k
      c[key] = dyn(v)
    }
    if (n.traits.length) c.traits = n.traits
    // events: a button's first !after is basic's action; the rest (and every ?before) go in events
    const evs = [...n.events]
    if (n.type === "button") {
      const i = evs.findIndex((e) => e.kind === "after")
      if (i >= 0) {
        c.action = { event: { name: evs[i].action } }
        evs.splice(i, 1)
      }
    }
    if (evs.length) c.events = evs.map((e) => (e.kind === "before" ? { name: e.action, approve: true } : { name: e.action }))
    const st = styleOut(n.style)
    if (st) c.style = st
    if (Object.keys(n.parts).length) {
      const p: J = {}
      for (const [name, spec] of Object.entries(n.parts)) {
        const x: J = { ...(styleOut(spec.style) ?? {}) }
        if (spec.placement) x.placement = spec.placement
        p[name] = x
      }
      c.parts = p
    }
    if (n.escape) {
      c.lang = n.escape.lang
      c.code = n.escape.source
    }
    if (n.type === "json") return id // spliced IR is its children
    // children
    if (n.bind && kids.length) {
      let tpl: string
      if (kids.length === 1) tpl = emit(kids[0])
      else {
        tpl = `${id}.item`
        used.add(tpl)
        const col: J = { id: tpl, component: "Column" }
        comps.push(col)
        col.children = kids.map((k) => emit(k))
      }
      c.children = { componentId: tpl, path: `/${n.bind}` }
    } else if (n.bind) c.data = { "@path": `/${n.bind}` }
    else if (n.type === "tabs") {
      c.tabs = kids.map((t) => {
        const tid = idFor(t)
        const col: J = { id: tid, component: "Column", children: [] as string[] }
        comps.push(col)
        if (t.id) col.tabValue = t.id
        if (t.props.icon) col.icon = t.props.icon
        ;(col.children as string[]).push(...t.children.map((k) => emit(k)))
        return { title: dyn(t.text) ?? "", child: tid }
      })
    } else if (n.type === "card" && kids.length) {
      if (kids.length === 1) c.child = emit(kids[0])
      else {
        const bid = `${id}.body`
        used.add(bid)
        const col: J = { id: bid, component: "Column" }
        comps.push(col)
        c.child = bid
        col.children = kids.map((k) => emit(k))
      }
    } else if (kids.length) c.children = kids.map((k) => emit(k))
    return id
  }

  const tops = ir.nodes.filter((n) => n.type !== "data")
  if (tops.length === 1) emit(tops[0], "root")
  else if (tops.length > 1) {
    const root: J = { id: "root", component: "Column" }
    used.add("root")
    comps.push(root)
    root.children = tops.map((n) => emit(n))
  }
  return { surfaceId: opts.surfaceId ?? "jot", catalogId: JOT_CATALOG, dataModel, components: comps }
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

const HANDLED = new Set(["id", "component", "catalogId", "text", "label", "sub", "value", "state", "options", "min", "max", "traits", "action", "events", "style", "parts", "lang", "code", "children", "child", "tabs", "data", "variant", "enableDate", "url", "name", "tabValue"])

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
  const collections: Record<string, unknown[]> = {}
  for (const [k, v] of Object.entries(data)) if (Array.isArray(v) && v.some((x) => x && typeof x === "object")) collections[k] = v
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
    if (val && typeof val === "object" && (val as Expr).k === "state" && !c.state) n.id = (val as { id: string }).id
    else if (val !== undefined) n.value = toExpr(val)
    if (typeof c.state === "string") n.id = c.state
    if (Array.isArray(c.options)) n.options = c.options.map((o) => (o && typeof o === "object" ? String((o as J).value ?? (o as J).label) : String(o)))
    if (typeof c.min === "number" && typeof c.max === "number") n.range = [c.min, c.max]
    if (Array.isArray(c.traits)) n.traits = c.traits.map(String)
    const act = c.action as J | undefined
    const ev = act?.event as J | undefined
    if (ev?.name) n.events.push({ kind: "after", action: String(ev.name) })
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
      n.bind = String(t.path ?? "").replace(/^\//, "")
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
    if (c.data && typeof c.data === "object" && typeof (c.data as J)["@path"] === "string") n.bind = String((c.data as J)["@path"]).replace(/^\//, "")
    if (n.id && !state[n.id]) {
      const kind = (COMPONENTS[type]?.state ?? "any") as StateEntity["kind"]
      state[n.id] = { id: n.id, kind, default: n.id in data ? data[n.id] : null, node: n.key }
    }
    return n
  }
  const root = build("root", new Set())
  const nodes = root ? (root.key === "n1" && root.type === "col" && !comps.get("root")?.style && Object.keys(root.props).length === 0 && !root.text && (comps.get("root")?.children as unknown[])?.length > 1 ? root.children : [root]) : []
  // state that lives only in the data model (set by logic, read by text)
  for (const [k, v] of Object.entries(data)) if (!state[k] && !collections[k]) state[k] = { id: k, kind: "any", default: v, node: "" }
  return { version: 1, nodes, state, data: collections }
}
