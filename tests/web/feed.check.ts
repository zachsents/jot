// The live family's `feed`: frames polled from the host's picture hook the way Switch's Feed polls its picture route
// (cadence and its 250 ms floor, one call at a time, `have` passed back, an unchanged frame kept, a frame older than
// ten seconds dropped, errors drawn and sent to the agent and cleared once it recovers, args from data, a paused
// poll while the page is hidden or the picture is off screen, object URLs let go), the overlays (plate and band),
// `interactive` (a press through the cover/contain box, wheel, typing, keys, Tab that can always leave, the 500 ms
// re-poll after an input, `ev.args`, a failed input's note), streams (MJPEG and a still from a tiny bun server, HLS's
// error path, WebRTC by WHEP against an in-page loopback), and every gallery block and every prefix of it.
//
//   JOT_URL=http://127.0.0.1:5181 bun tests/web/feed.check.ts
//   JOT_FEED_GALLERY=<file.jot>   the gallery blocks to render (else src/gallery/live.jot's feed blocks)
//   JOT_SHOTS=<dir>               screenshots of each gallery block, light and dark, wide and narrow
import { existsSync, readFileSync } from "node:fs"
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

/** The harness (Vite's HMR socket already stubbed by the driver), with a page visibility the check can flip and object URLs counted. */
async function open(opts: { dark?: boolean; width?: number } = {}) {
  const d = await Driver.open(opts)
  await d.cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => {
      window.__vis = "visible"
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => window.__vis })
      Object.defineProperty(document, "hidden", { configurable: true, get: () => window.__vis === "hidden" })
      const live = new Set(), make = URL.createObjectURL.bind(URL), drop = URL.revokeObjectURL.bind(URL)
      window.__urls = { made: 0, dropped: 0, live: () => live.size }
      URL.createObjectURL = (o) => { const u = make(o); live.add(u); window.__urls.made++; return u }
      URL.revokeObjectURL = (u) => { if (live.delete(u)) window.__urls.dropped++; return drop(u) }
    })()`,
  })
  await d.eval("window.__stale = 1")
  await d.cdp.send("Page.reload", {})
  if (!(await d.waitFor("!window.__stale && !!window.jot", 30000))) throw new Error("the harness didn't reload")
  return d
}

const SHOTS = process.env.JOT_SHOTS
const sleep = (ms: number) => Bun.sleep(ms)

/** The site's demo picture source (site/src/components/widget.tsx), run on its own as the site runs it. */
function demoSource() {
  const widget = readFileSync(new URL("../../site/src/components/widget.tsx", import.meta.url), "utf8")
  const a = widget.indexOf("// ------------------------------------------------------------------ the demo picture source")
  const b = widget.indexOf("// ------------------------------------------------------------------ (end of the demo picture source)")
  if (a < 0 || b < a) return null
  return new Bun.Transpiler({ loader: "ts" }).transformSync(widget.slice(a, b))
}
async function useDemo(d: Driver, js: string) {
  await d.eval(`(async () => {
    const u = URL.createObjectURL(new Blob([${JSON.stringify(js)}], { type: "text/javascript" }))
    window.demo = await import(u)
    jot.setPicture((req) => demo.demoPicture(req))
    jot.setTool((ev) => { demo.demoInput(ev); return undefined })
  })()`)
}

function galleryBlocks(): { file: string; blocks: string[] } {
  const file = process.env.JOT_FEED_GALLERY ?? new URL("../../src/gallery/live.jot", import.meta.url).pathname
  if (!existsSync(file)) return { file, blocks: [] }
  const blocks = readFileSync(file, "utf8")
    .split(/^(?=\/\/ --- )/m)
    .filter((b) => /^\/\/ --- feed\b/.test(b))
  return { file, blocks }
}

// In the page: pictures to feed (400×200 JPEGs in four colors), a log of the calls, and helpers.
const SETUP = `(async () => {
  const blobs = []
  for (const c of ["#d33", "#2a2", "#33d", "#db2"]) {
    const cv = new OffscreenCanvas(400, 200), g = cv.getContext("2d")
    g.fillStyle = c; g.fillRect(0, 0, 400, 200); g.fillStyle = "#fff"; g.fillRect(180, 80, 40, 40)
    blobs.push(await cv.convertToBlob({ type: "image/jpeg", quality: 0.9 }))
  }
  window.T = {
    blobs, calls: [], ats: [], flying: 0, most: 0, n: 0, gen: 0,
    reset() { this.calls = []; this.ats = []; this.flying = 0; this.most = 0 },
    /** a picture source: answer(req, i) returns what the call resolves (or throws); ms delays it. A slow call still
     *  in flight from the feed before is answered empty and kept out of this one's books (its frame, its count). */
    feed(answer, ms = 0) {
      this.reset()
      const gen = ++this.gen
      jot.setPicture(async (req) => {
        const i = this.calls.length
        this.calls.push({ t: performance.now(), have: req.have, args: req.args, tool: req.tool, node: req.node })
        this.flying++; this.most = Math.max(this.most, this.flying)
        try {
          if (ms) await new Promise((r) => setTimeout(r, ms))
          if (gen !== this.gen) return null
          return await answer(req, i)
        } finally { if (gen === this.gen) this.flying-- }
      })
    },
    /** a new frame (its at recorded in T.ats) */
    fresh(i) { const f = { blob: this.blobs[i % this.blobs.length], at: Date.now() + (this.n++ % 7) }; this.ats.push(f.at); return f },
    box(sel = ".jot-feed-picture") { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } },
    pic(sel = ".jot-feed") { const f = document.querySelector(sel); return f?.querySelector(".jot-feed-picture > img, .jot-feed-picture > video, .jot-feed-picture > canvas") ?? null },
    err(sel = ".jot-feed") { const e = document.querySelector(sel)?.querySelector(".jot-feed-error"); return e && !e.hidden ? e.textContent : "" },
    gaps() { const t = this.calls.map((c) => c.t); return t.slice(1).map((x, i) => Math.round(x - t[i])) },
  }
})()`

const d = await open()
let server: ReturnType<typeof Bun.serve> | null = null
try {
  await d.eval(SETUP)
  const jpegs = (await d.eval<string[]>(`(async () => {
    const out = []
    for (const c of ["#e33", "#3a3", "#33e"]) {
      const cv = new OffscreenCanvas(160, 90), g = cv.getContext("2d"); g.fillStyle = c; g.fillRect(0, 0, 160, 90)
      const b = new Uint8Array(await (await cv.convertToBlob({ type: "image/jpeg" })).arrayBuffer()); let s = ""; for (const x of b) s += String.fromCharCode(x); out.push(btoa(s))
    }
    return out
  })()`)).map((s) => Buffer.from(s, "base64"))
  const cam = { streams: 0, cancelled: 0, stills: [] as string[] }
  server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch(req) {
      const u = new URL(req.url)
      if (u.pathname === "/stream.mjpg") {
        cam.streams++
        let i = 0
        let timer: ReturnType<typeof setInterval> | undefined
        const enc = new TextEncoder()
        return new Response(
          new ReadableStream({
            start(ctrl) {
              const push = () => {
                const j = jpegs[i++ % jpegs.length]
                try {
                  ctrl.enqueue(enc.encode(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${j.length}\r\n\r\n`))
                  ctrl.enqueue(j)
                  ctrl.enqueue(enc.encode("\r\n"))
                } catch {
                  clearInterval(timer)
                }
              }
              push()
              timer = setInterval(push, 120)
            },
            cancel() {
              cam.cancelled++
              clearInterval(timer)
            },
          }),
          { headers: { "Content-Type": "multipart/x-mixed-replace; boundary=frame", "Cache-Control": "no-store" } },
        )
      }
      if (u.pathname === "/still.jpg") {
        cam.stills.push(u.searchParams.get("_") ?? "")
        return new Response(jpegs[cam.stills.length % jpegs.length], { headers: { "Content-Type": "image/jpeg" } })
      }
      return new Response("nothing here", { status: 404 })
    },
  })
  const CAM = `http://127.0.0.1:${server.port}`

  // ------------------------------------------------------------------ polling: cadence, the floor, one call at a time
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`feed tool:cad1 every:300`)
  await sleep(1700)
  let gaps = await d.eval<number[]>("T.gaps()")
  const mean = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length)
  check("poll: asks every `every` ms (300)", gaps.length >= 4 && mean >= 280 && mean <= 420, JSON.stringify(gaps))
  check("poll: the tool and node reach the host", (await d.eval(`T.calls[0].tool + " " + T.calls[0].node`)) === "cad1 n1")
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`feed tool:cad2 every:40`)
  await sleep(1400)
  gaps = await d.eval<number[]>("T.gaps()")
  check("poll: never under 250 ms (every:40)", gaps.length >= 3 && Math.min(...gaps) >= 240 && gaps.length <= 6, JSON.stringify(gaps))
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`feed tool:cad3`)
  await sleep(2300)
  gaps = await d.eval<number[]>("T.gaps()")
  check("poll: every defaults to 1000", gaps.length >= 1 && gaps.every((g) => g >= 950 && g <= 1250), JSON.stringify(gaps))
  await d.eval(`T.feed((req, i) => T.fresh(i), 600)`)
  await d.render(`feed tool:cad4 every:250`)
  await sleep(2200)
  check("poll: one call at a time (a slow host is never asked twice at once)", (await d.eval<number>("T.most")) === 1, await d.eval("T.most"))
  gaps = await d.eval<number[]>("T.gaps()")
  check("poll: the next call waits `every` after the last one ended", gaps.length >= 1 && gaps.every((g) => g >= 840), JSON.stringify(gaps))

  // ------------------------------------------------------------------ have, unchanged, a frame older than 10 s
  await d.eval(`T.feed((req, i) => (i < 2 ? T.fresh(i) : null))`)
  await d.render(`feed tool:have1 every:300`)
  await sleep(1400)
  const calls = await d.eval<any[]>("T.calls")
  const ats = await d.eval<number[]>("T.ats")
  check("have: the first call names no frame", calls[0] && calls[0].have === undefined, JSON.stringify(calls[0]))
  check("have: the next names the frame it holds (its at)", calls[1]?.have === String(ats[0]), JSON.stringify({ have: calls.map((c) => c.have), ats }))
  check("have: after a new frame, that one (and it stays while nothing changes)", calls.length >= 4 && calls.slice(2).every((c) => c.have === String(ats[1])), JSON.stringify({ have: calls.map((c) => c.have), ats }))
  await d.eval(`T.pic().dataset.mark = "kept"`)
  const made = await d.eval<number>("__urls.made")
  await sleep(1000)
  check("unchanged: null keeps the frame on show (the same picture)", (await d.eval(`T.pic()?.dataset.mark`)) === "kept")
  check("unchanged: no new object URL for an unchanged frame", (await d.eval<number>("__urls.made")) === made)
  check("unchanged: no error for an unchanged frame", (await d.eval("T.err()")) === "" && (await d.errors()).length === 0)

  await d.eval(`T.feed((req, i) => ({ blob: T.blobs[0], at: Date.now() - 11000 }))`)
  await d.render(`feed tool:old1 every:300`)
  await sleep(900)
  check("old: a frame taken more than 10 s ago isn't shown", (await d.eval("!!T.pic()")) === false && (await d.eval("T.calls.length")) >= 2)
  check("old: an old frame isn't an error", (await d.eval("T.err()")) === "" && !(await d.eval(`document.querySelector(".jot-feed").hasAttribute("data-fault")`)))
  check("old: it says there's no picture", /no picture/.test(await d.eval(`document.querySelector(".jot-feed-picture").getAttribute("aria-label")`)))
  await d.eval(`T.feed((req, i) => (i === 0 ? { blob: T.blobs[2], at: Date.now() - 9300 } : null))`)
  await d.render(`feed tool:old2 every:300`)
  await sleep(250)
  const before = await d.eval<boolean>("!!T.pic()")
  await sleep(1100)
  check("old: a held frame goes once it's 10 s old (unchanged since)", before && !(await d.eval<boolean>("!!T.pic()")), `before ${before}`)
  await d.eval(`T.feed((req, i) => (i === 0 ? T.fresh(0) : {}))`)
  await d.render(`feed tool:empty1 every:300`)
  await sleep(800)
  check("empty: a frame with no picture clears it (no error)", !(await d.eval<boolean>("!!T.pic()")) && (await d.eval("T.err()")) === "")
  await d.eval(`T.feed((req, i) => ({ blob: new Blob(["not a jpeg"], { type: "image/jpeg" }), at: Date.now() }))`)
  await d.render(`feed tool:bad1 every:300`)
  await sleep(700)
  check("undecodable: a picture that doesn't decode is no picture", !(await d.eval<boolean>("!!T.pic()")) && (await d.eval("T.err()")) === "")

  // ------------------------------------------------------------------ no flicker: the last frame stays until the next decodes
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`feed tool:flick1 every:250`)
  await d.waitFor("!!T.pic()", 3000)
  await d.eval(`window.__gaps = 0; window.__mo = new MutationObserver(() => { if (!T.pic()) __gaps++ }); __mo.observe(document.querySelector(".jot-feed-picture"), { childList: true })`)
  await sleep(1500)
  check("no flicker: never a moment without a picture between frames", (await d.eval<number>("__gaps")) === 0 && (await d.eval<number>("T.calls.length")) >= 4, await d.eval("__gaps"))
  await d.eval(`__mo.disconnect()`)

  // ------------------------------------------------------------------ the tool's errors: drawn (not the widget's fault: not sent to the agent), cleared once it recovers
  await d.eval(`T.feed((req, i) => { if (i < 3) throw new Error("Camera offline"); return T.fresh(i) })`)
  await d.render(`feed tool:err1 every:300`)
  await sleep(450)
  check("error: drawn on the picture", (await d.eval("T.err()")) === "Camera offline", await d.eval("T.err()"))
  check("error: the box says so (data-fault)", await d.eval(`document.querySelector(".jot-feed").hasAttribute("data-fault")`))
  let errs = await d.errors()
  check("error: the tool's own failure isn't reported as a broken widget (Switch draws it, nothing more)", errs.length === 0, JSON.stringify(errs))
  check("error: white on black, in the middle", await d.eval(`(() => { const s = getComputedStyle(document.querySelector(".jot-feed-error")); return s.color === "rgb(255, 255, 255)" && s.justifyContent === "center" && getComputedStyle(document.querySelector(".jot-feed")).backgroundColor === "rgb(0, 0, 0)" })()`))
  check("error: no report however often it fails", (await d.eval<number>(`jot.escapeErrors.filter(e => e.message === "Camera offline").length`)) === 0)
  await sleep(1200)
  errs = await d.errors()
  check("error: clears once a call goes through", (await d.eval("T.err()")) === "" && errs.length === 0 && (await d.eval<boolean>("!!T.pic()")), JSON.stringify(errs))
  check("error: keeps asking at `every` meanwhile (no pile-up)", (await d.eval<number>("T.most")) === 1 && (await d.eval<number>("T.calls.length")) >= 4)
  await d.eval(`T.feed((req, i) => { throw "" })`)
  await d.render(`feed tool:err2 every:300`)
  await sleep(450)
  check("error: a failure with no words says Switch's \"Didn't go through\"", (await d.eval("T.err()")) === "Didn't go through", await d.eval("T.err()"))

  await d.eval(`jot.setPicture(null)`)
  await d.render(`feed tool:camera every:300`)
  await sleep(500)
  check("no hook: draws \"No picture source\"", (await d.eval("T.err()")) === "No picture source", await d.eval("T.err()"))
  errs = await d.errors()
  check("no hook: reported on the component error channel", errs.some((e: any) => e.block === "feed" && e.message === "No picture source"), JSON.stringify(errs))
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await sleep(700)
  check("no hook: a source that arrives later clears it", (await d.eval("T.err()")) === "" && (await d.errors()).length === 0 && (await d.eval<boolean>("!!T.pic()")))
  await d.render(`feed`)
  await sleep(300)
  errs = await d.errors()
  check("nothing to show: a feed with no tool: or src: says so", errs.length === 1 && /no tool: or src:/.test(errs[0].message), JSON.stringify(errs))

  // ------------------------------------------------------------------ args from data
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`feed tool:args1 args:@camera every:300`, { data: { camera: { printer: "p1s", fresh: true } } as any })
  await sleep(500)
  check("args: from data (`args:@camera`)", JSON.stringify(await d.eval("T.calls[0].args")) === `{"printer":"p1s","fresh":true}`, JSON.stringify(await d.eval("T.calls[0].args")))
  await d.eval(`jot.setData({ camera: { printer: "x1c" } })`)
  await sleep(150)
  const after = await d.eval<any>("T.calls[T.calls.length - 1]")
  check("args: new data asks at once, for the new source", JSON.stringify(after.args) === `{"printer":"x1c"}` && after.have === undefined, JSON.stringify(after))
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`feed tool:args2 args:printer=p2s,fresh=true every:300`)
  await sleep(400)
  check("args: a key=value list", JSON.stringify(await d.eval("T.calls[0].args")) === `{"printer":"p2s","fresh":true}`, JSON.stringify(await d.eval("T.calls[0].args")))
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`list @cams\n  feed tool:args3 args:^args every:300\n    text ^name`, { data: { cams: [{ id: "a", name: "Alpha", args: { printer: "a" } }, { id: "b", name: "Bravo", args: { printer: "b" } }] } })
  await sleep(500)
  const printers = await d.eval<string[]>(`[...new Set(T.calls.map(c => c.args.printer))].sort()`)
  check("args: one feed per row, each with its row's args", printers.join() === "a,b", printers.join())
  check("args: each row's plate shows its name", (await d.eval(`[...document.querySelectorAll(".jot-feed-plate")].map(p => p.textContent.trim()).join()`)) === "Alpha,Bravo")
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.eval(`jot.renderA2UI([{ version: "1.0", createSurface: { surfaceId: "s", catalogId: "x" } }, { version: "1.0", updateComponents: { surfaceId: "s", components: [{ id: "root", component: "Feed", tool: "camera", args: { printer: "h2c" }, every: 1000, ratio: 1.5 }] } }])`)
  await sleep(400)
  check("a2ui: a Feed polls its tool with its args, at its ratio", (await d.eval(`T.calls[0]?.tool + " " + JSON.stringify(T.calls[0]?.args)`)) === `camera {"printer":"h2c"}` && (await d.eval(`(() => { const r = document.querySelector(".jot-feed").getBoundingClientRect(); return Math.abs(r.width / r.height - 1.5) < 0.02 })()`)), await d.eval(`T.calls[0]?.tool`))

  // ------------------------------------------------------------------ the overlays: a plate and a band
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`feed tool:lay1 every:1000 w:[480px]\n  row gap:2\n    text "P1S" weight:600\n    text "Printing" tone:muted\n  text "Nozzle 220°"\n  text "Bed 60°"`)
  await sleep(300)
  const lay = await d.eval<any>(`(() => {
    const f = document.querySelector(".jot-feed").getBoundingClientRect()
    const p = document.querySelector(".jot-feed-plate"), b = document.querySelector(".jot-feed-band")
    const pr = p.getBoundingClientRect(), br = b.getBoundingClientRect()
    return { w: f.width, h: f.height, plate: p.textContent, band: [...b.children].map(c => c.textContent).join("|"),
      pTop: pr.top - f.top, pLeft: pr.left - f.left, pRight: f.right - pr.right, bBottom: f.bottom - br.bottom, bW: br.width, bLeft: br.left - f.left,
      bg: getComputedStyle(p).backgroundColor, ink: getComputedStyle(p.querySelector(".jot-text")).color }
  })()`)
  check("layout: 16/9 by default", Math.abs(lay.w / lay.h - 16 / 9) < 0.01, `${lay.w}x${lay.h}`)
  check("plate: the first child, near the top, flush left", lay.plate === "P1SPrinting" && lay.pTop >= 6 && lay.pTop <= 14 && lay.pLeft === 0 && lay.pRight > 100, JSON.stringify(lay))
  check("band: the rest, along the foot, edge to edge", lay.band === "Nozzle 220°|Bed 60°" && Math.abs(lay.bBottom) < 0.5 && Math.abs(lay.bW - lay.w) < 0.5 && lay.bLeft === 0, JSON.stringify(lay))
  check("overlays: white on translucent black", /rgba\(0, 0, 0, 0\.[5-9]/.test(lay.bg) && lay.ink === "rgb(255, 255, 255)", `${lay.bg} ${lay.ink}`)
  await d.render(`feed tool:lay1 every:1000 w:[480px]\n  text "Only one"`, { keep: true })
  check("band: none with one child", (await d.eval(`document.querySelector(".jot-feed-band").hidden && document.querySelector(".jot-feed-plate").textContent.trim() === "Only one"`)) === true)
  await d.render(`feed tool:lay1 every:1000 w:[480px]\n  spacer\n  text "Idle"`, { keep: true })
  check("plate: bare under a `spacer`, the rest in the band", (await d.eval(`document.querySelector(".jot-feed-plate").hidden && document.querySelector(".jot-feed-band").textContent.trim()`)) === "Idle")
  await d.render(`feed "Kitchen" tool:lay2 every:1000 aspect:[4/3] w:[400px]`)
  await sleep(200)
  check("plate: its name when it has no children", (await d.eval(`document.querySelector(".jot-feed-plate").textContent.trim()`)) === "Kitchen")
  check("aspect: `aspect:[4/3]`", await d.eval(`(() => { const r = document.querySelector(".jot-feed").getBoundingClientRect(); return Math.abs(r.width / r.height - 4 / 3) < 0.01 })()`))
  check("a11y: a picture named for what it shows", (await d.eval(`document.querySelector(".jot-feed-picture").getAttribute("role") + "|" + document.querySelector(".jot-feed-picture").getAttribute("aria-label")`)) === "img|Kitchen")
  await d.render(`feed tool:lay3 every:1000\n  row\n    text "A"\n  > plate tone:accent`)
  check("parts: `> plate` styles the plate", (await d.eval(`document.querySelector(".jot-feed-plate").className.includes("k-n1-plate")`)) === true)

  // ------------------------------------------------------------------ rebuilt mid-stream: its last frame at once
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`feed tool:keep1 every:1000`)
  await d.waitFor("!!T.pic()", 3000)
  await d.eval(`T.feed((req, i) => T.fresh(i), 1500)`)
  await d.render(`feed tool:keep1 every:1000 label:"Rebuilt"`, { keep: true })
  await sleep(120)
  check("rebuilt: a feed drawn again paints its last frame at once", (await d.eval<boolean>("!!T.pic()")) && (await d.eval(`document.querySelector(".jot-feed-picture").getAttribute("aria-label")`)) === "Rebuilt")
  await sleep(200)
  check("rebuilt: and asks for the frame after the one it holds", /^\d+$/.test(String(await d.eval("T.calls[0]?.have"))), String(await d.eval("T.calls[0]?.have")))

  // ------------------------------------------------------------------ paused while the page is hidden or the picture off screen
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`feed tool:vis1 every:250`)
  await sleep(600)
  await d.eval(`__vis = "hidden"; document.dispatchEvent(new Event("visibilitychange"))`)
  await sleep(300)
  const hiddenAt = await d.eval<number>("T.calls.length")
  await sleep(1200)
  check("hidden: no calls while the page is hidden", (await d.eval<number>("T.calls.length")) === hiddenAt, `${hiddenAt} → ${await d.eval("T.calls.length")}`)
  await d.eval(`__vis = "visible"; window.__shownAt = performance.now(); document.dispatchEvent(new Event("visibilitychange"))`)
  await sleep(400)
  check("hidden: asks again at once when it shows", (await d.eval<number>(`T.calls.filter(c => c.t >= __shownAt).length`)) >= 1 && (await d.eval<number>(`T.calls.find(c => c.t >= __shownAt).t - __shownAt`)) < 120)
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`col h:[2400px]\n  text "tall"\nfeed tool:vis2 every:250`)
  await sleep(900)
  check("off screen: no calls while the picture is out of view", (await d.eval<number>("T.calls.length")) === 0, await d.eval("T.calls.length"))
  await d.eval(`document.querySelector(".jot-feed").scrollIntoView({ block: "center" })`)
  await sleep(700)
  check("off screen: asks once it scrolls into view", (await d.eval<number>("T.calls.length")) >= 1, await d.eval("T.calls.length"))
  await d.eval(`window.scrollTo(0, 0)`)

  // ------------------------------------------------------------------ object URLs: one per picture on show, let go with it
  await d.render(`text "reset"`)
  await sleep(100)
  const base = await d.eval<{ made: number; dropped: number; live: number }>(`({ made: __urls.made, dropped: __urls.dropped, live: __urls.live() })`)
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`feed tool:urls1 every:250`)
  await sleep(2000)
  const mid = await d.eval<{ made: number; dropped: number; live: number }>(`({ made: __urls.made, dropped: __urls.dropped, live: __urls.live() })`)
  check("urls: each frame's object URL goes when the next shows", mid.made - base.made >= 5 && mid.live - base.live <= 2, JSON.stringify({ base, mid }))
  await d.render(`text "gone"`)
  await sleep(300)
  const end = await d.eval<{ made: number; dropped: number; live: number }>(`({ made: __urls.made, dropped: __urls.dropped, live: __urls.live() })`)
  check("urls: none left once the feed is gone", end.live === base.live && end.made - base.made === end.dropped - base.dropped, JSON.stringify({ base, end }))

  // ------------------------------------------------------------------ interactive: a press mapped through cover (and contain)
  await d.eval(`T.feed((req, i) => ({ blob: T.blobs[0], at: Date.now() }))`)
  await d.render(`feed tool:view1 args:@tab every:5000 interactive aspect:1 w:[300px] !input\nbutton "After"`, { data: { tab: { session: "s1" } } as any })
  await d.waitFor("!!T.pic() && T.pic().naturalWidth === 400", 3000)
  const roles = await d.eval<any>(`(() => { const p = document.querySelector(".jot-feed-picture"); return { role: p.getAttribute("role"), desc: p.getAttribute("aria-roledescription"), label: p.getAttribute("aria-label"), tab: p.tabIndex } })()`)
  check("interactive: focusable, role application, a live view", roles.role === "application" && roles.desc === "live view" && roles.tab === 0 && /press to interact/.test(roles.label), JSON.stringify(roles))
  let box = await d.eval<{ x: number; y: number; w: number; h: number }>("T.box()")
  check("interactive: the box is 300×300", Math.round(box.w) === 300 && Math.round(box.h) === 300, JSON.stringify(box))
  // 400×200 in a 300×300 box, cover: scale 1.5, 150 px cut from each side
  const clickAt = async (bx: number, by: number) => {
    await d.eval(`jot.events.length = 0`)
    await d.clickAt(box.x + bx, box.y + by)
    await sleep(60)
    return (await d.events()).filter((e) => e.action === "input")
  }
  let ev = await clickAt(150, 150)
  check("click: the middle of the box is the middle of the picture", JSON.stringify(ev[0]?.value) === `{"kind":"click","x":200,"y":100}`, JSON.stringify(ev.map((e) => e.value)))
  check("click: ev.args is args + the input", JSON.stringify(ev[0]?.args) === `{"session":"s1","kind":"click","x":200,"y":100}`, JSON.stringify(ev[0]?.args))
  ev = await clickAt(30, 60)
  check("click: mapped through cover (the sides cut off)", JSON.stringify(ev[0]?.value) === `{"kind":"click","x":120,"y":40}`, JSON.stringify(ev.map((e) => e.value)))
  ev = await clickAt(297, 297)
  check("click: the far corner", JSON.stringify(ev[0]?.value) === `{"kind":"click","x":298,"y":198}`, JSON.stringify(ev.map((e) => e.value)))
  check("click: a press focuses the view and engages it", await d.eval(`document.activeElement === document.querySelector(".jot-feed-picture") && document.querySelector(".jot-feed").hasAttribute("data-engaged")`))
  // an input whose call fails: a note over the picture (the core marks the feed data-failed, its words in data-error)
  await d.eval(`jot.setTool((ev) => { throw new Error("No session held") })`)
  await d.clickAt(box.x + 150, box.y + 150)
  await sleep(80)
  const failedIn = await d.eval<any>(`(() => { const f = document.querySelector(".jot-feed"); return { failed: f.hasAttribute("data-failed"), says: f.dataset.error, fault: f.hasAttribute("data-fault"), seen: getComputedStyle(T.pic()).visibility, note: getComputedStyle(f, "::before").content } })()`)
  check("input failed: a note over the picture says so, and the picture stays", failedIn.failed && failedIn.says === "No session held" && !failedIn.fault && failedIn.seen === "visible" && /No session held/.test(failedIn.note), JSON.stringify(failedIn))
  await d.eval(`jot.setTool(() => undefined)`)
  await d.clickAt(box.x + 150, box.y + 150)
  await sleep(80)
  check("input failed: the next input that goes through clears it", (await d.eval(`(() => { const f = document.querySelector(".jot-feed"); return !f.hasAttribute("data-failed") && getComputedStyle(f, "::before").content === "none" })()`)) === true)
  await d.eval(`jot.setTool(null)`)
  await d.eval(`T.feed((req, i) => ({ blob: T.blobs[0], at: Date.now(), width: 800, height: 400 }))`)
  await d.render(`feed tool:view2 every:5000 interactive aspect:1 w:[300px] !input`)
  await d.waitFor("!!T.pic()", 3000)
  box = await d.eval("T.box()")
  ev = await clickAt(30, 60)
  check("click: in the tool's own space when it gives one (width/height)", JSON.stringify(ev[0]?.value) === `{"kind":"click","x":240,"y":80}`, JSON.stringify(ev.map((e) => e.value)))
  await d.eval(`T.feed((req, i) => ({ blob: T.blobs[0], at: Date.now() }))`)
  await d.render("feed tool:view3 every:5000 interactive aspect:1 w:[300px] !input\n```css\n.jot-feed-picture > img { object-fit: contain }\n```")
  await d.waitFor("!!T.pic()", 3000)
  box = await d.eval("T.box()")
  ev = await clickAt(150, 30)
  check("contain: a press on the bars above the picture goes nowhere", ev.length === 0, JSON.stringify(ev.map((e) => e.value)))
  ev = await clickAt(30, 120)
  // contained: scale 0.75, the 400×200 picture 300×150 with 75 px bars above and below
  check("contain: a press on the picture, through its box", JSON.stringify(ev[0]?.value) === `{"kind":"click","x":40,"y":60}`, JSON.stringify(ev.map((e) => e.value)))

  // ------------------------------------------------------------------ interactive: wheel, typing, keys, Tab that can leave
  await d.render(`feed tool:view4 args:@tab every:5000 interactive aspect:1 w:[300px] !input\nbutton "After"`, { data: { tab: { session: "s2" } } as any })
  await d.waitFor("!!T.pic()", 3000)
  box = await d.eval("T.box()")
  // a real wheel turn (the browser's own input; at DPR 2 it hands the page half the delta asked for)
  await d.eval(`jot.events.length = 0; window.__wheel = 0; document.addEventListener("wheel", (e) => { __wheel += e.deltaY }, { capture: true, passive: true })`)
  await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: box.x + 30, y: box.y + 60, deltaX: 0, deltaY: 120 })
  await sleep(250)
  ev = (await d.events()).filter((e) => e.action === "input")
  const wheeled = await d.eval<number>("__wheel")
  check("wheel: a turn scrolls at the point, in the picture's pixels (dy / scale)", ev.length === 1 && JSON.stringify(ev[0]?.value) === JSON.stringify({ kind: "scroll", x: 120, y: 40, dx: 0, dy: Math.round(wheeled / 1.5) }), `${JSON.stringify(ev.map((e) => e.value))} (wheel ${wheeled})`)
  check("wheel: the page itself doesn't scroll under it", (await d.eval<number>("window.scrollY")) === 0)
  // turns that come close together go as one (a trackpad's dozens a second); a pause starts the next
  await d.eval(`jot.events.length = 0`)
  const turn = (dx: number, dy: number) => `document.querySelector(".jot-feed-picture").dispatchEvent(new WheelEvent("wheel", { deltaX: ${dx}, deltaY: ${dy}, clientX: ${box.x + 150}, clientY: ${box.y + 150}, bubbles: true, cancelable: true }))`
  await d.eval(`${turn(0, 30)}; ${turn(0, 30)}; ${turn(3, 30)}; setTimeout(() => { ${turn(0, -15)} }, 40)`)
  await sleep(300)
  await d.eval(`${turn(0, 45)}`)
  await sleep(250)
  ev = (await d.events()).filter((e) => e.action === "input")
  check("wheel: turns close together go as one scroll, a later one on its own", JSON.stringify(ev.map((e) => e.value)) === JSON.stringify([{ kind: "scroll", x: 200, y: 100, dx: 2, dy: 50 }, { kind: "scroll", x: 200, y: 100, dx: 0, dy: 30 }]), JSON.stringify(ev.map((e) => e.value)))
  await d.eval(`jot.events.length = 0`)
  await d.eval(`(() => { document.querySelector(".jot-feed-picture").dispatchEvent(new KeyboardEvent("keydown", { key: "q", bubbles: true, cancelable: true })); ${turn(0, 30)} })()`)
  await sleep(300)
  ev = (await d.events()).filter((e) => e.action === "input")
  check("order: what was typed goes before the turn that came after it", JSON.stringify(ev.map((e) => e.value.kind)) === `["type","scroll"]`, JSON.stringify(ev.map((e) => e.value)))
  await d.eval(`jot.events.length = 0`)
  await d.clickAt(box.x + 150, box.y + 150)
  // letters that come together (here in one go) are one message; real keystrokes, however they're spaced, the same text
  await d.eval(`(() => { const p = document.querySelector(".jot-feed-picture"); for (const k of "hey") p.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })) })()`)
  await sleep(200)
  await d.type("yo")
  await sleep(200)
  await d.key("Enter")
  await d.key("Backspace")
  await d.key("ArrowDown")
  await d.key("Tab", { shift: true })
  await sleep(150)
  const inputs = (await d.events()).filter((e) => e.action === "input").map((e) => e.value)
  const rest = inputs.slice(2)
  const sentKeys = rest.filter((v) => v.kind === "key")
  check("type: letters that come together go as one", inputs[0]?.kind === "click" && JSON.stringify(inputs[1]) === `{"kind":"type","text":"hey"}`, JSON.stringify(inputs))
  check("type: real keystrokes reach the view as text, before the keys after them", rest.filter((v) => v.kind === "type").map((v) => v.text).join("") === "yo" && rest.findIndex((v) => v.kind === "key") > rest.map((v) => v.kind).lastIndexOf("type"), JSON.stringify(inputs))
  check("keys: Enter, Backspace, an arrow (with Switch's `keys` too)", JSON.stringify(sentKeys.slice(0, 3)) === JSON.stringify(["Enter", "Backspace", "ArrowDown"].map((k) => ({ kind: "key", key: k, keys: k }))), JSON.stringify(inputs))
  check("keys: once engaged, Shift+Tab goes to the view", JSON.stringify(sentKeys[3]) === `{"kind":"key","key":"shift+Tab","keys":"shift+Tab"}` && (await d.eval(`document.activeElement === document.querySelector(".jot-feed-picture")`)), JSON.stringify(inputs))
  await d.eval(`jot.events.length = 0`)
  await d.key("Escape")
  check("keys: Escape reaches the view and lets it go", JSON.stringify((await d.events()).filter((e) => e.action === "input").map((e) => e.value)) === `[{"kind":"key","key":"Escape","keys":"Escape"}]` && !(await d.eval(`document.querySelector(".jot-feed").hasAttribute("data-engaged")`)))
  await d.key("Tab")
  check("keys: then Tab leaves it (no keyboard trap)", (await d.eval(`document.activeElement?.textContent?.trim()`)) === "After" && (await d.events()).filter((e) => e.action === "input").length === 1)
  await d.key("Tab", { shift: true })
  check("keys: Tab focus comes back without engaging it", (await d.eval(`document.activeElement === document.querySelector(".jot-feed-picture") && !document.querySelector(".jot-feed").hasAttribute("data-engaged")`)) === true)
  check("focus: a ring while the keyboard is on it", (await d.eval(`getComputedStyle(document.querySelector(".jot-feed")).boxShadow`)) !== "none")
  await d.eval(`jot.events.length = 0`)
  await d.type("ok")
  await d.key("Tab")
  const typed = (await d.events()).filter((e) => e.action === "input").map((e) => e.value)
  check("keys: typing works from Tab focus too, and Tab still leaves", typed.length >= 1 && typed.every((v) => v.kind === "type") && typed.map((v) => v.text).join("") === "ok" && (await d.eval(`document.activeElement?.textContent?.trim()`)) === "After", JSON.stringify(typed))
  await d.eval(`jot.events.length = 0`)
  await d.clickAt(box.x + 150, box.y + 150)
  await d.key("a", { meta: true })
  check("keys: Cmd/Ctrl combinations stay the browser's", (await d.events()).filter((e) => e.action === "input").length === 1)

  // ------------------------------------------------------------------ interactive: asks again 500 ms after an input, then at `every`
  await d.eval(`T.feed((req, i) => T.fresh(i))`)
  await d.render(`feed tool:view5 args:@tab every:2000 interactive aspect:1 w:[300px] !input`, { data: { tab: { session: "s3" } } as any })
  await d.waitFor("!!T.pic()", 3000)
  box = await d.eval("T.box()")
  await sleep(2600)
  await d.eval(`window.__pressAt = performance.now()`)
  await d.clickAt(box.x + 150, box.y + 150)
  await sleep(1400)
  const soon = await d.eval<number[]>(`T.calls.filter(c => c.t > __pressAt).map(c => Math.round(c.t - __pressAt))`)
  check("re-poll: asks again about 500 ms after an input", soon.length >= 2 && soon[0] >= 350 && soon[0] <= 800, JSON.stringify(soon))
  check("re-poll: and every 500 ms for a while (the tab page's 5 s)", soon.length >= 2 && soon[1] - soon[0] >= 450 && soon[1] - soon[0] <= 700, JSON.stringify(soon))
  await sleep(9000)
  const later = await d.eval<number[]>(`T.calls.filter(c => c.t > __pressAt + 5600).map(c => Math.round(c.t - __pressAt))`)
  const backGaps = later.slice(1).map((t, i) => t - later[i])
  check("re-poll: then back to `every`", backGaps.length >= 1 && backGaps.every((g) => g >= 1900 && g <= 2300), JSON.stringify(later))

  // ------------------------------------------------------------------ streams: MJPEG, a still, HLS, WHEP
  await d.render(`feed src:"${CAM}/stream.mjpg"`)
  await d.waitFor(`!!T.pic() && T.pic().naturalWidth === 160`, 4000)
  check("mjpeg: an <img> plays the stream", (await d.eval(`T.pic()?.tagName + " " + T.pic()?.getAttribute("src")`)) === `IMG ${CAM}/stream.mjpg` && cam.streams === 1, `${await d.eval(`T.pic()?.getAttribute("src")`)} streams ${cam.streams}`)
  check("mjpeg: live, no error", (await d.eval(`document.querySelector(".jot-feed").hasAttribute("data-live")`)) && (await d.errors()).length === 0)
  await d.eval(`__vis = "hidden"; document.dispatchEvent(new Event("visibilitychange"))`)
  await sleep(500)
  check("mjpeg: hidden, it holds its last frame and lets the stream go", (await d.eval(`T.pic()?.tagName`)) === "CANVAS" && (await d.eval(`T.pic()?.width`)) === 160, `${await d.eval(`T.pic()?.tagName`)} cancelled ${cam.cancelled}`)
  await d.eval(`__vis = "visible"; document.dispatchEvent(new Event("visibilitychange"))`)
  await d.waitFor(`T.pic()?.tagName === "IMG"`, 4000)
  check("mjpeg: visible again, the stream comes back", cam.streams === 2 && (await d.eval(`T.pic()?.tagName`)) === "IMG", `streams ${cam.streams}`)
  await d.render(`feed src:"${CAM}/gone.mjpg"`)
  await sleep(600)
  check("mjpeg: a stream that doesn't load says so", (await d.eval("T.err()")) === "The stream didn't load", await d.eval("T.err()"))
  errs = await d.errors()
  check("mjpeg: and the agent hears it", errs.length === 1 && errs[0].block === "feed" && errs[0].message === "The stream didn't load", JSON.stringify(errs))

  cam.stills.length = 0
  await d.render(`feed src:"${CAM}/still.jpg" every:300`)
  await d.waitFor("!!T.pic()", 3000)
  await d.eval(`window.__gaps = 0; window.__mo = new MutationObserver(() => { if (!T.pic()) __gaps++ }); __mo.observe(document.querySelector(".jot-feed-picture"), { childList: true })`)
  await sleep(1500)
  check("still: reloaded every `every` ms", cam.stills.length >= 4 && cam.stills.length <= 8, cam.stills.length)
  check("still: never from a cache (a new query each time)", new Set(cam.stills).size === cam.stills.length && cam.stills.every((s) => /^\d+$/.test(s)), cam.stills.join())
  check("still: the last picture stays until the next one loads", (await d.eval<number>("__gaps")) === 0, await d.eval("__gaps"))
  await d.eval(`__mo.disconnect()`)
  await d.render(`feed src:"${CAM}/missing.jpg" every:300`)
  await sleep(500)
  check("still: one that doesn't load says so", (await d.eval("T.err()")) === "The picture didn't load", await d.eval("T.err()"))

  await d.eval(`window.__canPlay = HTMLMediaElement.prototype.canPlayType; HTMLMediaElement.prototype.canPlayType = function (t) { return /mpegurl/i.test(t) ? "" : __canPlay.call(this, t) }`)
  await d.render(`feed src:"https://cam.test/live/index.m3u8"`)
  await sleep(200)
  check("hls: where the browser can't play it, it says so", (await d.eval("T.err()")) === "HLS needs a browser that plays it natively", await d.eval("T.err()"))
  errs = await d.errors()
  check("hls: and the agent hears it", errs.length === 1 && errs[0].message === "HLS needs a browser that plays it natively", JSON.stringify(errs))
  await d.eval(`HTMLMediaElement.prototype.canPlayType = __canPlay`)
  await d.render(`feed src:"${CAM}/nothing.m3u8"`)
  await sleep(1500)
  check("hls: where it plays natively, a <video> tries it (and says when it can't)", (await d.eval("T.err()")) === "The stream didn't play" || (await d.eval("T.err()")) === "", await d.eval("T.err()"))

  await d.eval(`(() => {
    window.__whep = { posts: 0, deletes: [], type: "", accept: "", sdp: "" }
    const real = window.fetch.bind(window)
    const gathered = (pc) => new Promise((r) => { if (pc.iceGatheringState === "complete") return r(); pc.addEventListener("icegatheringstatechange", () => pc.iceGatheringState === "complete" && r()); setTimeout(r, 2000) })
    window.fetch = async (input, init = {}) => {
      const url = typeof input === "string" ? input : input.url
      if (!url.startsWith("https://cam.test/whep")) return real(input, init)
      if (init.method === "DELETE") { __whep.deletes.push(url); return new Response(null, { status: 200 }) }
      if (url.includes("broken")) return new Response("no", { status: 503 })
      __whep.posts++; __whep.type = init.headers?.["Content-Type"]; __whep.accept = init.headers?.Accept; __whep.sdp = String(init.body)
      const c = document.createElement("canvas"); c.width = 320; c.height = 180
      const g = c.getContext("2d"); let t = 0
      setInterval(() => { g.fillStyle = "hsl(" + (t++ * 12 % 360) + " 80% 50%)"; g.fillRect(0, 0, 320, 180) }, 40)
      const stream = c.captureStream(15)
      const pc = new RTCPeerConnection()
      stream.getTracks().forEach((tr) => pc.addTrack(tr, stream))
      await pc.setRemoteDescription({ type: "offer", sdp: init.body })
      await pc.setLocalDescription(await pc.createAnswer())
      await gathered(pc)
      return new Response(pc.localDescription.sdp, { status: 201, headers: { "Content-Type": "application/sdp", Location: "/whep/session/42" } })
    }
  })()`)
  await d.render(`feed src:"https://cam.test/whep" w:[320px]`)
  const played = await d.waitFor(`T.pic()?.tagName === "VIDEO" && T.pic().videoWidth === 320 && T.pic().currentTime > 0`, 10000)
  check("whep: the offer POSTed as application/sdp, receive-only video", (await d.eval(`__whep.posts === 1 && __whep.type === "application/sdp" && __whep.accept === "application/sdp" && /m=video/.test(__whep.sdp) && /a=recvonly/.test(__whep.sdp)`)) === true)
  check("whep: the answer plays in a <video> (loopback)", played && (await d.eval(`document.querySelector(".jot-feed").hasAttribute("data-live")`)) && (await d.errors()).length === 0, await d.eval(`T.pic()?.tagName + " " + T.pic()?.videoWidth`))
  check("whep: muted, inline", (await d.eval(`T.pic().muted && T.pic().playsInline && T.pic().autoplay`)) === true)
  await d.render(`text "gone"`)
  await sleep(300)
  check("whep: the session's resource is DELETEd when it goes", JSON.stringify(await d.eval(`__whep.deletes`)) === `["https://cam.test/whep/session/42"]`, JSON.stringify(await d.eval(`__whep.deletes`)))
  await d.render(`feed src:"https://cam.test/whep/broken" kind:whep`)
  await d.waitFor(`T.err() !== ""`, 5000)
  check("whep: a server that refuses says so", (await d.eval("T.err()")) === "The WHEP server answered 503", await d.eval("T.err()"))

  const kinds = await d.eval<string[]>(`import("/src/render/web/families/feed.ts").then((m) => [
    m.kindOf("", "https://x/live/index.m3u8", false), m.kindOf("", "https://x/cam/whep", false), m.kindOf("", "https://x/video.mjpg", false),
    m.kindOf("", "https://x/snapshot.jpg", false), m.kindOf("", "https://x/cam", true), m.kindOf("", "https://x/cam", false), m.kindOf("hls", "https://x/a", false), m.kindOf("whep", "https://x/a", false), m.kindOf("still", "https://x/a.mjpg", false)])`)
  check("kind: from kind:, else the url", kinds.join() === "hls,whep,mjpeg,still,still,mjpeg,hls,whep,still", kinds.join())

  // ------------------------------------------------------------------ the gallery: every block (drawn by the site's demo source), every prefix
  const demo = demoSource()
  check("gallery: the site's demo picture source is found", !!demo)
  const { file, blocks } = galleryBlocks()
  const names = blocks.map((b) => /^\/\/ --- ([\w-]+)/.exec(b)![1])
  check(`gallery: feed blocks in ${file.split("/").pop()}`, ["feed", "feed-resin", "feed-interactive", "feed-still"].every((n) => names.includes(n)), names.join())
  if (demo) await useDemo(d, demo)
  for (const [i, b] of blocks.entries()) {
    await d.render(b)
    await sleep(names[i] === "feed-still" ? 2500 : 1200)
    const errsNow = (await d.errors()).filter((e: any) => !(names[i] === "feed-still" && /didn't load/.test(e.message)))
    const broken = await d.eval<number>(`document.querySelectorAll(".jot-broken").length`)
    const shows = names[i] === "feed-still" || (await d.eval<boolean>(`!!T.pic()`))
    check(`gallery ${names[i]}: renders clean, with a picture`, errsNow.length === 0 && broken === 0 && shows, JSON.stringify(errsNow))
    const lines = b.split("\n")
    let thrown = 0
    let brokenAt = ""
    for (let k = 1; k <= lines.length; k++) {
      const head = lines.slice(0, k - 1).join("\n")
      const line = lines[k - 1]
      for (const cut of [line, line.slice(0, Math.ceil(line.length / 2))]) {
        const prefix = head ? `${head}\n${cut}` : cut
        const r = await d.eval(`(() => { try { jot.render(${JSON.stringify(prefix)}, { keep: true, final: false }); return document.querySelectorAll(".jot-broken").length } catch (e) { return "throw: " + e.message } })()`)
        if (r !== 0) {
          thrown++
          brokenAt ||= `line ${k}: ${String(r)}`
        }
      }
    }
    check(`gallery ${names[i]}: every prefix renders`, thrown === 0, brokenAt)
  }
  if (demo) {
    await d.render(blocks[names.indexOf("feed-interactive")] ?? "text 'none'")
    await d.waitFor("!!T.pic()", 4000)
    const pb = await d.eval<{ x: number; y: number; w: number; h: number }>("T.box()")
    // the demo page's search box is at (96..876, 268..332) of 1280×720
    await d.clickAt(pb.x + (300 / 1280) * pb.w, pb.y + (300 / 720) * pb.h)
    await d.type("heron")
    await d.key("Enter")
    await sleep(900)
    const page = await d.eval<any[]>(`jot.events.filter((e) => e.action === "browser_input").map((e) => e.value)`)
    const kinds = page.map((v) => v.kind).filter((k, j, all) => k !== "type" || all[j - 1] !== "type")
    check("gallery feed-interactive: the demo page hears presses, typing and keys", JSON.stringify(kinds) === `["click","type","key"]` && page.filter((v) => v.kind === "type").map((v) => v.text).join("") === "heron" && Math.abs(page[0]?.x - 300) <= 2 && Math.abs(page[0]?.y - 300) <= 2, JSON.stringify(page))
  }

  const logs = d.logs().filter((l) => /^(exception|console\.error)/.test(l) && !/Failed to load resource|net::|404|503|play\(\)|NotSupportedError|NotAllowedError/i.test(l))
  check("no uncaught page errors", logs.length === 0, JSON.stringify(logs.slice(0, 3)))
} finally {
  server?.stop(true)
  await d.close()
}

// screenshots of each gallery block, light and dark, wide and narrow (JOT_SHOTS=<dir>)
if (SHOTS) {
  const demo = demoSource()
  const { blocks } = galleryBlocks()
  for (const [dark, width] of [[false, 1200], [true, 1200], [false, 390], [true, 390]] as const) {
    const s = await open({ dark, width })
    try {
      await s.eval(SETUP)
      if (demo) await useDemo(s, demo)
      for (const b of blocks) {
        const name = /^\/\/ --- ([\w-]+)/.exec(b)![1]
        await s.render(b)
        await sleep(name === "feed-still" ? 3000 : 1500)
        await s.shot(`${SHOTS}/${name}-${dark ? "dark" : "light"}-${width}.png`, ".jot-root > *:not([hidden])")
      }
    } finally {
      await s.close()
    }
  }
}
done()
