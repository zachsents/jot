// Layout and content: card section row col grid stack wrap divider spacer, text title kbd badge icon
// avatar image stat link item, and the box an unknown component draws as.

import { evalValue, fmt, isExpr } from "../../../lang/eval"
import { registerComponent } from "../core/registry"
import { h, icon } from "./dom"
import { componentReporter, deferredReporter } from "../escapes/components"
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
        r.bindText(s, n.props.sub, ctx)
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
  build({ n, ctx, r }) {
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
    return { el, host: el }
  },
})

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
  build({ n }) {
    const el = h("hr", "jot-divider")
    if (n.options?.includes("vertical") || n.props.axis === "vertical") el.dataset.axis = "vertical"
    return { el }
  },
})

registerComponent("spacer", { build: () => ({ el: h("div", "jot-spacer") }) })

registerComponent(["text", "title", "kbd", "heading", "caption", "code"], {
  build({ n, ctx, r }) {
    const tag = n.type === "title" || n.type === "heading" ? "h2" : n.type === "kbd" ? "kbd" : n.type === "code" ? "code" : "span"
    const el = h(tag, `jot-${n.type}`)
    // inline Markdown in the string, `fmt:` on its values (kbd and code show their string as written)
    if (n.type !== "kbd" && n.type !== "code" && isRich(n)) richText(r, el, n, ctx, n.options?.join(" ") ?? "")
    else r.text(el, n, ctx, n.options?.join(" ") ?? "")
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
    const name = () => String(evalValue(n.value, r.scope(ctx)) ?? n.options?.[0] ?? n.props.name ?? n.props.icon ?? "sparkle")
    r.watch(el, () => {
      const v = name()
      if (el.dataset.icon === v) return
      el.dataset.icon = v
      el.replaceChildren(icon(v, Number(n.props.px ?? 16)))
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

registerComponent("image", {
  build({ n, ctx, r, cleanups }) {
    const el = h("img", "jot-image")
    el.alt = String(evalValue(n.props.alt, r.scope(ctx)) ?? r.label(n, ctx, ""))
    el.loading = "lazy"
    if (n.props.fit) el.style.objectFit = String(n.props.fit)
    // a finished line with no src is the image's error (the agent hears it like a failed block)
    // a src bound to state or a field may be filled a moment later (by the logic as it starts): that waits
    const noSrc = deferredReporter(n.partial ? null : componentReporter(r, n, ctx, cleanups, (m) => el.toggleAttribute("data-missing", !!m)), cleanups)
    r.watch(el, () => {
      const bound = isExpr(n.props.src ?? n.props.url ?? n.value)
      const v = String(evalValue(n.props.src ?? n.props.url ?? n.value, r.scope(ctx)) ?? "")
      if (!v) noSrc.fail(`the image has no src: give it src:"https://.../photo.jpg"${bound ? " (its value is empty)" : ""}`, !bound)
      else noSrc.clear()
      if (v && el.getAttribute("src") !== v) el.src = v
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
    const formats = formatsOf(n.props.fmt)
    const pre = n.props.prefix !== undefined ? String(n.props.prefix) : ""
    const post = n.props.suffix ?? n.props.unit
    if (sub) r.watch(v, () => (v.textContent = `${pre}${shown(evalValue(sub, r.scope(ctx)), formats, 0)}${post !== undefined ? String(post) : ""}`))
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
    r.watch(el, () => {
      const href = String(evalValue(n.props.href ?? n.props.url, r.scope(ctx)) ?? "#")
      if (el.getAttribute("href") === href) return
      el.href = /^\s*javascript:/i.test(href) ? "#" : href
      // external links open in a new tab
      if (/^https?:/.test(href)) {
        el.target = "_blank"
        el.rel = "noopener noreferrer"
      }
    })
    r.text(el, n, ctx, String(n.props.href ?? ""))
    if (n.events.length)
      el.addEventListener("click", (e) => {
        if (el.getAttribute("href") === "#") e.preventDefault()
        void r.fire(n, ctx)
      })
    return { el }
  },
})

registerComponent("item", {
  build({ n, ctx, r }) {
    const el = h("div", "jot-row jot-plain-item")
    if (n.props.icon) el.append(icon(String(n.props.icon), 16))
    const t = h("span", "jot-text")
    r.text(t, n, ctx)
    el.append(t)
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
