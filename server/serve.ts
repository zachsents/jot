// A tiny static server for the built site, plus the live-mode model proxy and token counts.
// The model key never reaches the browser.
import { readFileSync, existsSync, statSync } from "node:fs"
import { join, normalize } from "node:path"
import { counts } from "../scripts/measure"
import { findKey, passOk, streamModel, systemPrompt, DEFAULT_MODEL, type GenerateBody } from "./generate"

const PORT = Number(process.env.PORT ?? 4795)
const root = new URL("..", import.meta.url).pathname
const dist = join(root, "dist")
const read = (p: string) => (existsSync(join(root, p)) ? readFileSync(join(root, p), "utf8") : "")
const SYSTEM = () => systemPrompt(read("docs/SPEC.md"), read("docs/ESCAPES.md"), [read("src/examples/todo.ui"), read("src/examples/shader.ui")])
const { key, reason } = await findKey()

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
  if (!passOk(req)) return new Response("live mode here takes a passcode, and that one didn't match", { status: 401 })
  const body = (await req.json().catch(() => ({}))) as GenerateBody
  try {
    const stream = await streamModel(key, SYSTEM(), body, req.signal)
    return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } })
  } catch (e) {
    return new Response(String((e as Error).message), { status: 502 })
  }
}

Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  idleTimeout: 240,
  async fetch(req) {
    const url = new URL(req.url)
    if (url.pathname === "/api/health") return Response.json(key ? { live: true, locked: !passOk(req), model: DEFAULT_MODEL } : { live: false, reason })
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
console.log(`jot on http://127.0.0.1:${PORT} (live mode ${key ? "on" : "off"})`)
