// jot-mcp in the MCP Apps SDK's basic-host, end to end, with a real mouse: the view draws inline,
// !actions come back to the model as chat messages and in `events`, ?actions wait for `approve`,
// the agent drives the widget (`update`, `interact`), and a failed block is reported and repaired.
// Needs: jot-mcp over HTTP (JOT_MCP, default http://localhost:3021/mcp) and basic-host on :8080.
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import { mkdirSync } from "node:fs"
import { launchChrome } from "../../scripts/chrome"
import { check, done } from "../web/assert"

const MCP = process.env.JOT_MCP ?? "http://localhost:3021/mcp"
const HOST = process.env.JOT_HOST ?? "http://localhost:8080"
const OUT = new URL("../../docs/media/mcp/", import.meta.url).pathname
mkdirSync(OUT, { recursive: true })

// a second client on the same server stands in for the model's later tool calls
const agent = new Client({ name: "agent", version: "0" })
await agent.connect(new StreamableHTTPClientTransport(new URL(MCP)))
const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r: any = await agent.callTool({ name, arguments: args })
  return { text: r.content?.[0]?.text as string, sc: r.structuredContent, isError: r.isError }
}

const dark = process.env.DARK === "1"
const { cdp, close } = await launchChrome({ width: 1280, height: 1100 })
await cdp.send("Runtime.enable")
await cdp.send("Page.enable")
await cdp.send("DOM.enable")
await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] })
const contexts: { id: number; origin: string; frameId: string }[] = []
cdp.on("Runtime.executionContextCreated", (p) => contexts.push({ id: p.context.id, origin: p.context.origin, frameId: p.context.auxData?.frameId }))
cdp.on("Runtime.executionContextDestroyed", (p) => {
  const i = contexts.findIndex((c) => c.id === p.executionContextId)
  if (i >= 0) contexts.splice(i, 1)
})
const messages: string[] = []
cdp.on("Runtime.consoleAPICalled", async (p) => {
  const i = (p.args ?? []).findIndex((a: any) => a.value === "Message from MCP App:")
  if (i >= 0 && p.args[i + 1]?.objectId) {
    const r = await cdp.send("Runtime.callFunctionOn", { objectId: p.args[i + 1].objectId, functionDeclaration: "function(){return JSON.stringify(this)}", returnByValue: true })
    messages.push(r.result.value)
  }
})

const evalIn = async (ctx: number, expr: string) => {
  const r = await cdp.send("Runtime.evaluate", { expression: expr, contextId: ctx, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** the execution context of the Jot view (the innermost frame that has window.jotView) */
async function viewCtx(ms = 15000): Promise<number | undefined> {
  const t = Date.now()
  while (Date.now() - t < ms) {
    for (const c of [...contexts].reverse()) {
      try {
        if (await evalIn(c.id, "!!window.jotView && !!document.querySelector('#stage > *')")) return c.id
      } catch {}
    }
    await sleep(200)
  }
}

/** page coordinates of an element in the view, through the host's nested iframes */
async function pagePoint(ctx: number, selector: string) {
  const inner = await evalIn(ctx, `(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  if (!inner) return null
  // walk up: each frame's iframe offset in its parent
  let x = inner.x
  let y = inner.y
  const frames = (await cdp.send("Page.getFrameTree")).frameTree
  const chain: string[] = []
  const find = (node: any, path: string[]): boolean => {
    const id = node.frame.id
    const ctxFrame = contexts.find((c) => c.id === ctx)?.frameId
    if (id === ctxFrame) {
      chain.push(...path, id)
      return true
    }
    return (node.childFrames ?? []).some((ch: any) => find(ch, [...path, id]))
  }
  find(frames, [])
  if (process.env.DEBUG) console.log("chain", chain, inner)
  for (let i = chain.length - 1; i > 0; i--) {
    const { backendNodeId } = await cdp.send("DOM.getFrameOwner", { frameId: chain[i] })
    const { object } = await cdp.send("DOM.resolveNode", { backendNodeId })
    const r = await cdp.send("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: "function(){const r=this.getBoundingClientRect();const cs=getComputedStyle(this);return {x:r.x+this.clientLeft+parseFloat(cs.paddingLeft),y:r.y+this.clientTop+parseFloat(cs.paddingTop)}}", returnByValue: true })
    x += r.result.value.x
    y += r.result.value.y
  }
  return { x, y }
}
async function click(ctx: number, selector: string) {
  const p = await pagePoint(ctx, selector)
  if (process.env.DEBUG) console.log("click", selector, p)
  if (!p) throw new Error(`no ${selector}`)
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y })
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "left", clickCount: 1 })
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "left", clickCount: 1 })
}
async function shot(name: string) {
  await cdp.eval(`(() => { const ps = document.querySelectorAll('[class*=toolCallInfoPanel]'); ps[ps.length - 1]?.scrollIntoView({ block: 'start' }) })()`)
  await sleep(300)
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" })
  await Bun.write(`${OUT}${name}${dark ? "-dark" : ""}.png`, Buffer.from(data, "base64"))
}

/** call a tool the way a person does in basic-host: pick it, type the input, press Call */
async function hostCall(tool: string, args: unknown) {
  await cdp.eval(`(() => {
    const sel = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === ${JSON.stringify(tool)} || o.textContent === ${JSON.stringify(tool)}))
    const opt = [...sel.options].find((o) => o.value === ${JSON.stringify(tool)} || o.textContent === ${JSON.stringify(tool)})
    const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
    set.call(sel, opt.value); sel.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await sleep(200)
  await cdp.eval(`(() => {
    const ta = document.querySelector('textarea')
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
    set.call(ta, ${JSON.stringify(JSON.stringify(args, null, 2))}); ta.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await sleep(200)
  await cdp.eval(`document.querySelector('button[type=submit]').click()`)
}

const SETTINGS = `card "Settings" w:[400px]
  section "Network"
    switch #wifi =on "Wi-Fi" "Join known networks"
    switch #bt "Bluetooth"
    select #dns Automatic | Cloudflare | Quad9 "DNS"
  section "Display"
    slider #scale 80..140 =100 step:10 "Text size {#scale}%"
  section "Danger zone" tone:danger
    row
      text "Erase all content" grow
      button #erase "Erase" tone:danger variant:soft ?erase
  row align:end
    button #reset "Reset" variant:ghost !reset
    button #save "Save" tone:accent !save`

await cdp.send("Page.navigate", { url: HOST })
await cdp.waitFor(`[...document.querySelectorAll('select option')].some((o) => o.textContent === 'render')`, 20000)

// 1. render draws inline
await hostCall("render", { source: SETTINGS, title: "Settings" })
const ctx = await viewCtx()
check("render draws inline in basic-host", !!ctx)
if (!ctx) {
  await shot("basic-host-fail")
  console.log(cdp.logs.join("\n"))
  await close()
  done()
  process.exit(1)
}
await sleep(1500)
const id = await evalIn(ctx, "window.jotView.id")
check("the view got its widget id from the tool result", typeof id === "string", id)
await shot("basic-host-render")

// 2. a real click on !save comes back as a chat message and in events
const saveSel = await evalIn(ctx, `(() => { const b = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Save'); b.id ||= 'jot-test-save'; return '#' + b.id })()`)
messages.length = 0
await click(ctx, saveSel)
await sleep(2500)
const evs = await call("events", { id })
check("!save shows up in events", /!save/.test(evs.text), evs.text)
check("!save comes back to the model as a message (ui/message)", messages.some((m) => m.includes("!save")), messages.join(" | ").slice(0, 300))

// 2b. an agent already blocked in `events` gets the click there, and the chat gets no second copy
const cursor0 = (evs.sc?.events ?? []).at(-1)?.id
messages.length = 0
const waited = call("events", { id, since: cursor0, wait: 20 })
await sleep(800)
await click(ctx, saveSel)
const got = await waited
await sleep(2500)
check("a waiting events call returns the click", /!save/.test(got.text), got.text)
check("…and no chat message duplicates it", !messages.some((m) => m.includes("!save")), messages.join(" | ").slice(0, 300))

// 3. ?erase waits for approve; the agent refuses, then allows
const eraseSel = await evalIn(ctx, `(() => { const b = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Erase'); b.id ||= 'jot-test-erase'; return '#' + b.id })()`)
await click(ctx, eraseSel)
await sleep(2500)
const st = await call("state", { id })
const pend = st.sc?.pending?.[0]
check("?erase waits for the agent", pend?.action === "erase", st.text)
check("the waiting ?action is in the chat with its event id", messages.some((m) => m.includes("?erase") && m.includes(pend?.id ?? "#")))
await shot("basic-host-approval")
const ap = await call("approve", { event: pend?.id, allow: true })
check("approve answers it", /allowed/.test(ap.text), ap.text)
await sleep(2000)
const pend2 = (await call("state", { id })).sc?.pending ?? []
check("nothing waits after approve", pend2.length === 0)

// 4. a person flips a switch: state reaches the server
const wifiSel = await evalIn(ctx, `(() => { const s = document.querySelector('[role=switch], input[type=checkbox]'); s.id ||= 'jot-test-wifi'; return '#' + s.id })()`)
await click(ctx, wifiSel)
await sleep(1500)
const st2 = await call("state", { id })
check("a click on the Wi-Fi switch reaches the agent's state", st2.sc?.state?.wifi === false, JSON.stringify(st2.sc?.state))

// 5. the agent drives it: set state, press a control
await call("update", { id, state: { bt: true, scale: 130 } })
await sleep(2000)
const label = await evalIn(ctx, `document.body.innerText`)
check("update from the agent redraws state (text size 130%)", /130%/.test(label))
const pr = await call("interact", { id, action: "press", target: "save" })
check("interact presses a control in the view", /pressed/.test(pr.text), pr.text)
await sleep(1500)
const evs2 = await call("events", { id })
check("the agent's press fires !save like a click", (evs2.text.match(/!save/g) ?? []).length >= 2, evs2.text)

// 6. a failed block is reported (held as repairing) and fixed with update
const BROKEN = `card "Glow" w:[360px]
  shader h:[160px]
    \`\`\`wgsl
    fn frag(uv: vec2f) -> vec4f {
      let p = centered(uv);
      let r = length(p);
      return vec4f(0.5 + 0.5 * sin(r * 12.0 - u.time), uv.x, uv.y 1.0);
    }
    \`\`\``
const FIXED = BROKEN.replace("uv.y 1.0", "uv.y, 1.0")
messages.length = 0
await hostCall("render", { source: BROKEN, title: "Glow" })
await sleep(800)
const ctx2 = (await viewCtx()) ?? ctx
await sleep(6000)
const gid = await evalIn(ctx2, "window.jotView.id")
const gst = await call("state", { id: gid })
check("the failed WGSL block reaches the agent with its line", /shader at line \d+/.test(gst.text), gst.text)
check("…and the model hears it as a message asking for that block only", messages.some((m) => /failed to run/.test(m) && /shader/.test(m)), messages.join(" | ").slice(0, 300))
await shot("basic-host-repairing")
await call("update", { id: gid, source: FIXED })
let gst2 = await call("state", { id: gid })
for (let i = 0; i < 40 && !/failed blocks: none/.test(gst2.text); i++) {
  await sleep(500)
  gst2 = await call("state", { id: gid })
}
check("after update the block runs clean", /failed blocks: none/.test(gst2.text), gst2.text)
await shot("basic-host-repaired")

console.log(cdp.logs.filter((l) => !/favicon/.test(l)).slice(0, 10).join("\n"))
await agent.close()
await close()
done()
