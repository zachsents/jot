// The Jot site: hash routes, so it hosts as static files. #/ (why + the streaming split view), #/why,
// #/gallery, #/live, #/bench, #/spec.
import "../render/web/styles/base.css"
import "./app.css"
import "@ui-sdk/web/tooltip"

import { compile, toWire } from "../lang/compile"
import { serverGenerator, type Generator } from "../live/session"
import * as landing from "./pages/landing"
import * as why from "./pages/why"
import { setResults, type Results } from "./results"
import { $, $$, REPO, iconBtn, setIconBtn } from "./ui"

type Page = { mount(el: HTMLElement, sub?: string): () => void }
const ROUTES: Record<string, { title: string; load: () => Promise<Page> }> = {
  "": { title: "Jot: you jot, it renders", load: async () => landing },
  why: { title: "Why Jot", load: async () => why },
  gallery: { title: "Gallery · Jot", load: () => import("./pages/gallery") },
  live: { title: "Live · Jot", load: () => import("./pages/live") },
  bench: { title: "Bench · Jot", load: () => import("./pages/bench") },
  spec: { title: "Spec · Jot", load: () => import("./pages/spec") },
}
const NAV = [
  ["", "Overview"],
  ["gallery", "Gallery"],
  ["live", "Live"],
  ["bench", "Bench"],
  ["spec", "Spec"],
]

const app = $("#app")
app.innerHTML = `
<a class="skip-link" href="#main" data-skip>Skip to content</a>
<header class="top">
  <a class="brand" href="#/" aria-label="Jot, home">
    <span class="wordmark" aria-hidden="true">jot<span class="wordmark-caret"></span></span>
    <span class="tagline">you jot, it renders</span>
  </a>
  <nav class="nav" aria-label="Site">${NAV.map(([r, t]) => `<a class="nav-a" href="#/${r}" data-route="${r}">${t}</a>`).join("")}</nav>
  <div class="top-actions">
    ${iconBtn({ id: "theme", icon: "monitor", label: "Theme: follows the system" })}
    ${iconBtn({ icon: "github", label: "Jot on GitHub", href: REPO })}
  </div>
</header>
<main id="main" tabindex="-1"></main>
<footer class="foot">
  <span>Jot is MIT licensed.</span>
  <a href="${REPO}" target="_blank" rel="noopener noreferrer">GitHub</a>
  <a href="https://ui-sdk.dev" target="_blank" rel="noopener noreferrer">UI SDK</a>
  <a href="https://a2ui.org" target="_blank" rel="noopener noreferrer">A2UI</a>
</footer>`

$("[data-skip]").addEventListener("click", (e) => {
  e.preventDefault()
  $("#main").focus()
})

// ------------------------------------------------------------------ theme: system, light, dark

const THEMES = ["system", "light", "dark"] as const
type Theme = (typeof THEMES)[number]
let theme: Theme = (THEMES as readonly string[]).includes(localStorage.getItem("jot.theme") ?? "") ? (localStorage.getItem("jot.theme") as Theme) : "system"
function applyTheme() {
  if (theme === "system") document.documentElement.removeAttribute("data-theme")
  else document.documentElement.setAttribute("data-theme", theme)
  const label = theme === "system" ? "Theme: follows the system" : `Theme: ${theme}`
  setIconBtn($("#theme"), theme === "system" ? "monitor" : theme === "light" ? "sun" : "moon", label)
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches)
  $$<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => (m.content = dark ? "#0e0e10" : "#f4f4f1"))
  dispatchEvent(new Event("jot-theme"))
}
$("#theme").addEventListener("click", () => {
  theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]
  localStorage.setItem("jot.theme", theme)
  applyTheme()
})
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => theme === "system" && applyTheme())

// ------------------------------------------------------------------ router

let unmount: (() => void) | null = null
let current = { route: "?", sub: "" }
let seq = 0

function parse(hash: string): { route: string; sub: string } {
  // the prototype's links: #live, #stays …
  const legacy = /^#([\w-]+)$/.exec(hash)
  if (legacy) return legacy[1] in ROUTES ? { route: legacy[1], sub: "" } : { route: "", sub: `?ex=${legacy[1]}` }
  const m = /^#\/([\w-]*)(\?.*)?$/.exec(hash)
  if (!m || !(m[1] in ROUTES)) return { route: "", sub: "" }
  return { route: m[1], sub: m[2] ?? "" }
}

async function route() {
  const next = parse(location.hash)
  if (next.route === current.route && next.sub === current.sub && unmount) return
  const id = ++seq
  const r = ROUTES[next.route]
  const page = await r.load()
  if (id !== seq) return
  unmount?.()
  unmount = null
  const main = $("#main")
  main.innerHTML = ""
  main.dataset.route = next.route || "home"
  current = next
  document.title = r.title
  for (const a of $$(".nav-a")) {
    if (a.dataset.route === (next.route === "why" ? "" : next.route)) a.setAttribute("aria-current", "page")
    else a.removeAttribute("aria-current")
  }
  scrollTo({ top: 0 })
  unmount = page.mount(main, next.sub)
  document.documentElement.dataset.ready = "1"
}
addEventListener("hashchange", route)
applyTheme()
route()

// ------------------------------------------------------------------ hooks for checks and scripts

async function liveMod() {
  return import("./pages/live")
}
const site = {
  get route() {
    return current.route
  },
  async gallery() {
    return (await import("./pages/gallery")).galleryState
  },
  /** the last live run, in the replay format */
  async lastRun() {
    const r = (await liveMod()).liveState.lastRun
    return r ? JSON.parse(JSON.stringify(r)) : null
  },
  /** the split view on the page (landing or live) */
  async view() {
    if (current.route === "live") return (await liveMod()).liveState.view
    return landing.view
  },
  /** swap the bench results (null: not measured) and redraw */
  setResults(r: Results | null) {
    setResults(r)
    // redraw the current page from scratch
    current = { route: "?", sub: "" }
    return route()
  },
}
;(window as any).__jotSite = site

// the prototype's scripting API (scripts/record-live.ts)
;(window as any).__shorthand = {
  compile,
  toWire,
  get renderer() {
    return landing.view?.renderer ?? null
  },
  get compiled() {
    return landing.view?.compiled ?? null
  },
  select(id: string) {
    location.hash = `#/?ex=${id}`
  },
  skip: () => landing.view?.skip(),
  seek: (n: number) => landing.view?.seek(n),
  get total() {
    return landing.view?.total ?? 0
  },
  escapeErrors: () => landing.view?.renderer?.escapeErrors() ?? [],
  liveRun: null as unknown,
  async setGenerator(fn: Generator | null) {
    ;(await liveMod()).liveState.generator = fn
  },
  /** A live run on the site's live page. `first` replaces the model's first answer (a deliberately broken
   *  widget), so the repairs that follow are the model's own. */
  async live(prompt: string, model?: string, first?: string) {
    if (first) {
      const real = serverGenerator()
      let turn = 0
      const gen: Generator = async function* (req, signal) {
        if (turn++ === 0) {
          for (let i = 0; i < first.length; i += 12) {
            yield first.slice(i, i + 12)
            await new Promise((r) => setTimeout(r, 25))
          }
          return
        }
        yield* real(req, signal)
      }
      ;(await liveMod()).liveState.generator = gen
    }
    if (current.route !== "live") {
      location.hash = "#/live"
      await route()
    }
    const m = await liveMod()
    m.liveState.health = { live: true }
    const run = await m.liveState.runLive?.(prompt, model)
    ;(window as any).__shorthand.liveRun = run
    return run
  },
}
