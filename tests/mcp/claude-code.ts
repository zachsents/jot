// Claude Code (the CLI, headless) with the jot plugin: it learns Jot from the skill, draws a widget with
// the plugin's MCP server, and waits for what a person does in the live preview. This script plays the
// person: it opens the preview link in headless Chrome and clicks.
import { spawn } from "node:child_process"
import { mkdirSync } from "node:fs"
import { launchChrome } from "../../scripts/chrome"
import { check, done } from "../web/assert"

const PORT = 4850
const OUT = new URL("../../docs/media/mcp/", import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const root = new URL("../..", import.meta.url).pathname
const prompt = `Use Jot (the jot skill and the jot MCP tools) to draw a small to-do widget: a card titled "Today" with three tasks (each a checkbox and its title), a "Done" button with !done and a "Clear all" button with ?clear. Then call the jot events tool with wait 60, and keep calling it (wait 60) until you have seen both !done and ?clear; approve the ?clear with allow true. Finally reply with one line per event you saw.`
const claude = spawn("claude", ["-p", prompt, "--plugin-dir", root, "--allowedTools", "mcp__plugin_jot_jot", "mcp__jot", "Skill", "--output-format", "stream-json", "--verbose", "--max-budget-usd", "2"], {
  cwd: process.env.HOME + "/scratch/task-e9ade727d3a3",
  env: { ...process.env, JOT_OPEN: "0", JOT_PORT: String(PORT) },
  stdio: ["ignore", "pipe", "pipe"],
})
const tools: string[] = []
let result = ""
let buf = ""
claude.stdout.on("data", (c) => {
  buf += c
  let i: number
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i)
    buf = buf.slice(i + 1)
    try {
      const m = JSON.parse(line)
      for (const b of m.message?.content ?? []) if (b.type === "tool_use") tools.push(`${b.name} ${JSON.stringify(b.input).slice(0, 120)}`)
      if (m.type === "result") result = m.result ?? ""
    } catch {}
  }
})
claude.stderr.on("data", (c) => process.stderr.write(c))
const exited = new Promise<number>((r) => claude.on("exit", (code) => r(code ?? 1)))

// the person: wait for the widget, then click
const base = `http://127.0.0.1:${PORT}`
let id = ""
for (let i = 0; i < 240 && !id; i++) {
  await Bun.sleep(1000)
  try {
    const r = await fetch(`${base}/api/w/w1`)
    if (r.ok) id = "w1"
  } catch {}
}
check("Claude Code drew a widget with the jot plugin", !!id, tools.join(" | "))
if (id) {
  const { cdp, close } = await launchChrome({ width: 900, height: 700 })
  await cdp.send("Page.enable")
  await cdp.send("Runtime.enable")
  await cdp.send("Page.navigate", { url: `${base}/w/${id}` })
  await cdp.waitFor("!!window.jotView && !!document.querySelector('#stage button')", 20000)
  await Bun.sleep(1500)
  const shot = async (name: string) => Bun.write(`${OUT}${name}.png`, Buffer.from((await cdp.send("Page.captureScreenshot", { format: "png" })).data, "base64"))
  await shot("claude-code-preview")
  const click = async (label: string) => {
    const p = await cdp.eval(`(() => { const b = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
    if (!p) return false
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await cdp.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", clickCount: 1 })
    return true
  }
  // tick the first task, then press Done and Clear all
  const box = await cdp.eval(`(() => { const b = document.querySelector('[role=checkbox], input[type=checkbox], ui-checkbox'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  if (box) for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await cdp.send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 })
  check("the preview has a Done button", await click("Done"))
  await Bun.sleep(1500)
  check("the preview has a Clear all button", await click("Clear all"))
  await cdp.waitFor("document.getElementById('bar').textContent.includes('allowed')", 120000)
  const bar = await cdp.eval("document.getElementById('bar').textContent")
  check("Claude approved ?clear from the terminal and the preview let it through", /allowed/.test(bar), bar)
  await shot("claude-code-approved")
  await close()
}
const code = await Promise.race([exited, Bun.sleep(240000).then(() => -1)])
if (code === -1) claude.kill()
console.log("tools:", tools.join("\n  "))
console.log("result:", result)
check("Claude Code read the events back (its reply names !done and ?clear)", /done/i.test(result) && /clear/i.test(result), result.slice(0, 300))
done()
