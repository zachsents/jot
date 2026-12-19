---
name: jot
description: Draw interactive UI (a form, a settings panel, a table, a dashboard, a chart, a shader) by writing Jot, a terse markup, and rendering it with the jot MCP server. Use when the user wants to see or use something visual, wants a widget, a mockup or a quick tool, or asks for UI in Jot.
---

# Jot

Jot is UI an agent writes in a few lines. One element per line, indentation nests, no closing tags. The `jot` MCP server draws it: inline in the chat where the app supports MCP Apps, and always in a live local preview (the link is in `render`'s result).

## Workflow

1. `spec` once per session if you need more than this page (every component and behavior is listed there).
2. `render` with `source` (or `file`: a `.jot` path that redraws on every save, so you can edit it with your file tools).
3. Tell the user the preview link when the result says it isn't drawn inline.
4. What people do comes back: `!action` events right away, `?action`s wait for you. Read them with `events` (`wait: 60` to wait for the next one) and answer each `?action` with `approve`.
5. Change it with `update` (new source keeps what people already set) or set values with `update { state }`. Do what a person would with `interact` (`press` a button, `set` a field).
6. When a fenced block fails (WGSL, JS, Vega-Lite, CSS) the result or a message names the block, its line and the error. Fix only that block, then `update` with the whole source.

## Syntax

```
card "Settings" w:[400px]
  section "Network"
    switch #wifi =on "Wi-Fi" "Join known networks"
    select #dns Automatic | Cloudflare | Quad9 "DNS"
  slider #scale 80..140 =100 step:10 "Text size {#scale}%"
  list @tasks +sortable +roving +typeahead
    row
      checkbox ^done
      text ^title grow
  row align:end
    button "Erase" tone:danger ?erase
    button "Save" tone:accent !save
```

| Token | Meaning |
|---|---|
| `"text"` | content; a second string is a subtitle; `{#id}` and `{^field}` interpolate; inline Markdown (`**bold**` `~~strike~~` `==mark==` `` `code` `` `[link](url)`), and `"- item"` is a bullet |
| `#id` | state: a switch's boolean, a slider's number, a list's order |
| `=value` | the default (`=on`, `=5`, `="Lisbon"`) |
| `@name` | binds a collection (from `render`'s `data`); children repeat per item |
| `^field` | a field of the current item; `^price / 400` simple math is fine |
| `+trait` | a behavior, stackable: `+sortable +roving +typeahead +dismissable +selectable` |
| `!action` | tells you after it happens |
| `?action` | waits for your `approve` before it happens |
| `:state` | styles for a state: `:checked tone:accent` |
| `key:value` | tokens: `tone:accent size:lg gap:2 pad:4 w:[360px] align:end cols:3`; `fmt:usd` (pct int compact 2 mmss date time) formats a shown value, so formatting needs no logic |
| `a \| b \| c` `1..14` | options, a range |
| `> part` | a part: `select #room > popup :above` |

Tones: neutral accent positive warning danger info muted. Sizes: xs sm md lg xl 2xl 3xl 4xl. Variants: solid soft outline ghost.

## Fenced blocks (when markup isn't enough)

Indent a fence under its element:

````
shader h:[200px]
  ```wgsl
  fn frag(uv: vec2f) -> vec4f {
    let p = centered(uv);
    return vec4f(palette(length(p) - u.time * 0.2), 1.0);
  }
  ```
chart @sales h:[180px]
  ```vega-lite
  { "mark": "bar", "encoding": { "x": { "field": "month" }, "y": { "field": "total", "type": "quantitative" } } }
  ```
````

- `wgsl` (in `shader`): `fn frag(uv: vec2f) -> vec4f`; `u.time`, `u.mouse`, `u.res`, and every numeric `#id` as `u.<id>`.
- `js` in `canvas`: `frame(t => …)` with `clear rect circle line path text`; alone, logic: `state`, `set(id, v)`, `on(action, fn)`, `derive`, `every`.
- `vega-lite` in `chart @rows`; `css` alone is scoped to the widget.

Keep it short: Jot is cheaper than JSX or HTML because it says only what differs.
