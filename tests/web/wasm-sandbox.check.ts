// js blocks run in QuickJS compiled to wasm, with only the host functions Jot hands them. Logic runs in
// QuickJS (not the page's engine), a canvas paints the draw commands its frame builds, errors carry the
// line in their fence, an endless loop is stopped by QuickJS's deadline, and nothing reaches the network
// or the page. Also measures canvas frame time and checks the `?sandbox=worker` fallback still runs.
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

const F = "```"
const STUCK = /ran for over 3s without yielding/
type Err = { block: string; line?: number; nodeLine: number; message: string }

const d = await Driver.open()
const errs = async (src: string, timeout = 8000, grace = 1500) => {
  await d.render(src)
  return (await d.settledErrors(timeout, grace)) as Err[]
}
const CAPS = `["fetch", "XMLHttpRequest", "importScripts", "WebSocket", "EventSource", "Worker", "self", "window", "document", "navigator", "postMessage", "setTimeout", "performance", "indexedDB", "caches", "__host"]`
try {
  // logic runs in QuickJS: its stacks name the block's file, its own globals exist, the worker's don't
  let e = await errs(`text "{#engine}"\n${F}js\nset("engine", [typeof InternalError, typeof self, typeof WorkerGlobalScope, /block\\.js/.test(new Error("x").stack)].join())\n${F}`)
  let st = await d.state()
  check("logic runs in QuickJS, not the page's engine", st.engine === "function,undefined,undefined,true" && !e.length, JSON.stringify({ st, e }))

  // no capability beyond the host functions: nothing on the global, nothing through Function("return this")
  e = await errs(`text "{#caps}"\n${F}js\nconst G = Function("return this")()\nconst names = Object.getOwnPropertyNames(G).concat(Object.getOwnPropertyNames(globalThis))\nconst found = ${CAPS}.filter((k) => names.includes(k) || typeof G[k] !== "undefined")\nlet escaped = "no"\ntry { escaped = typeof [].constructor.constructor("return fetch")() } catch (err) { escaped = err.name }\nset("caps", found.join() + "|" + escaped)\n${F}`)
  st = await d.state()
  check("logic: no fetch, XMLHttpRequest, importScripts, WebSocket, self, timers (also via Function)", st.caps === "|ReferenceError", JSON.stringify({ caps: st.caps, e }))
  e = await errs(`text "{#ccaps}"\ncanvas h:[60px]\n  ${F}js\n  const G = Function("return this")()\n  set("ccaps", ${CAPS}.filter((k) => typeof G[k] !== "undefined").join() || "none")\n  ${F}`)
  st = await d.state()
  check("canvas: no fetch, XMLHttpRequest, importScripts, WebSocket either", st.ccaps === "none", JSON.stringify({ ccaps: st.ccaps, e }))

  // state in and out, derive, every, on
  e = await errs(`slider #n 0..10 =3\ntext "{#double} {#ticks}"\nbutton #b "Go" !go\n${F}js\nderive("double", (s) => s.n * 2)\nset("ticks", 0)\nevery(60, () => set("ticks", state.ticks + 1))\non("go", (ev) => set("clicked", ev.action))\n${F}`)
  await Bun.sleep(400)
  await d.click("button")
  await Bun.sleep(200)
  st = await d.state()
  check("logic: derive, every, on and set work through the host functions", st.double === 6 && st.ticks >= 3 && st.clicked === "go" && !e.length, JSON.stringify({ st, e }))

  // A late watchdog tick (the page was busy for longer than its timeout) isn't a stuck worker.
  // Jump the page's clock without burning a core for six seconds.
  await d.eval(`{ const now = performance.now.bind(performance); performance.now = () => now() + 6000 }`)
  await d.frames(2)
  await Bun.sleep(700)
  await d.eval("delete performance.now")
  check("logic: a stall on the page doesn't stop the script", (await d.state()).ticks > st.ticks && !(await d.errors()).length)

  // a canvas paints its draw commands (several hundred per frame)
  const busy = `canvas h:[200px]\n  ${F}js\n  frame((t) => {\n    clear("surface")\n    for (let i = 0; i < 300; i++) rect((i % 30) * (w / 30), Math.floor(i / 30) * 20, w / 30 + 1, 20, hsl(i * 1.2 + t * 40, 70, 30 + (i % 7) * 6))\n    for (let i = 0; i < 40; i++) circle(w / 2 + Math.cos(t + i) * 80, h / 2 + Math.sin(t + i) * 60, 6, hsl(i * 9))\n    text("wasm", w / 2, h / 2, "fg", 24)\n  })\n  ${F}`
  e = await errs(busy)
  const px = await d.pixels(".jot-canvas")
  check("canvas: draws a real frame (not flat)", Driver.notFlat(px) && !e.length, `${px.colors} colors, spread ${px.spread} ${JSON.stringify(e)}`)

  // errors carry the line in their fence
  e = await errs(`${F}js\nset("a", 1)\n${F}\ntext "x"\n${F}js\nlet x = 1\nlet y = 2\nnull.boom\n${F}`)
  let le = e.filter((x) => x.block === "logic")
  check("logic: a runtime error in the second fence has that fence's line", le.length === 1 && le[0].line === 3 && le[0].nodeLine > 3 && /TypeError/.test(le[0].message), JSON.stringify(e))
  e = await errs(`${F}js\nlet a = 1\nlet b = (\nfoo bar\n${F}`)
  le = e.filter((x) => x.block === "logic")
  check("logic: a SyntaxError has its line", le.length === 1 && le[0].line === 3 && /SyntaxError/.test(le[0].message), JSON.stringify(e))
  e = await errs(`text "x"\n${F}js\nafter(20, () => {\n  missing()\n})\n${F}`)
  le = e.filter((x) => x.block === "logic")
  check("logic: an error in a timer has its line", le.length === 1 && le[0].line === 2 && /missing/.test(le[0].message), JSON.stringify(e))
  e = await errs(`button #b "Boom" !boom\n${F}js\non("boom", () => {\n  throw new Error("handler blew up")\n})\n${F}`)
  await d.click("button")
  await d.waitFor(`jot.errors().length > 0`, 4000)
  le = (await d.errors()).filter((x: Err) => x.block === "logic")
  check("logic: an error in a click handler has its line", le.length === 1 && le[0].line === 2 && /handler blew up/.test(le[0].message), JSON.stringify(le))
  e = await errs(`button #b "Later" !later\n${F}js\non("later", async () => {\n  await null\n  throw new Error("async blew up")\n})\n${F}`)
  await d.click("button")
  await d.waitFor(`jot.errors().length > 0`, 4000)
  le = (await d.errors()).filter((x: Err) => x.block === "logic")
  check("logic: an async handler that rejects is reported with its line", le.length === 1 && le[0].line === 3 && /async blew up/.test(le[0].message), JSON.stringify(le))
  e = await errs(`canvas h:[60px]\n  ${F}js\n  frame((t) => {\n    clear()\n    circle(10, 10, 5, nope)\n  })\n  ${F}`)
  const ce = e.filter((x) => x.block === "canvas")
  check("canvas: an error in a frame has its line", ce.length === 1 && ce[0].line === 3 && /nope/.test(ce[0].message), JSON.stringify(e))

  // an endless loop is stopped by QuickJS's deadline (at 3s, before the 5s watchdog backstop), and the page lives
  let t0 = Date.now()
  await d.render(`text "x"\n${F}js\nlet i = 0\nwhile (true) {\n  try { i++ } catch (err) {}\n}\n${F}`)
  await d.waitFor(`jot.errors().length > 0`, 8000)
  let ms = Date.now() - t0
  le = (await d.errors()).filter((x: Err) => x.block === "logic")
  check("logic: while (true) is stopped by the deadline (even inside try/catch)", le.length === 1 && STUCK.test(le[0].message) && ms < 4800, `${ms}ms ${JSON.stringify(le)}`)
  check("the page still answers after the loop", (await d.eval<number>("1 + 1")) === 2)
  t0 = Date.now()
  await d.render(`canvas h:[60px]\n  ${F}js\n  frame((t) => {\n    for (;;) {}\n  })\n  ${F}`)
  await d.waitFor(`jot.errors().length > 0`, 8000)
  ms = Date.now() - t0
  const cl = (await d.errors()).filter((x: Err) => x.block === "canvas")
  check("canvas: an endless frame is stopped by the deadline", cl.length === 1 && STUCK.test(cl[0].message) && ms < 4800, `${ms}ms ${JSON.stringify(cl)}`)
  e = await errs(`text "x"\n${F}js\nconst a = []\nwhile (true) a.push(new Array(100000).fill(1))\n${F}`)
  le = e.filter((x) => x.block === "logic")
  check("logic: running out of memory is an error, not a crash", le.length === 1 && /out of memory/.test(le[0].message), JSON.stringify(e))

  // frame time: a canvas worker with its own canvas, a few hundred draw calls per frame
  await d.render(`text "x"`)
  for (const n of [300, 1000]) {
    const s = await d.eval(`(async () => {
      const w = new Worker("/src/render/web/escapes/workers/wasm.worker.ts?worker_file&type=module", { type: "module" })
      const c = document.createElement("canvas"); c.style.cssText = "position:fixed;left:0;top:0;width:600px;height:300px"; document.body.append(c)
      const off = c.transferControlToOffscreen()
      const source = \`frame((t) => {
        clear("surface")
        for (let i = 0; i < ${n / 4}; i++) {
          rect((i * 7) % w, (i * 13) % h, 12, 12, hsl(i * 3 + t * 50), 3)
          circle((i * 11) % w, (i * 5) % h, 5, "accent")
          line(i % w, 0, (i * 3) % w, h, "line", 1)
          text(String(i), (i * 17) % w, (i * 19) % h, "fg", 10)
        }
      })\`
      w.postMessage({ t: "init", canvas: off, w: 600, h: 300, dpr: 2, colors: { surface: "#fff", accent: "#36f", line: "#ddd", fg: "#111" }, state: {}, source }, [off])
      await new Promise((r) => setTimeout(r, 2500))
      const s = await new Promise((r) => { w.addEventListener("message", (e) => e.data.t === "stats" && r(e.data)); w.postMessage({ t: "stats" }) })
      w.terminate(); c.remove()
      return s
    })()`)
    const script = s.script / Math.max(1, s.frames)
    const paint = s.paint / Math.max(1, s.frames)
    console.log(`      frame time, ${s.cmds} draw calls: script ${script.toFixed(2)}ms + paint ${paint.toFixed(2)}ms = ${(script + paint).toFixed(2)}ms avg, worst ${s.worst.toFixed(1)}ms, ${s.frames} frames`)
    if (n === 300) check("canvas: a 300-call frame takes well under 16ms", s.frames > 20 && s.cmds === n + 1 && script + paint < 8, JSON.stringify(s))
  }
} finally {
  await d.close()
}

// the interim worker sandbox is still selectable
const w = await Driver.open({ path: "/harness.html?sandbox=worker" })
try {
  await w.render(`text "{#engine}"\n${F}js\nset("engine", /block\\.js/.test(new Error("x").stack) ? "quickjs" : "worker")\n${F}`)
  await w.settledErrors(8000, 1000)
  const st = await w.state()
  check("?sandbox=worker still runs logic in the worker sandbox", st.engine === "worker", JSON.stringify(st))
  await w.render(`text "x"\n${F}js\nwhile (true) {}\n${F}`)
  const errors = await w.settledErrors(8000, 0)
  check("worker: the watchdog still stops a silent script", errors.some((e) => STUCK.test(e.message)), JSON.stringify(errors))
} finally {
  await w.close()
}
done()
