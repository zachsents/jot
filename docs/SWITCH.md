# Jot in Switch: the integration plan

How Jot goes into Switch (Switchboard). Nothing is built in Switch yet. This page is for whoever builds it.

## Decided

| Question | Answer |
|---|---|
| How do agents write widgets? | **In Jot only.** It replaces A2UI JSON as what agents write and what they're taught: the old way goes, with no parallel path. A2UI stays only as the compiled IR that clients receive. |
| Who answers a `?action` approval in chat? | **The agent decides**, as Jot's MCP server works now. It doesn't go to the user's queue. |
| Can the apps add wasm runtimes? | **Yes, both:** wasmtime in the desktop app and wasm3 in the iPhone app (iOS allows no JIT). |
| Native Vega-Lite charts | **Switch's own native chart parts wherever the spec fits**, so charts stay interactive, themed and accessible natively (Switch widgets draw natively, never in web views). Only a spec that can't map falls back to an SVG the core renders, and the compiler reports which. |
| Jot's hosted `/api` functions (`generate`, `health`, `count`) | **Deleted**, with their Vercel config and secrets. jotui.sents.dev is a static site; the model proxy lives only in the local `server/serve.ts` that the bench and recordings use. |

## The plan

1. **Writing.** The agent writes Jot: a ```` ```jot ```` block in a chat message, or Jot as show_widget's widget source. Agents stop writing A2UI JSON.
2. **Compiling.** In the core. Jot's IR is A2UI v1.0 plus `traits`, `events`, `style`, `parts` and escape fields ([IR.md](IR.md)), so clients keep receiving A2UI. The core compiles each streamed prefix and sends `updateComponents`, which clients already apply. Compile diagnostics go back in the tool result. The Rust crate ([compiler/](../compiler/)) also links into gpui, and Swift can call its C ABI, if a client ever needs to compile on its own.
3. **Actions and state.**
   - `!action` becomes a brain event `{surface, action, state}` that wakes the space's agent like a message.
   - `?action` holds the control as pending until the agent approves or denies it (decided above).
   - State lives in the surface's data model. Clients write it back, and the core keeps the latest copy in the agent's context.
   - A failing escape block posts `{block, nodeId, line, nodeLine, message}`. The core sends the agent a repair turn for that block only, at most 3 times, while the client shows a quiet "fixing" state.
4. **Escape blocks natively.**
   - WGSL: naga to MSL, drawn in a Metal view (desktop in Rust; iPhone through naga in the core or a small Rust library).
   - JS logic and canvas: one wasm runtime (wasmtime on desktop, wasm3 on iPhone, decided above) running QuickJS. A block gets only the host functions it's handed: read state, write state, timers, fire an action, draw. Canvas sends draw commands that gpui paint and SwiftUI Canvas draw. Compiled languages (Rust, Zig, C) can target the same host functions for heavy blocks.
   - Vega-Lite: mapped onto Switch's native chart parts where the spec fits, else an SVG the core renders (decided above); the compiler's report says which.
   - CSS: web only; the token subset goes native and the rest is reported as degraded.
   - HTML: sanitized; a WKWebView on desktop, plain text on iPhone.
   - JSON: raw IR, used as it is.
5. **Missing natively.** The 38 traits (ui-sdk-gpui has most of the `create_*` helpers; SwiftUI has some natively), about 87 components beyond A2UI's basic catalog, `:state` styles and parts, the events and approval fields, the client error channel, two-way state binding.
6. **Order.**
   1. Core: compile, events, approvals, errors. The basic subset draws today.
   2. Desktop traits, states and parts.
   3. Desktop escapes: WGSL and wasm.
   4. iPhone.
   5. Charts.

**Theming.** Jot's tokens are the MCP Apps standard variables with Jot's look as the fallback ([THEMING.md](THEMING.md)), so in Switch they map onto Switch's design system (switch_ui's `look.rs`, the theme's side for the window's appearance): `--color-background-primary` and `-tertiary` ← `bg`; `-secondary` ← `hover` (the background 8% toward the ink); `-inverse` ← `ink`; `--color-text-primary`, `-secondary`, `-tertiary` ← `ink`, `ink2`, `ink3` (worked out from the background at 7:1 and 4.5:1); `--color-text-inverse` ← `bg`; `--color-border-primary`, `-secondary`, `-tertiary` ← `line1`, the section line, `line2`; `--border-width-regular` ← `w1` (1 px); `success` ← `go`, `warning` ← `yellow`, `danger` ← `red`, `info` ← series 1 (each tone's border is the lamp, its background the lamp at 12% on `bg` (18% in dark), its text the lamp toward `ink` to 4.5:1); `--color-ring-primary` ← `go`; `--font-sans`, `--font-mono` ← Switch's (`.SystemUIFont`, Menlo); corners 2 to 6 px (`rounded(u(4.))`); no shadows. The web path fills these in the McpApp host's `ui/initialize` (`apps/desktop/src/widgets/page.rs` sends only `theme` today) and in pages' `<style id="switch-theme">`; native renderers read the same `Look` fields directly. The gallery's Switch theme ([jotui.sents.dev/gallery?host=switch](https://jotui.sents.dev/gallery?host=switch), `site/src/lib/host-themes.ts`) shows the default theme's values.

The parity set ([bench/switch-parity/RESULTS.md](../bench/switch-parity/RESULTS.md)) recreates all 48 of Switch's widget payloads in Jot and lists every gap.
