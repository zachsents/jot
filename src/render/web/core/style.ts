// Style tokens → CSS. Every semantic token maps to a CSS variable or declaration here.
import type { IRNode, Style, Value } from "../../../lang/ir"
import { isExpr } from "../../../lang/eval"
import { TONES } from "../../../lang/vocab"

export const STATE_SELECTORS: Record<string, string> = {
  checked: ':is([data-checked],[aria-checked="true"],:has(> ui-checkbox[data-checked]),:has(ui-checkbox[data-checked]))',
  unchecked: ":not([data-checked])",
  open: ':is([data-open],[aria-expanded="true"])',
  selected: ':is([data-selected],[aria-selected="true"])',
  highlighted: "[data-highlighted]",
  pressed: ':is([data-pressed],[aria-pressed="true"],:active)',
  hover: ":hover",
  focus: ":focus-visible",
  disabled: ":is([data-disabled],:disabled)",
  dragging: "[data-dragging]",
  moving: "[data-moving]",
  empty: ":empty",
  // states data turns on (a prop of the same name), or a call in flight or failed
  running: "[data-running]",
  ringing: "[data-ringing]",
  paused: "[data-paused]",
  alert: "[data-alert]",
  needs: "[data-needs]",
  conflict: "[data-conflict]",
  pending: "[data-pending]",
  failed: "[data-failed]",
}

export const SPACE = (v: unknown) => (typeof v === "number" ? `${v * 4}px` : arbitrary(v))
export function arbitrary(v: unknown): string {
  const s = String(v)
  if (s.startsWith("[") && s.endsWith("]")) return s.slice(1, -1).replace(/_/g, " ")
  if (s === "full") return "100%"
  if (s === "half") return "50%"
  if (/^\d+(\.\d+)?$/.test(s)) return `${Number(s) * 4}px`
  return s
}
const toneVar = (t: string) => (TONES.includes(t) ? t : "neutral")

/** style tokens → CSS declarations (and data attributes the component CSS keys on) */
export function tokenDecls(key: string, v: unknown, type: string): { css: Record<string, string>; attrs: Record<string, string> } {
  const css: Record<string, string> = {}
  const attrs: Record<string, string> = {}
  const s = String(v)
  switch (key) {
    case "tone": {
      const t = toneVar(s)
      css["--tone"] = `var(--c-${t})`
      css["--tone-soft"] = `var(--c-${t}-soft)`
      css["--tone-ink"] = `var(--c-${t}-ink)`
      css["--tone-line"] = `var(--c-${t}-line)`
      css["--tone-fill"] = `var(--c-${t}-fill)`
      css["--tone-fill-ink"] = `var(--c-${t}-fill-ink)`
      attrs["data-tone"] = t
      break
    }
    case "size":
      attrs["data-size"] = s
      break
    case "weight":
      css["font-weight"] = ({ regular: "400", medium: "550", semibold: "620", bold: "700" } as Record<string, string>)[s] ?? s
      break
    case "variant":
      attrs["data-variant"] = s
      break
    case "w":
      css.width = arbitrary(v)
      css["flex"] = "none"
      break
    case "h":
      css.height = arbitrary(v)
      break
    case "minw":
      css["min-width"] = arbitrary(v)
      break
    case "maxw":
      css["max-width"] = arbitrary(v)
      break
    case "minh":
      css["min-height"] = arbitrary(v)
      break
    case "maxh":
      css["max-height"] = arbitrary(v)
      break
    case "gap":
      css["--gap"] = SPACE(v)
      break
    case "pad":
      css["--pad"] = SPACE(v)
      break
    case "padx":
      css["--padx"] = SPACE(v)
      break
    case "pady":
      css["--pady"] = SPACE(v)
      break
    case "radius":
      css["--radius"] = ({ none: "0px", sm: "6px", md: "10px", lg: "14px", xl: "20px", full: "999px" } as Record<string, string>)[s] ?? arbitrary(v)
      break
    case "align":
      attrs["data-align"] = s
      break
    case "justify":
      attrs["data-justify"] = s
      break
    case "cols":
      css["grid-template-columns"] = /^\d+$/.test(s) ? `repeat(${s}, minmax(0, 1fr))` : arbitrary(v)
      break
    case "bg":
      css.background = TONES.includes(s) ? `var(--c-${s}-soft)` : arbitrary(v)
      break
    case "fg":
      css.color = TONES.includes(s) ? `var(--c-${s}-ink)` : arbitrary(v)
      break
    case "grow":
      if (v !== false) {
        attrs["data-grow"] = ""
        css.flex = "1 1 0"
        css["min-width"] = "0"
      }
      break
    case "wrap":
      css["flex-wrap"] = "wrap"
      break
    case "mono":
      if (v !== false) css["font-family"] = "var(--mono)"
      css["font-variant-numeric"] = "tabular-nums"
      break
    case "truncate":
      // one line, ending in … when it doesn't fit (Switch's lines)
      if (v !== false) {
        css["white-space"] = "nowrap"
        css.overflow = "hidden"
        css["text-overflow"] = "ellipsis"
        css["min-width"] = "0"
      }
      break
    case "strike":
      // `:checked strike` on a checkbox or `checks` strikes a checked label
      if (v !== false) css["text-decoration"] = "line-through"
      break
    case "center":
      css["text-align"] = "center"
      css["justify-content"] = "center"
      break
    case "border":
      css.border = v === true ? "1px solid var(--line)" : TONES.includes(s) ? `1px solid var(--c-${s}-line)` : arbitrary(v)
      break
    case "shadow":
      css["box-shadow"] = `var(--shadow-${["sm", "md", "lg"].includes(s) ? s : "md"})`
      break
    case "aspect":
      css["aspect-ratio"] = s.replace(/^\[|\]$/g, "").replace(":", "/")
      break
    case "opacity":
      css.opacity = s
      break
  }
  void type
  return { css, attrs }
}

export function styleSheetFor(nodes: IRNode[]): string {
  const rules: string[] = []
  const decl = (m: Record<string, Value>, type: string) =>
    Object.entries(m)
      .filter(([, v]) => !isExpr(v))
      .map(([k, v]) => {
        const { css, attrs } = tokenDecls(k, v, type)
        // data-attribute tokens become their CSS meaning via the token vars
        const extra: string[] = []
        if (attrs["data-tone"]) extra.push(`--tone-on:1`)
        return [...Object.entries(css).map(([p, val]) => `${p}:${val}`), ...extra].join(";")
      })
      .join(";")
  const walk = (n: IRNode) => {
    const states = (cls: string, st: Style, type: string) => {
      for (const [state, m] of Object.entries(st.states)) {
        const sel = STATE_SELECTORS[state]
        if (!sel || !Object.keys(m).length) continue
        rules.push(`.${cls}${sel}{${decl(m, type)}}`)
        // tones under a state recolor the part as a surface
        if (m.tone !== undefined) rules.push(`.${cls}${sel}{--state-tone:1}`)
      }
    }
    // a `checks` group is never checked itself: its `:checked` and `:unchecked` style each option
    if (n.type === "checks") {
      const { checked, unchecked, ...rest } = n.style.states
      states(`k-${cssKey(n.key)}`, { base: n.style.base, states: rest }, n.type)
      states(`k-${cssKey(n.key)}-checkbox`, { base: {}, states: { ...(checked ? { checked } : {}), ...(unchecked ? { unchecked } : {}) } }, n.type)
    } else states(`k-${cssKey(n.key)}`, n.style, n.type)
    for (const [part, spec] of Object.entries(n.parts)) {
      const cls = `k-${cssKey(n.key)}-${part}`
      const base = decl(spec.style.base, part)
      if (base) rules.push(`.${cls}{${base}}`)
      states(cls, spec.style, part)
    }
    n.children.forEach(walk)
  }
  nodes.forEach(walk)
  return rules.join("\n")
}

export const cssKey = (k: string) => k.replace(/[^A-Za-z0-9_-]/g, "_")

export function sanitizeHTML(html: string): DocumentFragment {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html")
  doc.querySelectorAll("script,iframe,object,embed,link,meta,base,form").forEach((e) => e.remove())
  doc.querySelectorAll("*").forEach((el) => {
    for (const a of Array.from(el.attributes)) {
      if (a.name.startsWith("on") || /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name)
    }
    if (el.tagName === "A") {
      el.setAttribute("target", "_blank")
      el.setAttribute("rel", "noopener noreferrer")
    }
  })
  const frag = document.createDocumentFragment()
  frag.append(...Array.from(doc.body.childNodes))
  return frag
}

