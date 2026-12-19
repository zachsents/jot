// One screenshot of a site page: any route, any viewport, light or dark, the viewport or the full page.
// Each run is a fresh Chrome profile, so a load is cold (no cookies, no cache, no saved theme).
//
//   bun scripts/shot.ts <route or url> [wide|narrow|WxH] [light|dark] [--full] [--out file.png] [--scroll selector]
//   bun scripts/shot.ts /bench narrow dark --scroll "#b-widgets"
//   JOT_SITE=https://jotui.sents.dev bun scripts/shot.ts /gallery
//
// Waits for the page to say it's ready (html[data-ready="1"]) and for fonts, then one more frame.
// Prints the file it wrote and any console errors.
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { launchChrome } from "./chrome"

export const SITE = process.env.JOT_SITE ?? "http://127.0.0.1:3000"
export const VIEWPORTS = { wide: { w: 1440, h: 900 }, narrow: { w: 390, h: 844 } } as const

export type ShotOpts = { route: string; viewport?: string; scheme?: "light" | "dark"; full?: boolean; out?: string; scroll?: string; base?: string; dpr?: number }

function size(v = "wide") {
  if (v in VIEWPORTS) return VIEWPORTS[v as keyof typeof VIEWPORTS]
  const m = /^(\d+)x(\d+)$/.exec(v)
  if (!m) throw new Error(`viewport: wide, narrow or WxH, not ${v}`)
  return { w: Number(m[1]), h: Number(m[2]) }
}

export async function shot(o: ShotOpts) {
  const { w, h } = size(o.viewport)
  const scheme = o.scheme ?? "light"
  const url = /^https?:/.test(o.route) ? new URL(o.route) : null
  const route = url ? url.pathname : o.route.startsWith("/") ? o.route : `/${o.route}`
  const name = `${route === "/" ? "home" : route.slice(1).replace(/[^\w-]+/g, "-")}-${o.viewport ?? "wide"}-${scheme}${o.full ? "-full" : ""}.png`
  const out = o.out ?? join(process.env.HOME!, "scratch/task-e9ade727d3a3/start/shots", name)
  mkdirSync(dirname(out), { recursive: true })
  const { cdp, close } = await launchChrome({ width: w, height: h })
  try {
    await cdp.send("Page.enable")
    await cdp.send("Runtime.enable")
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] })
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: o.dpr ?? 2, mobile: w < 600 })
    await cdp.send("Page.navigate", { url: url ? url.href : `${o.base ?? SITE}${route}` })
    // a site page says when it's drawn; any other page, once it's loaded
    const ready = url && !url.href.startsWith(o.base ?? SITE) ? `document.readyState === "complete"` : `document.documentElement.dataset.ready === "1"`
    if (!(await cdp.waitFor(ready, 30000))) throw new Error(`${route} never said it was ready`)
    await cdp.eval(`document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))`)
    if (o.scroll) await cdp.eval(`document.querySelector(${JSON.stringify(o.scroll)})?.scrollIntoView({ block: "start" })`)
    await Bun.sleep(400)
    let params: any = { format: "png" }
    if (o.full) {
      const m = await cdp.send("Page.getLayoutMetrics")
      params = { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: m.cssLayoutViewport.clientWidth, height: Math.min(8000, Math.ceil(m.cssContentSize.height)), scale: 1 } }
    }
    const r = await cdp.send("Page.captureScreenshot", params)
    writeFileSync(out, Buffer.from(r.data, "base64"))
    const errors = cdp.logs.filter((l) => l.startsWith("exception") || l.startsWith("console.error"))
    return { out, errors }
  } finally {
    await close()
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const flag = (f: string) => {
    const i = args.indexOf(f)
    if (i < 0) return undefined
    const v = args[i + 1]
    args.splice(i, 2)
    return v
  }
  const out = flag("--out")
  const scroll = flag("--scroll")
  const full = args.includes("--full")
  const [route = "/", viewport = "wide", scheme = "light"] = args.filter((a) => a !== "--full")
  const r = await shot({ route, viewport, scheme: scheme as "light" | "dark", full, out, scroll })
  console.log(r.out)
  for (const e of r.errors) console.log(`  ${e}`)
  if (r.errors.length) process.exitCode = 1
}
