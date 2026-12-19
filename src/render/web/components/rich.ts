// Rich text on the web: inline Markdown in a text's string (**bold** *em* ~~strike~~ ==highlight== `code`
// [link](url), and a `- ` bullet or `1. ` item) and `fmt:` on the values it shows. Built from DOM nodes only:
// no string ever becomes HTML, so a mark can't inject markup. Marks come from the string the agent wrote;
// an interpolated value is always plain text (formatted by `fmt:`), whatever it holds.
import type { Expr, IRNode } from "../../../lang/ir"
import { evalExpr, evalValue, fmt, lookup } from "../../../lang/eval"
import { formatAt, formatsOf, formatValue, hasMarkdown, parseMarkdownLine, safeHref, type Inline } from "../../../lang/format"
import type { Ctx } from "../core/registry"
import type { WebRenderer } from "../core/renderer"
import { h } from "./dom"

// an interpolation's place in the template while its marks are parsed (private use: no string has them)
const SLOT = 0xe000
const SLOT_RE = /[\ue000-\uf8ff]/g

/** Does this node's text need the rich path (marks in its string, or `fmt:` on its values)? */
export function isRich(n: IRNode): boolean {
  if (n.props.fmt !== undefined || n.props.or !== undefined) return true
  const e = n.text ?? n.value
  if (!e) return false
  const lists = listsIn(n)
  if (e.k === "str") return hasMarkdown(e.v, lists)
  if (e.k === "tpl") return hasMarkdown(e.parts.map((p) => (typeof p === "string" ? p : "\ue000")).join(""), lists)
  return false
}

/** Only body text makes list items: a heading or title that starts `1. ` is numbered, not a list. */
const listsIn = (n: IRNode) => n.type === "text" || n.type === "caption"

/** A value as the text shows it: formatted by the i-th format, else the house way. */
export const shown = (v: unknown, formats: string[], i: number) => shownValue(v, formats, i)
const shownValue = (v: unknown, formats: string[], i: number) => {
  const f = formatAt(formats, i)
  return f ? formatValue(v, f) : typeof v === "string" ? v : fmt(v)
}

/** Nothing to show: missing, null, an empty string or an empty list (`or:` stands in for it). */
export const isEmptyValue = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)

function build(xs: Inline[], slots: string[], out: Node[]) {
  const fill = (s: string) => s.replace(SLOT_RE, (c) => slots[c.charCodeAt(0) - SLOT] ?? "")
  for (const x of xs) {
    if (x.t === "text") out.push(document.createTextNode(fill(x.v)))
    else if (x.t === "code") out.push(h("code", "jot-md-code", fill(x.v)))
    else if (x.t === "link") {
      const href = safeHref(fill(x.href))
      const a = h(href ? "a" : "span", href ? "jot-link jot-md-link" : "")
      if (href && a instanceof HTMLAnchorElement) {
        a.href = href
        if (/^https?:/i.test(href)) {
          a.target = "_blank"
          a.rel = "noopener noreferrer"
        }
      }
      const kids: Node[] = []
      build(x.c, slots, kids)
      a.append(...kids)
      out.push(a)
    } else {
      const el = h(x.t === "strong" ? "strong" : x.t === "em" ? "em" : x.t === "del" ? "del" : "mark", `jot-md-${x.t}`)
      const kids: Node[] = []
      build(x.c, slots, kids)
      el.append(...kids)
      out.push(el)
    }
  }
}

/**
 * Keep `el` showing the node's text with its marks and formats, live. Children a behavior owns stay. A `- ` or
 * `1. ` line marks `el` as a list item (`data-marker`), drawn with a hanging indent.
 */
export function richText(r: WebRenderer, el: HTMLElement, n: IRNode, ctx: Ctx, fallback = "") {
  const e: Expr | undefined = n.text ?? n.value
  const formats = formatsOf(n.props.fmt)
  if (!e) {
    el.textContent = fallback
    return
  }
  // the template the marks are read from: literal parts as written, each interpolation a slot
  const exprs: Expr[] = []
  let template: string | undefined
  if (e.k === "str") template = e.v
  else if (e.k === "tpl")
    template = e.parts
      .map((p) => {
        if (typeof p === "string") return p
        exprs.push(p)
        return String.fromCharCode(SLOT + exprs.length - 1)
      })
      .join("")
  const lists = listsIn(n)
  const md = template !== undefined && hasMarkdown(template, lists) ? parseMarkdownLine(template, lists) : undefined
  if (md?.marker) {
    el.classList.add("jot-md-item")
    el.dataset.marker = md.marker.kind === "bullet" ? "•" : md.marker.n
  }
  let last = ""
  let drawn = false
  r.watch(el, () => {
    const scope = r.scope(ctx)
    // `or:` stands in for a value that isn't there
    const or = n.props.or
    const shown = (v: unknown, formats: string[], i: number) => (or !== undefined && isEmptyValue(v) ? String(evalValue(or, scope) ?? "") : shownValue(v, formats, i))
    let nodes: Node[]
    let key: string
    if (template === undefined) {
      // a bare value (`text ^price fmt:usd`): no marks, just its format
      const s = shown(evalExpr(e, scope), formats, 0)
      nodes = [document.createTextNode(s)]
      key = s
    } else {
      const slots = exprs.map((x, i) => shown(evalExpr(x, scope), formats, i))
      key = slots.join("\u0000")
      if (md) {
        nodes = []
        build(md.body, slots, nodes)
      } else nodes = [document.createTextNode(template.replace(SLOT_RE, (c) => slots[c.charCodeAt(0) - SLOT] ?? ""))]
    }
    if (drawn && key === last) return
    last = key
    drawn = true
    const kept = Array.from(el.children).filter((c) => r.isOwned(c))
    for (const c of Array.from(el.childNodes)) if (!(c instanceof Element && r.isOwned(c))) c.remove()
    if (kept.length) kept[0].before(...nodes)
    else el.append(...nodes)
  })
}

/**
 * A prop string's `{#id}` and `{^field}` read live (a prop isn't a template to the compiler, so `copy:"…"` and
 * an html fence fill their own): each becomes the value as text shows it; `escape` makes it safe inside HTML.
 */
export function fillRefs(s: string, scope: { state: Record<string, unknown>; item?: Record<string, unknown> }, html = false): string {
  // in HTML a number goes in as written (an SVG attribute can't take "1,234"), and every value is escaped
  const one = (x: unknown) => (typeof x === "string" ? x : html && typeof x === "number" ? String(x) : fmt(x))
  return s.replace(/\{([#^@])([A-Za-z_][\w.-]*)\}/g, (_, sigil: string, name: string) => {
    const v = sigil === "^" ? lookup(scope.item, name) : lookup(scope.state, name)
    const t = v === undefined ? "" : Array.isArray(v) ? v.map(one).join(", ") : one(v)
    return html ? t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`) : t
  })
}

/** Whether a string reads any `{#id}`, `{^field}` or `{@name}`. */
export const readsRefs = (s: string) => /\{[#^@][A-Za-z_][\w.-]*\}/.test(s)
