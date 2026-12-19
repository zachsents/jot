// Small DOM helpers shared by the site's pages.
import { icon as coreIcon, ICON_NAMES } from "../render/web/icons"

export const REPO = "https://github.com/zachsents/jot"

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(sel))
export const esc = (s: string) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

// Site-only icons, in the same geometry as the renderer's set (24px grid, 1.75 stroke, round caps).
const SITE: Record<string, string> = {
  monitor: "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 21h8M12 17v4",
  "arrow-right": "M5 12h14M13 6l6 6-6 6",
  "panel-open": "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM15 3v18M10 9l-3 3 3 3",
  "panel-close": "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM15 3v18M7 9l3 3-3 3",
  alert: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 8v4M12 16h.01",
  wrench: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  inbox: "M22 12h-6l-2 3h-4l-2-3H2M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z",
  layers: "m12 2 10 5-10 5L2 7zM2 17l10 5 10-5M2 12l10 5 10-5",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
  chart: "M3 3v18h18M7 16v-4M12 16V8M17 16v-7",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  home: "m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10",
}

export function siteIcon(name: string, size = 16): SVGSVGElement {
  if (!SITE[name]) return coreIcon(name, size)
  const svg = coreIcon("x", size)
  svg.firstElementChild!.setAttribute("d", SITE[name])
  return svg
}
export const ic = (name: string, size = 16) => siteIcon(name, size).outerHTML
export const hasIcon = (name: string) => name in SITE || ICON_NAMES.includes(name)

/** An icon-only button with a tooltip (every icon-only button gets one). */
export function iconBtn(opts: { id?: string; icon: string; label: string; cls?: string; size?: number; href?: string; attrs?: string }) {
  const { id, label, cls = "", size = 16, href, attrs = "" } = opts
  const idAttr = id ? ` id="${id}"` : ""
  const inner = ic(opts.icon, size)
  const el = href
    ? `<a class="ab icon-btn ${cls}"${idAttr} href="${href}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}" ${attrs}>${inner}</a>`
    : `<button type="button" class="ab icon-btn ${cls}"${idAttr} aria-label="${esc(label)}" ${attrs}>${inner}</button>`
  return `<ui-tooltip><ui-tooltip-trigger>${el}</ui-tooltip-trigger><ui-tooltip-content class="tip"${id ? ` id="${id}-tip"` : ""} type="label">${esc(label)}</ui-tooltip-content></ui-tooltip>`
}

/** Change an icon button's icon and label (and its tooltip) in place. */
export function setIconBtn(btn: HTMLElement, iconName: string, label: string, size = 16) {
  btn.innerHTML = ic(iconName, size)
  btn.setAttribute("aria-label", label)
  const tip = btn.closest("ui-tooltip")?.querySelector("ui-tooltip-content")
  if (tip) tip.textContent = label
}

export const pct = (f: number) => `${Math.round(f * 100)}%`
export const num = (n: number | undefined | null) => (typeof n === "number" && isFinite(n) ? n.toLocaleString("en-US") : "–")
export const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
export const ms = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(0)} s` : n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`)

/** Collections a source binds with @name, picked from what the host has. */
export function dataFor(source: string, all: Record<string, unknown[]>) {
  const out: Record<string, unknown[]> = {}
  for (const m of source.matchAll(/@([A-Za-z_][\w-]*)/g)) if (all[m[1]]) out[m[1]] = all[m[1]]
  return out
}
