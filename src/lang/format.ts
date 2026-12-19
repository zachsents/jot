// Value formats (`fmt:`) and inline Markdown in text strings. Both are vocabulary on existing syntax: `fmt:` is a
// prop like any other, and the marks are Markdown, an existing language, inside an existing string.
//
//   formatValue(1234.5, "usd")        "$1,234.50"      (whole dollars drop the cents: 20 → "$20")
//   formatValue(0.42, "pct")          "42%"
//   formatValue(1234.567, "int")      "1,235"
//   formatValue(3.14159, "2")         "3.14"           (a digit: that many decimals)
//   formatValue(12400, "compact")     "12.4K"
//   formatValue(1540, "mmss")         "25:40"          (seconds; past an hour h:mm:ss)
//   formatValue("2026-06-21", "date") "Jun 21, 2026"   (also a day of the year, 1..366: 172 → "Jun 21")
//   formatValue(18.5, "time")         "6:30 PM"        (hours of the day, 18 → "6 PM"; or "18:30", or an ISO date-time)
//   formatValue(9.99, "eur")          "€9.99"          (any ISO currency code, lowercase)
//   formatValue(4.24, "short")        "4.2"            (one decimal under ten, whole from ten: 24.9 → "25")
//   formatValue([1, 2, 3], "count")   "3"              (a list's length; a number as it is)
//   formatValue(1, "plural:thread")   "1 thread"       (3 → "3 threads"; `plural:child/children` for its own plural)
//
// A format that doesn't fit the value leaves it as the house `fmt()` would show it.
import { fmt } from "./eval"

/** The named formats (a digit 0..9 and a lowercase currency code also work). */
export const FORMATS = ["usd", "pct", "int", "compact", "mmss", "date", "time", "short", "count", "plural"]

const nf = new Map<string, Intl.NumberFormat>()
const num = (key: string, o: Intl.NumberFormatOptions) => {
  let f = nf.get(key)
  if (!f) nf.set(key, (f = new Intl.NumberFormat("en-US", o)))
  return f
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/

function toNumber(v: unknown): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v)
  return undefined
}

/** One value in one format (`usd`, `pct`, `int`, `2`, `compact`, `mmss`, `date`, `time`, a currency code). */
export function formatValue(v: unknown, spec: string | undefined): string {
  const f = (spec ?? "").trim().toLowerCase()
  if (!f) return typeof v === "string" ? v : fmt(v)
  if (f === "count" || f.startsWith("plural:")) {
    const c = Array.isArray(v) ? v.length : toNumber(v)
    if (c === undefined) return typeof v === "string" ? v : fmt(v)
    const figure = num("int", { maximumFractionDigits: 0 }).format(c)
    if (f === "count") return figure
    const word = (spec ?? "").trim().slice("plural:".length)
    const [one, many] = word.includes("/") ? word.split("/", 2) : [word, `${word}s`]
    return `${figure} ${c === 1 ? one : many}`
  }
  const n = toNumber(v)
  if (f === "date") return formatDate(v) ?? (typeof v === "string" ? v : fmt(v))
  if (f === "time") return formatTime(v) ?? (typeof v === "string" ? v : fmt(v))
  if (n === undefined) return typeof v === "string" ? v : fmt(v)
  if (/^\d$/.test(f)) return num(`d${f}`, { minimumFractionDigits: +f, maximumFractionDigits: +f }).format(n)
  switch (f) {
    case "int":
      return num("int", { maximumFractionDigits: 0 }).format(n)
    case "pct":
    {
      const d = Math.abs(n) < 0.1 && n !== 0 ? 1 : 0
      return num(`pct${d}`, { style: "percent", maximumFractionDigits: d }).format(n)
    }
    case "compact":
      return num("compact", { notation: "compact", maximumFractionDigits: 1 }).format(n)
    case "short":
      return Math.abs(n) < 10 ? n.toFixed(1) : num("int", { maximumFractionDigits: 0 }).format(Math.round(n))
    case "mmss": {
      const neg = n < 0
      const t = Math.round(Math.abs(n))
      const h = Math.floor(t / 3600)
      const m = Math.floor((t % 3600) / 60)
      const s = String(t % 60).padStart(2, "0")
      return `${neg ? "-" : ""}${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${s}`
    }
  }
  if (/^[a-z]{3}$/.test(f)) {
    try {
      const whole = Number.isInteger(n)
      return num(`cur-${f}-${whole}`, { style: "currency", currency: f.toUpperCase(), ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}) }).format(n)
    } catch {
      // not a currency Intl knows
    }
  }
  return fmt(n)
}

const dateFmt = new Map<string, Intl.DateTimeFormat>()
const dtf = (key: string, o: Intl.DateTimeFormatOptions) => {
  let f = dateFmt.get(key)
  if (!f) dateFmt.set(key, (f = new Intl.DateTimeFormat("en-US", o)))
  return f
}

function formatDate(v: unknown): string | undefined {
  const n = toNumber(v)
  // a day of the year (1..366): "Jun 21"
  if (n !== undefined && n >= 1 && n <= 366) {
    const d = new Date(Date.UTC(2026, 0, Math.round(n)))
    return dtf("doy", { month: "long", day: "numeric", timeZone: "UTC" }).format(d)
  }
  if (n !== undefined && Math.abs(n) > 1e9) return dtf("date", { month: "short", day: "numeric", year: "numeric" }).format(new Date(n))
  if (typeof v === "string" && DATE_RE.test(v.trim())) {
    const s = v.trim()
    // a bare date is a calendar day, not midnight UTC
    if (s.length === 10) {
      const [y, m, d] = s.split("-").map(Number)
      return dtf("dateu", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)))
    }
    const t = Date.parse(s)
    if (Number.isFinite(t)) return dtf("date", { month: "short", day: "numeric", year: "numeric" }).format(new Date(t))
  }
  return undefined
}

function formatTime(v: unknown): string | undefined {
  const n = toNumber(v)
  let hours: number | undefined
  if (n !== undefined && Math.abs(n) <= 48) hours = n
  else if (typeof v === "string" && /^\d{1,2}:\d{2}$/.test(v.trim())) {
    const [h, m] = v.trim().split(":").map(Number)
    hours = h + m / 60
  } else if (typeof v === "string" && DATE_RE.test(v.trim()) && v.trim().length > 10) {
    const t = Date.parse(v.trim())
    if (Number.isFinite(t)) return dtf("time", { hour: "numeric", minute: "2-digit" }).format(new Date(t))
  } else if (n !== undefined && Math.abs(n) > 1e9) return dtf("time", { hour: "numeric", minute: "2-digit" }).format(new Date(n))
  if (hours === undefined) return undefined
  const mins = Math.round((((hours % 24) + 24) % 24) * 60) % 1440
  // on the hour it's "6 PM", else "6:30 PM"
  const o: Intl.DateTimeFormatOptions = mins % 60 ? { hour: "numeric", minute: "2-digit", timeZone: "UTC" } : { hour: "numeric", timeZone: "UTC" }
  return dtf(mins % 60 ? "timeu" : "timeh", o).format(new Date(Date.UTC(2026, 0, 1, 0, mins)))
}

/** `fmt:usd` formats every value; `fmt:int,mmss` formats the 1st interpolation as int, the 2nd as mm:ss. */
export function formatsOf(spec: unknown): string[] {
  if (spec === undefined || spec === null || spec === false) return []
  return String(spec)
    .split(/[,|]/)
    .map((s) => s.trim())
}

/** The format for the i-th value of a text: the only one, or the i-th of a list (`_` or empty skips it). */
export function formatAt(formats: string[], i: number): string | undefined {
  if (!formats.length) return undefined
  const f = formats.length === 1 ? formats[0] : formats[i]
  return f && f !== "_" ? f : undefined
}

// ------------------------------------------------------------------ inline Markdown

export type Inline =
  | { t: "text"; v: string }
  | { t: "strong" | "em" | "del" | "mark"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "link"; href: string; c: Inline[] }

/** The block a text is: a bullet (`- `), a numbered item (`1. `), or plain. */
export interface MdLine {
  marker?: { kind: "bullet" } | { kind: "number"; n: string }
  body: Inline[]
}

// only these can start a mark, so ordinary text (a lone *, a == b, 3 - 2) never misfires
const MARKS = /\*\*|~~|==|`|\[|\*/
/** Does this string use any inline Markdown or a list marker? (The fast path: most text doesn't.) */
export function hasMarkdown(s: string, lists = true): boolean {
  return (lists && /^\s*(- |\d{1,3}[.)] )/.test(s)) || /\*\*\S|~~\S|==\S|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|(^|[^\w*])\*[^\s*]/.test(s)
}

export function parseMarkdownLine(s: string, lists = true): MdLine {
  const out: MdLine = { body: [] }
  if (!lists) {
    out.body = parseInline(s)
    return out
  }
  let m = /^\s*- +/.exec(s)
  if (m) {
    out.marker = { kind: "bullet" }
    s = s.slice(m[0].length)
  } else if ((m = /^\s*(\d{1,3}[.)]) +/.exec(s))) {
    out.marker = { kind: "number", n: m[1] }
    s = s.slice(m[0].length)
  }
  out.body = parseInline(s)
  return out
}

const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c)
const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}_]/u.test(c)

/** Inline marks: **strong**, *em*, ~~del~~, ==mark==, `code`, [text](url). Unclosed marks stay literal. */
export function parseInline(s: string): Inline[] {
  const out: Inline[] = []
  let buf = ""
  const flush = () => {
    if (buf) out.push({ t: "text", v: buf })
    buf = ""
  }
  let i = 0
  while (i < s.length) {
    const rest = s.slice(i)
    if (!MARKS.test(rest[0] + (rest[1] ?? ""))) {
      buf += s[i++]
      continue
    }
    if (s[i] === "`") {
      const j = s.indexOf("`", i + 1)
      if (j > i + 1) {
        flush()
        out.push({ t: "code", v: s.slice(i + 1, j) })
        i = j + 1
        continue
      }
    } else if (s[i] === "[") {
      const m = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(rest)
      if (m) {
        flush()
        out.push({ t: "link", href: m[2], c: parseInline(m[1]) })
        i += m[0].length
        continue
      }
    } else {
      const pair = rest.startsWith("**") ? "**" : rest.startsWith("~~") ? "~~" : rest.startsWith("==") ? "==" : s[i] === "*" ? "*" : ""
      if (pair) {
        const end = closing(s, i, pair)
        if (end > 0) {
          flush()
          const t = pair === "**" ? "strong" : pair === "~~" ? "del" : pair === "==" ? "mark" : "em"
          out.push({ t, c: parseInline(s.slice(i + pair.length, end)) })
          i = end + pair.length
          continue
        }
      }
    }
    buf += s[i++]
  }
  flush()
  return out
}

/** Where a mark opened at `i` closes: content starts and ends with a non-space; `*` also needs no word glued outside. */
function closing(s: string, i: number, pair: string): number {
  const open = i + pair.length
  if (isSpace(s[open])) return -1
  if (pair === "*" && (isWord(s[i - 1]) || s[open] === "*")) return -1
  let j = open + 1
  while (j <= s.length - pair.length) {
    if (s.startsWith(pair, j) && !isSpace(s[j - 1])) {
      if (pair === "*") {
        if (s[j + 1] === "*" || isWord(s[j + 1])) {
          j++
          continue
        }
      }
      return j
    }
    j++
  }
  return -1
}

/** A link's href only if it's safe to follow: http(s), mailto, a path or an anchor. */
export function safeHref(href: string): string | undefined {
  const h = href.trim()
  if (/^(https?:|mailto:)/i.test(h) || /^[/#?]/.test(h) || /^[\w.-]+(\/|$)/.test(h) && !/^[\w+.-]+:/.test(h)) return h
  return undefined
}

/** The plain text of parsed marks (for aria labels and typeahead). */
export function plainOf(xs: Inline[]): string {
  return xs.map((x) => ("v" in x ? x.v : plainOf(x.c))).join("")
}
