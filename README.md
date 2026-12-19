# Jot

**You jot, it renders.** Jot is a terse UI language an agent writes instead of HTML, JSX or MDX. Nouns are components. Verbs are [UI SDK](https://ui-sdk.dev) behaviors, written as stackable `+traits`. It compiles to a platform-neutral IR, A2UI v1.0 plus a few fields, which the web draws today and gpui (Mac) and SwiftUI (iPhone) are built to draw natively.

- Live site: **[jotui.sents.dev](https://jotui.sents.dev)**. It has a streaming split view, a gallery of every component, the benchmark with every widget live, how to integrate it, and the spec.
- [Why it exists](https://jotui.sents.dev/why), in four short paragraphs.
- [How to use it](https://jotui.sents.dev/integrate): in Claude and other MCP Apps hosts, or in a system of your own ([docs/INTEGRATE.md](docs/INTEGRATE.md)).
- [Jot in Switch](docs/SWITCH.md): the integration plan and what's decided.
- [The spec](docs/SPEC.md) is one page with a frozen grammar. It's followed by the vocabulary, generated from the source.
- [Small models that write Jot](https://jotui.sents.dev/model): [jot-2b](https://huggingface.co/zachsents/jot-2b) and [jot-0.8b](https://huggingface.co/zachsents/jot-0.8b), Qwen3.5 fine-tunes you can run locally or in a browser tab, with their eval against Claude Sonnet 5.5.
- Recordings: [a widget streaming in](docs/media/stream.mp4), [drag and keyboard reorder](docs/media/reorder.mp4), and [a broken widget repaired by Claude](docs/media/repair.mp4).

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

The benchmark covers 15 widgets: settings, todo, signup, checkout, onboarding, data table, dashboard, analytics, calendar, pricing, chat, product card, file browser, kanban and music player. Each one is written four ways:
- Jot;
- hand-written React/JSX;
- OpenAI's [Intelligent UI](https://openai.com/index/how-we-built-intelligent-ui/) format (Markdown plus JSX primitives plus JS, what ChatGPT's model writes);
- the A2UI JSON Jot compiles to.

Counts use Claude's own tokenizer (Messages API `usage.input_tokens`, claude-sonnet-5.5) and o200k_base, OpenAI's most recent published tokenizer (the one GPT-6 uses isn't public).

| | Jot | JSX | Intelligent UI | A2UI JSON | saved vs JSX | saved vs Intelligent UI | saved vs A2UI |
|---|---:|---:|---:|---:|---:|---:|---:|
| Claude tokens | 7,497 | 25,703 | 9,548 | 20,209 | **71%** | **21%** | **63%** |
| o200k tokens | 5,411 | 16,841 | 6,724 | 13,187 | 68% | 20% | 59% |

The JSX baselines are hand-written (idiomatic React with shadcn, dnd-kit, tanstack and friends), so they're a fair guess at what a model writes, not a measurement of one.

OpenAI hasn't published Intelligent UI's grammar or component library: the article shows one full example. So that column is a reconstruction. [bench/iui/FORMAT.md](bench/iui/FORMAT.md) marks every rule as stated by the article or guessed, and every guess leans toward fewer tokens. Behaviors like keyboard reorder are given to it as a single prop, where Jot spells them out as traits. Read that column as a floor for their format.

The full results, per scenario, with render, behavior, stress and accessibility checks, are in [bench/results/latest.md](bench/results/latest.md) ([json](bench/results/latest.json)).

### OpenAI's own demos

We also rebuilt the 23 widgets OpenAI shows in its [GPT-6](https://openai.com/index/gpt-6-for-everyone/) and [Intelligent UI](https://openai.com/index/how-we-built-intelligent-ui/) posts, each in Jot and in their format. 14 match closely and 9 partly. Here Jot comes out even:

| | Their format | Jot | |
|---|---:|---:|---:|
| Claude tokens | 31,696 | 31,791 | Jot 0.3% larger |
| o200k tokens | 22,268 | 22,405 | Jot 0.6% larger |

Their demos are mostly prose answers with a widget inside, and Markdown is already the cheapest way to write prose. Jot's text takes inline Markdown and `fmt:` formats a value where it's shown, so the prose and the numbers cost about what they cost them; a lookup or a rounding still takes a logic block. [bench/openai-parity/RESULTS.md](bench/openai-parity/RESULTS.md) has the side-by-sides, the per-widget table and every gap, ranked.

<!-- switch-parity: written by the parity report, from bench/switch-parity/results.json -->
### Switch's own widgets

We rebuilt all 48 widget payloads [Switch](docs/SWITCH.md) serves (its house parts, the basic A2UI parts it uses and its McpApp pages) in Jot, from the same data. All 48 are rated yes (the round before: 4 yes, 40 partial, 4 no): every part and interaction works, and only Switch's own drawing differs, its SIGN font, its machine art and its native reader window. A 3D part you rebuild from its controls, live printer cameras and a browser tab you drive are now vocabulary, not escapes.

| | Switch's original | Jot | |
|---|---:|---:|---:|
| Claude tokens, all 48 | 86,994 | 18,019 | Jot 79% smaller |
| Claude tokens, without the 7 McpApp pages | 19,954 | 5,928 | Jot 70% smaller |
| o200k tokens, all 48 | 60,050 | 13,432 | Jot 78% smaller |

The McpApp pages are whole HTML documents in Switch, so the second row is the fairer one for the house parts. [bench/switch-parity/RESULTS.md](bench/switch-parity/RESULTS.md) has the per-widget table, side by sides of the four that couldn't be said before, and what's left.
<!-- /switch-parity -->

## What's in it

- **119 components**:
  - layout, content, forms, lists, overlays and data (table, charts, timeline, calendar, tree);
  - live parts a host feeds (status lines and marks, timers, camera feeds, 3D models, picks that call a tool, other widgets drawn in place);
  - media;
  - graphics (shader, canvas).
- **38 behaviors**:
  - group behaviors (roving, typeahead, sortable, select, multiselect, grid, spatial, transfer, lasso, virtual, stick, wheel, swipe, editable, recover, autoscroll);
  - element behaviors (dismissable, trap, float, movable, resizable, hold, repeat, pan, connect, drag, fling, shortcut, history, undo, persist, announce, findable, collapse and more).

  37 are built on `@ui-sdk/core`; `+trap` is Jot's own (Tab cycling plus a focus guard, with the package's `keepFocus` to give focus back), because the package's focus trap only runs inside a popup and its helpers aren't exported. All of them stack on one list. The full list with what each draws on gpui and SwiftUI is in the [spec](docs/SPEC.md).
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
- **One compiler, in Rust** ([compiler/](compiler/)). The web, node and bun run it as wasm: 375 KB, 134 KB gzipped, with no imports, so wasmtime and wasm3 run the same file. gpui links the crate and Swift calls its C ABI, so every platform gets the same IR for the same Jot. In Chrome a typical widget compiles in 0.08 ms (the median of the repo's 193) and the biggest, 9,548 characters, in 0.6 ms. A golden corpus of every Jot source in the repo, 1,312 cases and 163,351 streamed prefixes, pins its output.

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
npm run dev          # the site (site/, TanStack Start) on :3000
npm run build        # every page prerendered to site/dist/client
npm run serve        # the built site plus the model API the harness uses (needs AI_GATEWAY_API_KEY)
npm run harness      # the harness and examples/ on :5179, which the checks drive
bun test             # compiler, IR and A2UI round trip, the golden corpus
bun bench/run.ts     # the benchmark (serves from JOT_URL, default :4796)
bun scripts/compile-times.ts --chrome   # compile time per widget, in bun and Chrome
```

The compiler is Rust, but none of this needs Rust: its wasm is committed (`src/lang/jot.wasm`). CI builds it with a pinned toolchain, runs `cargo test`, and fails if the committed wasm isn't what the source builds; see [compiler/README.md](compiler/README.md).

The checks in `tests/web/*.check.ts` drive every family in headless Chrome with WebGPU, by real keyboard and pointer. `tests/site.check.ts` loads every page of the site cold and checks it (JOT_SITE picks the server).

## License

[MIT](LICENSE)
