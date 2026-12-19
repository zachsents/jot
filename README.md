# Jot

**You jot, it renders.** Jot is a terse UI language an agent writes instead of HTML, JSX or MDX. Nouns are components. Verbs are [UI SDK](https://ui-sdk.dev) behaviors, written as stackable `+traits`. It compiles to a platform-neutral IR, A2UI v1.0 plus a few fields, which the web draws today and gpui (Mac) and SwiftUI (iPhone) are built to draw natively.

- Live site: **[jotui.sents.dev](https://jotui.sents.dev)**. It has a streaming split view, a gallery of every component, live mode, the benchmark and the spec.
- [Why it exists](https://jotui.sents.dev/#/why), in four short paragraphs.
- [The spec](docs/SPEC.md) is one page with a frozen grammar. It's followed by the vocabulary, generated from the source.

```jot
card "Launch checklist" w:[420px]
  input #draft "Add a task…" !add
  list @todos +sortable +typeahead +roving
    row gap:2
      checkbox ^done
      text ^title grow
    > item :checked tone:muted
  button "Ship it" tone:accent ?ship
```

That's a card with a text field, and a list you can reorder by drag or keyboard, jump through by typing and walk with the arrow keys. Checked rows dim, and the button waits for the agent's OK before it fires.

## The numbers

The benchmark covers 15 widgets: settings, todo, signup, checkout, onboarding, data table, dashboard, analytics, calendar, pricing, chat, product card, file browser, kanban and music player. Each one is written three ways: Jot, hand-written React/JSX, and the A2UI JSON it compiles to. Counts use Claude's own tokenizer (Messages API `usage.input_tokens`, claude-sonnet-5.5), with o200k_base as a cross-check.

| | Jot | JSX | A2UI JSON | saved vs JSX | saved vs A2UI |
|---|---:|---:|---:|---:|---:|
| Claude tokens | 7,497 | 25,703 | 20,209 | **71%** | **63%** |
| o200k tokens | 5,411 | 16,841 | 13,187 | 68% | 59% |

The JSX baselines are hand-written (idiomatic React with shadcn, dnd-kit, tanstack and friends), so they're a fair guess at what a model writes, not a measurement of one. The full results, per scenario, with render, behavior, stress and accessibility checks, are in [bench/results/latest.md](bench/results/latest.md) ([json](bench/results/latest.json)).

## What's in it

- **107 components**:
  - layout, content, forms, lists, overlays and data (table, charts, timeline, calendar, tree);
  - media;
  - graphics (shader, canvas).
- **38 behaviors**:
  - group behaviors (roving, typeahead, sortable, select, multiselect, grid, spatial, transfer, lasso, virtual, stick, wheel, swipe, editable, recover, autoscroll);
  - element behaviors (dismissable, trap, float, movable, resizable, hold, repeat, pan, connect, drag, fling, shortcut, history, undo, persist, announce, findable, collapse and more).

  All are built on `@ui-sdk/core`, and all stack on one list. The full list with what each draws on gpui and SwiftUI is in the [spec](docs/SPEC.md).
- **Escapes**: when the vocabulary runs out, the agent writes a fenced block in a language it already knows.
  - WGSL shaders
  - sandboxed JS logic and canvas: QuickJS compiled to wasm, given only the capabilities it's handed
  - Vega-Lite charts
  - scoped CSS
  - sanitized HTML
  - raw IR JSON
- **Errors go back to the agent.** A block that fails in the real render reports `{block, nodeId, line, nodeLine, message}`:
  - a shader that won't compile or paints one flat color;
  - a script that throws, even later in a click handler;
  - a chart that draws nothing;
  - CSS the browser drops.

  Live mode repairs only the broken blocks, at most 3 times, with a quiet "fixing" state.
- **The IR** is A2UI v1.0 plus `traits`, `events`, `style`, `parts` and escape fields; see [docs/IR.md](docs/IR.md). The compiler reports, per subtree, what degrades on gpui and SwiftUI.

## Use it from Claude

`jot-mcp` is an MCP server with:
- `render`;
- tools for everything the UI does: `update`, `events`, `approve`, `state`, `interact`, `compile`, `spec` and `preview`;
- an [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) view that draws the widget inline.

What people do comes back to the agent:
- a `!action` arrives as an event, and as a chat message when nobody is waiting on `events`;
- a `?action` waits until the agent calls `approve`;
- a failed block arrives as a message asking to fix just that block.

**Claude Desktop** (chat and the Code tab both draw it inline). Add this to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{ "mcpServers": { "jot": { "command": "npx", "args": ["-y", "-p", "github:zachsents/jot", "jot-mcp"] } } }
```

**Claude Code** (plugin: the MCP server plus a skill that teaches the syntax):

```
/plugin marketplace add zachsents/jot
/plugin install jot@jot
```

Or just the server: `claude mcp add jot -- npx -y -p github:zachsents/jot jot-mcp`.

**Any MCP client**: `npx -y -p github:zachsents/jot jot-mcp` (stdio), or `jot-mcp --http 3001` (Streamable HTTP). Where the client can't draw MCP Apps views, `render` opens a live local preview in the browser. It has the same events and approvals, and `jot serve file.jot` watches a file the same way.

What we tested, on a Mac mini, by hand and with scripted checks:

| Host | Draws inline | Clicks reach the agent | `?approve` | Repair message |
|---|---|---|---|---|
| Claude Desktop, chat | yes | yes, after a one-time "jot wants to send Claude a message" consent | yes | yes |
| Claude Desktop, Code tab | yes | yes, the message is drafted into the composer for you to send | yes | yes |
| MCP Apps basic-host | yes | yes | yes | yes (17/17 checks) |
| Claude Code CLI (terminal) | no: it opens the browser preview | yes, via `events` | yes | yes (5/5 checks) |

| Desktop chat | Desktop Code tab | basic-host |
|---|---|---|
| ![Claude Desktop chat](docs/media/mcp/claude-desktop-chat-render.jpg) | ![Claude Desktop Code tab](docs/media/mcp/claude-desktop-code-render.jpg) | ![basic-host](docs/media/mcp/basic-host-render.png) |

## Run it

```sh
npm install
npm run dev          # the site, with the gallery and the split view
npm run serve        # the built site plus live mode (needs AI_GATEWAY_API_KEY)
bun test             # compiler, IR and A2UI round trip
bun bench/run.ts     # the benchmark (serves from JOT_URL, default :4796)
```

The checks in `tests/web/*.check.ts` drive every family in headless Chrome with WebGPU, by real keyboard and pointer.

## License

[MIT](LICENSE)
