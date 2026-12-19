// One screenshot of a site page: any route, any viewport, light or dark, the viewport or the full page.
// Each run is a fresh Chrome profile, so its first load is cold (no cookies, no cache, no saved theme); a batch reuses that one browser.
//
//   bun scripts/shot.ts <route or url> [wide|narrow|WxH] [light|dark] [--full] [--out file.png] [--scroll selector]
//   bun scripts/shot.ts /bench narrow dark --scroll "#b-widgets"
//   bun scripts/shot.ts /gallery --hosts default,claude,switch,poster --viewports wide,narrow --schemes light,dark --dir out/
//     (a batch: every combination, all in one browser)
//   JOT_SITE=https://jotui.sents.dev bun scripts/shot.ts /gallery
//
// Waits for the page to say it's ready (html[data-ready="1"]) and for fonts, then one more frame.
// Prints the file it wrote and any console errors.
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { launchChrome } from "./chrome"

export const SITE = process.env.JOT_SITE ?? "http://127.0.0.1:3000"
export const VIEWPORTS = { wide: { w: 1440, h: 900 }, narrow: { w: 390, h: 844 } } as const

export type ShotOpts = { route: string; viewport?: string; scheme?: "light" | "dark"; full?: boolean; out?: string; dir?: string; scroll?: string; base?: string; dpr?: number }

function size(v = "wide") {
  if (v in VIEWPORTS) return VIEWPORTS[v as keyof typeof VIEWPORTS]
  const m = /^(\d+)x(\d+)$/.exec(v)
  if (!m) throw new Error(`viewport: wide, narrow or WxH, not ${v}`)
  return { w: Number(m[1]), h: Number(m[2]) }
}

function plan(o: ShotOpts) {
  const { w, h } = size(o.viewport)
  const scheme = o.scheme ?? "light"
  const url = /^https?:/.test(o.route) ? new URL(o.route) : null
  const route = url ? url.pathname + url.search : o.route.startsWith("/") ? o.route : `/${o.route}`
  const host = new URL(route, "http://x").searchParams.get("host")
  const path = new URL(route, "http://x").pathname
  const name = `${path === "/" ? "home" : path.slice(1).replace(/[^\w-]+/g, "-")}${host ? `-${host}` : ""}-${o.viewport ?? "wide"}-${scheme}${o.full ? "-full" : ""}.png`
  const out = o.out ?? join(o.dir ?? join(process.env.HOME!, "scratch/task-e9ade727d3a3/start/shots"), name)
  return { w, h, scheme, url, route, out }
}

/** One screenshot: shots() with one. */
export async function shot(o: ShotOpts) {
  return (await shots([o]))[0]
}

/**
 * Many screenshots in one browser: each sets its viewport and scheme, then loads its page fresh (about:blank
 * between, so a route with a new query string is a new load, not a client-side navigation). One launch instead
 * of one per shot; the loads after the first are warm (the same profile's cache).
 */
export async function shots(list: ShotOpts[]) {
  const plans = list.map((o) => ({ o, ...plan(o) }))
  const { cdp, close } = await launchChrome({ width: Math.max(...plans.map((p) => p.w)), height: Math.max(...plans.map((p) => p.h)) })
  const results: { out: string; errors: string[] }[] = []
  try {
    await cdp.send("Page.enable")
    await cdp.send("Runtime.enable")
    for (const { o, w, h, scheme, url, route, out } of plans) {
      mkdirSync(dirname(out), { recursive: true })
      const seen = cdp.logs.length
      await cdp.send("Page.navigate", { url: "about:blank" })
      await cdp.waitFor(`location.href === "about:blank"`, 5000)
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
      results.push({ out, errors: cdp.logs.slice(seen).filter((l) => l.startsWith("exception") || l.startsWith("console.error")) })
    }
    return results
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
  const list = (v?: string) => v?.split(",").map((x) => x.trim()).filter(Boolean)
  const out = flag("--out")
  const dir = flag("--dir")
  const scroll = flag("--scroll")
  const viewports = list(flag("--viewports"))
  const schemes = list(flag("--schemes"))
  const hosts = list(flag("--hosts"))
  const full = args.includes("--full")
  const pos = args.filter((a) => a !== "--full")
  let opts: ShotOpts[]
  if (viewports || schemes || hosts) {
    // a batch: every route × host × viewport × scheme, in one browser
    const routes = pos.length ? pos : ["/"]
    const withHost = (r: string, host: string) => (host === "default" ? r : `${r}${r.includes("?") ? "&" : "?"}host=${host}`)
    opts = routes.flatMap((r) => (hosts ?? ["default"]).flatMap((host) => (viewports ?? ["wide"]).flatMap((viewport) => (schemes ?? ["light"]).map((scheme) => ({ route: withHost(r, host), viewport, scheme: scheme as "light" | "dark", full, dir, scroll })))))
  } else {
    const [route = "/", viewport = "wide", scheme = "light"] = pos
    opts = [{ route, viewport, scheme: scheme as "light" | "dark", full, out, dir, scroll }]
  }
  const t0 = performance.now()
  for (const r of await shots(opts)) {
    console.log(r.out)
    for (const e of r.errors) console.log(`  ${e}`)
    if (r.errors.length) process.exitCode = 1
  }
  if (opts.length > 1) console.log(`${opts.length} shots in ${((performance.now() - t0) / 1000).toFixed(1)} s, one browser`)
}
