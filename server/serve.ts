// A tiny static server for the built demo, plus the live-mode model proxy.
// The model key never reaches the browser.
import { readFileSync, existsSync, statSync } from "node:fs"
import { join, normalize } from "node:path"
import { spawnSync } from "node:child_process"
import { counts } from "../scripts/measure"
import { repairMessage, type EscapeErr } from "./repair"

const PORT = Number(process.env.PORT ?? 4795)
const root = new URL("..", import.meta.url).pathname
const dist = join(root, "dist")
const SPEC = readFileSync(join(root, "docs/SPEC.md"), "utf8")
const EXAMPLE_A = readFileSync(join(root, "src/examples/todo.ui"), "utf8")
const EXAMPLE_B = readFileSync(join(root, "src/examples/shader.ui"), "utf8")
const ESCAPES = readFileSync(join(root, "docs/ESCAPES.md"), "utf8")
const MODELS = new Set(["anthropic/claude-sonnet-5.5", "anthropic/claude-haiku-5.5", "anthropic/claude-opus-5.5"])

/** The key: this process's env, else the one the Switch core on this Mac already runs with. */
function findKey(): { key?: string; reason?: string } {
  if (process.env.AI_GATEWAY_API_KEY) return { key: process.env.AI_GATEWAY_API_KEY }
  const plist = join(process.env.HOME ?? "", "Library/LaunchAgents/ax.switch.core.plist")
  if (existsSync(plist)) {
    const r = spawnSync("/usr/bin/plutil", ["-extract", "EnvironmentVariables.AI_GATEWAY_API_KEY", "raw", plist], { encoding: "utf8" })
    if (r.status === 0 && r.stdout.trim()) return { key: r.stdout.trim() }
  }
  return { reason: "no Claude key on this server (AI_GATEWAY_API_KEY isn't set)" }
}
const { key, reason } = findKey()
if (key) process.env.AI_GATEWAY_API_KEY = key

const SYSTEM = `You write UI in a terse shorthand instead of HTML, JSX or MDX. Here is its complete spec:

${SPEC}

${ESCAPES}

Two more examples:

${EXAMPLE_A}

${EXAMPLE_B}

Rules for your answer:
- Output only shorthand: no prose, no markdown fence around the whole answer. Start with the root element (usually \`card "Title" w:[420px]\`).
- Use only the vocabulary in the spec. Prefer components and +behaviors; use fences (wgsl, js, vega-lite, css) only when the widget needs them, and keep them short.
- There is no host data in live mode: if a list or chart needs rows, add a \`data @name\` line with a short JSON fence FIRST, before the elements that use it, so the widget renders as it streams.
- Keep it to roughly 10 to 30 lines, unless asked for something big.
- Every fence must run first time: follow the escape contracts above exactly (the WGSL harness and its types, the canvas API's real functions, strict JSON for Vega-Lite). A block that fails comes back to you as a \`ui.escape_error\` to fix.`

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
  ".woff2": "font/woff2",
}

async function generate(req: Request): Promise<Response> {
  if (!key) return new Response(reason, { status: 503 })
  const body = (await req.json().catch(() => ({}))) as { prompt?: string; model?: string; previous?: string; errors?: EscapeErr[] }
  const prompt = String(body.prompt ?? "").slice(0, 2000)
  if (!prompt) return new Response("empty prompt", { status: 400 })
  const model = MODELS.has(String(body.model)) ? String(body.model) : "anthropic/claude-sonnet-5.5"
  // a repair turn: the widget it wrote, then the escaped blocks that failed in the render
  const messages: { role: "user" | "assistant"; content: string }[] = [{ role: "user", content: prompt }]
  if (typeof body.previous === "string" && body.previous.trim() && Array.isArray(body.errors) && body.errors.length) {
    messages.push({ role: "assistant", content: body.previous.slice(0, 40000) }, { role: "user", content: repairMessage(body.errors) })
  }
  const upstream = await fetch("https://ai-gateway.vercel.sh/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 8000, stream: true, system: SYSTEM, messages }),
  })
  if (!upstream.ok || !upstream.body) return new Response(`model call failed: ${upstream.status} ${await upstream.text()}`, { status: 502 })
  const reader = upstream.body.getReader()
  const dec = new TextDecoder()
  const enc = new TextEncoder()
  let buf = ""
  const stream = new ReadableStream({
    async pull(ctrl) {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) {
          ctrl.close()
          return
        }
        buf += dec.decode(value, { stream: true })
        let out = ""
        let i: number
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim()
          buf = buf.slice(i + 1)
          if (!line.startsWith("data:")) continue
          try {
            const ev = JSON.parse(line.slice(5))
            if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") out += ev.delta.text
          } catch {}
        }
        if (out) {
          ctrl.enqueue(enc.encode(out))
          return
        }
      }
    },
    cancel() {
      reader.cancel()
    },
  })
  return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } })
}

Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  idleTimeout: 240,
  async fetch(req) {
    const url = new URL(req.url)
    if (url.pathname === "/api/health") return Response.json(key ? { live: true, model: "anthropic/claude-sonnet-5.5" } : { live: false, reason })
    if (url.pathname === "/api/generate" && req.method === "POST") return generate(req)
    if (url.pathname === "/api/count" && req.method === "POST") {
      const { texts } = (await req.json()) as { texts: Record<string, string> }
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(texts ?? {}).slice(0, 4)) out[k] = await counts(String(v).slice(0, 20000)).catch(() => null)
      return Response.json(out)
    }
    let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "")
    let file = join(dist, p)
    if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, "index.html")
    const ext = file.slice(file.lastIndexOf("."))
    const immutable = file.includes("/assets/")
    return new Response(Bun.file(file), {
      headers: {
        "content-type": TYPES[ext] ?? "application/octet-stream",
        "cache-control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
      },
    })
  },
})
console.log(`ui-shorthand on http://127.0.0.1:${PORT} (live mode ${key ? "on" : "off"})`)
