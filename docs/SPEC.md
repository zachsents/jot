# UI shorthand: the spec (one page)

A terse language an agent writes instead of HTML, JSX or MDX. It compiles to a platform-neutral widget IR (JSON) that a web, gpui or SwiftUI backend draws. **The grammar below is frozen.** The language only grows by vocabulary: new component, behavior, state or token names. Never new syntax.

## Lines

- One element per line. Indentation (2 spaces) nests. There are no closing tags.
- The first word is the component: `card`, `row`, `slider`… A line that starts with `"text"` is a `text`.
- Every prefix of a document renders: a half-written line renders as far as it got, a half-written string ends at the line's end, an unclosed fence shows its code in the box it will fill.
- `// comment` runs to the end of a line.

## Tokens on a line

| Token | Meaning |
|---|---|
| `"Hello {^name}"` | content; `{expr}` interpolates. A second string is a subtitle |
| `#id` | makes a stateful entity (a slider's number, a switch's boolean, a list's order) |
| `=value` | its default (`=5`, `=on`, `="Alfama"`) |
| `@name` | binds a data collection; the element's children repeat once per item, no loop syntax |
| `^field` | reads a field of the current item |
| `^price / 400`, `#n * 89` | simple math: `+ - * /` with spaces, numbers, `^fields` and `#ids` |
| `+trait` | a behavior, stackable: `+roving +typeahead +sortable +dismissable` |
| `!action` | after-hook: once it happens, an event goes back to the agent |
| `?action` | before-hook: vetoable, waits for approval before it happens |
| `:state` | following tokens apply in that state: `:checked tone:accent` (`checked selected open pressed hover focus disabled dragging moving`) |
| `:above` `:below` `:left` `:right` | placement of a popup part |
| `key:value` | a semantic token (`tone:danger size:sm gap:2 w:[372px]`) or a prop (`step:0.5 icon:plus toggles:#help sort:#sort`). Values may be `#id` or `^field` |
| `[raw]` | an arbitrary value in brackets: `w:[372px]` |
| `1..14` | a range |
| `a \| b \| c` | options (words, numbers or "strings") |
| `> part` | addresses a part: `select #room > popup :above`; on its own line, `> item :selected tone:accent` styles the parent's part; `#room > popup …` styles a part of an entity declared elsewhere |
| `grow` `mono` `wrap` `center` | style flags |

Tokens: `tone` (neutral accent positive warning danger info muted), `size` (xs sm md lg xl 2xl), `weight`, `variant` (solid soft outline ghost), `w h minw maxw` (number × 4px, `full`, or `[raw]`), `gap pad padx pady`, `radius`, `align` (start center end between), `cols`, `bg fg border shadow aspect opacity`.

## Fences: anything more complex is an existing language

A fenced block indented under an element is that element's body. A fence on its own becomes a node of its language. Escapes stay nodes in the IR, so they are still addressable. Exactly what each one runs inside, and the `ui.escape_error` a failing block sends back: [ESCAPES.md](ESCAPES.md).

| Fence | Component | What it gets |
|---|---|---|
| ` ```wgsl ` | `shader h:[240px]` | write `fn frag(uv: vec2f) -> vec4f`. Uniforms: `u.time: f32`, `u.mouse: vec2f` (0..1), `u.res: vec2f`, and every numeric or boolean `#id` as `u.<id>: f32`. Helpers `centered(uv: vec2f) -> vec2f` and `palette(t: f32) -> vec3f`. WebGPU; a poster where it's missing |
| ` ```js ` | `canvas h:[280px]` | a sandboxed draw script: `frame(t => …)`, `pointer(p => …)`, `on(action, fn)`, `clear rect circle line path text dots grid hsl`, `w h mouse state set` |
| ` ```vega-lite ` | `chart @rows h:[160px]` | a Vega-Lite spec; `@rows` fills its data |
| ` ```js ` | (alone) logic | sandboxed: `state`, `set(id, v)`, `push(list, item)`, `on(action, fn)`, `derive(id, s => …)`, `every(ms, fn)`. It reads and writes only its widget's state |
| ` ```css ` | (alone) style | CSS scoped to the widget |
| ` ```html ` / ` ```json ` | (alone) | sanitized HTML / a raw widget-IR node |
| ` ```json ` | `data @name` | a collection |

## Vocabulary

Layout `card section row col grid divider spacer` · content `text title badge icon avatar image stat kbd link` · controls (UI SDK) `button toggle switch checkbox slider segmented select tabs tab input rating meter progress popover menu item panel list` · escapes `shader canvas chart data html json style logic`.

Behaviors (all `@ui-sdk/core`): `+roving` (one Tab stop, arrows/Home/End), `+typeahead` (type to jump), `+sortable` (drag, or Space, arrows, Space; Escape cancels), `+dismissable` (Escape or an outside press closes). Popup placement flips and shifts at viewport edges.

Icons: `plus minus check x trash help info chevron more grip play pause send sparkle code eye globe bed star heart bell wifi settings printer pencil zap sun moon copy map calendar user search`.

## Example

```
card "Stays"
  segmented #sort price | rating | distance
  slider #nights 1..14 =5 "Nights"
  list @stays sort:#sort +sortable +typeahead +roving
    row
      avatar ^photo
      text ^name grow
      meter ^price / 400
    > item :selected tone:accent
  button "Book" tone:accent ?approve
```
