// Small helpers shared by the site's routes: links, numbers, times.
export const REPO = "https://github.com/zachsents/jot"
export const SITE_URL = "https://jotui.sents.dev"

export const esc = (s: string) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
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
