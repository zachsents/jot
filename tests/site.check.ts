// The site, end to end in headless Chrome: every route at 1440x900 and 390x844, light and dark. No console
// errors, nothing wider than the phone, the gallery draws every block (tiles = blocks, none threw), the
// split view streams to completion, the outbox approves a ?action, bench handles both no data and data.
// Screenshots (the viewport, and the full page) go to ~/scratch/task-e9ade727d3a3/site/.
//
//   bun tests/site.check.ts            (dev server on :5179; JOT_URL overrides)
//   ONLY=gallery bun tests/site.check.ts
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { launchChrome, type CDP } from "../scripts/chrome"
import { BASE } from "../scripts/drive"
import { check, done } from "./web/assert"

const OUT = process.env.SHOTS ?? join(process.env.HOME!, "scratch/task-e9ade727d3a3/site")
mkdirSync(OUT, { recursive: true })
const ONLY = process.env.ONLY?.split(",")
const ROUTES = ["", "why", "gallery", "live", "bench", "spec"].filter((r) => !ONLY || ONLY.includes(r || "home"))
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

const { cdp, close } = await launchChrome({ width: 1440, height: 900 })
const consoleErrors = (logs: string[]) => logs.filter((l) => l.startsWith("exception") || l.startsWith("console.error"))

async function setup(c: CDP, w: number, h: number, scheme: string, dpr = 2) {
  await c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] })
  await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: w < 600 })
}

async function open(c: CDP, route: string) {
  await c.send("Page.navigate", { url: "about:blank" })
  await Bun.sleep(80)
  await c.send("Page.navigate", { url: `${BASE}/#/${route}` })
  if (!(await c.waitFor(`document.documentElement?.dataset.ready === "1" && document.querySelector("#main")?.dataset.route === ${JSON.stringify(route || "home")}`, 30000)))
    throw new Error(`#/${route} didn't load`)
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

try {
  await c0()
  if (process.env.LIVE) await liveRun()
} finally {
  await close()
}
done()

async function c0() {
  await cdp.send("Page.enable")
  await cdp.send("Runtime.enable")
  for (const size of SIZES)
    for (const scheme of SCHEMES)
      for (const route of ROUTES)
        try {
          await one(size, scheme, route)
        } catch (e) {
          check(`${route || "home"}-${size.name}-${scheme}: checks ran`, false, e)
        }
}

async function one(size: (typeof SIZES)[number], scheme: (typeof SCHEMES)[number], route: string) {
  const tag = `${route || "home"}-${size.name}-${scheme}`
  cdp.logs = []
  await setup(cdp, size.w, size.h, scheme)
  try {
    await open(cdp, route)
  } catch (e) {
    check(`${tag}: loads`, false, e)
    return
  }

  if (route === "") {
    const ok = await cdp.waitFor(`document.querySelector(".split")?.dataset.done === "1"`, 60000)
    const info = await cdp.eval<any>(`(async () => { const v = await __jotSite.view(); return { done: v?.done, src: v?.source?.length, total: v?.total } })()`)
    check(`${tag}: the split view streams to completion`, ok && info.done, info)
    const ir = await cdp.eval<string>(`document.querySelector(".sv-ir")?.textContent ?? ""`)
    check(`${tag}: the IR panel shows the A2UI wire`, ir.includes("createSurface"))
    if (size.name === "desk" && scheme === "light") {
      // a ?approve waits in the outbox; Approve lets it through
      const has = await cdp.eval<boolean>(`!![...document.querySelectorAll(".sv-stage-inner button, .sv-stage-inner [role=button]")].find(b => /book/i.test(b.textContent))`)
      if (has) {
        await cdp.eval(`[...document.querySelectorAll(".sv-stage-inner button, .sv-stage-inner [role=button]")].find(b => /book/i.test(b.textContent)).click()`)
        await Bun.sleep(300)
        const pending = await cdp.eval<number>(`document.querySelectorAll(".sv-outbox .ev-pending").length`)
        check(`${tag}: ?approve waits in the outbox`, pending === 1, pending)
        await shot(cdp, `${tag}-approval.png`)
        await cdp.eval(`document.querySelector(".sv-approval [data-decide=approve]").click()`)
        await Bun.sleep(200)
        const tag2 = await cdp.eval<string>(`document.querySelector(".sv-outbox .ev-tag")?.textContent ?? ""`)
        check(`${tag}: Approve records it as approved`, tag2 === "approved", tag2)
      }
      // every example streams
      const ids = await cdp.eval<string[]>(`[...document.querySelectorAll(".ex-picker .tab")].map(t => t.dataset.id)`)
      for (const id of ids.slice(1)) {
        await cdp.eval(`document.querySelector('.ex-picker .tab[data-id="${id}"]').click()`)
        await cdp.eval(`document.querySelector(".sv-skip").click()`)
        await Bun.sleep(1200)
        const v = await cdp.eval<any>(`(async () => { const v = await __jotSite.view(); return { done: v?.done, errs: v?.renderer?.escapeErrors().map(e => e.block + ": " + e.message.slice(0, 80)) } })()`)
        check(`example ${id}: renders to the end`, v.done, v)
        if (v.errs?.length) console.log(`      note: ${id} escape errors: ${v.errs.join(" | ")}`)
      }
      await cdp.eval(`document.querySelector('.ex-picker .tab').click()`)
      await cdp.waitFor(`document.querySelector(".split")?.dataset.done === "1"`, 60000)
    }
  }
  if (route === "gallery") {
    const ok = await cdp.waitFor(`document.querySelector(".page-gallery")?.dataset.rendered === "1"`, 60000)
    await Bun.sleep(1500)
    const g = await cdp.eval<any>(`(async () => { const g = await __jotSite.gallery(); return { ...g, dom: document.querySelectorAll(".tile").length, cards: document.querySelectorAll(".err-card").length } })()`)
    check(`${tag}: every block drew (${g.rendered}/${g.blocks})`, ok && g.tiles === g.blocks && g.dom === g.blocks && g.rendered === g.blocks, { blocks: g.blocks, tiles: g.tiles, dom: g.dom, rendered: g.rendered })
    check(`${tag}: no block threw`, g.thrown.length === 0 && g.cards === 0, g.thrown.map((t: any) => `${t.family}/${t.name}: ${t.error}`).join(" | "))
    if (g.escapeErrors.length && size.name === "desk" && scheme === "light")
      console.log(`      note: ${g.escapeErrors.length} escaped-block errors in gallery tiles: ${g.escapeErrors.slice(0, 6).map((e: any) => `${e.family}/${e.name}: ${e.message.slice(0, 80)}`).join(" | ")}`)
    if (g.blocks && size.name === "desk" && scheme === "light") {
      // filter, search and a source toggle
      // other agents' edits can reload the dev page: wait until it's drawn again
      await cdp.waitFor(`document.querySelector(".page-gallery")?.dataset.rendered === "1"`, 60000)
      await cdp.eval(`document.querySelectorAll(".fchip")[1]?.click()`)
      const fam = await cdp.eval<any>(`({ shown: [...document.querySelectorAll(".tile")].filter(t => !t.hidden).length, f: document.querySelectorAll(".fchip")[1]?.dataset.f })`)
      check(`${tag}: a family chip filters`, fam.shown > 0 && fam.shown <= g.blocks, JSON.stringify(fam))
      await cdp.eval(`document.querySelector(".fchip")?.click()`)
      await cdp.eval(`document.querySelector(".tile-src-btn")?.click()`)
      check(`${tag}: a tile shows its highlighted source`, await cdp.eval<boolean>(`!document.querySelector(".tile-src").hidden && !!document.querySelector(".tile-src .hl-comp")`))
      await cdp.eval(`document.querySelector(".tile-src-btn")?.click()`)
    }
  }
  if (route === "live") {
    await cdp.waitFor(`!/checking/.test(document.querySelector("#live-note")?.textContent ?? "checking")`, 10000)
    const st = await cdp.eval<any>(`({ note: document.querySelector("#live-note").textContent, chips: document.querySelectorAll("#chips .chip-btn").length, complex: [...document.querySelectorAll("#chips .chip-btn")].some(b => /most complex/.test(b.textContent)) })`)
    check(`${tag}: prompt box, model picker and suggestions`, st.chips >= 4 && st.complex, st)
    const replays = await cdp.eval<number>(`document.querySelectorAll("#replays .replay").length`)
    if (replays && size.name === "desk" && scheme === "light") {
      await cdp.eval(`document.querySelector("#replays .replay").click()`)
      const ok = await cdp.waitFor(`/Repaired|Clean|Failed after/.test(document.querySelector(".outcome strong")?.textContent ?? "")`, 120000)
      const out = await cdp.eval<string>(`document.querySelector(".outcome strong")?.textContent ?? ""`)
      check(`${tag}: a recorded run replays to its outcome ("${out}")`, ok, out)
      await cdp.eval(`document.querySelector(".split").scrollIntoView({ block: "start" })`)
      await shot(cdp, `${tag}-replay.png`)
      await cdp.eval(`scrollTo(0, 0)`)
    }
  }
  if (route === "bench") {
    const n = await cdp.eval<number>(`document.querySelectorAll(".bench-sec").length`)
    check(`${tag}: six sections`, n === 6, n)
  }
  if (route === "spec") {
    const h = await cdp.eval<any>(`({ h2: document.querySelectorAll(".md h2").length, tables: document.querySelectorAll(".md table").length, jot: document.querySelectorAll(".md .is-jot .hl-comp").length, ext: [...document.querySelectorAll('.md a[href^="http"]')].every(a => a.target === "_blank") })`)
    check(`${tag}: the spec renders (headings, tables, highlighted Jot, external links in a new tab)`, h.h2 > 2 && h.tables > 0 && h.jot > 0 && h.ext, h)
  }

  const wide = await cdp.eval<any>(`({ sw: document.scrollingElement.scrollWidth, w: innerWidth })`)
  check(`${tag}: nothing wider than the viewport`, wide.sw <= wide.w, wide)
  const ext = await cdp.eval<string[]>(`[...document.querySelectorAll('a[href^="http"]')].filter(a => a.target !== "_blank").map(a => a.href)`)
  check(`${tag}: external links open in a new tab`, ext.length === 0, ext)
  const bare = await cdp.eval<string[]>(`[...document.querySelectorAll(".icon-btn")].filter(b => !b.closest("ui-tooltip")).map(b => b.getAttribute("aria-label"))`)
  check(`${tag}: every icon-only button has a tooltip`, bare.length === 0, bare)
  await shot(cdp, `${tag}.png`)
  await setup(cdp, size.w, size.h, scheme, 1)
  await Bun.sleep(150)
  await shot(cdp, `${tag}-full.png`, true, route === "gallery" ? 3600 : 7000)
  const errs = consoleErrors(cdp.logs)
  check(`${tag}: no console errors`, errs.length === 0, errs.slice(0, 4).join(" | "))
  if (route === "bench") {
    // with data: every section fills in
    await setup(cdp, size.w, size.h, scheme)
    await cdp.eval(`__jotSite.setResults(${JSON.stringify(FIXTURE)})`)
    await Bun.sleep(300)
    const filled = await cdp.eval<number>(`document.querySelectorAll(".bench-sec .not-measured").length`)
    check(`${tag}: with results, no section says "not measured"`, filled === 0, filled)
    await shot(cdp, `${tag}-data.png`)
    await setup(cdp, size.w, size.h, scheme, 1)
    await Bun.sleep(150)
    await shot(cdp, `${tag}-data-full.png`, true)
    await cdp.eval(`__jotSite.setResults(null)`)
  }
}

/** LIVE=1: a real model run on the live page (the "most complex widget" suggestion), screenshots while it
 *  writes, while it repairs and at the end. SAVE_REPLAY=name also writes it to src/app/replays/name.json. */
async function liveRun() {
  cdp.logs = []
  await setup(cdp, 1440, 900, "light")
  await open(cdp, "live")
  const on = await cdp.waitFor(`/Enter writes it/.test(document.querySelector("#live-note")?.textContent ?? "")`, 10000)
  if (!on) return check("live: the model server is up", false, await cdp.eval(`document.querySelector("#live-note")?.textContent`))
  await cdp.eval(`(() => { const b = [...document.querySelectorAll("#chips .chip-btn")].find(b => /most complex/.test(b.textContent)); b.click(); document.querySelector("#go").click() })()`)
  const t0 = Date.now()
  let shotWriting = false
  let shotFixing = false
  let last = ""
  while (Date.now() - t0 < 420000) {
    const st = await cdp.eval<any>(`(() => { const s = document.querySelector(".sv-status"); return { state: s?.dataset.state, text: s?.textContent?.trim(), repairing: document.querySelectorAll(".jot-escape[data-repairing]").length } })()`)
    if (st.text !== last) console.log(`      live: ${st.text} (${Math.round((Date.now() - t0) / 1000)} s)`), (last = st.text)
    if (!shotWriting && st.state === "streaming" && Date.now() - t0 > 8000) {
      await shot(cdp, "live-run-writing.png")
      shotWriting = true
    }
    if (!shotFixing && st.repairing) {
      await Bun.sleep(400)
      await cdp.eval(`document.querySelector(".jot-escape[data-repairing]")?.scrollIntoView({ block: "center" })`)
      await shot(cdp, "live-run-fixing.png")
      shotFixing = true
    }
    if (st.state === "done" || st.state === "failed") break
    await Bun.sleep(500)
  }
  const run = await cdp.eval<any>(`(async () => { const m = window.__shorthand; const v = await __jotSite.view(); return { outcome: document.querySelector(".outcome strong")?.textContent, attempts: [...document.querySelectorAll(".att")].length, src: v?.source?.length } })()`)
  console.log(`      live outcome: ${run.outcome}, ${run.attempts} attempts, ${run.src} chars`)
  check("live: the run finished (clean, repaired or failed at the cap)", /Clean|Repaired|Failed after/.test(run.outcome ?? ""), run)
  await Bun.sleep(1500)
  await shot(cdp, "live-run-final.png")
  await cdp.eval(`document.querySelector(".pane-aside")?.scrollIntoView({ block: "start" })`)
  await shot(cdp, "live-run-attempts.png")
  const errs = consoleErrors(cdp.logs)
  check("live: no console errors", errs.length === 0, errs.slice(0, 4).join(" | "))
  if (process.env.SAVE_REPLAY) {
    const rec = await cdp.eval<any>(`(async () => { return await __jotSite.lastRun() })()`)
    if (rec?.turns?.length) {
      const file = join(import.meta.dir, "../src/app/replays", `${process.env.SAVE_REPLAY}.json`)
      mkdirSync(join(import.meta.dir, "../src/app/replays"), { recursive: true })
      writeFileSync(file, JSON.stringify(rec, null, 1))
      console.log(`      saved ${file}`)
    }
  }
}
