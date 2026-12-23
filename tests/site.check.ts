// The site, end to end in headless Chrome, against a running server (JOT_SITE: the dev server, `npm run
// serve` for the built site, or https://jotui.sents.dev):
// - every path is served as a page of its own, prerendered (title, link-preview tags, its content in the HTML)
// - every path loads cold (cookies, cache and storage cleared first) and again on a reload, at 1440x900 and
//   390x844, light and dark: no console errors, nothing wider than the screen, external links in a new
//   tab, a tooltip on every icon-only button
// - a path with no page shows the not-found page (status 404 from a static host); an old #/x link lands on /x;
//   the nav moves between pages without a reload; a table-of-contents link is a real #anchor
// - per page: the split view streams and a ?action waits for Approve; the gallery draws every block; the
//   bench draws every scenario's widget and handles no data and data; the docs render with copy buttons;
//   the demo, every tile and the spec's Jot examples say how long their compile took; the API page shows the
//   prices it's given and gets a new account its first key even when the answer is lost once (the API is answered here)
// Screenshots (the viewport, and the full page) go to ~/scratch/task-e9ade727d3a3/site/.
//
//   JOT_SITE=http://127.0.0.1:3000 bun tests/site.check.ts
//   ONLY=gallery bun tests/site.check.ts
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { launchChrome, type CDP } from "../scripts/chrome"
import { SITE } from "../scripts/shot"
import { check, done } from "./web/assert"

const OUT = process.env.SHOTS ?? join(process.env.HOME!, "scratch/task-e9ade727d3a3/site")
mkdirSync(OUT, { recursive: true })
const ONLY = process.env.ONLY?.split(",")
const ALL = [
  { path: "/", name: "home", title: "Jot: a UI language for agents" },
  { path: "/why", name: "why", title: "Why Jot" },
  { path: "/gallery", name: "gallery", title: "Gallery · Jot" },
  { path: "/bench", name: "bench", title: "Benchmarks · Jot" },
  { path: "/model", name: "model", title: "Models · Jot" },
  { path: "/integrate", name: "integrate", title: "Integrate · Jot" },
  { path: "/spec", name: "spec", title: "Spec · Jot" },
  { path: "/model/api", name: "api", title: "API · Jot" },
]
const PAGES = ALL.filter((p) => !ONLY || ONLY.includes(p.name))
type Page = (typeof ALL)[number]
const SIZES = [
  { name: "desk", w: 1440, h: 900 },
  { name: "phone", w: 390, h: 844 },
]
const SCHEMES = ["light", "dark"] as const

const FIXTURE = {
  measuredAt: "2026-12-18T12:00:00Z",
  tokenizers: { claude: { label: "Claude tokenizer (fixture)", model: "fixture" }, o200k: { label: "o200k_base (tiktoken)" } },
  aggregate: { claude: { jot: 2130, jsx: 4600, a2ui: 6100, tree: 7900, vsJsx: 0.537, vsA2ui: 0.651 }, o200k: { jot: 1500, jsx: 3100, a2ui: 3900, tree: 5000, vsJsx: 0.516, vsA2ui: 0.615 } },
  scenarios: [
    { id: "stays", title: "Stays", tokens: { claude: { jot: 293, jsx: 700, a2ui: 927, tree: 1200 } }, render: { ok: true, escapeErrors: 0, behaviors: { passed: 6, total: 6 }, ms: 412 } },
    { id: "shader", title: "Shader", tokens: { claude: { jot: 452, jsx: 621, a2ui: 687, tree: 900 } }, render: { ok: true, escapeErrors: 1, behaviors: { passed: 2, total: 3 }, ms: 1290 } },
  ],
  stress: [{ id: "deep", title: "Deep tree (60 levels)", passed: 4, total: 4, ms: 820, notes: "renders, every prefix too" }, { id: "adv", title: "Adversarial input", passed: 11, total: 12, ms: 2400, notes: "an unclosed fence inside a data block shows as code until the end" }],
  a11y: [{ component: "list +roving", role: "listbox", keyboard: true, notes: "one tab stop, arrows, Home/End" }, { component: "canvas", role: "img", keyboard: false, notes: "a drawing surface: pointer only" }],
  live: [{ id: "l1", prompt: "the most complex widget you can make", model: "anthropic/claude-sonnet-5.5", outcome: "repaired", retries: 1, attempts: 2, ms: 48000 }],
  parity: [{ widget: "Weather", recreated: "yes", jotTokens: 180, originalTokens: 620, delta: -440, missing: "" }, { widget: "Diff", recreated: "partial", jotTokens: 300, originalTokens: 400, delta: -100, missing: "inline word diff" }],
}

const PRICING = { model: "jot-2b", currency: "usd", usd_per_million_tokens: { input: 0.5, output: 5 }, billing: "monthly", monthly_limit_usd: { default: 25, max: 500 }, context_tokens: 8192, max_output_tokens: 4096 }
type Call = { method: string; path: string; body: any }
/** What /model/api hears from the API, whichever it calls: a status and JSON, or null for an answer lost on its way. */
let api: (c: Call) => { status: number; json: unknown } | null = (c) => (c.path === "/pricing" ? { status: 200, json: PRICING } : { status: 401, json: { error: { code: "invalid_api_key", message: "Invalid API key." } } })
const apiCalls: Call[] = []

// how many of these elements say how long a compile took ("compiled in 0.06 ms")
const TIMED = (sel: string) => `[...document.querySelectorAll(${JSON.stringify(sel)})].filter(s => /^compiled in [\\d.]+ ms$/.test(s.textContent.trim())).length`
const consoleErrors = (logs: string[]) => logs.filter((l) => l.startsWith("exception") || l.startsWith("console.error"))
const ready = (p: Page) => `document.documentElement.dataset.ready === "1" && location.pathname === ${JSON.stringify(p.path)} && document.title === ${JSON.stringify(p.title)}`

async function setup(c: CDP, w: number, h: number, scheme: string, dpr = 2) {
  await c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] })
  await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: w < 600 })
}

/** Load a path cold: no cookies, no cache, no saved theme or storage. */
async function cold(c: CDP, path: string) {
  await c.send("Page.navigate", { url: "about:blank" })
  await c.send("Network.clearBrowserCookies")
  await c.send("Network.clearBrowserCache")
  await c.send("Storage.clearDataForOrigin", { origin: new URL(SITE).origin, storageTypes: "all" })
  await c.send("Page.navigate", { url: `${SITE}${path}` })
}

async function shot(c: CDP, file: string, full = false, maxHeight = 7000) {
  let params: any = { format: "png" }
  if (full) {
    const m = await c.send("Page.getLayoutMetrics")
    const height = Math.min(maxHeight, Math.ceil(m.cssContentSize.height))
    params = { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: m.cssLayoutViewport.clientWidth, height, scale: 1 } }
  }
  // a full-page capture of a page with many live canvases can hang: give up after a while
  const r = await Promise.race([c.send("Page.captureScreenshot", params), Bun.sleep(45000).then(() => null)])
  if (!r) return console.log(`      note: the screenshot ${file} timed out`)
  writeFileSync(join(OUT, file), Buffer.from(r.data, "base64"))
}

// ------------------------------------------------------------------ served: each path is a page of its own

const home = await fetch(`${SITE}/`).then((r) => r.text())
// the dev server serves Vite's client; a static host has no such file
const dev = (await fetch(`${SITE}/@vite/client`)).ok
for (const p of PAGES) {
  const res = await fetch(`${SITE}${p.path}`)
  const html = await res.text()
  const main = /<main[^>]*>([\s\S]*?)<\/main>/.exec(html)?.[1] ?? ""
  const text = main.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, "").trim()
  check(`${p.path}: served as its own page (200, its title, link-preview tags, content in the HTML)`, res.status === 200 && html.includes(`<title>${p.title.replace(/&/g, "&amp;")}</title>`) && html.includes('property="og:title"') && html.includes('property="og:image"') && text.length > 40, `${res.status}, ${text.length} chars of text`)
}
{
  const res = await fetch(`${SITE}/no-such-page`)
  const html = await res.text()
  // a static host serves 404.html with a 404; the dev server renders the same page with a 200
  check(`a path with no page is the not-found page${dev ? "" : " with a 404"}`, (dev || res.status === 404) && html.includes("Page not found") && html.includes("noindex"), res.status)
  const sitemap = await fetch(`${SITE}/sitemap.xml`)
  const map = await sitemap.text()
  if (!dev) check("sitemap.xml lists the pages, not the 404", sitemap.ok && ["/gallery", "/bench", "/model", "/model/api", "/integrate", "/spec"].every((p) => map.includes(`jotui.sents.dev${p}<`)) && !map.includes("/404"), sitemap.status)
}

const { cdp, close } = await launchChrome({ width: 1440, height: 900 })
try {
  await cdp.send("Page.enable")
  await cdp.send("Runtime.enable")
  await cdp.send("Network.enable")
  await answerApi()
  await flows()
  for (const size of SIZES)
    for (const scheme of SCHEMES)
      for (const p of PAGES)
        try {
          await one(size, scheme, p)
        } catch (e) {
          check(`${p.name}-${size.name}-${scheme}: checks ran`, false, e)
        }
} finally {
  await close()
}
done()

// ------------------------------------------------------------------ the hosted API, answered here

async function answerApi() {
  const headers = ["origin", "methods", "headers"].map((h) => ({ name: `access-control-allow-${h}`, value: "*" })).concat({ name: "access-control-allow-headers", value: "authorization, content-type" })
  cdp.on("Fetch.requestPaused", ({ requestId, request }) => {
    const reply = (responseCode: number, json?: unknown) =>
      cdp.send("Fetch.fulfillRequest", { requestId, responseCode, responseHeaders: [...headers, { name: "content-type", value: "application/json" }], ...(json === undefined ? {} : { body: Buffer.from(JSON.stringify(json)).toString("base64") }) })
    if (request.method === "OPTIONS") return void reply(204).catch(() => {})
    const c = { method: request.method, path: new URL(request.url).pathname, body: request.postData ? JSON.parse(request.postData) : undefined }
    apiCalls.push(c)
    const a = api(c)
    void (a ? reply(a.status, a.json) : cdp.send("Fetch.failRequest", { requestId, errorReason: "ConnectionReset" })).catch(() => {})
  })
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "https://zachsents--jot-api*" }] })
}

/** The account a key opens: this month, the next invoice, the limit, the keys. */
async function signedIn(tag: string, cut: () => Promise<string[]>) {
  const usual = api
  const now = 1798070400
  const keys = [{ id: "abcd1234", label: "first key", created: now - 86400 * 9, this_key: true }, { id: "efgh5678", label: "the staging server's own key, forty long", created: now - 86400, this_key: false }]
  const account = { customer: "cus_Fixture1", email: "somebody.with.a.long.name@example.com", mode: "live", subscription: { id: "sub_1", status: "active", period_start: now - 86400 * 9, period_end: now + 86400 * 21 }, usage: { input_tokens: 1234567, output_tokens: 2345678, cost_usd: 12.345674 }, upcoming_invoice: { amount_due_usd: 12.35, total_usd: 12.35, period_end: now + 86400 * 21, next_payment_attempt: now + 86400 * 21 }, monthly_limit_usd: 25, keys }
  const days = [0, 1, 2, 3].map((i) => ({ date: `2026-12-2${i}`, input_tokens: 300000 + i, output_tokens: 580000 + i, cost_usd: 3.05 }))
  api = (c) => (c.path === "/account" ? { status: 200, json: account } : c.path === "/account/usage" ? { status: 200, json: { days } } : usual(c))
  await cdp.eval(`sessionStorage.setItem("jot-api-key", "jot_test_cus_Fixture1_abcd1234_" + "k".repeat(32)); window.__old = 1`)
  await cdp.send("Page.reload", {})
  await cdp.waitFor(`!window.__old && document.querySelectorAll("#a-account .api-keys tbody tr").length === 2`, 30000)
  const h = await cdp.eval<any>(`({ text: document.querySelector("#a-account").innerText, rows: document.querySelectorAll("#a-account .api-keys tbody tr").length, wide: document.scrollingElement.scrollWidth - innerWidth })`)
  const missing = ["somebody.with.a.long.name@example.com", "$12.35", "1,234,567", "2,345,678", "abcd1234", "first key"].filter((t) => !h.text.includes(t))
  check(`${tag}: signed in, the account shows its usage, next invoice and keys`, h.rows === 2 && missing.length === 0 && h.wide <= 0, `missing ${missing.join()}, ${h.wide} too wide`)
  await cdp.eval(`document.querySelector("#a-account").scrollIntoView()`)
  await Bun.sleep(150)
  await shot(cdp, `${tag}-signed-in.png`)
  check(`${tag}: signed in, no table cuts its text off`, (await cut()).length === 0, (await cut()).join(" | "))
  api = usual
  await cdp.eval(`sessionStorage.clear(); window.__old = 1`)
  await cdp.send("Page.reload", {})
  await cdp.waitFor(`!window.__old && document.querySelectorAll("#a-account form").length === 2`, 30000)
}

/** Back from Stripe Checkout: the first key, when the answer to the claim gets lost, and when it was claimed before. */
async function claiming() {
  const usual = api
  const KEY = `jot_test_cus_Fixture1_abcd1234_${"k".repeat(32)}`
  const back = "/model/api?session_id=cs_test_fixture"
  const press = (label: string) => `[...document.querySelectorAll("#a-account button")].find(b => b.textContent.trim() === ${JSON.stringify(label)})`
  const claims = () => apiCalls.filter((c) => c.path === "/account/claim").map((c) => c.body)
  let lost = 2
  api = (c) => (c.path === "/account/claim" ? (lost-- > 0 ? null : { status: 200, json: { key: KEY, id: "abcd1234" } }) : usual(c))
  apiCalls.length = 0
  await cold(cdp, back)
  const asks = await cdp.waitFor(`!!${press("Try again")}`, 30000)
  const at = await cdp.eval<any>(`({ url: location.search, said: document.querySelector("#a-account [role=alert]")?.textContent, forms: document.querySelectorAll("#a-account form").length })`)
  check("api: a lost first key can be asked for again, and the page doesn't offer a second signup", asks && at.url.includes("session_id=cs_test_fixture") && at.said.length > 20 && at.forms === 0, JSON.stringify(at))
  await shot(cdp, "api-claim-lost.png")
  await cdp.eval(`window.__old = 1`)
  await cdp.send("Page.reload", {})
  await cdp.waitFor(`!window.__old && !!${press("Try again")}`, 30000)
  await cdp.eval(`${press("Try again")}.click()`)
  const got = await cdp.waitFor(`document.querySelector("#a-account .api-keybox code")?.textContent === ${JSON.stringify(KEY)}`, 15000)
  await cdp.waitFor(`!location.search`, 5000)
  const now = await cdp.eval<any>(`({ url: location.pathname + location.search, kept: Object.keys(localStorage).filter(k => k.startsWith("jot-api-claim")) })`)
  check("api: asking again shows the key, then drops the session from the address and the claim from storage", got && now.url === "/model/api" && now.kept.length === 0, JSON.stringify(now))
  const tokens = new Set(claims().map((b) => b.idempotency_key))
  check("api: a reload and a retry make the same claim", claims().length === 3 && tokens.size === 1 && [...tokens][0]?.length >= 32, JSON.stringify([claims().length, tokens.size]))
  api = (c) => (c.path === "/account/claim" ? { status: 409, json: { error: { code: "already_claimed", message: "This signup's key was already shown once." } } } : usual(c))
  await cold(cdp, back)
  await cdp.waitFor(`!location.search && document.querySelectorAll("#a-account form").length === 2`, 30000)
  const over = await cdp.eval<any>(`({ url: location.search, said: document.querySelector("#a-account [role=alert]")?.textContent, forms: document.querySelectorAll("#a-account form").length, again: !!${press("Try again")} })`)
  check("api: a signup claimed before says so, with sign-up and sign-in", !over.url && /already shown/.test(over.said ?? "") && over.forms === 2 && !over.again, JSON.stringify(over))
  api = usual
}

// ------------------------------------------------------------------ moving around

async function flows() {
  cdp.logs = []
  await setup(cdp, 1440, 900, "light")
  // old #/x links land on /x
  await cold(cdp, "/#/spec")
  check("an old #/spec link lands on /spec", await cdp.waitFor(`location.pathname === "/spec" && !location.hash && document.documentElement.dataset.ready === "1"`, 30000), await cdp.eval(`location.href`))
  // a table-of-contents link is a real #anchor: the path stays, the hash names the heading, it scrolls there
  const toc = await cdp.eval<string>(`document.querySelectorAll(".spec-toc a[href^='#']")[3]?.getAttribute("href")`)
  await cdp.eval(`document.querySelectorAll(".spec-toc a[href^='#']")[3].click()`)
  await Bun.sleep(600)
  const at = await cdp.eval<any>(`({ path: location.pathname, hash: location.hash, top: Math.round(document.getElementById(location.hash.slice(1))?.getBoundingClientRect().top ?? -1) })`)
  check("a contents link is a #anchor that scrolls to its heading", !!toc && at.path === "/spec" && at.hash === toc && at.top >= 0 && at.top < 160, JSON.stringify(at))
  // a page loaded with a hash opens at the heading
  await cold(cdp, `/spec${toc}`)
  await cdp.waitFor(`document.documentElement.dataset.ready === "1"`, 30000)
  await Bun.sleep(600)
  const top = await cdp.eval<number>(`Math.round(document.getElementById(location.hash.slice(1))?.getBoundingClientRect().top ?? -1)`)
  check("/spec#heading loads at the heading", top >= 0 && top < 160, top)
  // the nav moves between pages without a reload (every page in the nav, whatever ONLY says)
  await cdp.eval(`window.__stay = 1`)
  const nav = ALL.filter((p) => p.path !== "/why" && p.path !== "/model/api")
  for (const p of nav) {
    await cdp.eval(`[...document.querySelectorAll(".nav a")].find(a => a.getAttribute("href") === ${JSON.stringify(p.path)}).click()`)
    const ok = await cdp.waitFor(ready(p), 30000)
    const stay = await cdp.eval(`window.__stay === 1`)
    const current = await cdp.eval<string>(`document.querySelector('.nav a[aria-current="page"]')?.getAttribute("href")`)
    check(`the nav goes to ${p.path} without a reload, and marks it`, ok && stay && current === p.path, `${await cdp.eval(`location.pathname`)}, current ${current}`)
  }
  // back goes back
  await cdp.eval(`history.back()`)
  const before = nav[nav.length - 2]
  check(`back returns to the page before (${before.path})`, await cdp.waitFor(ready(before), 30000), await cdp.eval(`location.pathname`))
  // the theme menu: a saved choice wins over the system, before the first paint
  await cold(cdp, "/why")
  await cdp.waitFor(`document.documentElement.dataset.ready === "1"`, 30000)
  await cdp.eval(`document.querySelector(".top-actions [aria-haspopup=menu]").click()`)
  await Bun.sleep(250)
  await cdp.eval(`[...document.querySelectorAll("[data-slot=menu-radio-item]")].find(i => /dark/i.test(i.textContent)).click()`)
  await Bun.sleep(250)
  const dark = await cdp.eval<any>(`({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor })`)
  // the old document is ready too: wait for the new one
  await cdp.eval(`window.__old = 1`)
  await cdp.send("Page.reload", {})
  await cdp.waitFor(`!window.__old && document.documentElement.dataset.ready === "1"`, 30000)
  const kept = await cdp.eval<string>(`document.documentElement.dataset.theme`)
  check("the theme menu picks dark, and a reload keeps it", dark.theme === "dark" && kept === "dark", JSON.stringify({ ...dark, kept }))
  await cdp.eval(`localStorage.clear()`)
  const errs = consoleErrors(cdp.logs)
  check("moving around: no console errors", errs.length === 0, errs.slice(0, 4).join(" | "))
}

// ------------------------------------------------------------------ each page, cold, then reloaded

async function one(size: (typeof SIZES)[number], scheme: (typeof SCHEMES)[number], p: Page) {
  const tag = `${p.name}-${size.name}-${scheme}`
  cdp.logs = []
  await setup(cdp, size.w, size.h, scheme)
  await cold(cdp, p.path)
  if (!(await cdp.waitFor(ready(p), 60000))) {
    check(`${tag}: loads cold`, false, await cdp.eval(`location.href + " ready=" + document.documentElement.dataset.ready`))
    return
  }
  await pageChecks(tag, size, scheme, p)

  const wide = await cdp.eval<any>(`({ sw: document.scrollingElement.scrollWidth, w: innerWidth })`)
  check(`${tag}: nothing wider than the viewport`, wide.sw <= wide.w, wide)
  const ext = await cdp.eval<string[]>(`[...document.querySelectorAll('a[href^="http"]')].filter(a => a.target !== "_blank").map(a => a.href)`)
  check(`${tag}: external links open in a new tab`, ext.length === 0, ext)
  // the site's own icon-only buttons (not the widgets'): each named by a tooltip
  const bare = await cdp.eval<string[]>(
    `[...document.querySelectorAll(".jot-btn-icon")].filter(b => !b.closest(".jot-root")).filter(b => { const ids = ((b.getAttribute("aria-labelledby") || "") + " " + (b.getAttribute("aria-describedby") || "")).trim().split(/\\s+/); return !ids.some(id => document.getElementById(id)?.getAttribute("role") === "tooltip") }).map(b => b.getAttribute("aria-label") || b.outerHTML.slice(0, 80))`,
  )
  check(`${tag}: every icon-only button has a tooltip`, bare.length === 0, bare)
  await shot(cdp, `${tag}.png`)
  await setup(cdp, size.w, size.h, scheme, 1)
  await Bun.sleep(150)
  await shot(cdp, `${tag}-full.png`, true, p.name === "gallery" ? 3600 : 7000)
  await setup(cdp, size.w, size.h, scheme)
  // a refresh lands on the same page
  await cdp.eval(`window.__old = 1`)
  await cdp.send("Page.reload", { ignoreCache: true })
  check(`${tag}: a refresh lands on the same page`, await cdp.waitFor(`!window.__old && ${ready(p)}`, 60000), await cdp.eval(`location.href`))
  const errs = consoleErrors(cdp.logs)
  check(`${tag}: no console errors`, errs.length === 0, errs.slice(0, 4).join(" | "))
}

async function pageChecks(tag: string, size: (typeof SIZES)[number], scheme: string, p: Page) {
  const first = size.name === "desk" && scheme === "light"
  if (p.name === "home") {
    const ok = await cdp.waitFor(`(async () => (await __jotSite.view())?.done)()`, 60000)
    const info = await cdp.eval<any>(`(async () => { const v = await __jotSite.view(); return { done: v?.done, total: v?.total } })()`)
    check(`${tag}: the split view streams to completion`, ok && info.done, JSON.stringify(info))
    check(`${tag}: the render pane says how long the compile took`, (await cdp.eval<number>(TIMED(".sv-ms"))) === 1, await cdp.eval<string>(`document.querySelector(".sv-ms")?.textContent`))
    const band = await cdp.eval<any>(`({ stats: [...document.querySelectorAll(".tokens-band .stat-v")].map(s => s.textContent), bars: document.querySelectorAll(".tokens-band .bar-row").length })`)
    check(`${tag}: the token comparison sits above the demo`, band.stats.length >= 2 && band.bars >= 3, JSON.stringify(band))
    if (first) {
      // a ?approve waits in the bar under the widget; Approve lets it through
      const book = `[...document.querySelectorAll(".demo .jot-root button, .demo .jot-root [role=button]")].find(b => /book/i.test(b.textContent))`
      if (await cdp.eval<boolean>(`!!${book}`)) {
        await cdp.eval(`${book}.click()`)
        await Bun.sleep(300)
        const pending = await cdp.eval<number>(`(async () => (await __jotSite.view()).pending.length)()`)
        check(`${tag}: ?approve waits for an answer`, pending === 1, pending)
        await shot(cdp, `${tag}-approval.png`)
        await cdp.eval(`[...document.querySelectorAll(".demo button")].find(b => b.textContent.trim() === "Approve").click()`)
        await Bun.sleep(300)
        const last = await cdp.eval<any>(`(async () => (await __jotSite.view()).sent.at(-1))()`)
        check(`${tag}: Approve lets it through`, last?.decision === "approved", JSON.stringify(last))
      }
      // every example streams, and the URL names it
      const tabs = await cdp.eval<number>(`document.querySelectorAll(".demo [role=tab]").length`)
      for (let i = 1; i < tabs; i++) {
        await cdp.eval(`document.querySelectorAll(".demo [role=tab]")[${i}].click()`)
        await Bun.sleep(200)
        await cdp.eval(`(async () => (await __jotSite.view()).skip())()`)
        const ok = await cdp.waitFor(`(async () => (await __jotSite.view())?.done)()`, 20000)
        const v = await cdp.eval<any>(`(async () => { const v = await __jotSite.view(); return { ex: new URLSearchParams(location.search).get("ex"), errs: v?.escapeErrors().map(e => e.block + ": " + e.message.slice(0, 80)) } })()`)
        check(`example ${v.ex}: renders to the end`, ok && !!v.ex, JSON.stringify(v))
        if (v.errs?.length) console.log(`      note: ${v.ex} escape errors: ${v.errs.join(" | ")}`)
      }
      await cdp.eval(`document.querySelectorAll(".demo [role=tab]")[0].click()`)
      await cdp.waitFor(`(async () => (await __jotSite.view())?.done)()`, 60000)
    }
  }
  if (p.name === "gallery") {
    const g = await cdp.eval<any>(`(async () => { const g = await __jotSite.gallery(); return { ...g, dom: document.querySelectorAll(".tile").length, cards: document.querySelectorAll(".err-card").length } })()`)
    check(`${tag}: every block drew (${g.rendered}/${g.blocks})`, g.blocks > 0 && g.tiles === g.blocks && g.dom === g.blocks && g.rendered === g.blocks, JSON.stringify({ blocks: g.blocks, tiles: g.tiles, dom: g.dom, rendered: g.rendered }))
    check(`${tag}: no block threw`, g.thrown.length === 0 && g.cards === 0, g.thrown.map((t: any) => `${t.family}/${t.name}: ${t.error}`).join(" | "))
    const gTimed = await cdp.waitFor(`${TIMED(".tile .tile-ms")} === ${g.blocks}`, 15000)
    check(`${tag}: every tile says how long its compile took`, gTimed, await cdp.eval<number>(TIMED(".tile .tile-ms")))
    if (g.escapeErrors.length && first) console.log(`      note: ${g.escapeErrors.length} escaped-block errors in gallery tiles: ${g.escapeErrors.slice(0, 6).map((e: any) => `${e.family}/${e.name}: ${e.message.slice(0, 80)}`).join(" | ")}`)
    if (first) {
      // a family filters, and the URL says which; a tile shows its source
      await cdp.eval(`document.querySelectorAll(".chips-filter [role=radio]")[1]?.click()`)
      await Bun.sleep(300)
      const fam = await cdp.eval<any>(`({ shown: [...document.querySelectorAll(".tile")].filter(t => !t.hidden && t.offsetParent).length, family: new URLSearchParams(location.search).get("family") })`)
      check(`${tag}: a family chip filters, and the URL names it`, fam.shown > 0 && fam.shown < g.blocks && !!fam.family, JSON.stringify(fam))
      await cdp.eval(`document.querySelectorAll(".chips-filter [role=radio]")[0]?.click()`)
      await cdp.eval(`[...document.querySelectorAll(".tile-foot button")].find(b => /source/i.test(b.getAttribute("aria-label") || ""))?.click()`)
      await Bun.sleep(300)
      check(`${tag}: a tile shows its highlighted source`, await cdp.eval<boolean>(`!!document.querySelector(".tile-src .hl-comp")`))
      // a host theme draws the tiles under its variables (Poster: square corners), and Default puts Jot's own back
      const look = `(() => { const c = document.querySelector(".tiles .jot-card"); return { radius: c && getComputedStyle(c).borderTopLeftRadius, host: new URLSearchParams(location.search).get("host") } })()`
      const before = await cdp.eval<any>(look)
      await cdp.eval(`[...document.querySelectorAll(".host-seg .seg-item")].find(b => /poster/i.test(b.textContent))?.click()`)
      await Bun.sleep(300)
      const poster = await cdp.eval<any>(look)
      await cdp.eval(`[...document.querySelectorAll(".host-seg .seg-item")].find(b => /default/i.test(b.textContent))?.click()`)
      await Bun.sleep(300)
      const after = await cdp.eval<any>(look)
      check(`${tag}: a host theme restyles the tiles, and the URL names it`, poster.radius === "0px" && poster.host === "poster" && before.radius !== "0px" && after.radius === before.radius && !after.host, JSON.stringify({ before, poster, after }))
    }
  }
  if (p.name === "bench") {
    const n = await cdp.eval<number>(`document.querySelectorAll(".bench-sec").length`)
    check(`${tag}: seven sections`, n === 7, n)
    const b = await cdp.eval<any>(`(async () => { const b = await __jotSite.bench(); return { ...b, dom: document.querySelectorAll(".wtile .tile-widget > .jot-root").length, links: document.querySelectorAll("#b-scen .row-link").length } })()`)
    check(`${tag}: every scenario's widget drew (${b.rendered}/${b.tiles})`, b.tiles > 0 && b.rendered === b.tiles && b.dom === b.tiles && b.thrown.length === 0, JSON.stringify({ tiles: b.tiles, rendered: b.rendered, dom: b.dom, thrown: b.thrown }))
    check(`${tag}: every table row links to its widget`, b.links === b.tiles, b.links)
    const bTimed = await cdp.waitFor(`${TIMED(".wtile .tile-ms")} === ${b.tiles}`, 15000)
    check(`${tag}: every widget says how long its compile took`, bTimed, await cdp.eval<number>(TIMED(".wtile .tile-ms")))
    if (b.escapeErrors.length && first) console.log(`      note: escaped-block errors in bench widgets: ${b.escapeErrors.map((e: any) => `${e.id}: ${e.message.slice(0, 80)}`).join(" | ")}`)
    if (first) {
      // a row's link is a real #anchor to its widget
      const href = await cdp.eval<string>(`document.querySelector("#b-scen .row-link")?.getAttribute("href")`)
      await cdp.eval(`document.querySelector("#b-scen .row-link")?.click()`)
      await Bun.sleep(900)
      const at = await cdp.eval<any>(`({ path: location.pathname, hash: location.hash, top: Math.round(document.querySelector(location.hash)?.getBoundingClientRect().top ?? -1) })`)
      check(`${tag}: a row's link is a #anchor to its widget`, href?.startsWith("#w-") && at.path === "/bench" && at.hash === href && at.top >= 0 && at.top < 160, JSON.stringify(at))
      // with data, every section fills in; without, each says so
      await cdp.eval(`__jotSite.setResults(${JSON.stringify(FIXTURE)})`)
      await Bun.sleep(400)
      const filled = await cdp.eval<number>(`document.querySelectorAll(".bench-sec .not-measured").length`)
      check(`${tag}: with results, no section says "not measured"`, filled === 0, filled)
      await shot(cdp, `${tag}-data.png`)
      await cdp.eval(`__jotSite.setResults(null)`)
      await Bun.sleep(400)
      const none = await cdp.eval<number>(`document.querySelectorAll(".bench-sec .not-measured").length`)
      check(`${tag}: with no results, sections say "not measured"`, none > 0, none)
      await shot(cdp, `${tag}-none.png`)
    }
  }
  if (p.name === "integrate") {
    const h = await cdp.eval<any>(`({ h2: document.querySelectorAll(".md h2").length, code: document.querySelectorAll(".md .md-code").length, copy: document.querySelectorAll(".md .md-code .copy-btn").length, host: [...document.querySelectorAll(".md pre")].some(p => p.textContent.includes("new WebRenderer")), spec: !!document.querySelector('.md a[href="/spec"]') })`)
    check(`${tag}: the integrate page renders (sections, code with copy buttons, the example host, a link to the spec)`, h.h2 >= 2 && h.code >= 6 && h.copy === h.code && h.host && h.spec, JSON.stringify(h))
    if (first) {
      await cdp.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"], origin: new URL(SITE).origin }).catch(() => {})
      // a real click: the clipboard takes writes only from a user's gesture, in a focused page
      await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {})
      const r = await cdp.eval<any>(`(() => { const b = document.querySelector(".md .copy-btn"); b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
      for (const type of ["mousePressed", "mouseReleased"]) await cdp.send("Input.dispatchMouseEvent", { type, x: r.x, y: r.y, button: "left", clickCount: 1 })
      await Bun.sleep(400)
      const copied = await cdp.eval<any>(`(async () => ({ label: document.querySelector(".md .copy-btn").getAttribute("aria-label"), text: await navigator.clipboard.readText().catch(() => ""), code: document.querySelector(".md .md-code pre").textContent }))()`)
      check(`${tag}: a copy button copies its block and says so`, copied.label === "Copied" && copied.text.trim() === copied.code.trim(), JSON.stringify({ label: copied.label, same: copied.text.trim() === copied.code.trim() }))
      await cdp.eval(`document.querySelector('.md a[href="/spec"]').click()`)
      check(`${tag}: the spec link goes to /spec without a reload`, await cdp.waitFor(`location.pathname === "/spec" && document.documentElement.dataset.ready === "1"`, 15000))
      await cdp.eval(`history.back()`)
      await cdp.waitFor(ready(p), 15000)
    }
  }
  if (p.name === "spec") {
    const h = await cdp.eval<any>(`({ h2: document.querySelectorAll(".md h2").length, tables: document.querySelectorAll(".md table").length, jot: document.querySelectorAll(".md .is-jot .hl-comp").length, copy: document.querySelectorAll(".md .md-code .copy-btn").length })`)
    check(`${tag}: the spec renders (headings, tables, highlighted Jot, copy buttons)`, h.h2 > 2 && h.tables > 0 && h.jot > 0 && h.copy > 0, JSON.stringify(h))
    const sTimed = await cdp.waitFor(`${TIMED(".md .md-ms")} === document.querySelectorAll(".md pre.is-jot").length`, 15000)
    check(`${tag}: each Jot example says how long its compile took`, sTimed, await cdp.eval<number>(TIMED(".md .md-ms")))
  }
  if (p.name === "api") {
    await cdp.waitFor(`document.querySelector(".api-pricing td.n")?.textContent.includes("$")`, 15000)
    const h = await cdp.eval<any>(`({ prices: [...document.querySelectorAll(".api-pricing td.n")].slice(0, 2).map(e => e.textContent), forms: document.querySelectorAll("#a-account form").length, copy: document.querySelectorAll(".md-code .copy-btn").length, code: document.querySelectorAll(".md-code").length })`)
    check(`${tag}: the prices the API gives, sign-up and sign-in, and code to copy`, h.prices.join() === "$0.50 per million,$5.00 per million" && h.forms === 2 && h.code >= 4 && h.copy === h.code, JSON.stringify(h))
    // a table scrolls inside its box, so text past the edge is only seen by looking for it
    const cut = () => cdp.eval<string[]>(`[...document.querySelectorAll(".page-api .table-box")].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent.slice(0, 60))`)
    check(`${tag}: no table cuts its text off`, (await cut()).length === 0, (await cut()).join(" | "))
    await signedIn(tag, cut)
    if (first) {
      const eye = `document.querySelector(".api-secret button")`
      const type = () => cdp.eval<string>(`document.querySelector(".api-secret input").type`)
      const hidden = await type()
      await cdp.eval(`${eye}.click()`)
      const shown = await type()
      check(`${tag}: the eye shows the key being typed, and says it's pressed`, hidden === "password" && shown === "text" && (await cdp.eval(`${eye}.getAttribute("aria-pressed")`)) === "true", [hidden, shown])
      await claiming()
      await cold(cdp, p.path)
      await cdp.waitFor(ready(p), 30000)
    }
  }
  if (p.name === "why") {
    const h = await cdp.eval<any>(`({ paras: document.querySelectorAll(".why p").length, next: [...document.querySelectorAll(".why-next a")].map(a => a.getAttribute("href")) })`)
    check(`${tag}: the why text, and where to go next`, h.paras >= 4 && h.next.includes("/") && h.next.includes("/spec"), JSON.stringify(h))
  }
}
