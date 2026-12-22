// Layout and content: card section row col grid stack wrap divider spacer, text title kbd badge icon
// avatar image stat link item, and the box an unknown component draws as.

import { evalValue, fmt, isExpr } from "../../../lang/eval"
import { registerComponent, type Ctx } from "../core/registry"
import { truthy, type WebRenderer } from "../core/renderer"
import type { IRNode } from "../../../lang/ir"
import { h, icon, wireItem } from "./dom"
import { componentReporter, deferredReporter } from "../escapes/components"
import { words } from "../core/words"
import { isRich, richText, shown } from "./rich"
import { formatsOf } from "../../../lang/format"

registerComponent("card", {
  build({ n, ctx, r }) {
    const el = h("section", "jot-card")
    if (n.text) {
      const head = h("header", "jot-card-head")
      const t = h("h2", "jot-card-title")
      r.text(t, { ...n, value: undefined }, ctx)
      head.append(t)
      if (n.props.sub) {
        const s = h("p", "jot-card-sub")
        r.bindSub(s, n, ctx)
        head.append(s)
      }
      el.append(head)
      el.setAttribute("aria-label", r.label(n, ctx, "card"))
    }
    const body = h("div", "jot-body")
    el.append(body)
    return { el, host: body }
  },
})

registerComponent("section", {
  build({ n, ctx, r }) {
    const el = h("section", "jot-section")
    if (n.text) {
      const t = h("h3", "jot-section-title")
      r.text(t, { ...n, value: undefined }, ctx)
      el.append(t)
    }
    const body = h("div", "jot-body")
    el.append(body)
    return { el, host: body }
  },
})

registerComponent(["row", "col", "grid", "stack", "wrap"], {
  build({ n, ctx, r, cleanups }) {
    const el = h("div", `jot-${n.type}`)
    if (n.text) {
      // a labelled row: its text, then its children
      const t = h("span", "jot-text jot-row-label")
      r.text(t, n, ctx)
      el.append(t)
      const host = h("div", n.type === "col" ? "jot-col jot-contents" : "jot-contents")
      el.append(host)
      return { el, host }
    }
    if (n.type === "grid" && (n.props.min !== undefined || n.props.divided)) flowGrid(el, n, ctx, r, cleanups)
    return { el, host: el }
  },
})

/**
 * `grid min:` / `divided` (Switch's Grid): as many columns as fit at `min:` px each (at most `cols:`, and
 * never more than its cells), row after row; a short last row's cells share its width, so no cell is empty;
 * `divided` draws a hairline between cells. The count is measured (a ResizeObserver runs before paint), and
 * each cell is marked with where it sits so the hairlines fall only between cells.
 */
function flowGrid(el: HTMLElement, n: IRNode, ctx: Ctx, r: WebRenderer, cleanups: (() => void)[]) {
  el.classList.add("jot-grid-flow")
  if (n.props.divided) el.dataset.divided = ""
  const cols = Number(n.style.base.cols)
  const most = Number.isFinite(cols) && cols > 0 ? Math.floor(cols) : Infinity
  const lay = () => {
    const min = Math.max(1, Number(r.prop(n, ctx, "min")) || 200)
    const cells = ([...el.children] as HTMLElement[]).filter((c) => c.offsetParent !== null || getComputedStyle(c).display !== "none")
    const style = getComputedStyle(el)
    const gap = el.hasAttribute("data-divided") ? 0 : parseFloat(style.columnGap) || 0
    const width = el.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)
    const fit = width > 0 ? Math.floor((width + gap) / (min + gap)) : 1
    const k = Math.max(1, Math.min(fit, most, cells.length || 1))
    if (el.style.getPropertyValue("--cols") !== String(k)) el.style.setProperty("--cols", String(k))
    const last = Math.floor((cells.length - 1) / k)
    cells.forEach((c, i) => {
      const row = Math.floor(i / k)
      c.toggleAttribute("data-row-start", i % k === 0)
      c.toggleAttribute("data-row-end", i % k === k - 1 || i === cells.length - 1)
      c.toggleAttribute("data-first-row", row === 0)
      c.toggleAttribute("data-last-row", row === last)
    })
  }
  r.whenConnected(
    el,
    () => {
      const ro = new ResizeObserver(() => lay())
      ro.observe(el)
      // cells come and go (rows of data, `when:`): re-mark them
      const mo = new MutationObserver((ms) => {
        if (ms.some((m) => m.type === "childList" ? m.target === el : (m.target as Element).parentElement === el)) lay()
      })
      mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden", "style"] })
      lay()
      return () => {
        ro.disconnect()
        mo.disconnect()
      }
    },
    cleanups,
  )
}

// a plain list (no group behaviors): rows of a collection or of its children, drawn like +roving's list
registerComponent("list", {
  build({ n }) {
    const el = h("div", "jot-list jot-group-vertical")
    el.setAttribute("role", "list")
    if (n.props.label) el.setAttribute("aria-label", String(n.props.label))
    return { el, host: el }
  },
})

registerComponent("divider", {
  build({ n, ctx, r, cleanups }) {
    const el = h("hr", "jot-divider")
    const on = (name: string) => n.options?.includes(name) || truthy(r.prop(n, ctx, name))
    r.whenConnected(el, () => {
      const across = el.parentElement?.closest("[data-type]")?.getAttribute("data-type") === "row"
      r.watch(el, () => {
        const vertical = on("vertical") || r.prop(n, ctx, "axis") === "vertical" || (across && !on("horizontal"))
        el.setAttribute("aria-orientation", vertical ? "vertical" : "horizontal")
      }, cleanups)
    }, cleanups)
    return { el }
  },
})

registerComponent("spacer", { build: () => ({ el: h("div", "jot-spacer") }) })

registerComponent(["text", "title", "kbd", "heading", "caption", "code"], {
  build({ n, ctx, r }) {
    const tag = n.type === "title" || n.type === "heading" ? "h2" : n.type === "kbd" ? "kbd" : n.type === "code" ? "code" : "span"
    const el = h(tag, `jot-${n.type}`)
    // With no words or expression of its own, a text shows its #id's value, in its format.
    if (!n.text && !n.value && n.id) n = { ...n, value: { k: "state", id: n.id } }
    // `title "Stays" "3 nights"`: a line about it under its words
    const about = tag === "h2" && n.props.sub !== undefined ? h("span", "jot-title-sub") : undefined
    const words = about ? h("span") : el
    // inline Markdown in the string, `fmt:` on its values (kbd and code show their string as written)
    if (n.type !== "kbd" && n.type !== "code" && isRich(n)) richText(r, words, n, ctx, n.options?.join(" ") ?? "")
    else r.text(words, n, ctx, n.options?.join(" ") ?? "")
    if (about) {
      r.bindSub(about, n, ctx)
      el.append(words, about)
    }
    return { el }
  },
})

registerComponent("badge", {
  build({ n, ctx, r }) {
    const el = h("span", "jot-badge")
    if (n.props.icon) el.append(icon(String(n.props.icon), 12))
    const t = h("span")
    r.text(t, n, ctx, n.options?.join(" ") ?? "")
    el.append(t)
    return { el }
  },
})

registerComponent("icon", {
  build({ n, ctx, r }) {
    const el = h("span", "jot-icon-wrap")
    // a name from data that came empty (`icon ^kind` with kind "") draws nothing; no name at all is the sparkle
    const name = () => (n.value ? String(evalValue(n.value, r.scope(ctx)) ?? "").trim() : String(n.options?.[0] ?? n.props.name ?? n.props.icon ?? "sparkle"))
    r.watch(el, () => {
      const v = name()
      if (el.dataset.icon === v) return
      el.dataset.icon = v
      el.replaceChildren(...(v ? [icon(v, Number(n.props.px ?? 16))] : []))
    })
    if (n.text || n.props.label) {
      el.setAttribute("role", "img")
      el.setAttribute("aria-label", r.ariaName(n, ctx))
    } else el.setAttribute("aria-hidden", "true")
    return { el }
  },
})

registerComponent("avatar", {
  build({ n, ctx, r }) {
    const el = h("span", "jot-avatar")
    // decorative unless labelled: the row's text names it (and typeahead reads past it)
    if (n.props.label) el.setAttribute("aria-label", r.ariaName(n, ctx))
    else el.setAttribute("aria-hidden", "true")
    r.watch(el, () => {
      const v = String(evalValue(n.value ?? n.text ?? n.props.src, r.scope(ctx)) ?? n.options?.[0] ?? "")
      if (el.dataset.v === v) return
      el.dataset.v = v
      el.textContent = ""
      if (/^(https?:|data:|\/)/.test(v)) {
        const img = h("img")
        img.src = v
        img.alt = ""
        img.onerror = () => {
          img.remove()
          el.textContent = "?"
        }
        el.append(img)
      } else if ([...v].length <= 2) el.textContent = v
      else el.textContent = v.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()
    })
    return { el }
  },
})

/** A transparent pixel: what a picture that failed to load shows, so its box stays and nothing is drawn in it. */
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"

registerComponent("image", {
  build({ n, ctx, r, cleanups }) {
    const el = h("img", "jot-image")
    el.alt = String(evalValue(n.props.alt, r.scope(ctx)) ?? r.label(n, ctx, ""))
    el.loading = "lazy"
    if (n.props.fit) el.style.objectFit = String(n.props.fit)
    // a finished line with no src is the image's error (the agent hears it like a failed block)
    // a src bound to state or a field may be filled a moment later (by the logic as it starts): that waits
    const noSrc = deferredReporter(n.partial ? null : componentReporter(r, n, ctx, cleanups, (m) => el.toggleAttribute("data-missing", !!m)), cleanups, 2500, () => !!el.closest(".jot-off"))
    // a picture that doesn't load keeps its box, empty, as Switch's does (not the browser's broken-image mark): a
    // blank pixel stands in, and the address that failed isn't asked for again until it changes
    el.addEventListener("error", () => {
      const src = el.getAttribute("src")
      if (!src || src === BLANK) return
      el.dataset.failed = src
      el.toggleAttribute("data-broken", true)
      el.src = BLANK
    })
    el.addEventListener("load", () => {
      if (el.getAttribute("src") !== BLANK) el.removeAttribute("data-broken")
    })
    r.watch(el, () => {
      const bound = isExpr(n.props.src ?? n.props.url ?? n.value)
      const v = String(evalValue(n.props.src ?? n.props.url ?? n.value, r.scope(ctx)) ?? "")
      if (!v) noSrc.fail(`the image has no src: give it src:"https://.../photo.jpg"${bound ? " (its value is empty)" : ""}`, !bound)
      else noSrc.clear()
      if (v && el.getAttribute("src") !== v && el.dataset.failed !== v) {
        delete el.dataset.failed
        el.src = v
      }
    })
    return { el }
  },
})

registerComponent("stat", {
  build({ n, ctx, r }) {
    const el = h("div", "jot-stat")
    const l = h("div", "jot-stat-label")
    const v = h("div", "jot-stat-value")
    r.text(l, { ...n, value: undefined }, ctx)
    // `stat #tminus =60 "T-minus"`: with no value of its own it shows its entity's state
    const own = n.bind ?? n.id
    const sub = n.props.sub ?? n.value ?? (own ? ({ k: "state", id: own } as const) : undefined)
    if (sub !== undefined) r.watch(v, () => {
      const pre = r.prop(n, ctx, "prefix") ?? ""
      const post = r.prop(n, ctx, "suffix") ?? r.prop(n, ctx, "unit") ?? ""
      v.textContent = `${pre}${words(sub, r.scope(ctx), formatsOf(r.prop(n, ctx, "fmt")))}${post}`
    })
    el.append(l, v)
    if (n.props.delta !== undefined) {
      const d = h("div", "jot-stat-delta")
      r.watch(d, () => {
        const x = evalValue(n.props.delta, r.scope(ctx))
        const s = typeof x === "number" ? `${x > 0 ? "+" : ""}${fmt(x)}` : fmt(x)
        d.textContent = s
        d.dataset.tone = typeof x === "number" ? (x > 0 ? "positive" : x < 0 ? "danger" : "muted") : String(s).startsWith("-") ? "danger" : "positive"
      })
      el.append(d)
    }
    return { el }
  },
})

registerComponent("link", {
  build({ n, ctx, r }) {
    const el = h("a", "jot-link")
    // `link @url` (or `^url`): a bare value that is an address is where it goes
    const target = n.props.href ?? n.props.url ?? n.value
    r.watch(el, () => {
      const href = String(evalValue(target, r.scope(ctx)) ?? "#") || "#"
      if (el.getAttribute("href") === href) return
      el.href = /^\s*javascript:/i.test(href) ? "#" : href
      // external links open in a new tab
      if (/^https?:/.test(href)) {
        el.target = "_blank"
        el.rel = "noopener noreferrer"
      } else {
        el.removeAttribute("target")
        el.removeAttribute("rel")
      }
    })
    const opens = n.props.open !== undefined
    if (n.events.length || opens)
      el.addEventListener("click", (e) => {
        if (el.getAttribute("href") === "#" || opens) e.preventDefault()
        void r.fire(n, ctx)
      })
    // with children, they are the link (a picture you press): one tab stop, named by its text or its picture
    if (n.children.length) {
      el.classList.add("jot-link-box")
      if (n.text) el.setAttribute("aria-label", r.label(n, ctx))
      return { el, host: el }
    }
    // its words: the text, else the address itself (live)
    r.text(el, n.text ? { ...n, value: undefined } : { ...n, value: isExpr(target) ? target : undefined }, ctx, typeof target === "string" ? target : "")
    return { el }
  },
})

registerComponent("item", {
  build({ n, ctx, r }) {
    const el = h("div", "jot-row jot-plain-item")
    const name = r.prop(n, ctx, "icon")
    if (name) el.append(icon(String(name), 16))
    const t = h("span", "jot-text")
    r.text(t, n, ctx)
    el.append(t)
    const sub = n.props.sub ?? (n.text ? n.value : undefined)
    if (sub !== undefined) {
      const detail = h("span", "jot-caption")
      r.watch(detail, () => detail.textContent = words(sub, r.scope(ctx), formatsOf(r.prop(n, ctx, "fmt"))))
      el.append(detail)
    }
    wireItem(r, el, n, ctx, t)
    const host = h("div", "jot-contents")
    el.append(host)
    return { el, host }
  },
})

registerComponent("__unknown", {
  build({ n, ctx, r }) {
    const el = h("div", "jot-col jot-unknown")
    el.dataset.type = n.type
    if (n.text) {
      const t = h("span", "jot-text")
      r.text(t, n, ctx)
      el.append(t)
    }
    const host = h("div", "jot-col")
    el.append(host)
    return { el, host }
  },
})

// `data @name` fills a collection and `def` declares a component: neither draws
registerComponent(["data", "def"], {
  build() {
    const el = h("div")
    el.hidden = true
    return { el }
  },
  ownsChildren: true,
})
