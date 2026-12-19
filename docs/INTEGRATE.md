# Use Jot

Two ways in. Use it where you already talk to Claude: the Jot MCP server draws widgets right in the conversation. Or support it in a system of your own: compile what the model writes, draw it, and send what people do back to the model.

## In Claude and other MCP Apps hosts

The `jot` MCP server gives the agent a `render` tool and the tools around it: `update`, `events`, `approve`, `state`, `interact`, `compile`, `spec` and `preview`. In a host that runs [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) views, the widget draws inline. Everywhere else, `render` opens a live local preview in the browser, with the same events and approvals.

What people do comes back to the agent:

- a `!action` arrives as an event, and as a chat message when nothing is waiting on `events`;
- a `?action` waits until the agent calls `approve`;
- a block that fails arrives as a message asking to fix just that block.

### Claude Desktop: chat and the Code tab

Add this to `~/Library/Application Support/Claude/claude_desktop_config.json`, then restart Claude:

```json
{
  "mcpServers": {
    "jot": { "command": "npx", "args": ["-y", "-p", "github:zachsents/jot", "jot-mcp"] }
  }
}
```

### Claude Code

The plugin is the MCP server plus a skill that teaches the syntax:

```sh
/plugin marketplace add zachsents/jot
/plugin install jot@jot
```

Or just the server:

```sh
claude mcp add jot -- npx -y -p github:zachsents/jot jot-mcp
```

### Any other MCP client

Over stdio:

```sh
npx -y -p github:zachsents/jot jot-mcp
```

Over Streamable HTTP, at `/mcp`:

```sh
npx -y -p github:zachsents/jot jot-mcp --http 3001
```

To watch a file without an agent, `jot serve file.jot` redraws it on every save and prints what the widget sends.

### Theming

The view follows its host's look: the host's `theme` and standard style variables (colors, fonts, corners, border width, shadows) become Jot's tokens, with Jot's own look wherever the host gives none, and again whenever the host changes them. What Claude Desktop sends, which token takes which variable, and screenshots in light and dark: [THEMING.md](THEMING.md). The [gallery](https://jotui.sents.dev/gallery?host=claude) shows every component under a few host themes.

### What we tested

On a Mac mini, by hand and with scripted checks:

| Host | Draws inline | Clicks reach the agent | `?approve` | Repair message |
|---|---|---|---|---|
| Claude Desktop, chat | yes | yes, after a one-time "jot wants to send Claude a message" consent | yes | yes |
| Claude Desktop, Code tab | yes | yes, drafted into the composer for you to send | yes | yes |
| MCP Apps basic-host | yes | yes | yes | yes |
| Claude Code CLI (terminal) | no: it opens the browser preview | yes, via `events` | yes | yes |

## In your own system

If you run your own agent loop, you need four things: the compiler, the renderer, a way to send the widget's events to the model, and a way to send its errors back.

### The packages

Jot isn't on npm (`jot` there is someone else's package). Use it from a clone of [the repo](https://github.com/zachsents/jot), with Vite: the renderer loads its sandbox workers through Vite's `?worker` imports.

```sh
git clone https://github.com/zachsents/jot && cd jot && npm install
```

- **Compiler**: `src/lang/compile.ts`. `init()` once, then `compile(source, { data, final })` returns `{ ir, report }`. It's the Rust compiler (`compiler/`) as wasm, so `init()` loads it; it's safe to call more than once. Compiling never throws on bad Jot: problems come back in `report.diagnostics` as `{ line, level, message }`. `toWire(ir)` is the IR as JSON. A native host can skip the wasm: link the crate from Rust, or call its C ABI (`compiler/include/jot.h`) from Swift or anything that links C. Every way gives the same bytes.
- **Renderer**: `src/render/web/index.ts`. `new WebRenderer(element, hooks)`, then `render(ir)`. Call `render` again with each longer prefix while the model streams: every prefix renders, and what people already set is kept. `escapeErrors()` lists what's broken now, `plainState()` reads every `#id`, `destroy()` cleans up.
- **Styles**: `src/render/web/styles/base.css`, light and dark from the system. Every token takes the MCP Apps host's standard variable where one is set (`--color-text-primary` and the rest), so a widget picks up its host's look: see [THEMING.md](THEMING.md).

### The IR

The IR is A2UI v1.0 plus a few fields. `toA2UI(ir)` in `src/lang/a2ui.ts` gives the A2UI messages, with the catalog at [jotui.sents.dev/catalog/v1.json](https://jotui.sents.dev/catalog/v1.json). Components that exist in A2UI's basic catalog keep its names and props, so a plain A2UI client draws the core of any widget. The extra fields (`traits`, `events`, `style`, `parts`, and escaped code) are ignored by clients that don't know them. `fromA2UI(messages)` turns A2UI back into IR for the renderer. The details are in [docs/IR.md](IR.md).

### Events, approvals and state

- `!action` is an after hook. Once a person acts, the renderer calls `emit(event)`. Send it to the model.
- `?action` is a before hook. The renderer calls `approve(event)` and waits. Ask the model (or the person), and resolve `true` to let it happen or `false` to stop it.
- Every event carries `{ kind, action, node, type, line, value, item, state, at }`. `kind` is `"after"` or `"before"`, `item` is the list row it came from, and `state` is every `#id`'s value at that moment.

### Errors go back to the agent

Escaped blocks (WGSL shaders, sandboxed JS, Vega-Lite charts, CSS) only fail for real when they run. When one does, the renderer calls `escapeError({ block, nodeId, line, nodeLine, message })`: `nodeLine` is the Jot line that owns the block, and `line` is the line inside it, when the error says.

Send that to the model and ask for only the broken blocks back, as `fix <nodeLine>` followed by the corrected fence. Splice them in and render again; the rest of the widget never re-streams. Stop after 3 tries and show the error.

The repo has each piece:

- `repairMessage` in `server/repair.ts` writes the turn;
- `parseFixes` and `spliceFence` in `src/live/session.ts` read the answer and patch the source;
- `LiveSession` in the same file runs the whole loop, capped at `MAX_REPAIRS` (3).

What each block runs inside, and how it fails, is in [docs/ESCAPES.md](ESCAPES.md).

### A minimal host

This is `examples/integrate/host.ts`. It runs as is: `npx vite`, then open `/examples/integrate/`.

```ts
// A host for Jot: compile what the agent wrote, draw it, send back what people do and break.
import "../../src/render/web/styles/base.css"
import { init, compile } from "../../src/lang/compile"
import { WebRenderer } from "../../src/render/web"
import { agent } from "./agent" // your transport: send(msg), ask(msg) => Promise<boolean>

await init() // the compiler ships as wasm: load it once

const renderer = new WebRenderer(document.querySelector<HTMLElement>("#widget")!, {
  // !action, after a person acts: the value, the list item and the widget's state
  emit: ({ action, value, item, state }) => agent.send({ event: action, value, item, state }),
  // ?action: the widget waits. true lets it happen, false stops it.
  approve: ({ action, value, state }) => agent.ask({ approve: action, value, state }),
  // an escaped block failed in the real render: the agent fixes just that block
  escapeError: ({ block, nodeId, nodeLine, message }) =>
    agent.send({ block, nodeId, line: nodeLine, message }),
})

export function show(source: string, data: Record<string, unknown[]> = {}) {
  const { ir, report } = compile(source, { data, final: true })
  for (const { level, line, message } of report.diagnostics)
    if (level === "warn") agent.send({ line, message })
  renderer.render(ir)
}
```

In your own app, point the imports at your clone. For the model's side, give it [the spec](SPEC.md): it's one page, and the MCP server's `spec` tool returns the same text.
