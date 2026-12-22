# Escape contracts

Exactly what each fenced block runs inside. The live-mode system prompt includes this page. When a block fails in the render (a WGSL compile, pipeline or draw error, a script that throws, a chart that doesn't parse or finds no field), the renderer reports it as a structured `ui.escape_error` event, on the same channel as a user's actions:

```json
{ "event": "ui.escape_error", "block": "shader", "nodeId": "n3", "line": 4, "nodeLine": 2, "message": "line 4: 'auto' is a reserved keyword" }
```

`line` is the line inside the fence (when the error says), `nodeLine` the shorthand line of the element that owns it. In live mode the errors go back to the model as a follow-up turn, and it re-emits the widget with those blocks fixed (at most 3 times).

## ```wgsl under `shader h:[240px]`

You write one function, and any helpers and `const`s it needs:

```wgsl
fn frag(uv: vec2f) -> vec4f { ... }
```

The harness puts this above your code (it is the whole prelude, verbatim except the uniform members):

```wgsl
struct U {
  res: vec2f,     // the canvas size in pixels
  mouse: vec2f,   // the pointer, 0..1, y up, same space as uv
  time: f32,      // seconds since the block started
  speed: f32,     // one f32 per numeric or boolean #id in the widget, and per u.name the code reads
}
@group(0) @binding(0) var<uniform> u: U;
fn centered(uv: vec2f) -> vec2f { return (uv - 0.5) * vec2f(u.res.x / u.res.y, 1.0) * 2.0; }
fn palette(t: f32) -> vec3f { return vec3f(0.5) + vec3f(0.5) * cos(6.28318 * (vec3f(1.0) * t + vec3f(0.0, 0.33, 0.67))); }
@vertex fn sh_vs(...) ...      // a full-screen triangle
@fragment fn sh_fs(@builtin(position) pos: vec4f) -> @location(0) vec4f { return frag(uv); }
```

- `uv` is 0..1 with (0, 0) at the bottom left. `centered(uv)` is aspect-corrected, (0, 0) at the center, y from -1 to 1. Return an opaque color: `vec4f(col, 1.0)`.
- Uniforms are read-only, all `f32` except `u.res` and `u.mouse` (`vec2f`). A slider `#speed` is `u.speed: f32`; a switch or toggle is `u.on: f32` (0.0 or 1.0, test `u.on > 0.5`). String state (segmented, select, input) is not a uniform.
- The only helpers are `centered(uv: vec2f) -> vec2f` and `palette(t: f32) -> vec3f` (a scalar in, a color out: `palette(length(p))`, never `palette(p)`). Anything else (`hash`, `noise`, `rot`, `sdCircle`), write yourself, once.
- Don't declare `u`, `U`, `frag` twice, `centered`, `palette`, `sh_vs`, `sh_fs`, any `@vertex`/`@fragment`/`@compute` entry point, any `@group`/`@binding`, textures or samplers.
- WGSL is strict about types. No implicit conversion: `var i = 0` is `i32`, so use `f32(i)` in float math, or loop with `for (var i = 0.0; i < 5.0; i += 1.0)`. A bare literal adapts (`x * 2` is fine), but a `let k = 2;` is `i32` and can't meet an `f32`: write `2.0`. Constructors need the right arity: `vec3f(x)` or `vec3f(x, y, z)`, `vec4f(col, 1.0)`.
- No ternary (`select(falseValue, trueValue, cond)`), no `mod()` (`x - y * floor(x / y)`, or `%` on f32), `atan2(y, x)`, `smoothstep(low, high, x)`, `mix(a, b, t)`, `fract`, `clamp`, `step(edge, x)`. `let` is immutable, `var` is mutable; locals must be initialized. Arrays have constant size: `var a = array<f32, 4>(...)`.
- Reserved words can't be names. The ones that bite: `auto active filter target type set get pass patch mod move meta layout common shared smooth precise static self this new null nil of from with union unless use match ref module import export interface template trait macro register resource partition final super`, plus keywords `var let const fn loop break continue discard switch case default return struct alias override enable requires`. When a name might be one, suffix it (`autoT`, `filterAmt`).
- Keep loops small (under ~64 iterations, nested under ~256): it runs per pixel, every frame.

## ```js under `canvas h:[280px]` (or `canvas ratio:1`)

A script run in QuickJS (JavaScript compiled to wasm) in a Worker: no DOM, no `ctx`, no `document`, `window`, `fetch` or `requestAnimationFrame`. The canvas is `h:` tall, or fills the width with `ratio:` (width / height: `ratio:1` is square, `ratio:16/9`) setting its height; with both, `h:` is the most it takes. It's transparent where the script doesn't paint. Its whole API:

- `frame(t => ..., { fps })`: draw a frame; `t` is seconds. Every animation frame, or at most `fps` times a second on the clock's beat (`fps: 1` lands on each second, `fps: 4` on each quarter). One frame function (the last one wins).
- `still(() => ...)`: what doesn't move (a dial, axes, a backdrop), drawn once into a layer that every frame starts from, and again when the canvas resizes, the theme changes or `still(fn)` is called again (say at midnight, for a date). A frame then draws only what moves; `clear()` in it keeps the still layer.
- `pointer(p => ...)`: `p = { type: "down" | "move" | "up" | "leave", x, y, pressure, buttons }` in CSS pixels.
- `on(action, ev => ...)`: runs when a button with `!action` is pressed; `ev = { action, value, item, node }`.
- Read `w`, `h` (CSS pixels), `mouse` (`{ x, y, down }`), `state` (the widget's state, read-only copy, kept live); write with `set(id, value)`.
- Shapes: `rect(x, y, w, h, color, radius = 0)`, `circle(x, y, r, color, strokeWidth?)` (filled unless a stroke width is given), `line(x1, y1, x2, y2, color, width = 1)` (round ends), `path([[x, y], ...], color, width = 2)` (a smoothed stroke), `shape(points, color)` (a filled polygon). Options can take the color's place: `rect(x, y, w, h, { fill, stroke, width, radius, join, alpha })`, `circle(x, y, r, { fill, stroke, width, alpha })`, `shape(points, { fill, stroke, width, join, cap, close, alpha })`, `line(x1, y1, x2, y2, { color, width, cap, alpha })`, `path(points, { color, width, cap, join, alpha })`. `fill` and `stroke` together draw both; `width` is the stroke's; `cap` is `butt round square`, `join` `miter round bevel`; `alpha` 0 to 1.
- `shape`'s points: `[[x, y], ...]` (closed when filled, open when only stroked, unless `close`), a list of such lists (one shape of many pieces), or SVG path data: `shape("M0 0 H40 A20 20 0 0 1 40 40 Z", { fill: "accent" })` (`M L H V C S Q T A Z`, lower case relative).
- Text: `text(str, x, y, color = "fg", sizePx = 14, align = "center")` (centered on y), or `text(str, x, y, { color, size, weight, family, align, baseline, width, rotate, alpha })`: `weight` 100 to 900 or `"bold"`, `family` `sans serif mono rounded` or a CSS font list, `align` `left center right`, `baseline` `middle alphabetic top bottom`, `width` stretches or squeezes it to exactly that width, `rotate` turns it about (x, y).
- Gradients, wherever a color goes: `linear(x0, y0, x1, y1, stops)`, `radial(cx, cy, r, stops, fx?, fy?, fr?)` (from the focus circle, by default the center, out to the circle), `conic(cx, cy, angle, stops)` (around the point, clockwise from `angle`). `stops`: `[[0, "#fff"], [0.6, "accent"], [1, "#000"]]`, or colors evenly spaced (`["#fff", "#000"]`). They're in the coordinates the shape is drawn in, so a gradient drawn after `rotate` turns with it.
- Transforms: `save()`, `restore()`, `translate(x, y)`, `rotate(radians)`, `scale(sx, sy = sx)`, and `alpha(a)` for what's drawn after it; text turns with them too. Each frame starts afresh.
- `clear(color = "surface")` fills the canvas (`clear("transparent")` empties it), `dots(gap = 20, color = "line", r = 1)`, `grid(gap = 24, color = "line")`, `hsl(h, s = 70, l = 55)` returns a color string.
- Colors: a tone (`neutral accent positive warning danger info muted`, or `accent-soft` etc.), `fg fg-2 fg-3 bg surface surface-2 line`, or any CSS color string (`"#f60"`, `hsl(...)`, `"rgb(0 0 0 / .4)"`).
- There is nothing else: no `fill()`, `stroke()`, `ellipse`, `arc`, `beginPath`, clipping, shadows or images (calling one is `ReferenceError: 'fill' is not defined`); angles are radians, as in `Math`. Plain JS (`Math`, arrays, objects, `Date`) works. A bad gradient, path string or option name is an error at its line; a frame may make at most 100000 draw calls.

## ```js on its own: logic

Runs once in QuickJS (wasm) in a Worker; it can only read and write its widget's state. `state` (read-only copy, kept live), `set(id, value)`, `push(listId, item)` (adds an `id` if missing), `on(action, ev => ...)` with `ev = { action, value, item, node }`, `derive(id, s => value)` (recomputed when state changes), `every(ms, fn)`, `after(ms, fn)`, `console.log`. No DOM, no network, no `setInterval`/`setTimeout` (use `every`/`after`).

An `!action` that the widget's own script hears (it has an `on` for it) and that has no `args:` stays in the widget: it isn't sent to a tool or the agent.

## Both js blocks: QuickJS, not the browser's engine

A js block gets exactly the functions listed above and standard JavaScript (ES2023: classes, `async`/`await`, `Map`/`Set`, typed arrays, `JSON`, `Math`, `Date`). What differs from browser JS:

- A name that doesn't exist is a `ReferenceError` (`'missing' is not defined`), as in plain JS. There is no `window`, `self`, `document`, `fetch`, `XMLHttpRequest`, `WebSocket`, `importScripts`, `setTimeout`, `setInterval`, `queueMicrotask`, `performance`, `structuredClone`, `TextEncoder` or `atob`.
- No `Intl`: `toLocaleString()` doesn't group digits or localize. Derive the number and let the element that shows it format it (`text "{#total}" fmt:usd`, `fmt:pct`, `fmt:mmss`, `fmt:date`); by hand only when no format fits (`n.toFixed(1)`, `String(n).padStart(2, "0")`). `Date` works (local time zone, millisecond `Date.now()`); for animation use the frame's `t`.
- Values cross as JSON (`set`, `state`, `ev`): a `Map`, `Set` or function doesn't survive, a `Date` arrives as its ISO string, `NaN` and `Infinity` as `null`. Keep state plain: numbers, strings, booleans, arrays, objects.
- Each call into the block (the script, a handler, a timer, one frame) gets 3s; past that it's stopped as an endless loop. Memory is capped (64 MB); runaway recursion is `InternalError: stack overflow`.
- It's an interpreter: a frame of a few hundred draw calls takes 1 to 2 ms, but per-pixel loops are slow (use a shader).

## ```vega-lite under `chart @rows h:[160px]`

- Strict JSON: double quotes, no comments, no trailing commas, no JS expressions outside Vega expression strings.
- With `chart @rows`, the rows of `data @rows` are the data: leave `data` out (it is replaced). Without a binding, include `"data": {"values": [...]}`.
- Every `field` must exist in the rows (or be made by a `transform`). Width fills the container and height comes from `h:[...]`: don't set `width`/`height`. Vega-Lite v6; `mark`, `encoding`, `transform`, `layer`, `params` all work.

## ```html on its own

Sanitized HTML: no scripts, no event attributes, no `javascript:` URLs, no forms or frames. `{#id}` in it is that state's value, live, and `{^field}` a field of the item it's in: the value is HTML-escaped first (a number goes in as written, so `transform="rotate({#deg})"` works), then the whole block is sanitized again. Only a plain name: math belongs in a logic block's `derive`.

## Runtime

Blocks that run code (`logic`, `canvas`) run in one wasm runtime on every platform: the browser's wasm on the web, wasmtime in a desktop app, wasmi on iPhone (an interpreter: iOS allows no JIT). The code itself runs in QuickJS, a small JavaScript engine compiled to wasm, so the agent keeps writing JS and a fix is just a re-render, with no build step.

- Capabilities: a block gets only the host functions handed to it (read state, write state, draw, actions, timers, log). wasm has no ambient authority: no network, files, DOM, or memory outside its own.
- The host interface is small and the same everywhere: values cross as JSON strings and numbers.
- wasm can't draw. A canvas frame builds a compact list of draw commands (`[op, ...args]`) and the host paints it (on the web, onto an OffscreenCanvas in a Worker; natively, flattened into outlines to fill). A pixel buffer is the other option, for blocks that compute pixels.
- Limits: a deadline per call (QuickJS's interrupt handler) and a memory cap. On the web the Worker runs off the page's thread, and a watchdog that terminates a silent Worker is the backstop.
- Later, heavy blocks could be compiled languages (Rust, Zig, C to wasm) behind the same host functions. They're faster but need a build step, which slows the write-and-fix loop, so QuickJS stays the default.
- On the web, the interim sandbox (the script as plain JS in a locked-down Worker) is still selectable with `?sandbox=worker`.

### Without a web view

The Rust crate `blocks/` (`jot-blocks`) runs these blocks for a native renderer, to the same contract:

| Block | What it answers with |
|---|---|
| `js` alone | what the script set, its timers, logs and faults (`script::Logic`) |
| `js` under `canvas` | outlines to fill and words to set, with their colors, gradients and transforms, and when it wants its next frame (`canvas::Canvas`) |
| `wgsl` | the module checked, as WGSL and Metal's language, and its uniforms for a frame (`shader::Shader`) |
| `vega-lite` | bars, lines, areas, points, a donut, a histogram, days or a sparkline for the host's own chart parts, or the spec back with why it isn't one of them (`chart::read`) |

- `scripts/blocks.ts` writes the crate's copies of the JavaScript preludes from the web's (`workers/guest.ts`), and CI checks they're the same. `blocks/quickjs/build.sh` builds its `quickjs.wasm` from pinned sources, and CI checks that too.
- Scripts are interpreted unless the crate's feature `jit` is on, which runs them as machine code compiled with the crate, over ten times as fast. A Mac app with a hardened runtime is killed at its first block, even with the entitlement `com.apple.security.cs.allow-jit` (the code isn't on the pages it covers); only `com.apple.security.cs.allow-unsigned-executable-memory` lets it run, which takes that protection off the whole app, so leave `jit` off there. An iPhone build always interprets.
- `chart` passes over what only sets how a chart looks (corners, schemes, angles), since those are the host's to decide. A log scale, two scales, a map of colors, or marks of different kinds over one another come back to be drawn by Vega.
- A shader's words for a mistake are naga's here and the browser's on the web: the line is the same, the wording isn't always.
- `html` and `css` stay the web's.
