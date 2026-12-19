// server/repair.ts
function repairMessage(errors) {
  const parts = errors.slice(0, 8).map((e) => {
    const head = JSON.stringify({ event: "ui.escape_error", block: e.block, nodeId: e.nodeId, line: e.line, nodeLine: e.nodeLine, message: String(e.message ?? "").slice(0, 600) });
    const src = typeof e.source === "string" && e.source ? `
${e.source.slice(0, 6000).split(`
`).map((l, i) => `${String(i + 1).padStart(3)}| ${l}`).join(`
`)}` : "";
    return head + src;
  });
  return `The widget rendered, but these escaped blocks failed in the browser:

${parts.join(`

`)}

Fix only those blocks. Answer with nothing but, for each broken block, a line \`fix <nodeLine>\` followed by the whole corrected fence (opening \`\`\`lang line, the code, closing \`\`\`), for example:

fix 12
\`\`\`wgsl
fn frag(uv: vec2f) -> vec4f { return vec4f(uv, 0.5, 1.0); }
\`\`\`

Check the escape contracts: WGSL types and reserved names, the canvas API's real functions, strict JSON for Vega-Lite. No prose.`;
}

// server/generate.ts
var MODELS = ["anthropic/claude-sonnet-5.5", "anthropic/claude-opus-5.5", "anthropic/claude-haiku-5.5"];
var DEFAULT_MODEL = "anthropic/claude-sonnet-5.5";
function systemPrompt(spec, escapes, examples) {
  return `You write UI in Jot, a terse UI language, instead of HTML, JSX or MDX. Here is its complete spec and vocabulary:

${spec}

${escapes}

Examples:

${examples.join(`

`)}

Rules for your answer:
- Output only Jot: no prose, no markdown fence around the whole answer. Start with the root element (usually \`card "Title" w:[420px]\`).
- Use only the vocabulary in the spec. Prefer components and +behaviors; use fences (wgsl, js, vega-lite, css) only when the widget needs them, and keep them short.
- There is no host data in live mode: if a list, table or chart needs rows, add a \`data @name\` line with a short JSON fence FIRST, before the elements that use it, so the widget renders as it streams.
- Keep it to roughly 10 to 40 lines, unless asked for something big.
- Every fence must run first time: follow the escape contracts exactly (the WGSL harness and its types, the canvas API's real functions, strict JSON for Vega-Lite). A block that fails comes back to you as a \`ui.escape_error\` to fix.`;
}
async function streamModel(key, system, body, signal) {
  const prompt = String(body.prompt ?? "").slice(0, 4000);
  if (!prompt)
    throw new Error("empty prompt");
  const model = MODELS.includes(String(body.model)) ? String(body.model) : DEFAULT_MODEL;
  const messages = [{ role: "user", content: prompt }];
  if (typeof body.previous === "string" && body.previous.trim() && Array.isArray(body.errors) && body.errors.length) {
    messages.push({ role: "assistant", content: body.previous.slice(0, 60000) }, { role: "user", content: repairMessage(body.errors) });
  }
  const upstream = await fetch("https://ai-gateway.vercel.sh/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 12000, stream: true, system, messages }),
    signal
  });
  if (!upstream.ok || !upstream.body)
    throw new Error(`model call failed: ${upstream.status} ${(await upstream.text()).slice(0, 400)}`);
  const reader = upstream.body.getReader();
  const dec = new TextDecoder;
  const enc = new TextEncoder;
  let buf = "";
  let raw = "";
  let sent = false;
  return new ReadableStream({
    async pull(ctrl) {
      for (;; ) {
        const { value, done } = await reader.read();
        if (done) {
          if (!sent)
            console.error(`[generate] ${model}: the stream ended with no text: ${raw.slice(0, 400)}`);
          ctrl.close();
          return;
        }
        const piece = dec.decode(value, { stream: true });
        if (raw.length < 400)
          raw += piece;
        buf += piece;
        let out = "";
        let i;
        while ((i = buf.indexOf(`
`)) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line.startsWith("data:"))
            continue;
          try {
            const ev = JSON.parse(line.slice(5));
            if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta")
              out += ev.delta.text;
            if (ev.type === "error")
              throw new Error(ev.error?.message ?? "model error");
          } catch (e) {
            if (e.message && !(e instanceof SyntaxError))
              throw e;
          }
        }
        if (out) {
          sent = true;
          ctrl.enqueue(enc.encode(out));
          return;
        }
      }
    },
    cancel() {
      reader.cancel();
    }
  });
}
function passOk(req) {
  const want = process.env.JOT_LIVE_PASSCODE;
  if (!want)
    return true;
  const got = req.headers.get("x-jot-pass") ?? "";
  if (got.length !== want.length)
    return false;
  let diff = 0;
  for (let i = 0;i < want.length; i++)
    diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

// server/hosted/_shared.ts
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
var read = (p) => {
  const f = join(process.cwd(), p);
  return existsSync(f) ? readFileSync(f, "utf8") : "";
};
var system;
var SYSTEM = () => system ??= systemPrompt(read("docs/SPEC.md"), read("docs/ESCAPES.md"), [read("src/examples/todo.ui"), read("src/examples/shader.ui")]);

// server/hosted/generate.ts
var config = { maxDuration: 300 };
async function POST(req) {
  const key = process.env.AI_GATEWAY_API_KEY;
  if (!key)
    return new Response("this deployment has no model key", { status: 503 });
  if (!passOk(req))
    return new Response("live mode here takes a passcode, and that one didn't match", { status: 401 });
  const body = await req.json().catch(() => ({}));
  try {
    const stream = await streamModel(key, SYSTEM(), body, req.signal);
    return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
  } catch (e) {
    return new Response(String(e.message), { status: 502 });
  }
}
export {
  POST,
  config
};
