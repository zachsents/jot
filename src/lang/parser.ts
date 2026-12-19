// Line-oriented, streaming-tolerant parser.
// Any prefix of a valid document parses: an unterminated string ends at the line's end,
// an unterminated fence holds what has arrived so far, an unknown token is skipped with a note.

import type { Diagnostic, Expr } from "./ir"

export type Tok =
  | { t: "word"; v: string }
  | { t: "str"; v: string; open: boolean }
  | { t: "id"; v: string }
  | { t: "def"; v: string }
  | { t: "bind"; v: string }
  | { t: "field"; v: string }
  | { t: "trait"; v: string }
  | { t: "after"; v: string }
  | { t: "before"; v: string }
  | { t: "state"; v: string }
  | { t: "prop"; k: string; v: string }
  | { t: "range"; a: number; b: number }
  | { t: "num"; v: number }
  | { t: "op"; v: "+" | "-" | "*" | "/" }
  | { t: "pipe" }
  | { t: "gt" }

export interface PartAst {
  name: string
  mods: Tok[]
}

export interface AstNode {
  line: number
  indent: number
  type?: string
  /** `#room > popup …` with no type: addresses a part of an existing entity */
  target?: string
  head: Tok[]
  parts: PartAst[]
  fence?: { lang: string; source: string; complete: boolean }
  children: AstNode[]
  partial: boolean
  /** a stable key other than `n<line>` (nodes expanded from a def) */
  key?: string
  /** the def this node was expanded from */
  defOf?: string
}

export interface Ast {
  nodes: AstNode[]
  diagnostics: Diagnostic[]
}

const IDENT = /[A-Za-z0-9_\-.]/

export function lexLine(src: string, line: number, diags: Diagnostic[]): Tok[] {
  const toks: Tok[] = []
  let i = 0
  const n = src.length
  const ident = () => {
    const s = i
    while (i < n && IDENT.test(src[i])) i++
    // trailing dots are never part of a name ("1..14" is lexed elsewhere)
    while (i > s && src[i - 1] === ".") i--
    return src.slice(s, i)
  }
  const readString = (): { v: string; open: boolean } => {
    i++ // opening quote
    let v = ""
    while (i < n) {
      const c = src[i]
      if (c === "\\" && i + 1 < n) {
        v += src[i + 1]
        i += 2
        continue
      }
      if (c === '"') {
        i++
        return { v, open: false }
      }
      v += c
      i++
    }
    return { v, open: true }
  }
  const readValue = (): string => {
    if (src[i] === "[") {
      const s = i
      let depth = 0
      while (i < n) {
        if (src[i] === "[") depth++
        if (src[i] === "]") {
          depth--
          if (depth === 0) {
            i++
            break
          }
        }
        i++
      }
      return src.slice(s, i)
    }
    if (src[i] === '"') {
      const s = readString()
      return JSON.stringify(s.v)
    }
    const s = i
    while (i < n && !/\s/.test(src[i])) i++
    return src.slice(s, i)
  }

  while (i < n) {
    const c = src[i]
    if (c === " " || c === "\t") {
      i++
      continue
    }
    if (c === "/" && src[i + 1] === "/") break // comment to end of line
    if (c === '"') {
      const s = readString()
      toks.push({ t: "str", v: s.v, open: s.open })
      continue
    }
    const next = src[i + 1] ?? ""
    const isSpaceAfter = next === "" || /\s/.test(next)
    if ((c === "+" || c === "-" || c === "*" || c === "/") && isSpaceAfter) {
      toks.push({ t: "op", v: c })
      i++
      continue
    }
    if (c === "|") {
      toks.push({ t: "pipe" })
      i++
      continue
    }
    if (c === ">") {
      toks.push({ t: "gt" })
      i++
      continue
    }
    if (c === "#" || c === "@" || c === "^" || c === "+" || c === "!" || c === "?" || c === ":") {
      i++
      const name = ident()
      if (!name) {
        if (i >= n) break // a sigil at the end of a streaming line
        diags.push({ line, level: "warn", message: `stray '${c}' ignored` })
        continue
      }
      const kind = ({ "#": "id", "@": "bind", "^": "field", "+": "trait", "!": "after", "?": "before", ":": "state" } as const)[c]
      toks.push({ t: kind, v: name } as Tok)
      continue
    }
    if (c === "=") {
      i++
      toks.push({ t: "def", v: i < n ? readValue() : "" })
      continue
    }
    if (/[0-9]/.test(c) || (c === "-" && /[0-9]/.test(next))) {
      const m = /^-?\d+(?:\.\d+)?(?:\.\.(-?\d+(?:\.\d+)?)?)?/.exec(src.slice(i))!
      i += m[0].length
      if (m[0].includes("..")) {
        const [a, b] = m[0].split("..")
        if (b !== "") toks.push({ t: "range", a: Number(a), b: Number(b) })
      } else toks.push({ t: "num", v: Number(m[0]) })
      continue
    }
    if (/[A-Za-z_]/.test(c)) {
      const w = ident()
      if (src[i] === ":" && i + 1 < n && !/\s/.test(src[i + 1])) {
        i++
        toks.push({ t: "prop", k: w, v: readValue() })
      } else if (src[i] === ":" && i + 1 >= n) {
        i++ // `tone:` mid-stream: wait for the value
      } else toks.push({ t: "word", v: w })
      continue
    }
    if (c === "[") {
      toks.push({ t: "word", v: readValue() })
      continue
    }
    // one character, even outside the Basic Multilingual Plane (an emoji is two UTF-16 units)
    const ch = String.fromCodePoint(src.codePointAt(i)!)
    diags.push({ line, level: "warn", message: `unexpected '${ch}' ignored` })
    i += ch.length
  }
  return toks
}

/**
 * Parse a whole (possibly partial) document. While a document streams, its last line (with no newline
 * yet) is partial and an unclosed fence is still being written. `final` says the source is complete: the
 * last line is whole and a fence left open runs to the end.
 */
export function parse(text: string, opts: { final?: boolean } = {}): Ast {
  const diagnostics: Diagnostic[] = []
  const lines = text.split("\n")
  const endsWithNewline = text.endsWith("\n") || !!opts.final
  const roots: AstNode[] = []
  const stack: AstNode[] = []
  const placeAt = (node: AstNode) => {
    while (stack.length && stack[stack.length - 1].indent >= node.indent) stack.pop()
    const parent = stack[stack.length - 1]
    if (parent) parent.children.push(node)
    else roots.push(node)
    stack.push(node)
  }

  for (let li = 0; li < lines.length; li++) {
    const raw = lines[li]
    const lineNo = li + 1
    const isLast = li === lines.length - 1
    const partial = isLast && !endsWithNewline
    if (!raw.trim()) continue
    const indent = raw.length - raw.trimStart().length
    const body = raw.trim()

    if (body.startsWith("```")) {
      if (partial && body.length < 3) continue
      const lang = body.slice(3).trim().toLowerCase() || "text"
      const content: string[] = []
      let complete = false
      let j = li + 1
      for (; j < lines.length; j++) {
        const l = lines[j]
        if (l.trim() === "```") {
          complete = true
          break
        }
        content.push(l.slice(Math.min(indent, l.length - l.trimStart().length)))
      }
      // a complete document that ends inside a fence: the fence runs to the end (less the blank lines it ended on)
      if (!complete && opts.final) {
        complete = true
        while (content.length && !content[content.length - 1].trim()) content.pop()
      }
      // a fence attaches to the element above it when indented under it
      const fence = { lang, source: content.join("\n"), complete }
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop()
      const owner = stack[stack.length - 1]
      const node: AstNode = {
        line: lineNo,
        indent,
        head: [],
        parts: [],
        fence,
        children: [],
        partial: !complete,
      }
      if (owner && !owner.fence && FENCE_OWNERS.has(owner.type ?? "") && owner.children.length === 0) {
        owner.fence = fence
        owner.partial = owner.partial || !complete
      } else if (owner) owner.children.push(node)
      else roots.push(node)
      li = j
      continue
    }

    const toks = lexLine(body, lineNo, diagnostics)
    if (!toks.length) continue
    const node: AstNode = { line: lineNo, indent, head: [], parts: [], children: [], partial }
    let k = 0
    if (toks[0].t === "word") {
      node.type = toks[0].v
      k = 1
    } else if (toks[0].t === "id" && toks[1]?.t === "gt") {
      node.target = toks[0].v
      k = 1
    }
    let cur: Tok[] = node.head
    for (; k < toks.length; k++) {
      const tok = toks[k]
      if (tok.t === "gt") {
        const name = toks[k + 1]
        if (name && name.t === "word") {
          const part: PartAst = { name: name.v, mods: [] }
          node.parts.push(part)
          cur = part.mods
          k++
        }
        continue
      }
      cur.push(tok)
    }
    // a line that is only `> part …` styles a part of its parent
    if (!node.type && !node.target && toks[0].t === "gt") {
      const parent = (() => {
        let s = stack.length - 1
        while (s >= 0 && stack[s].indent >= indent) s--
        return stack[s]
      })()
      if (parent) {
        parent.parts.push(...node.parts)
        continue
      }
    }
    placeAt(node)
  }
  return { nodes: roots, diagnostics }
}

/** Components whose body is a fenced block in an existing language. */
export const FENCE_OWNERS = new Set(["shader", "canvas", "chart", "data", "html", "json", "style", "logic"])

/** Build an expression from tokens starting at `from`. Returns the expression and the index after it. */
export function readExpr(toks: Tok[], from: number): { expr: Expr; next: number } | null {
  const operand = (t: Tok | undefined): Expr | null => {
    if (!t) return null
    if (t.t === "num") return { k: "num", v: t.v }
    if (t.t === "field") return { k: "field", name: t.v }
    if (t.t === "id") return { k: "state", id: t.v }
    if (t.t === "str") return { k: "str", v: t.v }
    return null
  }
  const first = operand(toks[from])
  if (!first) return null
  const terms: Expr[] = [first]
  const ops: ("+" | "-" | "*" | "/")[] = []
  let i = from + 1
  while (toks[i]?.t === "op") {
    const rhs = operand(toks[i + 1])
    if (!rhs) {
      i++ // `^price /` mid-stream: drop the dangling operator
      break
    }
    ops.push((toks[i] as { v: "+" }).v)
    terms.push(rhs)
    i += 2
  }
  return { expr: fold(terms, ops), next: i }
}

function fold(terms: Expr[], ops: ("+" | "-" | "*" | "/")[]): Expr {
  // * and / bind tighter than + and -
  const t2: Expr[] = [terms[0]]
  const o2: ("+" | "-")[] = []
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i]
    if (op === "*" || op === "/") t2[t2.length - 1] = { k: "bin", op, a: t2[t2.length - 1], b: terms[i + 1] }
    else {
      o2.push(op)
      t2.push(terms[i + 1])
    }
  }
  let e = t2[0]
  for (let i = 0; i < o2.length; i++) e = { k: "bin", op: o2[i], a: e, b: t2[i + 1] }
  return e
}

/** "Hello {^name}, {#n * 2} left" → template expression */
export function parseTemplate(s: string): Expr {
  if (!s.includes("{")) return { k: "str", v: s }
  const parts: (string | Expr)[] = []
  let i = 0
  while (i < s.length) {
    const open = s.indexOf("{", i)
    if (open < 0) {
      parts.push(s.slice(i))
      break
    }
    if (open > i) parts.push(s.slice(i, open))
    const close = s.indexOf("}", open)
    if (close < 0) {
      // a half-written interpolation (`{#sc` while streaming) is hidden; a lone literal brace stays text
      if (/^\{\s*[#^\w(]/.test(s.slice(open)) && !/[\s;]$/.test(s)) break
      parts.push(s.slice(open))
      break
    }
    const inner = s.slice(open + 1, close)
    const toks = lexLine(inner, 0, [])
    const r = readExpr(toks, 0)
    if (r) parts.push(r.expr)
    i = close + 1
  }
  if (parts.every((p) => typeof p === "string")) return { k: "str", v: parts.join("") }
  return { k: "tpl", parts }
}
