// A small markdown renderer for the spec and the integrate page: headings, paragraphs, lists, tables,
// fenced code, quotes, rules, inline code, bold, italics and links. Jot code blocks (no language, or `jot`)
// are highlighted. It gives blocks: runs of HTML, and code blocks a page draws itself (with a copy button).
import { highlightShorthand } from "./highlight"
import { REPO, esc } from "./format"

export interface Heading {
  level: number
  text: string
  id: string
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")

// docs with a page on this site link there instead of to GitHub
const PAGES: Record<string, string> = { "docs/SPEC.md": "/spec", "docs/INTEGRATE.md": "/integrate" }

function link(href: string, text: string) {
  if (/^https?:/.test(href)) {
    const page = Object.entries(PAGES).find(([doc]) => href === `${REPO}/blob/main/${doc}`)
    if (page) return `<a href="${page[1]}">${text}</a>`
    return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`
  }
  if (href.startsWith("#")) return `<a href="${esc(href)}">${text}</a>`
  // a sibling doc: its page here, or the file on GitHub
  const path = href.replace(/^\.\//, "")
  const full = path.startsWith("../") ? path.replace(/^\.\.\//, "") : `docs/${path}`
  if (PAGES[full]) return `<a href="${PAGES[full]}">${text}</a>`
  return `<a href="${REPO}/blob/main/${esc(full)}" target="_blank" rel="noopener noreferrer">${text}</a>`
}

export function inline(src: string): string {
  // pull code spans out first so nothing inside them is touched
  const codes: string[] = []
  let s = src.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, _t, c) => {
    codes.push(`<code>${esc(c.trim() === "" ? c : c.replace(/^ (.*) $/, "$1"))}</code>`)
    return `\u0000${codes.length - 1}\u0000`
  })
  s = esc(s)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, h) => link(h, t))
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  s = s.replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>")
  s = s.replace(/(^|[^\w])_([^_\s][^_]*?)_(?!\w)/g, "$1<em>$2</em>")
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_, pre, url) => `${pre}${link(url, url)}`)
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)])
}

function splitRow(line: string): string[] {
  let t = line.trim()
  if (t.startsWith("|")) t = t.slice(1)
  if (t.endsWith("|") && !t.endsWith("\\|")) t = t.slice(0, -1)
  const cells: string[] = []
  let cur = ""
  let inCode = 0 // the length of the backtick run that opened the code span
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (c === "\\" && t[i + 1] === "|") {
      cur += "|"
      i++
    } else if (c === "`") {
      let n = 1
      while (t[i + n] === "`") n++
      if (!inCode) inCode = n
      else if (n === inCode) inCode = 0
      cur += t.slice(i, i + n)
      i += n - 1
    } else if (c === "|" && !inCode) {
      cells.push(cur.trim())
      cur = ""
    } else cur += c
  }
  cells.push(cur.trim())
  return cells
}

export interface CodeBlock {
  kind: "code"
  /** what the block's head says: jot, or the fence's language */
  lang: string
  code: string
  /** the code as highlighted HTML */
  html: string
  jot: boolean
}
export type Block = { kind: "html"; html: string } | CodeBlock

export function codeBlock(lang: string, code: string): CodeBlock {
  const jot = !lang || lang === "jot" || lang === "ui"
  return { kind: "code", lang: jot ? "jot" : lang, code, html: jot ? highlightShorthand(code).join("\n") : esc(code), jot }
}

export function markdown(src: string): { blocks: Block[]; headings: Heading[] } {
  const lines = src.replace(/\r\n?/g, "\n").split("\n")
  const out: (string | CodeBlock)[] = []
  const headings: Heading[] = []
  const used = new Set<string>()
  let i = 0
  const isBlockStart = (l: string) => /^(#{1,6}\s|```|\s*[-*+]\s|\s*\d+[.)]\s|>|\|)/.test(l) || /^(-{3,}|\*{3,})\s*$/.test(l)
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    const fence = /^(\s*)```\s*([\w-]*)/.exec(line)
    if (fence) {
      const body: string[] = []
      i++
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) body.push(lines[i++])
      i++
      out.push(codeBlock(fence[2], body.join("\n")))
      continue
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line)
    if (h) {
      const level = h[1].length
      const html = inline(h[2])
      let id = slug(h[2]) || `h${headings.length}`
      while (used.has(id)) id += "-"
      used.add(id)
      headings.push({ level, text: h[2].replace(/`/g, ""), id })
      out.push(`<h${level} id="${id}">${html}</h${level}>`)
      i++
      continue
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      out.push("<hr>")
      i++
      continue
    }
    if (line.trim().startsWith("|") && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1] ?? "")) {
      const head = splitRow(line)
      const aligns = splitRow(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : ""))
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(splitRow(lines[i++]))
      const al = (k: number) => (aligns[k] ? ` style="text-align:${aligns[k]}"` : "")
      out.push(
        `<div class="table-box"><table class="data md-table"><thead><tr>${head.map((c, k) => `<th scope="col"${al(k)}>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((r) => `<tr>${head.map((_, k) => `<td${al(k)}>${inline(r[k] ?? "")}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`,
      )
      continue
    }
    if (/^\s*([-*+]|\d+[.)])\s/.test(line)) {
      const ordered = /^\s*\d/.test(line)
      const items: string[] = []
      while (i < lines.length && lines[i].trim()) {
        const m = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i])
        if (m) items.push(m[2])
        else if (items.length && !isBlockStart(lines[i])) items[items.length - 1] += " " + lines[i].trim()
        else break
        i++
      }
      out.push(`<${ordered ? "ol" : "ul"}>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</${ordered ? "ol" : "ul"}>`)
      continue
    }
    if (line.startsWith(">")) {
      const q: string[] = []
      while (i < lines.length && lines[i].startsWith(">")) q.push(lines[i++].replace(/^>\s?/, ""))
      out.push(`<blockquote>${inline(q.join(" "))}</blockquote>`)
      continue
    }
    const para: string[] = [line.trim()]
    i++
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) para.push(lines[i++].trim())
    out.push(`<p>${inline(para.join(" "))}</p>`)
  }
  // runs of HTML between code blocks join into one block
  const blocks: Block[] = []
  for (const o of out) {
    const last = blocks[blocks.length - 1]
    if (typeof o !== "string") blocks.push(o)
    else if (last?.kind === "html") last.html += "\n" + o
    else blocks.push({ kind: "html", html: o })
  }
  return { blocks, headings }
}
