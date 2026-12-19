# Adding vocabulary: component and behavior modules

Jot's grammar is frozen; it grows only by vocabulary. Every component and behavior is an entry in the
vocabulary plus a module that registers itself. The compiler and the renderer core name none of them.

A family adds four things, in its own files (never edit the core or another family's files):

| What | Where | How |
|---|---|---|
| Vocabulary | `src/lang/vocab/vocab.json` | An entry under `components` (`{ family, doc, sdk?, a2ui?, basic?, state?, flags?, parts?, collection?, escape?, behaviors?, impl?, platforms? }`, typed in `src/lang/vocab/index.ts`) or under `traits` (`{ doc, sdk, kind, impl, platforms }`). The compiler (Rust, `compiler/`) embeds this file when it's built, so a change to it needs the wasm rebuilt: push, take `src/lang/jot.wasm` from the `jot-wasm` artifact of the compiler workflow's run on your push (or run `sh compiler/build-wasm.sh` where there's cargo), then `bun scripts/wasm.ts` and commit both. CI fails while the committed wasm isn't what the source builds. |
| Web renderer | `src/render/web/families/<family>.ts` (+ `<family>.css` imported by it) | `registerComponent(name, { build, ownsChildren?, reconcile?, sig?, popup? })`, `registerElementTrait(name, { attach, connected? })`, `registerGroupTrait({ name, priority, state?, setup })`, `registerPropWrapper(prop, { wrap })` (a prop any element can carry that wraps it, like `tip:`). Import it from `src/render/web/families.ts` (one line, append only). |
| Gallery | `src/gallery/<family>.jot` | One example per component/behavior, separated by `// --- name: one-line caption` header lines. Data a block needs goes in a `data @name` fence inside that block. |
| Checks | `tests/web/<family>.check.ts` | Headless Chrome via `scripts/drive.ts` (`Driver`): render, operate with real keys and pointer, assert state, events, roles, focus. Run: `bun tests/web/<family>.check.ts` (dev server on :5179 must be up). |

## The compiler

One compiler, in Rust (`compiler/`, see its README): Jot to the IR and the report. The web, node and bun load
it as wasm through `src/lang/compile.ts` (`await init()` once, then `compile(source, { data, final })`, which
is synchronous); gpui uses the crate natively, and Swift calls its C ABI (`compiler/include/jot.h`). A change
to the language itself goes there, with a cargo test and, when the IR changes, the golden corpus rewritten on
purpose (`bun scripts/golden.ts write`).

## The IR a builder gets (`src/lang/ir.ts`)

`IRNode`: `type`, `text` (first `"string"`, an Expr), `props.sub` (second string), `value` (a bare
expression like `^price / 400` or `^done`), `id` (`#id`), `default` (`=x`), `bind` (`@collection`),
`options` (`a | b | c`, bare words), `range` (`1..14`), `props` (`key:value`, values may be Exprs:
`{k:"state",id}` / `{k:"field",name}`), `traits` (`+x`), `events` (`!a` after / `?a` before),
`style.base` / `style.states` (tokens), `parts` (`> popup :above tone:accent`), `escape` (a fence),
`children`. Read values with `r.prop(n, ctx, key)`, `evalValue`, `evalExpr`.

## The renderer API (`src/render/web/core/renderer.ts`, passed as `r`)

- `r.text(el, n, ctx)` keeps an element's text equal to the node's text, live. `r.bindText(el, expr, ctx)` for any value.
- `r.watch(el, fn)` runs `fn` now and on every state change while `el` is in the widget. A watch registered while a node builds (or reconciles) ends with that node; pass `owner` (a cleanups list) to tie it to something else.
- `r.seedDefault(n, ctx, value)`: a component's own default for its `#id`, written at mount (a page starts at 1, a list-valued control starts as a list). Never write `r.store.values` directly.
- `r.reportFor(n, ctx, cleanups)` (or `componentReporter` in `escapes/components.ts`, which also draws it): a component's own error (a chart bound to a collection that doesn't exist, a video with no src) goes to the agent like a failed block, `{ block: <type>, nodeId, line, nodeLine, message }`; `clear()` once it's fixed.
- `popup: "dialog" | "menu" | "listbox"` on a component says what a `button toggles:#id` opens (its `aria-haspopup`); leave it out for a plain disclosure.
- An element trait gets `whenConnected(fn)` (or declares `connected`) for work that needs the element in the document, `own(child, host?)` for elements of its own (reconcile leaves them in place), and `claimStyle(...props)` for CSS properties it takes over from the node's tokens (a resize's width and height).
- `r.valueOf(n, ctx)` / `r.putValue(n, ctx, v)`: a control's value (its `#id` in the store, or its `^field` on the current item, at any depth: a control in a nested row writes back into that row in place through `ctx.update`). A value that came as a list stays a list on write (ChoicePicker's `["matte"]`).
- The data model: the host's data is any JSON. `@name` reads it as `{k:"state", id:"line.label"}` (dotted names walk objects, `.0` indexes a list, a word after a list of words asks whether it holds it); `evalValue` and `r.prop` read it. `r.read(path)` / `r.write(path, v)` read and write it by dotted path; `r.setData(value, path?)` is the host's update (A2UI `updateDataModel`). A container whose head is a `^field` holding a list (`col ^accounts`) repeats its children per element (`r.itemsOf` handles it).
- Props the core handles on any element, so a module never reimplements them: `when:` / `unless:` (the element gets `jot-off` while hidden), a prop named after a state (`running alert needs pending failed disabled` …: `data-<state>` on the element while true), `tip:`, `or:` (texts), `open:` and `args:` / `action:` (below).
- Tool calls: `args:` makes an element's action a tool call. `r.argsOf(n, ctx, extra?)` builds its body (an object from data, or `key=value,key` lists); `await r.call(n, ctx, { value?, extra? })` fires the node's events (with `?before` approval) and resolves `{ fired, ok, result?, error? }` once the host's promise settles; meanwhile the element is `data-pending` (and `aria-busy`), then `data-failed` with `data-error` if it failed. `r.callState(n, ctx)` reads `{ pending, error? }` (watches re-run when it changes); the logic hears `<action>.done` / `<action>.failed`. `r.fire(...)` is the fire-and-forget form.
- Host hooks a component may use (`r.hooks`): `picture?({ tool, args, have, node })` (Switch's picture route: a frame `{ blob | url, at }`, null when unchanged), `widget?(el, { app, name, input })` (draw another widget; returns its cleanup, or false), `open?({ widget, input, node })`, `meta?(m)` (the widget's metadata, from `meta`).
- `r.bindValue(n, ctx, el, "valuechange", read, write)`: two-way binding to a UI SDK element's change event, with `?before` approval (the change waits for the agent) and `!after` events. Use it for every stateful control.
- `r.fire(n, ctx, value?, onlyAction?, extra?)`: send the node's `!after` events, wait for `?before` approval (resolves false when vetoed).
- `r.store` (get/set/subscribe), `r.setState(id, v)` (a person's change), `r.rows(n)` (the bound collection, sorted/filtered), `r.itemsOf(n, ctx)`, `r.reconcile(host, nodes, ctx)` (draw child nodes into an element), `r.shared` (a Map for cross-module bookkeeping, e.g. `anchor:<id>` is the button that toggles `#id`), `r.hooks.notify?.({kind,text,tone})`, `r.scopeId`, `r.colors()`.
- `r.label(n, ctx)`, `r.ariaName(n, ctx)` (label: prop, else text, else id).
- Helpers in `src/render/web/components/dom.ts`: `h(tag, cls, text)`, `btn()`, `field()`, `withTooltip()`, `partClass(n, part)` (put it on each part's element so `> part` styling works), `sideOf(n)` (a popup's placement), `icon(name, px)`.

## Rules

- Build on `@ui-sdk/web` custom elements (`ui-*`, see `node_modules/@ui-sdk/web/docs/components.md` and `docs/components/<name>.md`) and `@ui-sdk/core` behaviors (`node_modules/@ui-sdk/core/docs/core.md`). Implement a thing yourself only when the package has nothing for it, and say so in its vocab entry (`impl: "self"`).
- Accessible: right roles, names, keyboard. Icon-only buttons get a tooltip (`withTooltip`).
- Look: the house tokens in `src/render/web/styles/base.css` (`--surface`, `--line`, `--fg-2`, `--c-<tone>`, `--tone`, `--shadow-sm/md/lg`, `.jot-btn`, `.jot-popup`). Grids over loose cards, modest line+shadow, crisp type, skeuomorphic buttons, uniform icons. No font-weight change between states (no reflow). No fade-in placeholders. Light and dark (both via the CSS variables; never hard-code a color that only works in one).
- Every prefix of a document must render without throwing (half-written lines, missing children, an empty `@collection`).
- Streaming: a builder runs again whenever its node's signature changes, so keep builds cheap and idempotent; long-lived resources go in `cleanups`.
- Platform notes: say how gpui (ui-sdk-gpui has every UI SDK component and behavior) and SwiftUI would draw it, and where either degrades.
