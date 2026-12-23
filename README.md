# Jot

Jot is a compact UI language for agents. An agent can use Jot instead of HTML, JSX or MDX. You can combine behaviors from [UI SDK](https://ui-sdk.dev) on a component with `+traits`. Jot compiles to a platform-neutral IR that extends A2UI v1.0. The web renderer uses this IR today. The design also supports native renderers in gpui on Mac and SwiftUI on iPhone.

- **[jotui.sents.dev](https://jotui.sents.dev)** shows the source stream beside the widget. The site includes a component gallery and live examples for every benchmark widget. It also includes the integration guide and the spec.
- [Why Jot](https://jotui.sents.dev/why) describes the language in four short paragraphs.
- [Integration guide](https://jotui.sents.dev/integrate): use Jot in Claude, another MCP Apps host or your own system ([docs/INTEGRATE.md](docs/INTEGRATE.md)).
- [Jot in Switch](docs/SWITCH.md) covers the integration plan and decisions to date.
- [The one-page spec](docs/SPEC.md) defines the fixed grammar. A script generates the vocabulary that follows it from the source.
- [Jot models](https://jotui.sents.dev/model): run [jot-2b](https://huggingface.co/zachsents/jot-2b) or [jot-0.8b](https://huggingface.co/zachsents/jot-0.8b) locally or in a browser tab. Compare these small Qwen3.5 fine-tunes with Claude Sonnet 5.5.
- Videos: [Widget stream](docs/media/stream.mp4), [Drag and keyboard reorder](docs/media/reorder.mp4), [Claude repairs a widget](docs/media/repair.mp4).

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

The card contains a text field and a list. Drag rows or use the keyboard to reorder them. Type to find an item or use the arrow keys to move between items. Checked rows appear dim. The button requires agent approval before it runs the action.

## Benchmark results

The benchmark covers 15 widgets: settings, todo, signup, checkout, onboarding, data table, dashboard, analytics, calendar, pricing, chat, product card, file browser, kanban and music player. We compared four formats for each widget:
- Jot;
- hand-written React/JSX;
- OpenAI's [Intelligent UI](https://openai.com/index/how-we-built-intelligent-ui/) format for ChatGPT (Markdown with JSX primitives and JS);
- A2UI JSON from the Jot compiler.

We counted Claude tokens with the Messages API (`usage.input_tokens`, claude-sonnet-5.5). We also used o200k_base, the latest tokenizer OpenAI published. The GPT-6 tokenizer is not public.

| | Jot | JSX | Intelligent UI | A2UI JSON | saved vs JSX | saved vs Intelligent UI | saved vs A2UI |
|---|---:|---:|---:|---:|---:|---:|---:|
| Claude tokens | 7,497 | 25,703 | 9,548 | 20,209 | **71%** | **21%** | **63%** |
| o200k tokens | 5,411 | 16,841 | 6,724 | 13,187 | 68% | 20% | 59% |

We wrote the JSX baselines by hand in idiomatic React with shadcn, dnd-kit, tanstack and other libraries. These counts estimate the size of model output. We did not measure actual JSX output from a model.

OpenAI did not publish the Intelligent UI grammar or component library. We reconstructed the format from the one complete example in the article. [bench/iui/FORMAT.md](bench/iui/FORMAT.md) distinguishes documented rules from our assumptions. Each assumption favors fewer tokens. For example, we used a single prop for behaviors such as keyboard reorder. Jot specifies those behaviors as traits.

Treat the Intelligent UI counts as a lower bound.

[Full results by scenario](bench/results/latest.md) ([JSON](bench/results/latest.json)) include render, behavior, stress and accessibility checks.

### OpenAI demos

We rebuilt the 23 widgets in OpenAI's [GPT-6](https://openai.com/index/gpt-6-for-everyone/) and [Intelligent UI](https://openai.com/index/how-we-built-intelligent-ui/) posts in both formats. Of these, 14 match closely and 9 match in part. The total token counts are similar:

| | Their format | Jot | |
|---|---:|---:|---:|
| Claude tokens | 31,696 | 31,791 | Jot 0.3% larger |
| o200k tokens | 22,268 | 22,405 | Jot 0.6% larger |

Most demos contain a widget in a text response. Markdown uses the fewest tokens for prose. Jot supports inline Markdown and formats values with `fmt:` at the point of display. Both formats use about the same number of tokens for text and numbers. Lookups and rounding still require a logic block.

[bench/openai-parity/RESULTS.md](bench/openai-parity/RESULTS.md) compares the widgets side by side. It includes a table of individual results and ranks all differences.

<!-- switch-parity: written by the parity report, from bench/switch-parity/results.json -->
### Switch widgets

We rebuilt all 48 [Switch](docs/SWITCH.md) widget payloads in Jot with the original data. These include custom components, basic A2UI components and McpApp pages. All 48 now rate “yes” (previously 4 yes, 40 partial, 4 no). Every component and interaction works. Only the Switch visuals differ: the SIGN font, machine artwork and native reader window.

Jot now includes controls to rebuild 3D parts, live printer cameras and interactive browser tabs. These features no longer require escapes.

| | Switch's original | Jot | |
|---|---:|---:|---:|
| Claude tokens, all 48 | 86,994 | 18,019 | Jot 79% smaller |
| Claude tokens, without the 7 McpApp pages | 19,954 | 5,928 | Jot 70% smaller |
| o200k tokens, all 48 | 60,050 | 13,432 | Jot 78% smaller |

Switch uses full HTML documents for McpApp pages. The second row gives a more direct comparison for custom components. [bench/switch-parity/RESULTS.md](bench/switch-parity/RESULTS.md) lists each widget and the remaining differences. It shows the four previously unsupported widgets side by side.
<!-- /switch-parity -->

## Features

- **119 components**:
  - layout, content, forms, lists, overlays and data (table, charts, timeline, calendar, tree);
  - live components with host data (status lines and marks, timers, camera feeds, 3D models, tool calls from picks and embedded widgets);
  - media;
  - graphics (shader, canvas).
- **38 behaviors**:
  - group behaviors (roving, typeahead, sortable, select, multiselect, grid, spatial, transfer, lasso, virtual, stick, wheel, swipe, editable, recover, autoscroll);
  - element behaviors (dismissable, trap, float, movable, resizable, hold, repeat, pan, connect, drag, fling, shortcut, history, undo, persist, announce, findable, collapse and more).

  Of these behaviors, 37 use `@ui-sdk/core`. Jot implements `+trap` with Tab cycling and a focus guard. It uses `keepFocus` to restore focus. The package limits its focus trap to popups and does not export its helpers. You can combine all behaviors on one list. The [spec](docs/SPEC.md) lists the behaviors and their gpui and SwiftUI support.
- **Escapes**: use fenced blocks for features outside the vocabulary.
  - WGSL shaders
  - sandboxed JS logic and canvas (QuickJS runs as wasm with only the capabilities the host provides)
  - Vega-Lite charts
  - scoped CSS
  - sanitized HTML
  - raw IR JSON
- **Error reports**: the renderer sends `{block, nodeId, line, nodeLine, message}` to the agent for each failed block. Examples:
  - a shader fails to compile or displays one solid color;
  - a script throws an exception, even later in a click handler;
  - a chart produces no output;
  - the browser rejects CSS.

  Live mode repairs only failed blocks. It shows a small “fixing” indicator for up to 3 attempts.
- **IR**: Jot extends A2UI v1.0 with `traits`, `events`, `style`, `parts` and escape fields. See [docs/IR.md](docs/IR.md). The compiler reports limitations on gpui and SwiftUI for each subtree.
- **[Rust compiler](compiler/)**: the web, Node and Bun use the same wasm build (375 KB, 134 KB gzipped). It has no imports, so wasmtime and wasm3 can run the same file. gpui links the crate. Swift calls its C ABI. All platforms produce the same IR for identical Jot source.

  In Chrome, the median compile time for the repo’s 193 widgets is 0.08 ms. The largest widget has 9,548 characters and compiles in 0.6 ms. The golden corpus covers every Jot source in the repo. It checks compiler output for 1,312 cases and 163,351 streamed prefixes.

## Use Jot in Claude

The `jot-mcp` server provides:
- the `render` tool;
- the `update`, `events`, `approve`, `state`, `interact`, `compile`, `spec` and `preview` tools;
- an [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) view that renders the widget inline.

The server sends user actions and errors to the agent:
- `!action` sends an event. If no client waits on `events`, the server also sends a chat message.
- `?action` requires the agent to call `approve` before the action can proceed.
- If a block fails, the server asks the agent to repair only that block.

**Claude Desktop** renders widgets inline in chat and the Code tab. Add this entry to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{ "mcpServers": { "jot": { "command": "npx", "args": ["-y", "-p", "github:zachsents/jot", "jot-mcp"] } } }
```

**Claude Code**: install the plugin for the MCP server and a skill that describes Jot syntax.

```
/plugin marketplace add zachsents/jot
/plugin install jot@jot
```

To install only the server, run `claude mcp add jot -- npx -y -p github:zachsents/jot jot-mcp`.

**Any MCP client**: run `npx -y -p github:zachsents/jot jot-mcp` for stdio or `jot-mcp --http 3001` for Streamable HTTP. If the client lacks MCP Apps support, `render` opens a live local preview in the browser. The preview supports the same events and approvals. Run `jot serve file.jot` to watch a file in the same preview.

We ran manual and scripted checks on a Mac mini.

| Host | Draws inline | Clicks reach the agent | `?approve` | Repair message |
|---|---|---|---|---|
| Claude Desktop, chat | yes | yes, after you approve “jot wants to send Claude a message” once | yes | yes |
| Claude Desktop, Code tab | yes | yes, when you send the draft from the composer | yes | yes |
| MCP Apps basic-host | yes | yes | yes | yes (17/17 checks) |
| Claude Code CLI (terminal) | no: it opens the browser preview | yes, via `events` | yes | yes (5/5 checks) |

| Desktop chat | Desktop Code tab | basic-host |
|---|---|---|
| ![Claude Desktop chat](docs/media/mcp/claude-desktop-chat-render.jpg) | ![Claude Desktop Code tab](docs/media/mcp/claude-desktop-code-render.jpg) | ![basic-host](docs/media/mcp/basic-host-render.png) |

## Run Jot

```sh
npm install
npm run dev          # the site (site/, TanStack Start) on :3000
npm run build        # every page prerendered to site/dist/client
npm run serve        # the built site plus the model API the harness uses (needs AI_GATEWAY_API_KEY)
npm run harness      # the harness and examples/ on :5179, which the checks drive
bun test             # compiler, IR and A2UI round trip, the golden corpus
node scripts/check-web.mjs                  # the browser checks, six at once on a harness of their own; what passed on these very files isn't run again
node scripts/check-web.mjs templates lists  # just these
bun bench/run.ts     # the benchmark (serves from JOT_URL, default :4796)
bun scripts/compile-times.ts --chrome   # compile time per widget, in bun and Chrome
```

You do not need Rust for these commands. The repo includes the wasm compiler at `src/lang/jot.wasm`. CI builds the compiler with a pinned toolchain and runs `cargo test`. The check fails if the new wasm differs from the file in the repo. See [compiler/README.md](compiler/README.md).

The checks in `tests/web/*.check.ts` use real keyboard and pointer input for every family in headless Chrome with WebGPU. The `tests/site.check.ts` suite checks a cold load of each page. Set `JOT_SITE` to select the server.

## License

[MIT](LICENSE)
