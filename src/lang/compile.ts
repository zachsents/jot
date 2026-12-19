// AST → widget IR, plus a report of constructs, escapes and platform degradation.

import type {
  Diagnostic,
  Expr,
  IR,
  IRNode,
  PartSpec,
  PlatformNote,
  Report,
  StateEntity,
  Style,
  SubtreeReport,
  Value,
} from "./ir"
import { type AstNode, type Tok, parse, parseTemplate, readExpr } from "./parser"
import { collectDefs, expandDefs } from "./defs"
import { COMPONENTS, componentPlatforms, FENCE_TYPES, FLAGS, GLOBAL_FLAGS, PLACEMENTS, STATES, STYLE_KEYS, TRAITS } from "./vocab"

export interface Compiled {
  ir: IR
  report: Report
}

/**
 * Loads the compiler. Await it once before the first compile(); after that compile() is synchronous.
 * Safe to call any number of times. (A no-op until the compiler moves to Rust/wasm.)
 */
export function init(): Promise<void> {
  return Promise.resolve()
}

const emptyStyle = (): Style => ({ base: {}, states: {} })

function parseScalar(v: string): string | number | boolean {
  if (v === "true" || v === "on" || v === "yes") return true
  if (v === "false" || v === "off" || v === "no") return false
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v)
  if (v.startsWith('"')) {
    try {
      return JSON.parse(v)
    } catch {
      return v.slice(1)
    }
  }
  return v
}

function parseValue(v: string): Value {
  if (v.startsWith("#")) return { k: "state", id: v.slice(1) }
  if (v.startsWith("^")) return { k: "field", name: v.slice(1) }
  return parseScalar(v)
}

export interface CompileOptions {
  data?: Record<string, unknown[]>
  /**
   * The source is complete (not a prefix of a stream): its last line is whole even with no trailing
   * newline, so nothing is left partial (a chart reports, a video loads at once).
   */
  final?: boolean
}

export function compile(source: string, opts: CompileOptions = {}): Compiled {
  const ast = parse(source, { final: opts.final })
  const diagnostics: Diagnostic[] = [...ast.diagnostics]
  const defTable = collectDefs(ast.nodes, diagnostics)
  ast.nodes = expandDefs(ast.nodes, defTable, diagnostics)
  const state: Record<string, StateEntity> = {}
  const data: Record<string, unknown[]> = { ...(opts.data ?? {}) }
  const targets: { id: string; parts: AstNode["parts"]; line: number }[] = []
  const byId = new Map<string, IRNode>()

  const applyMods = (mods: Tok[], node: { style: Style; placement?: string }, line: number, propsOut?: Record<string, Value>) => {
    let scope = node.style.base
    for (const tok of mods) {
      if (tok.t === "state") {
        if (PLACEMENTS[tok.v]) node.placement = PLACEMENTS[tok.v]
        else if (STATES.has(tok.v)) scope = node.style.states[tok.v] ??= {}
        else diagnostics.push({ line, level: "warn", message: `unknown state :${tok.v}` })
      } else if (tok.t === "prop") {
        if (STYLE_KEYS.has(tok.k) || !propsOut) scope[tok.k] = parseValue(tok.v)
        else propsOut[tok.k] = parseValue(tok.v)
      }
    }
  }

  const build = (a: AstNode): IRNode | null => {
    // a bare fence becomes an escape node of its language
    let type = a.type
    if (!type && a.fence) type = FENCE_TYPES[a.fence.lang] ?? "html"
    if (!type) {
      const first = a.head[0]
      type = first?.t === "str" || first?.t === "field" ? "text" : "row"
    }
    if (!COMPONENTS[type]) {
      diagnostics.push({ line: a.line, level: "warn", message: `unknown component '${type}', drawn as a box` })
    }
    const node: IRNode = {
      key: a.key ?? `n${a.line}`,
      type,
      props: {},
      traits: [],
      events: [],
      style: emptyStyle(),
      parts: {},
      children: [],
      line: a.line,
    }
    if (a.partial) node.partial = true
    if (a.defOf) node.def = a.defOf
    if (a.fence) node.escape = { ...a.fence }

    const toks = a.head
    const options: string[] = []
    let piped = false
    const flagWords = COMPONENTS[type]?.flags
    const styleHolder = { style: node.style, placement: undefined as string | undefined }
    let scope = node.style.base
    for (let i = 0; i < toks.length; i++) {
      const tok = toks[i]
      const prevPipe = toks[i - 1]?.t === "pipe"
      const nextPipe = toks[i + 1]?.t === "pipe"
      switch (tok.t) {
        case "str":
          if (prevPipe || nextPipe) {
            options.push(tok.v)
            piped = true
          }
          else if (!node.text) node.text = parseTemplate(tok.v)
          else {
            // a plain subtitle stays a plain string (the same on the wire both ways)
            const t = parseTemplate(tok.v)
            node.props.sub = t.k === "str" ? t.v : t
          }
          break
        case "word":
          if (FLAGS.has(tok.v) && !prevPipe && !nextPipe) scope[tok.v] = true
          // a bare flag word (`multiple`, `required`, a component's own) is a boolean prop, not an option
          else if (!prevPipe && !nextPipe && (GLOBAL_FLAGS.has(tok.v) || flagWords?.includes(tok.v))) node.props[tok.v] = true
          else {
            options.push(tok.v)
            if (prevPipe || nextPipe) piped = true
          }
          break
        case "pipe":
          break
        case "id":
        case "field":
        case "num": {
          if (tok.t === "num" && (prevPipe || nextPipe)) {
            options.push(String(tok.v))
            piped = true
            break
          }
          if (tok.t === "id" && toks[i + 1]?.t !== "op") {
            node.id = tok.v
            break
          }
          const r = readExpr(toks, i)
          if (r) {
            node.value = r.expr
            i = r.next - 1
          }
          break
        }
        case "op":
          break
        case "def":
          if (tok.v) node.default = parseScalar(tok.v)
          break
        case "bind":
          if (COMPONENTS[type]?.collection || type === "chart" || type === "data") node.bind = tok.v
          else if (COMPONENTS[type]?.state) {
            node.id = tok.v
            diagnostics.push({ line: a.line, level: "info", message: `@${tok.v} on a ${type} read as #${tok.v}` })
          } else node.bind = tok.v
          break
        case "trait":
          if (!TRAITS[tok.v]) diagnostics.push({ line: a.line, level: "warn", message: `unknown behavior +${tok.v}` })
          if (!node.traits.includes(tok.v)) node.traits.push(tok.v)
          break
        case "after":
          node.events.push({ kind: "after", action: tok.v })
          break
        case "before":
          node.events.push({ kind: "before", action: tok.v })
          break
        case "state":
          if (PLACEMENTS[tok.v]) styleHolder.placement = PLACEMENTS[tok.v]
          else if (STATES.has(tok.v)) scope = node.style.states[tok.v] ??= {}
          else diagnostics.push({ line: a.line, level: "warn", message: `unknown state :${tok.v}` })
          break
        case "prop":
          if (STYLE_KEYS.has(tok.k)) scope[tok.k] = parseValue(tok.v)
          else node.props[tok.k] = parseValue(tok.v)
          break
        case "range":
          node.range = [tok.a, tok.b]
          break
      }
    }
    if (options.length) node.options = options
    if (styleHolder.placement) {
      const popup = (node.parts.popup ??= { style: emptyStyle() })
      popup.placement = styleHolder.placement as PartSpec["placement"]
    }
    for (const p of a.parts) {
      const part = (node.parts[p.name] ??= { style: emptyStyle() })
      const holder = { style: part.style, placement: part.placement as string | undefined }
      applyMods(p.mods, holder, a.line)
      if (holder.placement) part.placement = holder.placement as PartSpec["placement"]
    }

    // state entity
    const def = COMPONENTS[type]
    if (node.id && def?.state) {
      let d: unknown = node.default
      if (d === undefined) {
        if (def.state === "number") d = node.range ? node.range[0] : 0
        else if (def.state === "boolean") d = false
        // a string control starts on its first choice only when it has a real list of choices (a | b)
        else if (def.state === "string") d = piped ? (node.options?.[0] ?? "") : ""
        else if (def.state === "list") d = []
        else d = null
      }
      if (def.state === "list" && typeof d === "string") d = d.split(",").map((x) => x.trim()).filter(Boolean)
      if (def.state === "list" && d !== null && !Array.isArray(d)) d = [d]
      state[node.id] = { id: node.id, kind: def.state, default: d, node: node.key }
    } else if (node.id && !state[node.id]) {
      state[node.id] = { id: node.id, kind: "any", default: node.default ?? null, node: node.key }
    }
    if (node.id) byId.set(node.id, node)

    // data fences fill collections instead of rendering
    if (type === "data" && node.escape) {
      if (node.escape.complete && node.bind) {
        try {
          const v = JSON.parse(node.escape.source)
          data[node.bind] = Array.isArray(v) ? v : [v]
        } catch (e) {
          diagnostics.push({ line: a.line, level: "warn", message: `data @${node.bind}: ${(e as Error).message}` })
        }
      }
    }
    // a raw widget-JSON fence is spliced in as IR, still addressable
    if (type === "json" && node.escape?.complete) {
      try {
        const raw = JSON.parse(node.escape.source)
        const nodes = (Array.isArray(raw) ? raw : [raw]).map((r, i) => fromWire(r, `${node.key}.${i}`, a.line))
        node.children = nodes
      } catch (e) {
        diagnostics.push({ line: a.line, level: "warn", message: `json: ${(e as Error).message}` })
      }
    }

    for (const c of a.children) {
      if (!c.type && !c.fence && c.target === undefined && c.head.length === 0) continue
      if (c.target !== undefined && !c.type) {
        targets.push({ id: c.target, parts: c.parts, line: c.line })
        continue
      }
      const child = build(c)
      if (child) node.children.push(child)
    }
    return node
  }

  const nodes: IRNode[] = []
  for (const a of ast.nodes) {
    if (a.target !== undefined && !a.type) {
      targets.push({ id: a.target, parts: a.parts, line: a.line })
      continue
    }
    const n = build(a)
    if (n) nodes.push(n)
  }
  // `#room > popup :above` lines address parts of entities declared elsewhere
  for (const t of targets) {
    const node = byId.get(t.id)
    if (!node) {
      diagnostics.push({ line: t.line, level: "info", message: `#${t.id} not declared yet` })
      continue
    }
    for (const p of t.parts) {
      const part = (node.parts[p.name] ??= { style: emptyStyle() })
      const holder = { style: part.style, placement: part.placement as string | undefined }
      applyMods(p.mods, holder, t.line)
      if (holder.placement) part.placement = holder.placement as PartSpec["placement"]
    }
  }

  const ir: IR = { version: 1, nodes, state, data }
  return { ir, report: makeReport(ir, diagnostics) }
}

// ---------------------------------------------------------------- report

function exprConstructs(e: Expr | Value | undefined, out: Set<string>) {
  if (e === undefined || typeof e !== "object") return
  switch (e.k) {
    case "field":
      out.add("^field")
      break
    case "state":
      out.add("#ref")
      break
    case "bin":
      out.add("math")
      exprConstructs(e.a, out)
      exprConstructs(e.b, out)
      break
    case "tpl":
      if (e.parts.some((p) => typeof p !== "string")) out.add("{interpolation}")
      for (const p of e.parts) if (typeof p !== "string") exprConstructs(p, out)
      break
  }
}

function styleConstructs(s: Style, out: Set<string>) {
  const scan = (m: Record<string, Value>) => {
    for (const v of Object.values(m)) {
      out.add("token")
      if (typeof v === "string" && v.startsWith("[")) out.add("[arbitrary]")
      exprConstructs(v, out)
    }
  }
  scan(s.base)
  for (const st of Object.values(s.states)) {
    out.add(":state style")
    scan(st)
  }
}

export function nodeConstructs(n: IRNode): { constructs: Set<string>; escapes: Set<string> } {
  const constructs = new Set<string>(["element"])
  const escapes = new Set<string>()
  if (n.text) {
    constructs.add('"text"')
    exprConstructs(n.text, constructs)
  }
  if (n.value) exprConstructs(n.value, constructs)
  if (n.id) constructs.add("#id")
  if (n.def) constructs.add("def")
  if (n.default !== undefined) constructs.add("=default")
  if (n.bind) constructs.add("@collection")
  if (n.options) constructs.add("a | b")
  if (n.range) constructs.add("a..b")
  for (const t of n.traits) constructs.add(`+${t}`)
  for (const e of n.events) constructs.add(e.kind === "after" ? "!action" : "?action")
  styleConstructs(n.style, constructs)
  for (const v of Object.values(n.props)) exprConstructs(v, constructs)
  for (const p of Object.values(n.parts)) {
    constructs.add("> part")
    if (p.placement) constructs.add(":placement")
    styleConstructs(p.style, constructs)
  }
  if (n.escape) escapes.add(n.escape.lang)
  return { constructs, escapes }
}

function makeReport(ir: IR, diagnostics: Diagnostic[]): Report {
  const subtrees: SubtreeReport[] = []
  const platforms: PlatformNote[] = []
  const totals: Record<string, number> = {}
  const walk = (n: IRNode): { c: Set<string>; e: Set<string> } => {
    const own = nodeConstructs(n)
    for (const c of own.constructs) totals[c] = (totals[c] ?? 0) + 1
    for (const e of own.escapes) totals[`\`\`\`${e}`] = (totals[`\`\`\`${e}`] ?? 0) + 1
    const c = new Set(own.constructs)
    const e = new Set(own.escapes)
    for (const ch of n.children) {
      const r = walk(ch)
      r.c.forEach((x) => c.add(x))
      r.e.forEach((x) => e.add(x))
    }
    if (n.children.length || n.escape) {
      subtrees.push({ node: n.key, type: n.type, line: n.line, constructs: [...c].sort(), escapes: [...e].sort() })
    }
    for (const [platform, sn] of Object.entries(componentPlatforms(n.type))) {
      if (!sn) continue
      platforms.push({ node: n.key, type: n.type, line: n.line, platform: platform as PlatformNote["platform"], support: sn[0], note: sn[1] })
    }
    for (const t of n.traits) {
      const td = TRAITS[t]
      if (!td) continue
      for (const [platform, [support, note]] of Object.entries(td.platforms)) {
        platforms.push({ node: n.key, type: `+${t}`, line: n.line, platform: platform as PlatformNote["platform"], support, note })
      }
    }
    const popup = n.parts.popup
    if (popup?.placement) {
      platforms.push({
        node: n.key,
        type: `${n.type} > popup :${popup.placement}`,
        line: n.line,
        platform: "swiftui",
        support: "degraded",
        note: "iPhone presents popovers as sheets unless presentationCompactAdaptation(.popover)",
      })
    }
    return { c, e }
  }
  ir.nodes.forEach(walk)
  subtrees.sort((a, b) => a.line - b.line)
  return { subtrees, platforms, diagnostics, constructs: totals }
}

// ---------------------------------------------------------------- wire format

/** The IR as an agent would have to write it: no keys, lines or streaming flags, no empty fields. */
export function toWire(ir: IR): unknown {
  const strip = (n: IRNode): Record<string, unknown> => {
    const o: Record<string, unknown> = { type: n.type }
    if (n.text) o.text = n.text
    if (n.value) o.value = n.value
    if (n.id) o.id = n.id
    if (n.default !== undefined) o.default = n.default
    if (n.bind) o.bind = n.bind
    if (n.options) o.options = n.options
    if (n.range) o.range = n.range
    if (Object.keys(n.props).length) o.props = n.props
    if (n.traits.length) o.traits = n.traits
    if (n.events.length) o.events = n.events
    const st: Record<string, unknown> = {}
    if (Object.keys(n.style.base).length) st.base = n.style.base
    if (Object.keys(n.style.states).length) st.states = n.style.states
    if (Object.keys(st).length) o.style = st
    if (Object.keys(n.parts).length) o.parts = n.parts
    if (n.escape) o.escape = { lang: n.escape.lang, source: n.escape.source }
    if (n.children.length && n.type !== "json") o.children = n.children.map(strip)
    return o
  }
  const nodes = ir.nodes.filter((n) => n.type !== "data").map(strip)
  return nodes.length === 1 ? nodes[0] : nodes
}

/** Raw widget JSON (wire format) back into IR nodes, for ```json escapes. */
export function fromWire(raw: any, key: string, line: number): IRNode {
  const n: IRNode = {
    key,
    type: String(raw?.type ?? "col"),
    props: raw?.props ?? {},
    traits: raw?.traits ?? [],
    events: raw?.events ?? [],
    style: { base: raw?.style?.base ?? {}, states: raw?.style?.states ?? {} },
    parts: raw?.parts ?? {},
    children: [],
    line,
  }
  if (typeof raw?.text === "string") n.text = { k: "str", v: raw.text }
  else if (raw?.text) n.text = raw.text
  if (raw?.value !== undefined) n.value = typeof raw.value === "number" ? { k: "num", v: raw.value } : raw.value
  for (const k of ["id", "default", "bind", "options", "range"] as const) if (raw?.[k] !== undefined) (n as any)[k] = raw[k]
  if (raw?.escape) n.escape = { lang: raw.escape.lang, source: raw.escape.source, complete: true }
  n.children = (raw?.children ?? []).map((c: unknown, i: number) => fromWire(c, `${key}.${i}`, line))
  return n
}
