// `def`: component definitions, expanded at compile time (the IR never holds a def, so every backend
// draws them for free). Same grammar as everything else:
//
//   def plan price:0 per:"mo"          ← a def line: its name, then its parameters' defaults
//     card ^text
//       stat "{^price}" "per {^per}"
//       slot                           ← where the instance's children go (else after the body)
//
//   plan "Pro" price:20 tone:accent    ← an instance: "text" is ^text, a second string ^sub, key:value
//     button "Choose"                     are parameters; style tokens, +traits and !events land on its root
//
// `^name` inside a def reads a parameter when the instance or the def names one; otherwise it stays a
// field of the current collection item. An #id a def declares is local to each instance.

import type { Diagnostic } from "./ir"
import type { AstNode, Tok } from "./parser"
import { STYLE_KEYS } from "./vocab"

export interface DefTable {
  defs: Map<string, AstNode>
}

let instanceSeq = 0

/** Pull every `def` out of the tree (anywhere), returning the table. */
export function collectDefs(nodes: AstNode[], diags: Diagnostic[]): DefTable {
  // instances are numbered per compile, so every streamed prefix gives a def's local ids the same names
  instanceSeq = 0
  const defs = new Map<string, AstNode>()
  const walk = (list: AstNode[]) => {
    for (let i = 0; i < list.length; i++) {
      const a = list[i]
      if (a.type === "def") {
        const name = a.head.find((t) => t.t === "word") as { v: string } | undefined
        if (name) {
          if (defs.has(name.v)) diags.push({ line: a.line, level: "warn", message: `def ${name.v} redefined` })
          defs.set(name.v, a)
        }
        list.splice(i, 1)
        i--
        continue
      }
      walk(a.children)
    }
  }
  walk(nodes)
  return { defs }
}

type Arg = { raw: string }

function argToken(raw: string): Tok {
  if (raw.startsWith("#")) return { t: "id", v: raw.slice(1) }
  if (raw.startsWith("^")) return { t: "field", v: raw.slice(1) }
  if (raw.startsWith('"')) {
    try {
      return { t: "str", v: JSON.parse(raw), open: false }
    } catch {
      return { t: "str", v: raw.slice(1), open: true }
    }
  }
  if (/^-?\d+(\.\d+)?$/.test(raw)) return { t: "num", v: Number(raw) }
  return { t: "word", v: raw }
}

/** The text a parameter shows inside a string: a literal as it is, a #ref or ^field as an interpolation. */
function argText(raw: string): string {
  if (raw.startsWith("#") || raw.startsWith("^")) return `{${raw}}`
  if (raw.startsWith('"')) {
    try {
      return JSON.parse(raw)
    } catch {
      return raw.slice(1)
    }
  }
  return raw
}


/**
 * Expand instances of defs in place (recursively, with a depth cap against a def that uses itself).
 * Returns the expanded list (an instance may become several roots).
 */
export function expandDefs(nodes: AstNode[], table: DefTable, diags: Diagnostic[], depth = 0): AstNode[] {
  if (!table.defs.size) return nodes
  const out: AstNode[] = []
  for (const a of nodes) {
    const def = a.type ? table.defs.get(a.type) : undefined
    if (!def) {
      a.children = expandDefs(a.children, table, diags, depth)
      out.push(a)
      continue
    }
    if (depth > 12) {
      diags.push({ line: a.line, level: "warn", message: `def ${a.type} nests too deep (does it use itself?)` })
      continue
    }
    out.push(...instantiate(a, def, table, diags, depth))
  }
  return out
}

function instantiate(inst: AstNode, def: AstNode, table: DefTable, diags: Diagnostic[], depth: number): AstNode[] {
  // parameters: the def's defaults, then the instance's values
  const args = new Map<string, Arg>()
  for (const t of def.head) if (t.t === "prop") args.set(t.k, { raw: t.v })
  const strs = inst.head.filter((t) => t.t === "str") as { v: string }[]
  if (strs[0]) args.set("text", { raw: JSON.stringify(strs[0].v) })
  if (strs[1]) args.set("sub", { raw: JSON.stringify(strs[1].v) })
  const rootMods: Tok[] = []
  const declared = new Set(def.head.filter((t) => t.t === "prop").map((t) => (t as { k: string }).k))
  let instId: string | undefined
  for (const t of inst.head) {
    if (t.t === "prop") {
      if (STYLE_KEYS.has(t.k) && !declared.has(t.k)) rootMods.push(t)
      else args.set(t.k, { raw: t.v })
    } else if (t.t === "trait" || t.t === "after" || t.t === "before" || t.t === "state") rootMods.push(t)
    else if (t.t === "id") instId = t.v
    else if (t.t === "word") rootMods.push(t)
  }
  const prefix = instId ?? `${inst.type}${++instanceSeq}`
  // ids the def declares (an element's own #id) are local to this instance
  const locals = new Set<string>()
  const findLocals = (n: AstNode) => {
    const first = n.head.findIndex((t) => t.t === "id")
    if (first >= 0 && n.head[first + 1]?.t !== "op") locals.add((n.head[first] as { v: string }).v)
    n.children.forEach(findLocals)
  }
  def.children.forEach(findLocals)
  const rename = (id: string) => (locals.has(id) ? `${prefix}_${id}` : id)
  const subStr = (s: string) =>
    s
      .replace(/\{\^([A-Za-z0-9_\-]+)\}/g, (m, k) => (args.has(k) ? argText(args.get(k)!.raw) : m))
      .replace(/#([A-Za-z0-9_\-]+)/g, (m, k) => (locals.has(k) ? `#${rename(k)}` : m))
  const subTok = (t: Tok): Tok => {
    switch (t.t) {
      case "field":
        return args.has(t.v) ? argToken(args.get(t.v)!.raw) : t
      case "id":
        return { t: "id", v: rename(t.v) }
      case "str":
        return { ...t, v: subStr(t.v) }
      case "prop": {
        let v = t.v
        if (v.startsWith("^") && args.has(v.slice(1))) v = args.get(v.slice(1))!.raw
        else if (v.startsWith("#") && locals.has(v.slice(1))) v = `#${rename(v.slice(1))}`
        else if (v.startsWith('"')) v = JSON.stringify(subStr(argText(v)))
        return { ...t, v }
      }
      default:
        return t
    }
  }
  const clone = (n: AstNode): AstNode[] => {
    if (n.type === "slot") return inst.children.map((c) => c)
    return [
      {
        ...n,
        line: n.line,
        head: n.head.map(subTok),
        parts: n.parts.map((p) => ({ name: p.name, mods: p.mods.map(subTok) })),
        fence: n.fence ? { ...n.fence, source: n.fence.source.replace(/\{\^([A-Za-z0-9_\-]+)\}/g, (m, k) => (args.has(k) ? argText(args.get(k)!.raw) : m)) } : undefined,
        children: n.children.flatMap(clone),
        partial: n.partial || inst.partial,
        // an instance's nodes take keys from the instance's line, so two instances never share a key
        key: `${inst.key ?? `n${inst.line}`}.${n.line}`,
        defOf: inst.type,
      } as AstNode,
    ]
  }
  const hasSlot = (n: AstNode): boolean => n.type === "slot" || n.children.some(hasSlot)
  let body = def.children.flatMap(clone)
  if (!def.children.some(hasSlot) && inst.children.length) {
    if (body.length === 1) body[0].children.push(...inst.children)
    else body.push(...inst.children)
  }
  if (body.length === 1) {
    body[0].head.push(...rootMods)
    body[0].parts.push(...inst.parts)
    if (instId && !body[0].head.some((t) => t.t === "id")) body[0].head.push({ t: "id", v: instId })
  } else if (rootMods.length || inst.parts.length) {
    diags.push({ line: inst.line, level: "info", message: `def ${inst.type} has several roots: its style, +traits and !events go on a wrapping col` })
    body = [{ line: inst.line, indent: inst.indent, type: "col", head: rootMods, parts: inst.parts, children: body, partial: inst.partial }]
  }
  return expandDefs(body, table, diags, depth + 1)
}
