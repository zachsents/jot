// The host family on the web: `meta` (what the host needs to know about the widget, drawn nowhere) and
// `widget` (another widget, drawn live by the host in its place).

import type { IRNode } from "../../../lang/ir"
import { registerComponent, type Ctx } from "../core/registry"
import type { WebRenderer, WidgetMeta } from "../core/renderer"
import { h, icon } from "../components/dom"
import "./host.css"

const str = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : String(v))
const list = (v: unknown) => (str(v) ? String(v).split(",").map((s) => s.trim()).filter(Boolean) : undefined)

/** A widget's input: an object from data, or JSON in brackets. */
function objectOf(v: unknown): Record<string, unknown> {
  if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>
  if (typeof v === "string") {
    // `input:[{"url": "…"}]`: an arbitrary value keeps its brackets
    const t = v.trim().replace(/^\[([\s\S]*)\]$/, "$1").trim()
    if (t.startsWith("{")) {
      try {
        const o = JSON.parse(t)
        if (o && typeof o === "object" && !Array.isArray(o)) return o
      } catch {}
    }
  }
  return {}
}

/** The per-placement settings: the controls inside `meta`, as the host shows them in its own settings. */
function settingsOf(r: WebRenderer, n: IRNode, ctx: Ctx): WidgetMeta["settings"] {
  const out: WidgetMeta["settings"] = []
  const walk = (k: IRNode) => {
    if (k.id) {
      const label = k.text ? str(r.label(k, ctx)) : undefined
      out.push({ id: k.id, type: k.type, label, options: k.options, value: r.plainState()[k.id] ?? k.default })
    }
    k.children.forEach(walk)
  }
  n.children.forEach(walk)
  return out
}

function metaOf(r: WebRenderer, n: IRNode, ctx: Ctx): WidgetMeta {
  const p = (k: string) => r.prop(n, ctx, k)
  const ratio = Number(p("ratio"))
  const m: WidgetMeta = {
    title: str(p("title")),
    aspect: str(n.style.base.aspect ?? p("aspect")),
    ratio: Number.isFinite(ratio) && ratio > 0 ? ratio : undefined,
    empty: str(p("empty")),
    refresh: list(p("refresh")),
    size: str(n.style.base.size ?? p("size")),
    min: str(p("min")),
    max: str(p("max")),
    grows: n.props.grows === true || undefined,
    settings: settingsOf(r, n, ctx),
  }
  for (const k of Object.keys(m) as (keyof WidgetMeta)[]) if (m[k] === undefined) delete m[k]
  return m
}

// `meta`: drawn nowhere; the host hears it (hooks.meta) and `r.meta` holds it. Its controls are the
// placement's settings: the host shows them in its own settings and passes their values to the widget's tool,
// and the widget reads them by their #ids like any state.
registerComponent("meta", {
  ownsChildren: true,
  build({ n, ctx, r }) {
    const el = h("div", "jot-meta")
    el.hidden = true
    el.setAttribute("aria-hidden", "true")
    let last = ""
    const report = () => {
      const m = metaOf(r, n, ctx)
      const s = JSON.stringify(m)
      if (s === last) return
      last = s
      r.meta = m
      r.hooks.meta?.(m)
    }
    report()
    r.watch(el, report)
    return { el }
  },
})

// `widget src:app/name input:`: the host draws that widget here, live (its own data, refresh and actions);
// without a host that can, a quiet box says what would be here.
registerComponent("widget", {
  build({ n, ctx, r, cleanups }) {
    const el = h("div", "jot-widget")
    let stop: (() => void) | undefined
    let drawn = ""
    const draw = () => {
      const src = String(r.prop(n, ctx, "src") ?? "").trim()
      const input = objectOf(r.prop(n, ctx, "input"))
      const sig = src + "\u0000" + JSON.stringify(input)
      if (sig === drawn) return
      drawn = sig
      stop?.()
      stop = undefined
      el.replaceChildren()
      el.removeAttribute("data-empty")
      const cut = src.indexOf("/")
      const app = cut > 0 ? src.slice(0, cut) : ""
      const name = cut > 0 ? src.slice(cut + 1) : ""
      if (!app || !name) {
        placeholder(el, src, "Name it as app/name, like widget src:printers/printer-p1p")
        return
      }
      const body = h("div", "jot-widget-body")
      el.append(body)
      const got = r.hooks.widget?.(body, { app, name, input })
      if (typeof got === "function") stop = got
      else placeholder(el, src, "Shown live where its host can draw it", body)
    }
    draw()
    r.watch(el, draw)
    cleanups.push(() => stop?.())
    return { el }
  },
})

function placeholder(el: HTMLElement, src: string, note: string, body?: HTMLElement) {
  body?.remove()
  el.dataset.empty = ""
  el.setAttribute("role", "group")
  el.setAttribute("aria-label", src ? `Widget ${src}` : "Widget")
  const head = h("div", "jot-widget-head")
  head.append(icon("grid", 14), h("span", "jot-widget-name", src || "widget"))
  el.append(head, h("div", "jot-widget-note", note))
}
