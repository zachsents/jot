# Use Jot

Use the Jot MCP server to render widgets in Claude conversations. To add Jot to your own system, compile the model output and render the widget. Send user actions back to the model.

## In Claude and other MCP Apps hosts

The `jot` MCP server provides the `render` tool. It also provides `update`, `events`, `approve`, `state`, `interact`, `compile`, `spec` and `preview`. Hosts that support [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) views render widgets inline. In other hosts, `render` opens a live local preview in the browser. The preview supports the same events and approvals.

The server sends user actions and errors to the agent:

- `!action` sends an event. If no client waits on `events`, the server also sends a chat message.
- `?action` requires the agent to call `approve` before the action can proceed.
- If a block fails, the server asks the agent to repair only that block.

### Claude Desktop: chat and the Code tab

Add this entry to `~/Library/Application Support/Claude/claude_desktop_config.json`. Restart Claude after the change.

```json
{
  "mcpServers": {
    "jot": { "command": "npx", "args": ["-y", "-p", "github:zachsents/jot", "jot-mcp"] }
  }
}
```

### Claude Code

Install the plugin for the MCP server and a skill that describes Jot syntax:

```sh
/plugin marketplace add zachsents/jot
/plugin install jot@jot
```

To install only the server, run this command:

```sh
claude mcp add jot -- npx -y -p github:zachsents/jot jot-mcp
```

### Any other MCP client

Start the server over stdio:

```sh
npx -y -p github:zachsents/jot jot-mcp
```

To use Streamable HTTP at `/mcp`, run this command:

```sh
npx -y -p github:zachsents/jot jot-mcp --http 3001
```

To watch a file without an agent, run `jot serve file.jot`. The server renders the widget after each save and prints its events.

### Theming

Jot maps the host’s `theme` and standard style variables to tokens. These variables control colors, fonts, corners, border width and shadows. Jot updates the tokens when the host changes the variables. Missing values use Jot defaults.

[THEMING.md](THEMING.md) lists the Claude Desktop variables and their token mappings. It includes screenshots in light and dark modes. The [gallery](https://jotui.sents.dev/gallery?host=claude) shows every component in several host themes.

### What we tested

We ran manual and scripted checks on a Mac mini.

| Host | Draws inline | Clicks reach the agent | `?approve` | Repair message |
|---|---|---|---|---|
| Claude Desktop, chat | yes | yes, after you approve “jot wants to send Claude a message” once | yes | yes |
| Claude Desktop, Code tab | yes | yes, when you send the draft from the composer | yes | yes |
| MCP Apps basic-host | yes | yes | yes | yes |
| Claude Code CLI (terminal) | no: it opens the browser preview | yes, via `events` | yes | yes |

## In your own system

Your agent loop needs a compiler and a renderer. It also needs a way to send widget events and errors back to the model.

### The packages

The `jot` package on npm belongs to another project. Clone [the repo](https://github.com/zachsents/jot) and use Vite. The renderer loads sandbox workers through Vite’s `?worker` imports.

```sh
git clone https://github.com/zachsents/jot && cd jot && npm install
```

**Compiler** (`src/lang/compile.ts`). Call `init()` once to load the wasm build of the Rust compiler (`compiler/`). You can safely repeat this call. Then call `compile(source, { data, final })` to get `{ ir, report }`. Invalid Jot does not cause an exception. The compiler returns `{ line, level, message }` entries in `report.diagnostics`. Use `toWire(ir)` to convert the IR to JSON.

Native hosts can bypass wasm. In Rust, link the crate directly. In Swift or another language that links C, call the C ABI (`compiler/include/jot.h`). All builds produce identical bytes.

**Renderer** (`src/render/web/index.ts`). Create an instance with `new WebRenderer(element, hooks)`. Call `render(ir)` for each longer prefix of the model stream. The renderer displays every prefix and preserves user input. Use `escapeErrors()` to list current errors. Use `plainState()` to read all `#id` values. Call `destroy()` to release resources.

**Styles** (`src/render/web/styles/base.css`). Jot uses the system light or dark theme. Each token uses the corresponding MCP Apps variable, such as `--color-text-primary`, when the host sets it. See [THEMING.md](THEMING.md).

### The IR

The IR extends A2UI v1.0. In `src/lang/a2ui.ts`, `toA2UI(ir)` returns A2UI messages for the [jotui.sents.dev/catalog/v1.json](https://jotui.sents.dev/catalog/v1.json). Jot retains component names and props from the basic A2UI catalog. A standard A2UI client can render the core of any widget. Clients ignore unsupported fields (`traits`, `events`, `style`, `parts` and escaped code).

Use `fromA2UI(messages)` to convert A2UI messages back to IR for the renderer. See [docs/IR.md](IR.md).

### Events, approvals and state

- `!action` is an after hook. The renderer calls `emit(event)` after a user action. Send the event to the model.
- `?action` is a before hook. The renderer calls `approve(event)` before the action. Ask the model or user for approval. Resolve with `true` to allow the action or `false` to block it.
- Each event contains `{ kind, action, node, type, line, value, item, state, at }`. The `kind` field is `"after"` or `"before"`. The `item` field identifies the source row. The `state` field contains all `#id` values at the time of the event.

### Errors go back to the agent

Escaped blocks can fail at runtime. This applies to WGSL shaders, sandboxed JS, Vega-Lite charts and CSS. On failure, the renderer calls `escapeError({ block, nodeId, line, nodeLine, message })`. The `nodeLine` field identifies the Jot line for the block. The `line` field identifies the line inside the block if the error includes it.

Send the error to the model. Request only the failed blocks in the format `fix <nodeLine>` followed by the corrected fence. Replace each failed block in place. Render the widget again. Do not stream the other blocks again. After 3 failed attempts, stop and show the error.

The repo includes these functions and classes:

- `repairMessage` in `server/repair.ts` creates the repair request.
- `parseFixes` and `spliceFence` in `src/live/session.ts` parse the response and patch the source.
- `LiveSession` in the same file runs the repair loop. `MAX_REPAIRS` limits it to 3 attempts.

[docs/ESCAPES.md](ESCAPES.md) describes each block’s runtime and failure modes.

### A minimal host

This is `examples/integrate/host.ts`. It runs without changes. Run `npx vite`. Open `/examples/integrate/`.

```ts
// Compile and render Jot. Send events and errors to the agent.
import "../../src/render/web/styles/base.css"
import { init, compile } from "../../src/lang/compile"
import { WebRenderer } from "../../src/render/web"
import { agent } from "./agent" // your transport: send(msg), ask(msg) => Promise<boolean>

await init() // Load the wasm compiler once.

const renderer = new WebRenderer(document.querySelector<HTMLElement>("#widget")!, {
  // !action sends the value, list item and widget state after a user action.
  emit: ({ action, value, item, state }) => agent.send({ event: action, value, item, state }),
  // ?action requires approval. true permits the action. false blocks it.
  approve: ({ action, value, state }) => agent.ask({ approve: action, value, state }),
  // Ask the agent to repair only the escaped block that failed.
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

In your app, change the imports to use your clone. Give the model [the one-page spec](SPEC.md). The MCP server’s `spec` tool returns the same text.
