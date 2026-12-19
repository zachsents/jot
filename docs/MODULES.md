# Adding vocabulary: component and behavior modules

Jot's grammar is frozen; it grows only by vocabulary. Every component and behavior is a module that
registers itself. The compiler and the renderer core name none of them.

A family adds four things, in its own files (never edit the core or another family's files):

| What | Where | How |
|---|---|---|
| Vocabulary | `src/lang/vocab/<family>.ts` | `defineComponents("<family>", { name: { doc, sdk?, state?, parts?, platforms?, basic?, a2ui? } })`, `defineTraits({ name: { doc, sdk, kind, impl, platforms } })`. Import it from `src/lang/vocab/families.ts` (one line, append only). |
| Web renderer | `src/render/web/families/<family>.ts` (+ `<family>.css` imported by it) | `registerComponent(name, { build, ownsChildren?, reconcile?, sig? })`, `registerElementTrait(name, { attach })`, `registerGroupTrait({ name, priority, state?, setup })`. Import it from `src/render/web/families.ts` (one line, append only). |
| Gallery | `src/gallery/<family>.jot` | One example per component/behavior, separated by `// --- name: one-line caption` header lines. Data a block needs goes in a `data @name` fence inside that block. |
| Checks | `tests/web/<family>.check.ts` | Headless Chrome via `scripts/drive.ts` (`Driver`): render, operate with real keys and pointer, assert state, events, roles, focus. Run: `bun tests/web/<family>.check.ts` (dev server on :5179 must be up). |

## The IR a builder gets (`src/lang/ir.ts`)

`IRNode`: `type`, `text` (first `"string"`, an Expr), `props.sub` (second string), `value` (a bare
expression like `^price / 400` or `^done`), `id` (`#id`), `default` (`=x`), `bind` (`@collection`),
`options` (`a | b | c`, bare words), `range` (`1..14`), `props` (`key:value`, values may be Exprs:
`{k:"state",id}` / `{k:"field",name}`), `traits` (`+x`), `events` (`!a` after / `?a` before),
`style.base` / `style.states` (tokens), `parts` (`> popup :above tone:accent`), `escape` (a fence),
`children`. Read values with `r.prop(n, ctx, key)`, `evalValue`, `evalExpr`.

## The renderer API (`src/render/web/core/renderer.ts`, passed as `r`)

- `r.text(el, n, ctx)` keeps an element's text equal to the node's text, live. `r.bindText(el, expr, ctx)` for any value.
- `r.watch(el, fn)` runs `fn` now and on every state change while `el` is in the widget.
- `r.valueOf(n, ctx)` / `r.putValue(n, ctx, v)`: a control's value (its `#id` in the store, or its `^field` on the current item).
- `r.bindValue(n, ctx, el, "valuechange", read, write)`: two-way binding to a UI SDK element's change event, with `?before` approval (the change waits for the agent) and `!after` events. Use it for every stateful control.
- `r.fire(n, ctx, value?, onlyAction?)`: send the node's `!after` events, wait for `?before` approval (resolves false when vetoed).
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
