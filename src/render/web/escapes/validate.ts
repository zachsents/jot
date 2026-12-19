// Checks for the blocks a browser takes silently: CSS it drops, HTML it patches up, JSON that doesn't
// parse. Each problem comes back with the line inside the fence, so the agent can fix just that.

export interface Problem {
  line?: number
  message: string
}

const lineAt = (src: string, i: number) => src.slice(0, i).split("\n").length

/** A JSON.parse error with the fence line it points at. */
export function jsonProblem(src: string): Problem | undefined {
  try {
    JSON.parse(src)
    return undefined
  } catch (e) {
    const msg = (e as Error).message
    const lc = /line (\d+)/.exec(msg)
    const p = /position (\d+)/.exec(msg)
    return { line: lc ? Number(lc[1]) : p ? lineAt(src, Number(p[1])) : undefined, message: `not valid JSON: ${msg}` }
  }
}

/** Strip comments and strings to spaces (same length), so braces and semicolons can be found. */
function blank(src: string) {
  return src.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (m) => m.replace(/[^\n]/g, " "))
}

/** CSS a browser would drop: unbalanced braces, rules that don't parse, declarations it doesn't support. */
export function cssProblems(src: string): Problem[] {
  const out: Problem[] = []
  const b = blank(src)
  // braces
  const stack: number[] = []
  for (let i = 0; i < b.length; i++) {
    if (b[i] === "{") stack.push(i)
    else if (b[i] === "}") {
      if (!stack.length) out.push({ line: lineAt(src, i), message: "a '}' with no '{' to close" })
      else stack.pop()
    }
  }
  for (const i of stack) out.push({ line: lineAt(src, i), message: "a '{' that never closes" })
  if (out.length) return out
  if (typeof CSSStyleSheet === "undefined") return out
  walkBlocks(src, b, 0, b.length, out, 0)
  return out.slice(0, 6)
}

function walkBlocks(src: string, b: string, from: number, to: number, out: Problem[], depth: number) {
  let i = from
  while (i < to) {
    const open = b.indexOf("{", i)
    if (open < 0 || open >= to) {
      const rest = b.slice(i, to).trim()
      if (rest && depth === 0 && !/^@(import|charset|layer|namespace)\b[^;]*;?$/.test(rest)) {
        // declarations at the top level apply to the widget's root (inside @scope); check them
        checkDecls(src, b, i, to, out)
      }
      return
    }
    // find the matching close
    let d = 0
    let close = open
    for (; close < to; close++) {
      if (b[close] === "{") d++
      else if (b[close] === "}" && --d === 0) break
    }
    // a prelude can follow declarations at the same level (nesting): split at the last ';'
    const preludeStart = Math.max(i, b.lastIndexOf(";", open) + 1, b.lastIndexOf("}", open) + 1)
    if (preludeStart > i) checkDecls(src, b, i, preludeStart, out)
    const prelude = b.slice(preludeStart, open).trim()
    const body = b.slice(open + 1, close)
    const line = lineAt(src, preludeStart + (b.slice(preludeStart, open).length - b.slice(preludeStart, open).trimStart().length))
    if (prelude.startsWith("@")) {
      if (!/^@(media|supports|container|layer|scope|starting-style|document)\b/.test(prelude)) {
        // @keyframes, @font-face, @property: parse the whole rule
        if (!/^@(keyframes|-webkit-keyframes)\b/.test(prelude) && !parses(src.slice(preludeStart, close + 1))) out.push({ line, message: `the rule "${prelude}" doesn't parse` })
      } else if (!parses(`${src.slice(preludeStart, open)}{}`)) out.push({ line, message: `"${prelude}" isn't a valid condition` })
      else walkBlocks(src, b, open + 1, close, out, depth + 1)
    } else {
      if (prelude && depth === 0 && !selectorOk(prelude)) out.push({ line, message: `"${prelude}" isn't a valid selector, so the browser drops the whole rule` })
      if (body.includes("{")) walkBlocks(src, b, open + 1, close, out, depth + 1)
      else checkDecls(src, b, open + 1, close, out)
    }
    i = close + 1
  }
}

function parses(rule: string) {
  try {
    const s = new CSSStyleSheet()
    s.replaceSync(rule)
    return s.cssRules.length > 0
  } catch {
    return false
  }
}

function selectorOk(sel: string) {
  try {
    document.createDocumentFragment().querySelector(sel.replace(/&/g, ":scope"))
    return true
  } catch {
    // :hover-like pseudo-elements fail querySelector; try a real rule
    return parses(`${sel}{}`)
  }
}

function checkDecls(src: string, b: string, from: number, to: number, out: Problem[]) {
  let i = from
  for (const part of b.slice(from, to).split(";")) {
    const start = i
    i += part.length + 1
    const t = part.trim()
    if (!t) continue
    const colon = t.indexOf(":")
    const at = lineAt(src, start + (part.length - part.trimStart().length))
    if (colon <= 0) {
      out.push({ line: at, message: `"${t.slice(0, 40)}" isn't a declaration (property: value)` })
      continue
    }
    const realStart = start + part.indexOf(t)
    const prop = src.slice(realStart, realStart + colon).trim()
    const value = src
      .slice(realStart + colon + 1, realStart + t.length)
      .trim()
      .replace(/\s*!important$/i, "")
    if (prop.startsWith("--")) continue
    if (!/^-?[a-z][a-z0-9-]*$/i.test(prop)) {
      out.push({ line: at, message: `"${prop}" isn't a CSS property name` })
      continue
    }
    if (typeof CSS !== "undefined" && !CSS.supports(prop, value)) {
      // vendor-prefixed properties may be unknown to this browser; only real ones count
      if (prop.startsWith("-")) continue
      out.push({ line: at, message: CSS.supports(prop, "inherit") ? `"${value}" isn't a valid value for ${prop}` : `"${prop}" isn't a CSS property` })
    }
  }
}

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"])
// elements HTML closes implicitly when a sibling starts or the parent ends
const OPTIONAL_END = new Set(["p", "li", "dt", "dd", "tr", "td", "th", "thead", "tbody", "tfoot", "option", "optgroup", "rt", "rp", "colgroup", "caption"])

/** HTML a browser would silently patch up, and the parts the sandbox strips. */
export function htmlProblems(src: string): Problem[] {
  const out: Problem[] = []
  const clean = src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
  const script = /<script\b/i.exec(clean)
  if (script) out.push({ line: lineAt(src, script.index), message: "html blocks don't run scripts (the <script> is removed); put behavior in a ```js logic block or use +traits" })
  const handler = /<[a-z][^>]*\s(on[a-z]+)\s*=/i.exec(clean)
  if (handler) out.push({ line: lineAt(src, handler.index), message: `inline handlers like ${handler[1]}= are removed; use !actions or a js logic block` })
  const jsUrl = /\b(href|src)\s*=\s*["']?\s*javascript:/i.exec(clean)
  if (jsUrl) out.push({ line: lineAt(src, jsUrl.index), message: "javascript: links are removed" })
  const stack: { tag: string; i: number }[] = []
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(clean))) {
    const tag = m[2].toLowerCase()
    if (m[1]) {
      if (VOID.has(tag)) continue
      let k = stack.length - 1
      while (k >= 0 && stack[k].tag !== tag && OPTIONAL_END.has(stack[k].tag)) k--
      if (k >= 0 && stack[k].tag === tag) stack.length = k
      else out.push({ line: lineAt(src, m.index), message: `</${tag}> closes nothing that's open${stack.length ? ` (the open one is <${stack[stack.length - 1].tag}>)` : ""}` })
    } else if (!m[3] && !VOID.has(tag)) {
      if (OPTIONAL_END.has(tag) && stack.at(-1)?.tag === tag) stack.pop()
      stack.push({ tag, i: m.index })
    }
  }
  for (const s of stack) if (!OPTIONAL_END.has(s.tag)) out.push({ line: lineAt(src, s.i), message: `<${s.tag}> is never closed` })
  return out.slice(0, 6)
}
