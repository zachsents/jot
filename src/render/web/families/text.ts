// The text family on the web: `markdown` (Jot's own small Markdown reader, drawn as DOM nodes) and `diff`
// (Switch's house Diff: rows of what changed between two versions, folded, side by side when wide).
//
// Markdown is read here, not by a library: CommonMark's blocks (headings, paragraphs, lists, quotes, code,
// rules) with GitHub's tables, task lists, strikethrough and bare links, and Jot's ==highlight==. It only ever
// makes DOM nodes from it (textContent, never innerHTML), so raw HTML in the words stays words, and a link
// or picture only goes somewhere safe (http(s) and mailto; pictures http(s)). Every prefix reads: while a
// document streams, a mark or a link still open at its end draws as far as it got, and a fence still open
// shows its code so far. Blocks that didn't change keep their elements between draws.

import "./text.css"
import "@ui-sdk/web/tooltip"
import { announce } from "@ui-sdk/core"
import { evalExpr, fmt } from "../../../lang/eval"
import { registerComponent } from "../core/registry"
import { truthy, type WebRenderer } from "../core/renderer"
import { btn, h, icon, partClass, withTooltip } from "../components/dom"

// ================================================================== Markdown: what it reads to

type Align = "left" | "center" | "right" | ""

export type MdInline =
  | { t: "text"; v: string }
  | { t: "strong" | "em" | "del" | "mark"; c: MdInline[] }
  | { t: "code"; v: string }
  | { t: "link"; href: string; title?: string; c: MdInline[]; pending?: true }
  | { t: "img"; src: string; alt: string; title?: string }
  | { t: "br" }

export interface MdItem {
  task?: boolean
  done?: boolean
  c: MdBlock[]
}

export type MdBlock =
  | { t: "h"; level: number; c: MdInline[] }
  | { t: "p"; c: MdInline[] }
  | { t: "code"; lang: string; text: string; open?: true }
  | { t: "quote"; c: MdBlock[] }
  | { t: "list"; ordered: boolean; start: number; tight: boolean; items: MdItem[] }
  | { t: "table"; align: Align[]; head: MdInline[][]; rows: MdInline[][][] }
  | { t: "hr" }

interface Reader {
  refs: Map<string, { href: string; title?: string }>
  /** the document is still streaming: what runs to its end may be half written */
  partial: boolean
}

// ================================================================== Markdown: blocks

const FENCE = /^( {0,3})(`{3,}|~{3,})(.*)$/
const FENCE_END = /^ {0,3}(`{3,}|~{3,})[ \t]*$/
const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/
const HR = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/
const QUOTE = /^ {0,3}>/
const ITEM = /^( {0,3})([-+*]|\d{1,9}[.)])(?=[ \t]|$)([ \t]*)(.*)$/
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/
const DELIM = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/
const DEF = /^ {0,3}\[((?:[^\]\\]|\\.){1,999})\]:[ \t]*(<[^>\n]*>|\S+)(?:[ \t]+("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^)\\]|\\.)*\)))?[ \t]*$/

/** A line with its leading tabs as spaces (tab stops of 4), the rest as it is. */
function norm(s: string): string {
  if (!/^[ \t]*\t/.test(s)) return s
  let col = 0
  let i = 0
  while (i < s.length && (s[i] === " " || s[i] === "\t")) {
    col += s[i] === "\t" ? 4 - (col % 4) : 1
    i++
  }
  return " ".repeat(col) + s.slice(i)
}

const indentOf = (s: string) => norm(s).length - norm(s).trimStart().length

/** A line without its first `n` columns of indentation (a tab that straddles them leaves its spaces). */
function stripIndent(s: string, n: number): string {
  let col = 0
  let i = 0
  while (i < s.length && col < n) {
    if (s[i] === " ") {
      col++
      i++
    } else if (s[i] === "\t") {
      const w = 4 - (col % 4)
      if (col + w > n) return " ".repeat(col + w - n) + s.slice(i + 1)
      col += w
      i++
    } else break
  }
  return s.slice(i)
}

const isFenceOpen = (l: string) => {
  const m = FENCE.exec(l)
  return !!m && !(m[2][0] === "`" && m[3].includes("`"))
}

/** A table's cells: split on the pipes that aren't escaped, the outer ones dropped. */
function cells(line: string): string[] {
  let s = line.trim()
  if (s.startsWith("|")) s = s.slice(1)
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1)
  const out: string[] = []
  let cur = ""
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && s[i + 1] === "|") {
      cur += "|"
      i++
    } else if (s[i] === "|") {
      out.push(cur.trim())
      cur = ""
    } else cur += s[i]
  }
  out.push(cur.trim())
  return out
}

const alignOf = (c: string): Align => {
  const l = c.startsWith(":")
  const r = c.endsWith(":")
  return l && r ? "center" : r ? "right" : l ? "left" : ""
}

/** A header row followed by its delimiter row (as many cells, at least one pipe in it). */
function isTableStart(line: string, next: string | undefined) {
  if (next === undefined || !line.includes("|") || !next.includes("|")) return false
  const d = norm(next)
  return DELIM.test(d) && cells(line).length === cells(d).length
}

/** Does this line start a block of its own (so it can't continue a paragraph lazily)? */
const startsBlock = (l: string) => ATX.test(l) || isFenceOpen(l) || HR.test(l) || QUOTE.test(l) || ITEM.test(l)

/** Does this line end the paragraph above it? (An empty item, or one numbered past 1, doesn't.) */
function interrupts(l: string, next: string | undefined) {
  if (ATX.test(l) || HR.test(l) || QUOTE.test(l) || isFenceOpen(l)) return true
  const m = ITEM.exec(l)
  if (m && m[4].trim() && (!/\d/.test(m[2]) || parseInt(m[2], 10) === 1)) return true
  return isTableStart(l, next)
}

/** Lines that leave a fence open (a lazy line can't continue one). */
function inFence(lines: string[]) {
  let fence = ""
  for (const l of lines) {
    const m = /^ {0,3}(`{3,}|~{3,})/.exec(norm(l))
    if (!m) continue
    if (!fence) fence = m[1]
    else if (m[1][0] === fence[0] && m[1].length >= fence.length) fence = ""
  }
  return !!fence
}

const labelKey = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase()

function addRef(refs: Reader["refs"], m: RegExpExecArray) {
  const key = labelKey(m[1])
  if (!key || refs.has(key)) return
  let href = m[2]
  if (href.startsWith("<")) href = href.slice(1, -1)
  const title = m[3] ? unescapeText(m[3].slice(1, -1)) : undefined
  refs.set(key, { href: unescapeText(href), ...(title !== undefined ? { title } : {}) })
}

/** Link definitions (`[id]: url "title"`) anywhere at the top, so a link may come before its definition. */
function collectRefs(lines: string[]): Reader["refs"] {
  const refs: Reader["refs"] = new Map()
  let fence = ""
  let canStart = true
  for (const raw of lines) {
    const l = norm(raw)
    const f = /^ {0,3}(`{3,}|~{3,})/.exec(l)
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !l.slice(f[0].length).trim()) {
        fence = ""
        canStart = true
      }
      continue
    }
    if (f) {
      fence = f[1]
      continue
    }
    if (!l.trim()) {
      canStart = true
      continue
    }
    const m = canStart ? DEF.exec(l) : null
    if (m) {
      addRef(refs, m)
      continue
    }
    canStart = /^ {0,3}(#{1,6}([ \t]|$))/.test(l) || HR.test(l)
  }
  return refs
}

/** Read a Markdown document into blocks. `partial`: it's still streaming, so its end may be half written. */
export function parseMarkdown(src: string, opts: { partial?: boolean } = {}): MdBlock[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n")
  const rd: Reader = { refs: collectRefs(lines), partial: !!opts.partial }
  return blocks(lines, rd, true)
}

/** `tail`: these lines run to the end of the document. */
function blocks(lines: string[], rd: Reader, tail: boolean): MdBlock[] {
  const out: MdBlock[] = []
  const n = lines.length
  // a block that runs to the end of a document still streaming may be half written
  const atEnd = (next: number) => tail && rd.partial && next >= n
  let i = 0
  while (i < n) {
    const line = norm(lines[i])
    if (!line.trim()) {
      i++
      continue
    }
    // indented code (a paragraph's own indented lines are taken by the paragraph below)
    if (indentOf(line) >= 4) {
      const body: string[] = []
      while (i < n && (indentOf(lines[i]) >= 4 || !lines[i].trim())) body.push(stripIndent(lines[i++], 4))
      while (body.length && !body[body.length - 1].trim()) body.pop()
      out.push({ t: "code", lang: "", text: body.join("\n") })
      continue
    }
    let m: RegExpExecArray | null
    if ((m = FENCE.exec(line)) && !(m[2][0] === "`" && m[3].includes("`"))) {
      const indent = m[1].length
      const mark = m[2]
      const body: string[] = []
      let closed = false
      i++
      while (i < n) {
        const c = FENCE_END.exec(norm(lines[i]))
        if (c && c[1][0] === mark[0] && c[1].length >= mark.length) {
          closed = true
          i++
          break
        }
        body.push(stripIndent(lines[i++], indent))
      }
      // streaming: the closing fence arriving a character at a time isn't code
      const lastLine = body[body.length - 1]
      if (!closed && atEnd(i) && lastLine !== undefined && /^ {0,3}(`+|~+)$/.test(lastLine) && lastLine.trim()[0] === mark[0]) body.pop()
      const lang = unescapeText(m[3].trim().split(/\s+/)[0] ?? "")
      out.push(closed ? { t: "code", lang, text: body.join("\n") } : { t: "code", lang, text: body.join("\n"), open: true })
      continue
    }
    if ((m = ATX.exec(line))) {
      out.push({ t: "h", level: m[1].length, c: inline(m[2] ?? "", rd, atEnd(i + 1)) })
      i++
      continue
    }
    if (HR.test(line)) {
      out.push({ t: "hr" })
      i++
      continue
    }
    if (QUOTE.test(line)) {
      const inner: string[] = []
      while (i < n) {
        const l = norm(lines[i])
        if (QUOTE.test(l)) {
          inner.push(l.replace(/^ {0,3}> ?/, ""))
          i++
        } else if (l.trim() && inner.length && inner[inner.length - 1].trim() && !startsBlock(l) && !inFence(inner)) {
          // a lazy line goes on with the quote's paragraph
          inner.push(l)
          i++
        } else break
      }
      out.push({ t: "quote", c: blocks(inner, rd, tail && i >= n) })
      continue
    }
    if (ITEM.test(line)) {
      const r = list(lines, i, rd, tail)
      out.push(r.block)
      i = r.next
      continue
    }
    if (isTableStart(line, lines[i + 1])) {
      const r = table(lines, i, rd, tail)
      out.push(r.block)
      i = r.next
      continue
    }
    // streaming: a table's first row, its delimiter row not here yet (or half here)
    if (atEnd(i + 1) && /^ {0,3}\|/.test(line)) {
      out.push({ t: "table", align: [], head: cells(line).map((c) => inline(c, rd, false)), rows: [] })
      i++
      continue
    }
    if (atEnd(i + 2) && line.includes("|") && /^ {0,3}\|?[ \t:|-]*$/.test(norm(lines[i + 1])) && /[|-]/.test(lines[i + 1])) {
      const head = cells(line)
      const align = cells(norm(lines[i + 1])).map(alignOf)
      out.push({ t: "table", align: head.map((_, k) => align[k] ?? ""), head: head.map((c) => inline(c, rd, false)), rows: [] })
      i += 2
      continue
    }
    if ((m = DEF.exec(line))) {
      addRef(rd.refs, m)
      i++
      continue
    }
    // a paragraph, or a setext heading when a line of = or - underlines it
    const para: string[] = [line.replace(/^[ \t]+/, "")]
    i++
    let level = 0
    while (i < n) {
      const l = norm(lines[i])
      if (!l.trim()) break
      const s = SETEXT.exec(l)
      if (s) {
        // streaming: a lone "-" may be a list item starting rather than an underline
        if (atEnd(i + 1) && /^ {0,3}-{1,2}[ \t]*$/.test(l)) {
          i++
          break
        }
        level = s[1][0] === "=" ? 1 : 2
        i++
        break
      }
      if (interrupts(l, lines[i + 1])) break
      para.push(l.replace(/^[ \t]+/, ""))
      i++
    }
    const text = para.join("\n")
    out.push(level ? { t: "h", level, c: inline(text, rd, false) } : { t: "p", c: inline(text, rd, atEnd(i)) })
  }
  return out
}

function table(lines: string[], start: number, rd: Reader, tail: boolean): { block: MdBlock; next: number } {
  const head = cells(norm(lines[start]))
  const align = cells(norm(lines[start + 1])).map(alignOf)
  const body: string[][] = []
  let i = start + 2
  while (i < lines.length) {
    const l = norm(lines[i])
    if (!l.trim() || startsBlock(l)) break
    body.push(cells(l))
    i++
  }
  const heal = tail && rd.partial && i >= lines.length
  const row = (cs: string[], last: boolean) => head.map((_, k) => inline(cs[k] ?? "", rd, last && heal && k === cs.length - 1))
  return { block: { t: "table", align, head: row(head, false), rows: body.map((cs, k) => row(cs, k === body.length - 1)) }, next: i }
}

function list(lines: string[], start: number, rd: Reader, tail: boolean): { block: MdBlock; next: number } {
  const first = ITEM.exec(norm(lines[start]))!
  const bullet = !/\d/.test(first[2])
  const kind = bullet ? first[2] : first[2].slice(-1)
  const items: MdItem[] = []
  let loose = false
  let gap = false
  let i = start
  while (i < lines.length) {
    const l = norm(lines[i])
    const m = ITEM.exec(l)
    if (!m || HR.test(l)) break
    const b = !/\d/.test(m[2])
    if (b !== bullet || (b ? m[2] : m[2].slice(-1)) !== kind) break
    if (gap) loose = true
    const ind = m[1].length
    const sp = m[3].replace(/\t/g, "    ").length
    const rest = m[4]
    // where the item's content starts: after the marker and its spaces (one, when there are five or more)
    const w = !rest.trim() || sp >= 5 ? ind + m[2].length + 1 : ind + m[2].length + sp
    const body: string[] = [!rest.trim() ? "" : sp >= 5 ? " ".repeat(sp - 1) + rest : rest]
    i++
    let blanks = 0
    while (i < lines.length) {
      const raw = lines[i]
      const l2 = norm(raw)
      if (!l2.trim()) {
        body.push("")
        blanks++
        i++
      } else if (indentOf(l2) >= w) {
        body.push(stripIndent(raw, w))
        blanks = 0
        i++
      } else if (!blanks && body[body.length - 1].trim() && !startsBlock(l2) && !inFence(body)) {
        // a lazy line goes on with the item's paragraph
        body.push(l2.replace(/^[ \t]+/, ""))
        i++
      } else break
    }
    // the blank lines after an item are between items
    let trailing = 0
    while (body.length > 1 && !body[body.length - 1].trim()) {
      body.pop()
      trailing++
    }
    gap = trailing > 0
    // a blank line between the item's own blocks (not inside a list or a fence in it) makes the list loose
    let fence = false
    for (let k = 1; k < body.length; k++) {
      if (/^ {0,3}(`{3,}|~{3,})/.test(body[k])) fence = !fence
      if (!fence && !body[k - 1].trim() && body[k].trim() && !/^\s/.test(body[k]) && !ITEM.test(body[k])) loose = true
    }
    const tm = /^\[([ xX])\](?=[ \t]|$)[ \t]?/.exec(body[0])
    if (tm) body[0] = body[0].slice(tm[0].length)
    const c = blocks(body, rd, tail && i >= lines.length && !trailing)
    items.push(tm ? { task: true, done: tm[1] !== " ", c } : { c })
  }
  return { block: { t: "list", ordered: !bullet, start: bullet ? 1 : parseInt(first[2], 10), tight: !loose, items }, next: i }
}

// ================================================================== Markdown: inline

const ESCAPABLE = /[!-/:-@[-`{-~]/
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c)
const isAlnum = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c)
const isPunct = (c: string | undefined) => c !== undefined && /[\p{P}\p{S}]/u.test(c)

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ensp: " ", emsp: " ", thinsp: " ",
  ndash: "–", mdash: "—", hellip: "…", copy: "©", reg: "®", trade: "™", times: "×", divide: "÷", deg: "°",
  middot: "·", bull: "•", larr: "←", rarr: "→", uarr: "↑", darr: "↓", harr: "↔", lsquo: "‘", rsquo: "’",
  ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", euro: "€", pound: "£", yen: "¥", cent: "¢", sect: "§",
  para: "¶", plusmn: "±", frac12: "½", frac14: "¼", frac34: "¾", minus: "−", le: "≤", ge: "≥", ne: "≠",
  check: "✓", star: "☆", hearts: "♥", micro: "µ", shy: "­", zwj: "‍", zwnj: "‌",
}

function entityAt(s: string, i: number): { ch: string; len: number } | null {
  const m = /^&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z][a-zA-Z0-9]{1,31}));/.exec(s.slice(i, i + 40))
  if (!m) return null
  if (m[3]) return ENTITIES[m[3]] ? { ch: ENTITIES[m[3]], len: m[0].length } : null
  const cp = m[1] ? parseInt(m[1], 10) : parseInt(m[2], 16)
  return { ch: cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff) ? "�" : String.fromCodePoint(cp), len: m[0].length }
}

/** Backslash escapes and entities read as the characters they stand for (in a url, a title, a language). */
function unescapeText(s: string): string {
  let out = ""
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && ESCAPABLE.test(s[i + 1] ?? "")) out += s[++i]
    else if (s[i] === "&") {
      const e = entityAt(s, i)
      if (e) {
        out += e.ch
        i += e.len - 1
      } else out += "&"
    } else out += s[i]
  }
  return out
}

/** Where the run of exactly `len` `ch`s after `from` starts, or -1. */
function findRun(s: string, from: number, ch: string, len: number): number {
  let j = from
  while (j < s.length) {
    if (s[j] !== ch) {
      j++
      continue
    }
    let k = 1
    while (s[j + k] === ch) k++
    if (k === len) return j
    j += k
  }
  return -1
}

/** The `)` that closes the `(` at `i` (nested pairs and escapes skipped), or -1. */
function closeParen(s: string, i: number): number {
  let depth = 0
  for (let j = i; j < s.length; j++) {
    if (s[j] === "\\") j++
    else if (s[j] === "(") depth++
    else if (s[j] === ")" && --depth === 0) return j
  }
  return -1
}

const codeText = (v: string) => {
  const s = v.replace(/\n/g, " ")
  return s.length > 1 && s[0] === " " && s[s.length - 1] === " " && s.trim() ? s.slice(1, -1) : s
}

interface InlineCx {
  rd: Reader
  /** this text runs to the end of a document still streaming: marks still open draw to its end */
  heal: boolean
  /** inside a link's words: no links in it */
  inLink?: boolean
  /** marks still open, nested (a run of them stops nesting and reads as written) */
  depth?: number
  /** searches for a mark's end that found none, per mark: past a few dozen, a mark reads as written (no quadratic scans) */
  misses: Record<string, number>
}

/** Past this many searches that found no end, a mark's character reads as written. */
const MISSES = 48

function inline(s: string, rd: Reader, heal: boolean): MdInline[] {
  return parseInline(s.replace(/[ \t]+$/, ""), { rd, heal, misses: {} })
}

/** Where the mark closing a `w`-long run of `c` opened before `from` is, or -1 (code, links and escapes skipped). */
function closer(s: string, from: number, c: string, w: number): number {
  let depth = 0
  let j = from
  while (j < s.length) {
    const ch = s[j]
    if (ch === "\\") {
      j += 2
      continue
    }
    if (ch === "`") {
      let run = 1
      while (s[j + run] === "`") run++
      const end = findRun(s, j + run, "`", run)
      j = end >= 0 ? end + run : j + run
      continue
    }
    if (ch === "]" && s[j + 1] === "(") {
      const end = closeParen(s, j + 1)
      if (end > 0) {
        j = end + 1
        continue
      }
    }
    if (ch !== c) {
      j++
      continue
    }
    let k = 1
    while (s[j + k] === c) k++
    const before = s[j - 1]
    const after = s[j + k]
    const right = !isSpace(before) && !(c === "_" && isAlnum(after)) && !(isPunct(before) && !isSpace(after) && !isPunct(after))
    const left = !isSpace(after) && !(c === "_" && isAlnum(before)) && !(isPunct(after) && !isSpace(before) && !isPunct(before))
    if (right && depth === 0 && (k === w || (k === 3 && w < 3))) return j + (k - w)
    if (k === w) {
      if (left && !right) depth++
      else if (right && depth > 0) depth--
    }
    j += k
  }
  return -1
}

type LinkAt = { end: number; text: string; href: string; title?: string; pending?: true }

/** A link (or a picture's) at `i` (its `[`): inline `[text](url "title")` or by reference, else null. */
function linkAt(s: string, i: number, cx: InlineCx): LinkAt | null {
  const pending = (text: string): LinkAt | null => (cx.heal ? { end: s.length, text, href: "", pending: true } : null)
  let depth = 0
  let j = i
  for (; j < s.length; j++) {
    const ch = s[j]
    if (ch === "\\") j++
    else if (ch === "`") {
      let run = 1
      while (s[j + run] === "`") run++
      const end = findRun(s, j + run, "`", run)
      j = (end >= 0 ? end + run : j + run) - 1
    } else if (ch === "[") depth++
    else if (ch === "]" && --depth === 0) break
  }
  if (j >= s.length) return s.slice(i + 1).trim() ? pending(s.slice(i + 1)) : null
  const text = s.slice(i + 1, j)
  let k = j + 1
  const skip = () => {
    while (s[k] === " " || s[k] === "\t" || s[k] === "\n") k++
  }
  if (s[k] === "(") {
    k++
    skip()
    let dest: string
    if (s[k] === "<") {
      const e = s.indexOf(">", k + 1)
      if (e < 0) return pending(text)
      if (s.slice(k + 1, e).includes("\n")) return null
      dest = s.slice(k + 1, e)
      k = e + 1
    } else {
      const from = k
      let pd = 0
      while (k < s.length) {
        const ch = s[k]
        if (ch === "\\" && k + 1 < s.length) {
          k += 2
          continue
        }
        if (/\s/.test(ch)) break
        if (ch === "(") pd++
        else if (ch === ")") {
          if (pd === 0) break
          pd--
        }
        k++
      }
      dest = s.slice(from, k)
    }
    skip()
    let title: string | undefined
    if (s[k] === '"' || s[k] === "'" || (s[k] === "(" && dest)) {
      const close = s[k] === "(" ? ")" : s[k]
      let e = k + 1
      while (e < s.length && s[e] !== close) e += s[e] === "\\" ? 2 : 1
      if (e >= s.length) return pending(text)
      title = unescapeText(s.slice(k + 1, e))
      k = e + 1
      skip()
    }
    if (k >= s.length) return pending(text)
    if (s[k] !== ")") return null
    return { end: k + 1, text, href: unescapeText(dest), ...(title !== undefined ? { title } : {}) }
  }
  const refs = cx.rd.refs
  if (s[k] === "[") {
    const e = s.indexOf("]", k + 1)
    if (e < 0) return pending(text)
    const ref = refs.get(labelKey(s.slice(k + 1, e) || text))
    if (ref) return { end: e + 1, text, href: ref.href, ...(ref.title !== undefined ? { title: ref.title } : {}) }
  }
  const ref = refs.get(labelKey(text))
  if (ref) return { end: j + 1, text, href: ref.href, ...(ref.title !== undefined ? { title: ref.title } : {}) }
  return null
}

const wrapMark = (c: string, w: number, inner: MdInline[]): MdInline =>
  c === "~" ? { t: "del", c: inner } : c === "=" ? { t: "mark", c: inner } : w === 3 ? { t: "strong", c: [{ t: "em", c: inner }] } : w === 2 ? { t: "strong", c: inner } : { t: "em", c: inner }

const AUTOLINK = /^<([a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s<>]*)>/
const AUTOMAIL = /^<([a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)>/
const BARE_URL = /^(?:https?:\/\/|www\.)[^\s<]+/i

function parseInline(s: string, cx: InlineCx): MdInline[] {
  const out: MdInline[] = []
  let buf = ""
  const flush = () => {
    if (buf) out.push({ t: "text", v: buf })
    buf = ""
  }
  const n = s.length
  let i = 0
  while (i < n) {
    const c = s[i]
    switch (c) {
      case "\\": {
        const d = s[i + 1]
        if (d === "\n") {
          flush()
          out.push({ t: "br" })
          i += 2
          while (s[i] === " " || s[i] === "\t") i++
          continue
        }
        if (d !== undefined && ESCAPABLE.test(d)) {
          buf += d
          i += 2
          continue
        }
        break
      }
      case "\n": {
        // two spaces before a line break keep the break; any other break is a space
        const hard = / {2,}$/.test(buf)
        buf = buf.replace(/[ \t]+$/, "")
        if (hard) {
          flush()
          out.push({ t: "br" })
        } else buf += "\n"
        i++
        while (s[i] === " " || s[i] === "\t") i++
        continue
      }
      case "&": {
        const e = entityAt(s, i)
        if (e) {
          buf += e.ch
          i += e.len
          continue
        }
        break
      }
      case "`": {
        let run = 1
        while (s[i + run] === "`") run++
        const end = findRun(s, i + run, "`", run)
        if (end >= 0) {
          flush()
          out.push({ t: "code", v: codeText(s.slice(i + run, end)) })
          i = end + run
          continue
        }
        if (cx.heal) {
          // streaming: code still open draws to the end
          const rest = s.slice(i + run)
          if (rest.trim()) {
            flush()
            out.push({ t: "code", v: codeText(rest) })
          }
          i = n
          continue
        }
        buf += s.slice(i, i + run)
        i += run
        continue
      }
      case "!": {
        if (s[i + 1] !== "[" || cx.inLink) break
        const l = linkAt(s, i + 1, cx)
        if (!l) break
        flush()
        // a picture still streaming draws once it's whole
        if (!l.pending) out.push({ t: "img", src: l.href, alt: plainText(parseInline(l.text, { ...cx, heal: false, inLink: true })), ...(l.title ? { title: l.title } : {}) })
        i = l.end
        continue
      }
      case "[": {
        if (cx.inLink) break
        const l = linkAt(s, i, cx)
        if (!l) break
        flush()
        const kids = parseInline(l.text, { ...cx, heal: !!l.pending && cx.heal, inLink: true })
        out.push(l.pending ? { t: "link", href: "", c: kids, pending: true } : { t: "link", href: l.href, ...(l.title ? { title: l.title } : {}), c: kids })
        i = l.end
        continue
      }
      case "<": {
        if (cx.inLink) break
        const head = s.slice(i, i + 2048)
        const m = AUTOLINK.exec(head)
        if (m) {
          flush()
          out.push({ t: "link", href: m[1], c: [{ t: "text", v: m[1] }] })
          i += m[0].length
          continue
        }
        const e = AUTOMAIL.exec(head)
        if (e) {
          flush()
          out.push({ t: "link", href: `mailto:${e[1]}`, c: [{ t: "text", v: e[1] }] })
          i += e[0].length
          continue
        }
        break
      }
      case "*":
      case "_":
      case "~":
      case "=": {
        let run = 1
        while (s[i + run] === c) run++
        // streaming: a mark that's all that's come so far draws nothing yet
        if (cx.heal && i + run >= n) {
          i = n
          continue
        }
        const pair = c === "~" || c === "="
        if (pair && run !== 2) {
          buf += s.slice(i, i + run)
          i += run
          continue
        }
        const prev = s[i - 1]
        const next = s[i + run]
        const opens = !isSpace(next) && !(c === "_" && isAlnum(prev)) && !(isPunct(next) && !isSpace(prev) && !isPunct(prev))
        if (opens && (cx.misses[c] ?? 0) < MISSES) {
          let done = false
          for (const w of pair ? [2] : run >= 3 ? [3, 2, 1] : run === 2 ? [2, 1] : [1]) {
            const at = i + run - w
            const end = closer(s, at + w, c, w)
            if (end < 0) continue
            buf += s.slice(i, at)
            flush()
            out.push(wrapMark(c, w, parseInline(s.slice(at + w, end), { ...cx, heal: false, depth: (cx.depth ?? 0) + 1 })))
            i = end + w
            done = true
            break
          }
          if (done) continue
          cx.misses[c] = (cx.misses[c] ?? 0) + 1
          if (cx.heal && (cx.depth ?? 0) < 16) {
            // streaming: a mark with no end yet runs to the end
            flush()
            out.push(wrapMark(c, pair ? 2 : Math.min(run, 3), parseInline(s.slice(i + run), { ...cx, depth: (cx.depth ?? 0) + 1 })))
            i = n
            continue
          }
        }
        buf += s.slice(i, i + run)
        i += run
        continue
      }
      case "h":
      case "H":
      case "w":
      case "W": {
        if (cx.inLink || isAlnum(s[i - 1]) || s[i - 1] === "/" || s[i - 1] === "@") break
        const m = BARE_URL.exec(s.slice(i, i + 2048))
        if (!m) break
        let u = m[0]
        // trailing punctuation isn't the address's, nor an unbalanced ")"
        for (;;) {
          const last = u[u.length - 1]
          if (/[?!.,:;*_~'"]/.test(last)) u = u.slice(0, -1)
          else if (last === ")" && u.split(")").length > u.split("(").length) u = u.slice(0, -1)
          else break
        }
        if (/^(www\.|https?:\/\/)$/i.test(u) || u.length < 5) break
        flush()
        out.push({ t: "link", href: /^www\./i.test(u) ? `http://${u}` : u, c: [{ t: "text", v: u }] })
        i += u.length
        continue
      }
    }
    buf += c
    i++
  }
  flush()
  return out
}

/** The words of inline marks, without the marks. */
export function plainText(xs: MdInline[]): string {
  return xs.map((x) => (x.t === "text" || x.t === "code" ? x.v : x.t === "br" ? "\n" : x.t === "img" ? x.alt : plainText(x.c))).join("")
}

// ================================================================== Markdown: drawing

const SAFE_LINK = /^(https?:|mailto:)/i
const SAFE_PICTURE = /^https?:\/\//i
const TAGS = { strong: "strong", em: "em", del: "del", mark: "mark" } as const

function inlineNodes(xs: MdInline[]): Node[] {
  const out: Node[] = []
  for (const x of xs) {
    switch (x.t) {
      case "text":
        out.push(document.createTextNode(x.v))
        break
      case "br":
        out.push(document.createElement("br"))
        break
      case "code":
        out.push(h("code", "jot-md-code", x.v))
        break
      case "img": {
        const src = x.src.trim()
        if (SAFE_PICTURE.test(src)) {
          const img = h("img", "jot-md-img")
          img.alt = x.alt
          img.loading = "lazy"
          img.decoding = "async"
          if (x.title) img.title = x.title
          img.src = src
          out.push(img)
        } else if (x.alt) out.push(document.createTextNode(x.alt))
        break
      }
      case "link": {
        const href = x.href.trim()
        if (!x.pending && SAFE_LINK.test(href)) {
          const a = h("a", "jot-link jot-md-link")
          a.href = href
          if (/^https?:/i.test(href)) a.target = "_blank"
          a.rel = "noopener noreferrer"
          if (x.title) a.title = x.title
          a.append(...inlineNodes(x.c))
          out.push(a)
        } else {
          // a link still streaming looks like the link it's becoming; one that goes nowhere safe is its words
          const span = h("span", x.pending ? "jot-link jot-md-link jot-md-pending" : "jot-md-unlinked")
          span.append(...inlineNodes(x.c))
          out.push(span)
        }
        break
      }
      default: {
        const el = h(TAGS[x.t], `jot-md-${x.t}`)
        el.append(...inlineNodes(x.c))
        out.push(el)
      }
    }
  }
  return out
}

/** A block as drawn: its signature (what it was drawn from), its element, and what's kept to redraw it cheaply. */
interface Drawn {
  sig: string
  el: HTMLElement
  kids?: Drawn[]
  lang?: string
  setCode?: (text: string, open: boolean) => void
}

let mdIds = 0

/** Copy a code block's text: the button turns to a check, says so, and turns back. */
function copyButton(read: () => string) {
  const b = btn(undefined, { icon: "copy", aria: "Copy code", cls: "jot-md-copy" })
  b.dataset.variant = "ghost"
  const tip = withTooltip(b, "Copy")
  const content = tip.querySelector("ui-tooltip-content")
  let timer: ReturnType<typeof setTimeout> | undefined
  const say = (done: boolean, failed = false) => {
    b.replaceChildren(icon(done ? "check" : "copy", 16))
    b.toggleAttribute("data-done", done)
    b.setAttribute("aria-label", done ? "Copied" : failed ? "Copy failed" : "Copy code")
    if (content) content.textContent = done ? "Copied" : failed ? "Couldn't copy" : "Copy"
  }
  b.addEventListener("click", () => {
    const text = read()
    const done = () => {
      say(true)
      announce("Copied")
      clearTimeout(timer)
      timer = setTimeout(() => say(false), 1600)
    }
    const write = navigator.clipboard?.writeText(text)
    if (!write) return say(false, true)
    write.then(done, () => say(false, true))
  })
  return tip
}

/** Draws a document's blocks, keeping the elements of the blocks that didn't change. */
class MdDrawer {
  constructor(private scope: string) {}

  blocks(bs: MdBlock[], prev: Drawn[]): Drawn[] {
    const pool = new Map<string, Drawn[]>()
    for (const d of prev) {
      const list = pool.get(d.sig)
      if (list) list.push(d)
      else pool.set(d.sig, [d])
    }
    const used = new Set<Drawn>()
    return bs.map((b, i) => {
      const sig = JSON.stringify(b)
      const same = pool.get(sig)?.find((d) => !used.has(d))
      if (same) {
        used.add(same)
        return same
      }
      const at = prev[i] && !used.has(prev[i]) ? prev[i] : undefined
      // code that grows (a fence streaming) changes its text in place
      if (at?.setCode && b.t === "code" && at.lang === b.lang) {
        used.add(at)
        at.setCode(b.text, !!b.open)
        at.sig = sig
        return at
      }
      if (at?.kids) used.add(at)
      const d = this.block(b, at)
      d.sig = sig
      return d
    })
  }

  private block(b: MdBlock, at?: Drawn): Drawn {
    switch (b.t) {
      case "p": {
        const el = h("p", "jot-md-p")
        el.append(...inlineNodes(b.c))
        return { sig: "", el }
      }
      case "h": {
        const level = Math.min(6, Math.max(1, b.level))
        const el = h(`h${level}`, `jot-md-h jot-md-h${level}`)
        el.append(...inlineNodes(b.c))
        return { sig: "", el }
      }
      case "hr":
        return { sig: "", el: h("hr", "jot-md-hr") }
      case "quote": {
        const el = h("blockquote", "jot-md-quote")
        const kids = this.blocks(b.c, at?.kids ?? [])
        el.append(...kids.map((k) => k.el))
        return { sig: "", el, kids }
      }
      case "list": {
        const el = h(b.ordered ? "ol" : "ul", "jot-md-list")
        if (b.ordered && b.start !== 1) el.setAttribute("start", String(b.start))
        el.toggleAttribute("data-tight", b.tight)
        const prev = at?.kids ?? []
        const kids = b.items.map((it, k) => {
          const sig = JSON.stringify(it)
          const p = prev[k]
          if (p && p.sig === sig) return p
          return this.item(it, sig, p)
        })
        el.append(...kids.map((k) => k.el))
        return { sig: "", el, kids }
      }
      case "table": {
        const wrap = h("div", "jot-md-table-wrap jot-md-scroll")
        wrap.dataset.name = "Table"
        const table = h("table", "jot-md-table")
        const cols = Math.max(b.head.length, ...b.rows.map((r) => r.length))
        const thead = h("thead")
        const hr = h("tr")
        for (let k = 0; k < cols; k++) {
          const th = h("th")
          th.scope = "col"
          if (b.align[k]) th.style.textAlign = b.align[k]
          th.append(...inlineNodes(b.head[k] ?? []))
          hr.append(th)
        }
        thead.append(hr)
        table.append(thead)
        if (b.rows.length) {
          const tbody = h("tbody")
          for (const row of b.rows) {
            const tr = h("tr")
            for (let k = 0; k < cols; k++) {
              const td = h("td")
              if (b.align[k]) td.style.textAlign = b.align[k]
              td.append(...inlineNodes(row[k] ?? []))
              tr.append(td)
            }
            tbody.append(tr)
          }
          table.append(tbody)
        }
        wrap.append(table)
        return { sig: "", el: wrap }
      }
      case "code": {
        const el = h("div", "jot-md-codeblock")
        const head = h("div", "jot-md-codehead")
        const lang = h("span", "jot-md-lang", b.lang)
        const pre = h("pre", "jot-md-pre jot-md-scroll")
        pre.dataset.name = b.lang ? `Code (${b.lang})` : "Code"
        const code = h("code", "jot-md-precode", b.text)
        if (b.lang) code.dataset.lang = b.lang
        pre.append(code)
        head.append(lang, copyButton(() => code.textContent ?? ""))
        el.append(head, pre)
        el.toggleAttribute("data-open", !!b.open)
        const setCode = (text: string, open: boolean) => {
          if (code.textContent !== text) code.textContent = text
          el.toggleAttribute("data-open", open)
        }
        return { sig: "", el, lang: b.lang, setCode }
      }
    }
  }

  private item(it: MdItem, sig: string, prev?: Drawn): Drawn {
    const li = h("li", "jot-md-li")
    const kids = this.blocks(it.c, prev?.kids ?? [])
    if (!it.task) {
      li.append(...kids.map((k) => k.el))
      return { sig, el: li, kids }
    }
    // a task: a checkbox that shows whether it's done, named by its words
    li.classList.add("jot-md-task")
    const body = h("div", "jot-md-task-body")
    body.id = `${this.scope}-md${++mdIds}`
    body.append(...kids.map((k) => k.el))
    const box = h("span", "jot-md-check")
    box.setAttribute("role", "checkbox")
    box.setAttribute("aria-checked", String(!!it.done))
    box.setAttribute("aria-disabled", "true")
    box.setAttribute("aria-labelledby", body.id)
    if (it.done) box.append(icon("check", 12))
    li.toggleAttribute("data-done", !!it.done)
    li.append(box, body)
    return { sig, el: li, kids }
  }
}

/** A value as Markdown's words: a string as it is, a list a line each, anything else as the house shows it. */
function mdSource(v: unknown): string {
  if (typeof v === "string") return v
  if (v === undefined || v === null) return ""
  if (Array.isArray(v)) return v.map((x) => (typeof x === "string" ? x : fmt(x))).join("\n")
  return fmt(v)
}

/**
 * What survives a rebuild (a streamed token changes the node, and the core builds it again): the blocks as
 * drawn, so the ones that didn't change keep their elements. Dropped once the node has really gone.
 */
function carried<T extends object>(r: WebRenderer, key: string, cleanups: (() => void)[], make: (prev?: T) => T): T {
  const st = make(r.shared.get(key) as T | undefined)
  r.shared.set(key, st)
  cleanups.push(() =>
    queueMicrotask(() => {
      if (r.shared.get(key) === st) r.shared.delete(key)
    }),
  )
  return st
}

/**
 * Scrolling regions (a wide table, a long code line) take a Tab stop, as a named region, only while they scroll:
 * checked after each draw (the words inside changed) and whenever their size does.
 */
function scrollStops(cleanups: (() => void)[]) {
  const fit = (el: HTMLElement) => {
    const scrolls = el.scrollWidth > el.clientWidth + 1
    if (scrolls === el.hasAttribute("tabindex")) return
    if (scrolls) {
      el.tabIndex = 0
      el.setAttribute("role", "region")
      el.setAttribute("aria-label", el.dataset.name ?? "")
    } else ["tabindex", "role", "aria-label"].forEach((a) => el.removeAttribute(a))
  }
  const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver((entries) => entries.forEach((e) => fit(e.target as HTMLElement)))
  let frame = 0
  cleanups.push(() => {
    ro?.disconnect()
    cancelAnimationFrame(frame)
  })
  return (root: HTMLElement) => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() =>
      root.querySelectorAll<HTMLElement>(".jot-md-scroll").forEach((s) => {
        ro?.observe(s)
        fit(s)
      }),
    )
  }
}

registerComponent("markdown", {
  build({ n, ctx, r, cleanups }) {
    const el = h("div", "jot-md")
    const st = carried<{ drawn: Drawn[] }>(r, `md:${ctx.prefix}${n.key}`, cleanups, (prev) => ({ drawn: prev?.drawn ?? [] }))
    const drawer = new MdDrawer(r.scopeId)
    const observe = scrollStops(cleanups)
    // still streaming: its line, or its fence, isn't whole yet
    const partial = !!n.partial || (!!n.escape && !n.escape.complete)
    const source = () => {
      if (n.escape) return n.escape.source
      const e = n.value ?? n.text
      return e ? mdSource(evalExpr(e, r.scope(ctx))) : ""
    }
    let last: string | undefined
    r.watch(el, () => {
      const src = source()
      if (src === last) return
      last = src
      st.drawn = drawer.blocks(parseMarkdown(src, { partial }), st.drawn)
      r.place(el, st.drawn.map((d) => d.el))
      el.toggleAttribute("data-empty", !st.drawn.length)
      observe(el)
    })
    return { el }
  },
})

// ================================================================== diff (Switch's house Diff)

/** A row: `k` kept (=), gone (-), new (+) or changed in place (~, its word runs `p`, one line when `m`). */
interface DiffRow {
  k: "=" | "-" | "+" | "~"
  t: string
  p: [string, number][]
  s: string
  a?: number
  b?: number
  m: boolean
}

/** Which version of a row is drawn, and how. */
type Shown = "kept" | "cut" | "added" | "merged" | "before" | "after"

type DiffItem =
  | { kind: "one"; i: number; shown: Shown }
  | { kind: "two"; left?: [number, Shown]; right?: [number, Shown] }
  | { kind: "fold"; at: number; count: number }

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)

function diffRows(v: unknown): DiffRow[] {
  if (!Array.isArray(v)) return []
  return v
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x))
    .map((x) => {
      const k = String(x.k ?? "=")[0]
      const p = Array.isArray(x.p) ? x.p.filter((q): q is [unknown, unknown] => Array.isArray(q) && q.length >= 1).map(([t, how]) => [typeof t === "string" ? t : fmt(t), Math.sign(Number(how) || 0)] as [string, number]) : []
      const t = typeof x.t === "string" ? x.t : x.t === undefined || x.t === null ? p.map((q) => q[0]).join("") : fmt(x.t)
      return {
        k: (k === "-" || k === "+" || k === "~" ? k : "=") as DiffRow["k"],
        t,
        p: k === "~" && !p.length ? [[t, 0]] : p,
        s: typeof x.s === "string" ? x.s : "",
        a: num(x.a),
        b: num(x.b),
        m: x.m === true,
      }
    })
}

const isHeading = (s: string) => s === "h1" || s === "h2" || s === "h3"

/** The kept runs that fold (first row, length): all but the rows nearest a change (one in prose, three in code) and, in prose, the heading over each change. A lone row stays. */
function folds(rows: DiffRow[], prose: boolean): [number, number][] {
  const near = prose ? 1 : 3
  const n = rows.length
  const keep = rows.map((r) => r.k !== "=")
  rows.forEach((r, i) => {
    if (r.k === "=") return
    for (let j = Math.max(0, i - near); j <= Math.min(n - 1, i + near); j++) keep[j] = true
    if (prose)
      for (let j = i - 1; j >= 0; j--)
        if (isHeading(rows[j].s)) {
          keep[j] = true
          break
        }
  })
  const out: [number, number][] = []
  for (let i = 0; i < n; ) {
    if (keep[i]) {
      i++
      continue
    }
    const start = i
    while (i < n && !keep[i]) i++
    if (i - start > 1) out.push([start, i - start])
  }
  return out
}

type Seg = { fold: [number, number] } | { row: number }

/** Each row as one version, a change in place as one line (`m`) or as its two. */
function interleaved(rows: DiffRow[], segs: Seg[]): DiffItem[] {
  const out: DiffItem[] = []
  for (const s of segs) {
    if ("fold" in s) {
      out.push({ kind: "fold", at: s.fold[0], count: s.fold[1] })
      continue
    }
    const r = rows[s.row]
    if (r.k === "-") out.push({ kind: "one", i: s.row, shown: "cut" })
    else if (r.k === "+") out.push({ kind: "one", i: s.row, shown: "added" })
    else if (r.k === "~" && r.m) out.push({ kind: "one", i: s.row, shown: "merged" })
    else if (r.k === "~") out.push({ kind: "one", i: s.row, shown: "before" }, { kind: "one", i: s.row, shown: "after" })
    else out.push({ kind: "one", i: s.row, shown: "kept" })
  }
  return out
}

/** How alike two rows' words are, 0 to 1: the words they share over the words either has. */
function alike(a: string, b: string) {
  const set = (t: string) => new Set(t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean))
  const x = set(a)
  const y = set(b)
  let both = 0
  for (const w of x) if (y.has(w)) both++
  const either = x.size + y.size - both
  return either ? both / either : 0
}
/** Rows this alike are one row rewritten, drawn beside each other. */
const ALIKE = 0.18

/** A hunk's cut and added rows side by side: each rewritten row beside its rewrite (the most alike, in order), the rest zipped. */
function pairHunk(rows: DiffRow[], cut: number[], added: number[], out: DiffItem[]) {
  const m = cut.length
  const n = added.length
  const best = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  const sim = (i: number, j: number) => alike(rows[cut[i]].t, rows[added[j]].t)
  for (let i = m - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--) {
      const s = sim(i, j)
      best[i][j] = Math.max(s >= ALIKE ? s + best[i + 1][j + 1] : 0, best[i + 1][j], best[i][j + 1])
    }
  let left: number[] = []
  let right: number[] = []
  const zip = () => {
    for (let k = 0; k < Math.max(left.length, right.length); k++)
      out.push({ kind: "two", left: left[k] !== undefined ? [left[k], "cut"] : undefined, right: right[k] !== undefined ? [right[k], "added"] : undefined })
    left = []
    right = []
  }
  let i = 0
  let j = 0
  while (i < m && j < n) {
    const s = sim(i, j)
    if (s >= ALIKE && Math.abs(best[i][j] - (s + best[i + 1][j + 1])) < 1e-6) {
      zip()
      out.push({ kind: "two", left: [cut[i++], "cut"], right: [added[j++], "added"] })
    } else if (Math.abs(best[i][j] - best[i + 1][j]) < 1e-6) left.push(cut[i++])
    else right.push(added[j++])
  }
  left.push(...cut.slice(i))
  right.push(...added.slice(j))
  zip()
}

/** The two versions side by side. */
function sideBySide(rows: DiffRow[], segs: Seg[]): DiffItem[] {
  const out: DiffItem[] = []
  let cut: number[] = []
  let added: number[] = []
  const flush = () => {
    if (cut.length || added.length) pairHunk(rows, cut, added, out)
    cut = []
    added = []
  }
  for (const s of segs) {
    if ("fold" in s) {
      flush()
      out.push({ kind: "fold", at: s.fold[0], count: s.fold[1] })
      continue
    }
    const r = rows[s.row]
    if (r.k === "-") cut.push(s.row)
    else if (r.k === "+") added.push(s.row)
    else {
      flush()
      out.push(r.k === "~" ? { kind: "two", left: [s.row, "before"], right: [s.row, "after"] } : { kind: "two", left: [s.row, "kept"], right: [s.row, "kept"] })
    }
  }
  flush()
  return out
}

/** What was added and cut: in prose the words (the new and gone rows', a changed row's runs), in code the lines. */
function counts(rows: DiffRow[], prose: boolean) {
  const words = (t: string) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
  let added = 0
  let removed = 0
  for (const r of rows) {
    if (!prose) {
      if (r.k !== "=") {
        added += r.k === "-" ? 0 : 1
        removed += r.k === "+" ? 0 : 1
      }
    } else if (r.k === "+") added += words(r.t)
    else if (r.k === "-") removed += words(r.t)
    else if (r.k === "~")
      for (const [t, how] of r.p) {
        if (how > 0) added += words(t)
        else if (how < 0) removed += words(t)
      }
  }
  return { added, removed }
}

const SIGNS: Record<Shown, string> = { kept: "", cut: "−", added: "+", merged: "±", before: "−", after: "+" }
const SAID: Record<Shown, string> = { kept: "", cut: "Removed", added: "Added", merged: "Changed", before: "Before", after: "After" }

/** A version's words, the changed runs marked in them (`<del>`/`<ins>`, each saying what it is). */
function diffWords(row: DiffRow, shown: Shown, into: HTMLElement) {
  if (shown === "kept" || shown === "cut" || shown === "added") {
    into.append(row.t || " ")
    return
  }
  let text = ""
  let last = 0
  for (const [piece, how] of row.p) {
    if ((shown === "before" && how > 0) || (shown === "after" && how < 0)) continue
    // a cut run straight into its replacement reads as one word ("eleventen"): a space between
    if (shown === "merged" && how > 0 && last < 0 && text && !/\s$/.test(text) && !/^\s/.test(piece)) {
      into.append(" ")
      text += " "
    }
    last = how
    text += piece
    if (!how) into.append(piece)
    else {
      const mark = h(how < 0 ? "del" : "ins", how < 0 ? "jot-diff-del" : "jot-diff-ins")
      mark.append(h("span", "jot-diff-sr", how < 0 ? "removed: " : "added: "), piece)
      into.append(mark)
    }
  }
  if (!text) into.append(" ")
}

/** Words that start with their own number ("3 " or "3. "), which a list's bullet would repeat. */
const numbered = (t: string) => /^\d+[ .)]/.test(t)

registerComponent("diff", {
  build({ n, ctx, r, cleanups }) {
    const el = h("div", "jot-diff")
    const head = h("div", "jot-diff-head")
    const body = h("div", "jot-diff-body")
    body.setAttribute("role", "list")
    const empty = h("div", "jot-diff-empty", "No changes")
    el.append(head, body, empty)
    // the folds opened stay open while the node streams or its rows change
    const st = carried<{ open: Set<number> }>(r, `diff:${ctx.prefix}${n.key}`, cleanups, (prev) => ({ open: prev?.open ?? new Set() }))
    const prop = (k: string) => r.prop(n, ctx, k)
    const source = () => (n.bind ? r.read(n.bind) : n.props.rows !== undefined ? prop("rows") : n.value ? evalExpr(n.value, r.scope(ctx)) : undefined)
    let wide = false
    let rows: DiffRow[] = []
    let focusAt: number | undefined

    const cell = (row: DiffRow, i: number, shown: Shown, prose: boolean) => {
      const c = h("div", "jot-diff-cell")
      c.dataset.shown = shown
      const no = shown === "cut" || shown === "before" ? row.a : (row.b ?? row.a)
      if (!prose) {
        const g = h("span", "jot-diff-num", no !== undefined ? String(no) : "")
        g.setAttribute("aria-hidden", "true")
        c.append(g)
      }
      const sign = h("span", "jot-diff-sign", SIGNS[shown])
      sign.setAttribute("aria-hidden", "true")
      const text = h("div", "jot-diff-text")
      if (row.s) text.dataset.s = row.s
      // code: how far the line is indented, so its wrapped continuation sets in past it
      if (!prose) {
        let cols = 0
        for (const ch of /^[ \t]*/.exec(row.t)![0]) cols += ch === "\t" ? 4 - (cols % 4) : 1
        if (cols) text.style.setProperty("--indent", `${cols}ch`)
      }
      if (prose && row.s === "li" && !numbered(row.t)) text.dataset.bullet = ""
      const said = SAID[shown] ? `${SAID[shown]}${!prose && no !== undefined ? `, line ${no}` : ""}: ` : !prose && no !== undefined ? `Line ${no}: ` : ""
      if (said) text.append(h("span", "jot-diff-sr", said))
      diffWords(row, shown, text)
      c.append(sign, text)
      c.dataset.i = String(i)
      return c
    }

    const fold = (at: number, count: number) => {
      const li = h("div", `jot-diff-row jot-diff-foldrow ${partClass(n, "row")}`)
      li.setAttribute("role", "listitem")
      const b = h("button", `jot-diff-fold ${partClass(n, "fold")}`)
      b.type = "button"
      const words = `${count} unchanged ${count === 1 ? "line" : "lines"}`
      b.append(icon("chevron", 14), h("span", "jot-diff-fold-text", words))
      b.setAttribute("aria-label", `Show ${words}`)
      b.dataset.at = String(at)
      b.addEventListener("click", () => {
        st.open.add(at)
        focusAt = at
        draw()
      })
      li.append(b)
      return li
    }

    const draw = () => {
      const prose = truthy(prop("prose")) || !!n.options?.includes("prose")
      el.dataset.mode = prose ? "prose" : "code"
      el.toggleAttribute("data-wide", wide)
      // the head: its title, the versions, the words added and cut
      const said = r.label(n, ctx, "")
      const title = said === "–" ? "" : said // a value that isn't there yet
      const before = prop("before")
      const after = prop("after")
      const given = { added: num(prop("added")), removed: num(prop("removed")) }
      const counted = counts(rows, prose)
      const added = given.added ?? counted.added
      const removed = given.removed ?? counted.removed
      const showHead = !!title || before !== undefined || after !== undefined || given.added !== undefined || given.removed !== undefined
      head.hidden = !showHead
      if (showHead) {
        const kids: HTMLElement[] = []
        if (title) kids.push(h("span", "jot-diff-title", title))
        const b = before === undefined || before === null ? "" : String(before)
        const a = after === undefined || after === null ? "" : String(after)
        if (b || a) kids.push(h("span", "jot-diff-versions", b && a ? `${b} → ${a}` : b || a))
        // the figures as they read (+12 −3), and in words for a screen reader
        const unit = (k: number) => (prose ? (k === 1 ? "word" : "words") : k === 1 ? "line" : "lines")
        const figure = (cls: string, shown: string, said: string) => {
          const el = h("span", cls)
          const seen = h("span", "", shown)
          seen.setAttribute("aria-hidden", "true")
          el.append(seen, h("span", "jot-diff-sr", said))
          return el
        }
        const tally = h("span", "jot-diff-counts")
        tally.append(figure("jot-diff-added", `+${added}`, `${added} ${unit(added)} added, `), figure("jot-diff-removed", `−${removed}`, `${removed} ${unit(removed)} removed`))
        kids.push(tally)
        head.replaceChildren(...kids)
      }
      body.setAttribute("aria-label", title ? `Changes: ${title}` : "Changes")
      empty.hidden = rows.length > 0
      body.hidden = !rows.length
      const digits = String(rows.reduce((m, x) => Math.max(m, x.a ?? 0, x.b ?? 0), 0)).length
      el.style.setProperty("--digits", String(digits))
      // the column in order: rows, and the kept runs folded (but those opened)
      const shut = folds(rows, prose).filter(([at]) => !st.open.has(at))
      const segs: Seg[] = []
      for (let i = 0; i < rows.length; ) {
        const f = shut.find(([at]) => at === i)
        if (f) {
          segs.push({ fold: f })
          i += f[1]
        } else segs.push({ row: i++ })
      }
      const items = wide ? sideBySide(rows, segs) : interleaved(rows, segs)
      const els: HTMLElement[] = []
      for (const it of items) {
        if (it.kind === "fold") {
          els.push(fold(it.at, it.count))
          continue
        }
        const li = h("div", `jot-diff-row ${partClass(n, "row")}`)
        li.setAttribute("role", "listitem")
        if (it.kind === "one") {
          const row = rows[it.i]
          li.dataset.k = row.k
          li.dataset.shown = it.shown
          li.dataset.i = String(it.i)
          if (row.s) li.dataset.s = row.s
          li.append(cell(row, it.i, it.shown, prose))
        } else {
          const one = it.left ?? it.right!
          const row = rows[one[0]]
          li.dataset.k = row.k
          li.dataset.i = String(one[0])
          if (row.s && (!it.left || !it.right || rows[it.left[0]].s === rows[it.right[0]].s)) li.dataset.s = row.s
          for (const [side, x] of [["before", it.left], ["after", it.right]] as const) {
            const half = h("div", "jot-diff-side")
            half.dataset.side = side
            if (x) half.append(cell(rows[x[0]], x[0], x[1], prose))
            else half.dataset.none = ""
            li.append(half)
          }
        }
        els.push(li)
      }
      body.replaceChildren(...els)
      // a fold opened by a press or a key: reading goes on from the first line it showed
      if (focusAt !== undefined) {
        const at = body.querySelector<HTMLElement>(`.jot-diff-row[data-i="${focusAt}"]`)
        focusAt = undefined
        if (at) {
          at.tabIndex = -1
          at.focus({ preventScroll: true })
          at.addEventListener("blur", () => at.removeAttribute("tabindex"), { once: true })
        }
      }
    }

    let last: unknown[] = []
    r.watch(el, () => {
      const deps = [source(), prop("prose"), r.label(n, ctx, ""), prop("before"), prop("after"), prop("added"), prop("removed")]
      if (last.length && deps.every((d, i) => d === last[i])) return
      if (deps[0] !== last[0]) rows = diffRows(deps[0])
      last = deps
      draw()
    })
    // side by side once the diff itself is wide enough
    r.whenConnected(
      el,
      () => {
        if (typeof ResizeObserver === "undefined") return
        const ro = new ResizeObserver(() => {
          const w = el.clientWidth >= 720
          if (w === wide) return
          wide = w
          draw()
        })
        ro.observe(el)
        return () => ro.disconnect()
      },
      cleanups,
    )
    return { el }
  },
})
