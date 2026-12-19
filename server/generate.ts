// The live-mode model call, shared by the local server, the hosted function and the MCP server:
// Claude through the Vercel AI Gateway (Anthropic Messages API), streamed back as plain text.
import { repairMessage, type EscapeErr } from "./repair"

export const MODELS = ["anthropic/claude-sonnet-5.5", "anthropic/claude-opus-5.5", "anthropic/claude-haiku-5.5"]
export const DEFAULT_MODEL = "anthropic/claude-sonnet-5.5"

export interface GenerateBody {
  prompt?: string
  model?: string
  previous?: string
  errors?: EscapeErr[]
}

/** The system prompt: the one-page spec, the vocabulary, the escape contracts, two examples, the rules. */
export function systemPrompt(spec: string, escapes: string, examples: string[]) {
  return `You write UI in Jot, a terse UI language, instead of HTML, JSX or MDX. Here is its complete spec and vocabulary:

${spec}

${escapes}

Examples:

${examples.join("\n\n")}

Rules for your answer:
- Output only Jot: no prose, no markdown fence around the whole answer. Start with the root element (usually \`card "Title" w:[420px]\`).
- Use only the vocabulary in the spec. Prefer components and +behaviors; use fences (wgsl, js, vega-lite, css) only when the widget needs them, and keep them short.
- There is no host data in live mode: if a list, table or chart needs rows, add a \`data @name\` line with a short JSON fence FIRST, before the elements that use it, so the widget renders as it streams.
- Keep it to roughly 10 to 40 lines, unless asked for something big.
- Every fence must run first time: follow the escape contracts exactly (the WGSL harness and its types, the canvas API's real functions, strict JSON for Vega-Lite). A block that fails comes back to you as a \`ui.escape_error\` to fix.`
}

/** Stream a model turn as text. Throws with the gateway's message when the call fails. */
export async function streamModel(key: string, system: string, body: GenerateBody, signal?: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  const prompt = String(body.prompt ?? "").slice(0, 4000)
  if (!prompt) throw new Error("empty prompt")
  const model = MODELS.includes(String(body.model)) ? String(body.model) : DEFAULT_MODEL
  const messages: { role: "user" | "assistant"; content: string }[] = [{ role: "user", content: prompt }]
  if (typeof body.previous === "string" && body.previous.trim() && Array.isArray(body.errors) && body.errors.length) {
    messages.push({ role: "assistant", content: body.previous.slice(0, 60000) }, { role: "user", content: repairMessage(body.errors) })
  }
  const upstream = await fetch("https://ai-gateway.vercel.sh/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 12000, stream: true, system, messages }),
    signal,
  })
  if (!upstream.ok || !upstream.body) throw new Error(`model call failed: ${upstream.status} ${(await upstream.text()).slice(0, 400)}`)
  const reader = upstream.body.getReader()
  const dec = new TextDecoder()
  const enc = new TextEncoder()
  let buf = ""
  let raw = ""
  let sent = false
  return new ReadableStream({
    async pull(ctrl) {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) {
          // an empty answer is worth a log line: the client retries it once, but why it happened shows here
          if (!sent) console.error(`[generate] ${model}: the stream ended with no text: ${raw.slice(0, 400)}`)
          ctrl.close()
          return
        }
        const piece = dec.decode(value, { stream: true })
        if (raw.length < 400) raw += piece
        buf += piece
        let out = ""
        let i: number
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim()
          buf = buf.slice(i + 1)
          if (!line.startsWith("data:")) continue
          try {
            const ev = JSON.parse(line.slice(5))
            if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") out += ev.delta.text
            if (ev.type === "error") throw new Error(ev.error?.message ?? "model error")
          } catch (e) {
            if ((e as Error).message && !(e instanceof SyntaxError)) throw e
          }
        }
        if (out) {
          sent = true
          ctrl.enqueue(enc.encode(out))
          return
        }
      }
    },
    cancel() {
      reader.cancel()
    },
  })
}

/** Live mode can sit behind a passcode (JOT_LIVE_PASSCODE), sent as x-jot-pass. True when the request may call the model. */
export function passOk(req: Request) {
  const want = process.env.JOT_LIVE_PASSCODE
  if (!want) return true
  const got = req.headers.get("x-jot-pass") ?? ""
  if (got.length !== want.length) return false
  let diff = 0
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i)
  return diff === 0
}

/** The gateway key: this process's env, else the one the Switch core on this Mac runs with. */
export async function findKey(): Promise<{ key?: string; reason?: string }> {
  if (process.env.AI_GATEWAY_API_KEY) return { key: process.env.AI_GATEWAY_API_KEY }
  try {
    const { existsSync } = await import("node:fs")
    const { spawnSync } = await import("node:child_process")
    const plist = `${process.env.HOME ?? ""}/Library/LaunchAgents/ax.switch.core.plist`
    if (existsSync(plist)) {
      const r = spawnSync("/usr/bin/plutil", ["-extract", "EnvironmentVariables.AI_GATEWAY_API_KEY", "raw", plist], { encoding: "utf8" })
      if (r.status === 0 && r.stdout.trim()) return { key: r.stdout.trim() }
    }
  } catch {}
  return { reason: "no Claude key on this server (AI_GATEWAY_API_KEY isn't set)" }
}
