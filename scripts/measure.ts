// Measures the same widget three ways with real tokenizers and writes src/data/measured.json.
//   o200k_base: js-tiktoken, locally.
//   Claude: the Messages API's usage.input_tokens for the text, minus the same request without it
//           (via the Vercel AI Gateway; its count_tokens endpoint only estimates, so it isn't used).
// Run: AI_GATEWAY_API_KEY=… bun scripts/measure.ts
import { readFileSync, writeFileSync } from "node:fs"
import { Tiktoken } from "js-tiktoken/lite"
import o200k from "js-tiktoken/ranks/o200k_base"
import { compile, toWire } from "../src/lang/compile"
import { DATA } from "../src/examples/data"

export const CLAUDE_MODEL = "anthropic/claude-sonnet-5.5"
const enc = new Tiktoken(o200k)
const root = new URL("..", import.meta.url).pathname
const ids = ["stays", "settings", "todo", "print", "shader", "doodle"]
const datasets: Record<string, Record<string, unknown[]>> = { stays: { stays: DATA.stays }, todo: { todos: DATA.todos }, print: { temps: DATA.temps } }

async function claudeInput(content: string): Promise<number> {
  const key = process.env.AI_GATEWAY_API_KEY
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch("https://ai-gateway.vercel.sh/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: 1, messages: [{ role: "user", content }] }),
    })
    if (r.ok) return (await r.json()).usage.input_tokens
    await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)))
  }
  throw new Error("gateway failed")
}
const PREFIX = "Count this:\n"
let base = 0
async function claude(text: string) {
  if (!process.env.AI_GATEWAY_API_KEY) return undefined
  if (!base) base = await claudeInput(PREFIX)
  return (await claudeInput(PREFIX + text)) - base
}

export async function counts(text: string, opts: { claude?: boolean } = {}) {
  return { claude: opts.claude === false ? undefined : await claude(text), o200k: enc.encode(text).length, chars: text.length }
}

if (import.meta.main) {
  const out: any = {
    measuredAt: new Date().toISOString(),
    tokenizers: {
      claude: { label: `Claude tokenizer (${CLAUDE_MODEL.split("/")[1]}, Messages API usage.input_tokens)`, model: CLAUDE_MODEL },
      o200k: { label: "o200k_base tokenizer (tiktoken)" },
    },
    examples: {},
    splits: {},
  }
  for (const id of ids) {
    const sh = readFileSync(`${root}src/examples/${id}.ui`, "utf8")
    const jsx = readFileSync(`${root}src/examples/jsx/${id}.jsx`, "utf8")
    const json = JSON.stringify(toWire(compile(sh, { data: datasets[id] }).ir))
    out.examples[id] = { shorthand: await counts(sh), jsx: await counts(jsx), json: await counts(json) }
    // replay chunks: the source cut at real o200k token boundaries
    out.splits[id] = enc.encode(sh).map((t) => enc.decode([t]))
    if (out.splits[id].join("") !== sh) delete out.splits[id]
    console.log(id, JSON.stringify(out.examples[id]))
  }
  writeFileSync(`${root}src/data/measured.json`, JSON.stringify(out, null, 1))
}
