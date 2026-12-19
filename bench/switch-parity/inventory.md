# Switch widget inventory (for Jot parity)

Snapshot of `~/code/switch` at `78e7d073` (2026-12-18), read-only. Paths are relative to `~/code/switch` unless they start with `~`. "Desktop" is the Rust/gpui app (`apps/desktop`), "iPhone" is SwiftUI on A2UISwiftUI (`apps/iphone`), "web" is the static HTML renderer for published pages (`packages/gateway/src/pages/surface-html.ts`).

Counts: **18 basic parts + 16 house parts (incl. desktop-only `Model`) + 9 charts + McpApp + 5 legacy names**; **31 live widget instances across 20 widget kinds**, plus 3 declared-but-not-live kinds (clock/timers, brain views, kit template hello/notes). Real payloads for every live one are in `originals/`.

> **Corrections to the A2UI-renderer picture in `CONCEPTS.md`**
> - `CONCEPTS.md:23` says desktop uses `@a2ui/react`. It doesn't any more. The Electrobun app was removed (commit `7d6a87ed`), and desktop is gpui now (`apps/desktop/src/a2ui`, `apps/desktop/src/widgets`). Nothing in the repo imports `@a2ui/react`.
> - Placements store `cols`×`rows` (`packages/brain/src/widgets.ts:22,146-150`), and extensions send size hints (`packages/kit/src/app.ts:182-208`). But **no client lays out a tile grid today**. Desktop and iPhone both draw a space's widgets as one full-width column in placement order. The only size hint any client reads is `aspect`/`ratio` (iPhone McpApp, `WidgetHost.swift:143`).

---

## 0. Plumbing (how a widget gets drawn)

### Messages

The helpers are in `packages/kit/src/a2ui.ts`:
- `surface(id, catalog, components)` (`:13-21`) emits `createSurface` then `updateComponents`.
- `mcpApp()` (`:24-43`) wraps one `McpApp` component on the MCP catalog.

Catalog ids:
- `SWITCH_CATALOG = https://switch.example/catalogs/v1/catalog.json`
- `BASIC_CATALOG = https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json`
- `MCP_CATALOG = https://a2ui.org/specification/v1_0/catalogs/mcp/catalog.json`

A component can name its own `catalogId`, which overrides the surface's. That is how a basic `Row` and the house `Row` are told apart.

The data model is appended by the core (`packages/gateway/src/gateway.ts:1662-1694`) in one of three shapes:
- **Tool-fed widget:** `{"updateDataModel":{"surfaceId","value":<tool structuredContent>}}`, with **no `path`**. If the tool fails, `value` is `{}`.
- **Widget with no tool** (`browser/tab`, `watch/face`): `{surfaceId, path:"/input", value:<input>}`.
- **Agent-made view:** `path:"/"` (`packages/gateway/src/views.ts:139,191`).

### Bindings

`Bound<T>` is one of:
- a literal
- `{"@path": "/abs"}`, or a relative path inside a template (`catalog.ts:7-40`)
- `{"@call": fn, args}`

Template children are `{componentId, path}`, giving one child per array index or object key. In desktop, `a2ui/mod.rs:277-295` resolves them, and `:180-190` makes relative paths absolute.

Functions (desktop `a2ui/expr.rs:194-434`):
- `formatString` with `${path}` / `${fn(arg: expr)}`
- `formatNumber`, `formatCurrency`, `formatDate`, `pluralize`
- `and`, `or`, `not`
- checks: `required`, `regex`, `length`, `numeric`, `email`
- `openUrl`

The web renderer evaluates the same functions once, at serve time (`surface-html.ts:274-304,1440-1534`).

### Serving

`GET /widgets` (`gateway.ts:1928-1953`) lists what's offered:
`{app, name, title, refresh:[event types], size?, settings?}`

`GET /widgets/:app/:name?input=<json>|placement=<id>` (`gateway.ts:1960-1972`) returns the messages. `POST /widgets/:app/:tool` runs that tool; with `?as=picture` it returns an image, which is what Feed uses. The routes are registered at `packages/core/src/server.ts:630-640`. Auth needs the `shared` scope (`packages/core/src/auth.ts:172`).

### Declaration

The kit types are in `packages/kit/src/app.ts:169-265`:
- `Surface = "chat" | "space" | "liveActivity" | "wallet"`
- `Size = {aspect: square|wide|tall|auto, ratio, min{cols,rows}, preferred, max, grows, empty: "line"|"hide"}`
- `WidgetSetting {key, label, options[{value,label}], initial}`, chosen per placement and passed to the tool under `key`
- `Widget {name, title, surfaces, resource ui://, tool?, refresh?, size?, settings?}`

Python extensions use `packages/sbmcp/sbmcp.py:270`. It supports no size or settings, and surfaces default to `["space"]`.

### Updates

- After the first load, clients apply only `updateDataModel`. Components and frames stay put (desktop `widgets/host.rs:308-325`, iPhone `WidgetHost.swift:173`).
- A brain event whose type matches a widget's `refresh` list (exact, or `*.<suffix>`) reloads that surface, debounced to 100 ms (desktop `host.rs:355-397`, iPhone `WidgetHost.swift:256-271`).
- `widget.placed` and `widget.moved` reload the surface with its new input.

### Actions back to the core

| Source | Desktop | iPhone |
|---|---|---|
| A2UI `Button` `{event:{name,context}}` | Becomes `POST /widgets/{app}/{name}` with the resolved context as body. Fire-and-forget, errors not shown (`host.rs:417-456`). | Goes through the `Outbox`, retried idempotently with `?id=<uuid>`, then the surface reloads (`WidgetHost.swift:276-288`, `Core/Outbox.swift:204-220`). |
| `functionCall openUrl` | Opens http, https, mailto and tel URLs. | Same. |
| House parts (Check, Entry, Pick Set, Playing keys) | `house/lines.rs:29-57` calls `POST /widgets/{app}/{tool}` with `args` plus the values. Pending and error state are kept per part, and errors are drawn in the part. | Same through `set()` (`WidgetHost.swift:249-253`). |
| Feed, Model | Call their tool directly. | Same. |
| Web page | No actions at all. | n/a |

---

## (a) Catalog parts

Legend for the three renderers:
- **D** = desktop (paths under `apps/desktop/src/widgets/` unless noted)
- **i** = iPhone (paths under `apps/iphone/Switchboard/Widgets/`)
- **W** = web page renderer (`surface-html.ts` line numbers)

"↔" marks a two-way binding: the control writes the bound `@path` back into the data model (desktop `render.rs:93-99`, then `Host::write`, `host.rs:340-345`).

**Hiding empty widgets.** Desktop hides a space-column cell whose root "shows nothing" (`render.rs:246-320`). Captions and heading-only Text never count as content, and neither does a Divider. Charts, Playing and McpApp always count. iPhone does the same with a preference key (`WidgetsView.swift:46-71`).

### A2UI basic catalog (schemas `packages/kit/src/catalog.ts:694-902`)

Every basic part also takes `weight` (flex). Every input also takes `checks: [{condition, message}]`.

| Part | Props | Desktop | iPhone | Web |
|---|---|---|---|---|
| **Text** `:695/802` | `text` (Markdown), `variant caption\|body` | `basic/text.rs:32-63`. Full Markdown: headings via `#`, links, tables, code copy, selectable. `caption` is 13 px ink3 and never drawn in a space column. | `BasicText.swift:10-58`. Markdown subset; links flattened to text; caption hidden in the space column. | `:1196`. Markdown via Bun plus KaTeX; caption drawn as `<p>`. |
| **Image** `:696/807` | `url`, `description`, `fit contain\|cover\|fill\|none\|scaleDown`, `variant icon\|avatar\|smallFeature\|mediumFeature\|largeFeature\|header` | `basic/layout.rs:304-342`. icon 24, avatar 40 round, smallFeature 100, header full×200, default full width at its own ratio. Only http(s), data or core `/blobs` URLs. | `BasicMedia.swift:11-76`, AsyncImage. Quick Look when inside a Gallery. | `:1210` `<img>`. Only blob or https URLs. |
| **Icon** `:708/823` | `name` (59 names, `catalog.ts:601-660`) or `{svgPath}` | `layout.rs:282-298`. Phosphor glyph, 14 px. | `BasicMedia.swift:80-134`. SF Symbols. | `:1220`. Only 18 glyphs; other names draw nothing. |
| **Video** `:711/831` | `url`, `posterUrl` | `basic/playback.rs:158-176`. `<video>` in a WKWebView plus a house transport (play/pause, seek, m:ss). Only one player plays at a time. | `BasicMedia.swift:138-171`. Poster, then AVPlayer on tap. | `:1229`. A link only, no player. |
| **AudioPlayer** `:712/832` | `url`, `description` | `playback.rs:178-192`. Hidden `<audio>` plus the same transport. | `BasicMedia.swift:174-263`. Play key, seek track, 0.25 s ticker. | `:1241`. The page's own small player script. |
| **Row** `:716/833` | `children`, `justify start\|center\|end\|spaceBetween\|spaceAround\|spaceEvenly\|stretch`, `align` | `layout.rs:50-59`. Flex row, no gaps; `stretch` gives equal cells. | `BasicLayout.swift:10-43`, HStack. | `:1252`. |
| **Column** `:721/834` | same as Row | `layout.rs:61-99`. Flex column. **Camera layout:** if a child holds a Feed, the picture goes edge to edge, Rows become black name plates over its top-left, and the rest goes in a black band along its foot. | `BasicLayout.swift:48-104`, same camera layout. | `:1253`. |
| **List** `:726/835` | `children`, `direction vertical\|horizontal`, `align` | `layout.rs:101-110`. Vertical, or equal-width cells horizontally. | `BasicLayout.swift:108-140`. Vertical with no scroll; horizontal is a sideways scroll strip. | `:1254`. |
| **Card** `:731/841` | `child` | `layout.rs:115-123`. No box: just a hairline rule after it (below in a column, to the right in a row). | `BasicLayout.swift:143-153`, edge to edge. | `:1256`, bottom hairline. |
| **Tabs** `:732` | `tabs:[{title, child}]` | `layout.rs:129-159`. Segmented strip; the chosen tab is local state only (not bound, not sent). | `BasicLayout.swift:156-224`, local `@State`. | `:1257`. Every tab drawn in order; no switching. |
| **Modal** `:735` | `trigger`, `content` (ids) | `layout.rs:166-221`. The trigger is a button; content floats centered over a backdrop. Esc, outside press or ✕ closes it; focus is trapped. | `BasicLayout.swift:228-261`, sheet with medium/large detents. | `:1264`. Content inline; trigger dropped. |
| **Divider** `:736` | `axis` | `layout.rs:225-232`, hairline. | `BasicLayout.swift:264-274`. | `:1265`. |
| **Button** | `child`, `variant default\|primary\|borderless`, `action {event:{name,userMessage?,context?}} \| {functionCall}` | `layout.rs:238-270`. primary is the green Go key, borderless is flat, default is a raised key. An event POSTs; disabled while checks fail. **A full-width Image child makes the picture itself the button.** | `BasicInputs.swift:12-64`. Image-as-button too. | `:1267`. Only `openUrl` https becomes `<a>`; anything else is an inert span. |
| **TextField** ↔ | `label`, `value`, `placeholder`, `variant shortText\|longText\|number\|obscured` | `basic/controls.rs:114-155`. Writes on every keystroke. longText is a 3-row textarea; obscured is a password field. Check errors appear as red lines (`basic/mod.rs:71-92`). | `BasicInputs.swift:94-121`. SecureField; longText grows 3–8 lines. | `:1278`, read-only. |
| **CheckBox** ↔ | `label`, `value` | `controls.rs:186-216`. The whole line toggles. | `BasicInputs.swift:124-151`. | `:1285`, read-only. |
| **ChoicePicker** ↔ | `label`, `variant mutuallyExclusive\|multipleSelection`, `options[{label,value}]`, `value: string[]`, `displayStyle checkbox\|chips`, `filterable` | `controls.rs:227-350`. Radio lines with roving arrows, check lines, or wrapped chips; `filterable` adds a "Find…" field. Always writes a string array. | `BasicInputs.swift:155-268`, chips in a horizontal scroll. Options may be bound. | `:1293`. Only the chosen labels. |
| **Slider** ↔ | `label`, `min`, `max`, `value`, `steps` (Switch also binds `unit`) | `controls.rs:637-672`. 3 px track, round knob, **drum-counter figure** (digit wheels plus unit, `:581`); keyboard steps. | `BasicInputs.swift:271-320`. MachinedTrack plus Drum. | `:1301`, just the number. |
| **DateTimeInput** ↔ | `value` (ISO), `enableDate`, `enableTime`, `min`, `max`, `label` | `controls.rs:813-997`. Segmented mm/dd/yyyy and h:mm fields plus a calendar popover. | `BasicInputs.swift:323-358`. System DatePicker; writes ISO back in the same shape. | `:1305`. Text only. |

### Switch house parts (schemas `catalog.ts:48-272, 424-546`)

| Part | Props | What it is, and its behaviors |
|---|---|---|
| **Line** `:48/432` | `label`, `running`, `ringing`, `left` (ms, counts down), `elapsed` (ms, counts up), `asOf` | One 24 px line: ringing hand mark or running "runner" mark, label, and the time at the end. **Live timer:** `left − (now − asOf)` or `elapsed + (now − asOf)` while running, as m:ss or h:mm:ss. D `house/lines.rs:77-94`: runner ticks every 125 ms (`house/mod.rs:49-53`). i `Catalogs.swift:232-271`: TimelineView, 1 s. W `:1327`: computed once, no ticking. No press. |
| **Slot** `:61/440` | `time`, `title`, `running`, `needsYou`, `conflict` | An agenda line: a 68 px time column, then marks (hand, runner, warning triangle), then the title. D `lines.rs:96-106`; i `Catalogs.swift:165-186`; W `:1344`. Static apart from the runner animation. |
| **Field** `:70/447` | `label`, `value`, `alert` | Label and value, the value right-aligned. It wraps to a second line when it doesn't fit. A red triangle when `alert`. D `lines.rs:110-128`; i `Catalogs.swift:190-219` (ViewThatFits); W `:1353`. |
| **Title** `:77/448` | `label`, `needsYou` | 14/20 semibold title, with a hand mark when it needs you. D `lines.rs:131-147`; i `Catalogs.swift:223-228`; W `:1359` (`<h2>`). |
| **Row** `:87/449` | `label`, `mark running\|needsYou\|stop\|warn`, `detail`, `alert`, `values[]`, `progress` 0–100 or null, `endsAt` ms or null, `children`, `min` (72), `url`. Off-schema: `note`. | Status line: mark, medium label, detail (ink if alert), end figures, an h:mm countdown to `endsAt` (**ticks every 30 s**), and a 2 px progress rule along the foot. `url` makes the whole line open the browser. `note` is a hover tooltip on desktop and a tap popover on iPhone. Children go below in equal columns, or wrap as cells at least `min` wide. On a camera Column it becomes a black name plate in the SIGN font. D `house/row.rs:27-129`; i `HouseLines.swift:36-175`; W `:1361` (no ticking). |
| **Pick** `:118/461` | `label`, `swatch` (RRGGBB), `strong`, `title`, `groups:[{key, choices[], swatches?}]` (`custom` adds a hex field), `current`, `action`, `args`, `press` (off-schema in `SWITCH_PARTS`) | A key cell (swatch, small title, label) that **opens a popover of choice groups** (word keys or swatches, 8 per row). **Set** calls `action` with `args` plus the picks, shows a spinner while pending, closes on success and shows errors inline. Choices are local state and never written to the model. `press: true` draws an outlined key. D `house/pick.rs:91-378`; i `HouseLines.swift:208-380`; W `:1395` (static; `press` drawn as nothing). |
| **Feed** `:134/479` | `action`, `args`, `every` (ms, default 1000, min 250), `ratio` (16/9) | **Live picture.** Polls `POST /widgets/{app}/{action}?as=picture&have=<at>` every `every` ms; a 204 means unchanged. Frames older than 10 s are dropped; errors are drawn in white on black. Drives the camera layout of its Column. D `house/feed.rs:99-178`; i `Feed.swift:36-140` (only while the scene is active). W: not drawn. |
| **Check** `:143/488` | `label`, `detail`, `done`, `action`, `args` | A to-do line. **The ring calls `action`**; the line dims while pending, an error replaces the detail, and `done` fills the ring. D `lines.rs:151-180`; i `HouseLines.swift:384-431`; W `:1410` (static). |
| **Entry** `:232/494` | `placeholder`, `action`, `args`, `field` | Borderless input. **Enter** calls `action` with `args` plus `{[field]: text}` and clears on success. D `lines.rs:209-274`; i `HouseLines.swift:436-476`. W: not drawn. |
| **Playing** `:156/495` | `title`, `by`, `art`, `playing`, `at` (ms), `length` (ms), `asOf`, plus tool names `back`, `toggle`, `next` | **Now playing.** Playing: art square, title / artist, keys back / pause / next, each calling its tool with `{}`, and a 2 px progress rule from `(at + now − asOf) / length` that **ticks every 1 s**. Paused: one quiet line with the title and a Play key. D `house/playing.rs:27-80`; i `HouseLines.swift:481-555`. W: not drawn. |
| **Document** `:182/507` | `doc`, `title`, `format`, `detail`, `version`, `highlights`, `threads`, `open`, `threadCount`, `widget`, `tools{content, define?, ask?, highlight?, unhighlight?}` | Inline: a 32 px opener line ("N comments · N threads · detail"). In its own window: a full reader that pulls sections from `tools.content` and supports selection lookup, ask threads and highlights. D `house/document.rs:20-78` and `reader.rs`. i: **not drawn** (excluded on purpose, `scripts/catalogs.ts:15-16`). W: not drawn. |
| **Diff** `:215/526` | `diff`, `title`, `before`, `after`, `added`, `removed`, `prose`, `rows[{k = - + ~, t, p[[words, −1\|0\|1]], s, a, b, m}]`, `widget` | Inline: the title with +added / −removed counts. In a window: folded unchanged stretches, side by side when wide, prose measure. D `house/diff.rs:451-570`; i `Diff.swift:59-223` (full-screen cover). W: not drawn. |
| **Grid** `:245/537` | `children`, `columns` 1–6, `min` px (200) | Equal columns, as many as fit at `min`; a short last row's cells stretch; hairlines between cells. D `house/layout.rs:27-86` (1 column in a space column until measured); i `Layout.swift:12-94`; W `:1310`. |
| **Gallery** `:257/484` | `children`, `mode strip\|slider` | `strip`: a sideways scroll row, images 160 px tall, other parts 280 px wide, with a "3 pictures · 2 videos" count. `slider`: one item at a time in a frame with a scrub track ("12/40"), swipe or arrows, double-click for full screen. D `house/gallery.rs:58-155`; i `Layout.swift:98-120` and `Views/Attached.swift:280+`; W `:1316` (strip wraps; slider is scroll-snap with no track). |
| **Widget** `:266/542` | `app`, `name`, `input` | **Embeds another widget live,** with its own refresh and its own actions. Nesting stops at depth 4. D `house/layout.rs:121-128`; i `Layout.swift:124-150`. W: not drawn. |
| **Model** (desktop/iPhone only; not in `catalog.ts`) | `src` (blob STL/GLB), `name`, `material`, `color`, `layer`, `error`, `action {event:{name, context}}` | **3D viewer**, turned by dragging. Whenever the resolved context changes, it debounces 80 ms and calls the tool (one call at a time, always with the newest values), then **writes `src`/`name`/`error` back ↔**. A draft answer is shown and asked for again after 300 ms. Past builds are cached. D `house/model.rs:56-182`; i `ModelPart.swift:17-152` (SceneKit, tap for full screen). Used only by `analysis/part`. |

### Charts (plain data, house palette `--color-series-1..8`, never cycled; `catalog.ts:275-371, 547-597`)

All charts take an optional `prefix`, `suffix` and `height` (default 200). Desktop: `widgets/charts/*`, with a hover tooltip and keyboard cursor (`parts.rs:418-480`); a ninth series and beyond fold into "Other" (`data.rs:16`). iPhone: Swift Charts with **tap** callouts so the board still scrolls (`ChartTap.swift`). Web: inline SVG, 480 viewBox (`surface-html.ts:407-1080`). No chart sends actions, animates or ticks.

| Part | Props | D / i / W |
|---|---|---|
| **BarChart** | `labels`, `series[{name, values[(num\|null)]}]` 1–8, `stacked`, `horizontal` | `cartesian.rs:410` / `BarChartView.swift` / `:525` |
| **LineChart** | `labels`, `series`, `ticks[]`, `max`, `limit` (red rule) | `cartesian.rs:903` / `TrendView.swift` / `:710` |
| **AreaChart** | LineChart props plus `stacked` | `cartesian.rs:907` / `TrendView.swift` / `:710` |
| **Sparkline** | `values[]`, `height` (one line tall, 24) | `cartesian.rs:945` / `SparklineView.swift` / `:777` |
| **DonutChart** | `slices[{label, value}]` (more than 6 fold into Other); total in the middle | `donut.rs:91` / `DonutChartView.swift` / `:804` |
| **ScatterChart** | `series[{name, points[[x, y]]}]` 1–3, `xLabel`, `yLabel` | `cartesian.rs:1074` / `ScatterChartView.swift` / `:851` |
| **Histogram** | `values[]`, `bins` (Sturges' rule when absent) | `cartesian.rs:560` / `HistogramView.swift` / `:940` |
| **CalendarHeatmap** | `days[{date YYYY-MM-DD, value}]`; weeks of squares, 5 shades | `calendar.rs:109` / `CalendarHeatmapView.swift` / `:1014` |
| **Meter** | `label`, `value`, `max` (100); label, 6 px track, figure | `meter.rs:17` / `MeterView.swift` / `:1058` |

### MCP catalog: McpApp (custom drawing)

`{title, htmlContent, data:{paths:{toolInput|toolResult}}, allowedTools[], csp?, permissions?}` (helper `kit/src/a2ui.ts:24-43`).

- **Desktop** (`widgets/page.rs:532-815`):
  - Draws the page in a WKWebView, with a CSP built from `csp` and a sandbox from `permissions`.
  - Height starts at 339, then follows `size-changed`, capped at 2000.
  - Bridge messages it handles:
    - `ui/initialize`: theme
    - tool-input and tool-result, plus `data-model-update` for bound paths
    - `tools/call`, limited to `allowedTools`, sent as `POST /widgets/{app}/{tool}`
    - `open-link`
    - `data-model-change` ↔
    - `ui/message`, sent as the event `a2ui.mcpAppMessage`
    - `function-call`, handled by `widgets/functions.rs`
- **iPhone** (`Catalogs.swift:281-500`):
  - One-way only: it sends input and results, but ignores `tools/call` and `ui/message`.
  - Sizing: full width at the widget's `ratio`, else square (at most 280 pt).
- **Web**: not drawn.

Agent pages are McpApp too, with `htmlContent {"@path":"/page"}` (`gateway/src/views.ts:170-198`).

### Legacy names (still emitted by northwind and ops)

These names are mapped on load: desktop `a2ui/mod.rs:385-432` (`current`) and iPhone `WidgetHost.swift:192-221`.

| Legacy name | Read as |
|---|---|
| `Picture{src}` | `Image{url}` |
| `Stack` | `Column` |
| `Lines` | `List` |
| `Head{label}` | Text `"# label"` |
| `Empty{label}` | Text with `variant: caption` |

The web renderer draws none of them.

---

## (b) Extension / app widgets

"Kind" is **A2UI** (catalog parts) or **McpApp** (an HTML page). "Real" means the original was fetched live with `GET /widgets/...` on 2026-12-18.

| app/name (title) | Declared | Surfaces | Size hints | Refresh on | Tool / input | Kind and parts | Shows | Actions | Original |
|---|---|---|---|---|---|---|---|---|---|
| **printers/printer-{h2c,p1p,p1p-2,p1s,p2s}** (printer name: Alpha…Echo) | `extensions/3d-printing/src/app.ts:2862-2941`, registered `:2990` | space | wide, ratio 16:9, min 3×2, preferred 4×3, max 6×4 | `printers.{state_changed, renamed, job_started, job_progress, job_finished, job_failed, filament_ran_out, error, slots_changed, vitals}` | `card_<id>` `:2840` | A2UI: Column → [**Feed** camera, List → [Row `line` → **Pick** cells (AMS slots), Row `heat` → **Pick** controls]] | Live camera (1 s), name plate, status detail ("Printing 73% · 1h 2m left", "Idle", "Done 12:28 PM", warn "Threaded rods"), progress rule plus `endsAt` countdown, filament slot swatches, nozzle/bed/chamber temperatures | Feed → `camera{printer, fresh}` `:1426`; slot Pick Set → `set_filament{printer, slot, type, color}` `:1309`; heat Pick → `heat{printer, nozzle\|bed\|chamber}` `:2366`; press keys `extrude` `:2074`, `load` `:2122` (only when idle) | real ×5 (idle, printing ×2, done, warn) |
| **spotify/playing** (Playing) | `extensions/spotify/src/app.ts:717-757` | space | wide, `empty: hide` | `spotify.{playing, started, paused, seeked}` | `playing{account?}` `:98` | A2UI: List → **Playing** over `/now` (0 or 1 item) | Art, title, artist, ticking progress rule | `previous` `:179`, `toggle` `:104`, `next` `:170` | real (nothing playing) + reconstructed `.playing`, `.paused` |
| **macos-\<machine\>/vitals** (Vitals) | `extensions/macos/src/app.ts:970-996`; tool `:631-645` | space | wide, ratio ≈2.747 (with battery) or 2.874, min 4×2, preferred 5×2, max 8×3 | `macos.vitals` | `vitals` | **McpApp** (bundled `vitals-widget/page.ts`, `data.paths.toolResult: "/"`) | Isometric machine picture, name plate, meter cells: CPU, Load, Disk free, Memory, Pressure, Swap, Battery; red cells on alerts | None (MCP-app handshake only) | real ×2 (`macos__vitals.json`, `.laptop.json`) |
| **linux-\<machine\>/vitals** (Vitals) | `extensions/linux/src/app.ts:140-166` | space | as macos (ratio ≈2.747 with temp) | `linux.vitals` | `vitals` `:103` | **McpApp** (same page) | As macos, plus Temp and uptime | none | real |
| **shop/orders** (Orders) | `~/code/northwind/spur/widgets.py:210`, data `:121-134` | space | none | `shop.orders.order` | `board_orders` | A2UI (legacy names): **Stack** → [**Lines** → Row, **Empty**] | One Row per order: "NW-123 · Customer", warn when late, needsYou when paid, values [total, due], progress, `url` | The Row's `url` opens the admin page | real (empty) + reconstructed `.rows`. Bug: progress is 0–0.8, not 0–100 |
| **resin/saturn** (Saturn) | `~/code/switch-extensions/resin/src/app.ts:482-519`, card `:298-313` | space | wide, 16:9, min 3×2, preferred 4×3, max 6×4 | `resin.{job, fault, heartbeat, visibility}` | `card` | A2UI: Column → [Column → **Feed** per `/frames` item (`camera`, every 8 s), **Line** `/line`] | Camera frame only when idle; status line ("Saturn · printing · 812/2400", "· low light", "hands-off until …") | Feed → `camera` `:360` | real (offline) + reconstructed `.idle`, `.printing` |
| **system/usage** (AI usage) | `packages/core/src/usage.ts:404-413`, components `:312-380` | space | auto | `account.{state, removed, added}`, `model.catalog` | `usage{accounts?, span?}` | A2UI: List services → Column [**Title**, List accounts → **Row** (mark, detail) → List charts → Column [Row head, **AreaChart** (`max 100`, `limit 100`, `height 64`, `suffix %`)]] | Per AI account: rate-limit windows (5h, 7d), % used, reset time, a 180-point usage history | none | real (emails scrubbed) |
| **browser/preview** (Web page) | `extensions/browser/src/app.ts:600-643` | space, chat | wide 16:10, min 2×2, preferred 4×3, grows | `browser.preview` | `preview{url, every?, width?, signed_in?}` | A2UI: borderless **Button**(openUrl `/url`) → **Image**(`/image`, cover) | A screenshot of a page, refreshed on a per-placement **setting** `every` (5m / 30m / 60m) | Press opens the URL | real |
| **browser/tab** (Tab) | `app.ts:578-597` | chat, space | wide 16:10, preferred 6×4, grows | — | none (input `{session}`) | **McpApp**, `allowedTools: [browser_view, browser_input]` | A live, drivable browser tab (frames every 0.5–2 s). It is also the **sign-in widget** (`extensions/google/authorize.py:123`, `browser/src/challenge.ts:176`) | `browser_view`, `browser_input{kind: click\|scroll\|type\|key}` | real (no session) |
| **calendar/agenda** (Agenda) | `extensions/calendar/src/app.ts:532-595` | space | tall, min 3×4, preferred 4×6, grows | `calendar.event.{created, changed, cancelled}`, `calendar.next`, `calendar.starting_soon` | `agenda` `:421` | A2UI: Column → [Text `formatString "# ${/day}"`, List → **Slot**, caption `/empty`] | Today's events: time, title, running / needsYou (invite) / conflict marks; "Next" when the day is done; "Clear" | none | real |
| **calendar/event** (Event) | `app.ts:596-645` | chat | — | created/changed/cancelled | `get{id?}` `:452` | A2UI: Column → [**Title**, List → **Field** (When, Where, Call, Calendar), List → Field (people with RSVP)] | One event card | none | real (ids scrubbed) |
| **contacts/person** (Person) | `extensions/contacts/src/app.ts:583-617` | chat | — | `contacts.person_updated` | `get{person}` `:160` | A2UI: Column → [**Title**, List → **Field**] | A person's facts | none | real, with data replaced by a fake person |
| **inbox/inbox** (Inbox) | `packages/gateway/src/inbox/app.ts:374-398` | space | — | — | `inbox{limit?}` `:109` | A2UI: List → **Slot** (time, title = "Name: text", needsYou = unread) | Latest conversations across slack, email and texts, unread first | none | real, data faked |
| **inbox/messages** (Messages) | `inbox/app.ts:399-421` | chat | — | — | `thread{conversation?, with?, limit?}` `:230` | A2UI: List → **Slot** | One thread's last 12–20 messages | none | real, data faked |
| **reader/document** (Document) | `extensions/reader/src/app.ts:1543-1579` | chat, space (own window) | — | every `reader.*` event except lookups | `document{doc, thread?}` `:573` | A2UI: **Document** | Inline opener line; the window is the reader | tools: `content`, `define`, `ask`, `highlight`, `unhighlight`, `edit_note`, `delete_note`, `comment`, `edit_comment`, `delete_comment`, `resolve` | real (with `?input={doc}`) |
| **reader/diff** (Changes) | `app.ts:1580-1610` | chat, space (own window) | — | — | `changes{diff}` `:401` | A2UI: **Diff** | Change summary; the window shows the diff | Open; unfold (client-side) | real (no input, empty) + reconstructed `.rows` |
| **reader/documents** (Reading) | `app.ts:1611-1641` | space | — | `reader.{opened, asked, commented, uncommented, resolved}` | `documents` `:451` | A2UI: List → **Document** | Reading list, each line opening its document window | Open | real |
| **wispr/compose** (Wispr Flow) | `extensions/wispr/src/app.ts:196-215` | space | wide, min 4×2, preferred 5×3, grows | `wispr.{routed, removed}` | `compose` `:57` | **McpApp** (`compose.html`), `allowedTools: [wispr_restore, wispr_route, wispr_forget]` | Dictation editor: source select, textarea, destination select (Draft / Notes / Switch), Edit / Preview | `wispr_restore`, `wispr_forget{id}` (two-click confirm), `wispr_route{id, source, text, destination, previous}` | real |
| **watch/face** (Wave Ceptor; extension casio-watch) | `extensions/casio-watch/src/app.ts:47-66`, `face.ts` | space | square, min 2×2, preferred and max 3×3, grows | — | none | **McpApp** (SVG watch face, redraws every 250 ms) | Analog Casio face with a kanji weekday and date LCD | none | real |
| **archive/drive** (Archive) | `extensions/archive/main.py:1500`, rows `:1441` | space | — | `archive.{job, ended, drive, backup, backup_stale}` | `status` `:1467` | A2UI: Column → [List → **Row** (progress, endsAt), caption] | Archive drive free space, backups (running / stale / missing), running jobs with ETA | none | real (names scrubbed) |
| **ops/production** (northwind.example) | `~/code/northwind.example/spur/src/app.ts:113-134`, `health.ts:390-440` | space | auto, min 2×2 | `ops.platform` | `production{org?}` | A2UI (legacy): **Lines** → Row | API latency, Stuck, Failures, Cron lag, Tasks; warn marks | none | real |
| **business-identity/identity** (Business) | `~/code/switch-extensions/business-identity/identity.py:1160` | space | — | `business-identity.identity` | `card{business}` `:1134` | A2UI: Column → [Title, List → Field, List → Row (due), List → Row alert (warnings), caption] | Business registration facts (EIN masked), filing dates, warnings | none | real, data faked |
| **marketplace/watches** (Marketplace) | `extensions/marketplace/search.py:1186` | space | — | `marketplace.{scan, watch_gone}` | `watches_view` | A2UI: Column → [List → Row, caption] | Saved searches with "N new", "N cheaper" | none | real |
| **marketplace/chats** (Marketplace chats) | `extensions/marketplace/chats.py:1084` | space | — | `marketplace.chat` | `chats_view` | A2UI: Column → [List → Row, caption] | Buyer and seller chats (needsYou when it's your turn) | none | real (names shortened) |
| **analysis/studies** (Studies) | `extensions/3d-analysis/main.py:51` | space | — | `analysis.{fea_study, cfd_study}` | `studies` | A2UI: List → Row (progress, endsAt, values "done/total") | FEA and CFD study runs | none | real |
| **analysis/part** (Part) | `extensions/3d-analysis/part.py:683-725` | space | — | `analysis.part` | `part{script, params?}` | A2UI: Column → [**Model**, Column → **Slider**s, Column → **CheckBox**es, Column → **ChoicePicker** chips], all bound ↔ | A parametric CAD part with live knobs that rebuild the model | Model event `part_build{script, params, sliders, toggles, choices}` `:700` | real (no input, empty) + reconstructed `.built` |
| **clock/timers** (Timers) | `extensions/clock/src/app.ts:334-378`, state `:79-101` | space | auto, min 3×1, preferred 4×2, grows | `clock.changed` | `state` | A2UI: List → **Line** (running, ringing, `left ← remainingMs`, `elapsed ← elapsedMs`, `asOf`) | Timers and stopwatches, ticking live | None in the widget (the agent's tools are `new`, `toggle`, `lap`, `reset`, `delete`) | reconstructed (`.running`, `.ringing`, `.empty`); the clock wasn't connected |
| **brain/\<hash\>** (agent-made view) | `packages/gateway/src/brain.ts:595-663`, `views.ts:86-198` | chat, or placed in a space | — | none (static) | — | Either A2UI components (any basic or house part, including Grid of **Widget**s) or **McpApp** page `{"@path": "/page"}` | Anything the agent composes | Whatever its parts do | reconstructed (`brain__view.components`, `.page`) plus `catalog__{basic, house, charts, legacy}` covering every part no live widget uses |
| hello/notes (kit template, not installed) | `packages/kit/template/src/app.ts:104-129` | space | — | `hello.note_added` | `list` | List → Line | — | — | reconstructed |

**No widget:** the other extensions. Google sign-in reuses browser/tab.

**Not A2UI:**
- iPhone Live Activities are three compiled templates: countdown, progress and status (`apps/iphone/Activities/Views.swift:107-140`, data in `Shared/SwitchActivity.swift:10-32`). Printers drive one (`3d-printing/src/live.ts`).
- Wallet passes.
- There are no WidgetKit home-screen widgets.

---

## (c) Home tiles and inline chat widgets

### Space widgets ("Home tiles")

Home is the root space (`CONCEPTS.md:154`). Every space has the same layout (`CONCEPTS.md:155-156`): the band, a left rail, the chat in the middle, and **the space's widgets on the right**, "each full width at its own height; the column scrolls as a whole, nothing inside a widget does".

**Placements** (`packages/brain/src/widgets.ts`):
- Table: `widgets(id, app, name, space, position, input JSON, cols, rows)` (`:146-150`).
- Ids are `app/name`, then `app/name#n` for each further placement (`:8-12, 42-49`). One widget can be placed several times, each with its own input.
- The agent's tools are `widgets`, `place_widget` and `remove_widget` (`brain.ts:453-507`).
- Current state, from `brain_widgets`:
  - **home:** `spotify/playing`, `macos-…-mac-b/vitals` (4×1), `macos-…-mac-a/vitals`, `linux-box-a/vitals`
  - **shop:** 5 printers, `shop/orders`, `resin/saturn` (4×3)
  - **lab:** 5 printers again (`#2` placements)
  - **desk:** `system/usage`, `browser/preview{url, every: 30m}`

**Desktop** (`apps/desktop/src/widgets/column.rs:63-136`):
- Shown only when the window is wide enough: 27% of the viewport, one scroll for the column, placement order.
- `in_column = true`, which hides captions and starts a Grid at 1 column.
- A cell whose root "shows nothing" (`render.rs:246-320`, e.g. Spotify with `now: []`) is drawn offscreen at 0 size but kept alive, so a Feed keeps polling.
- Each cell has its own error boundary.
- Hairline rules between cells, and 16 px extra after a live-picture cell.

**iPhone** (`apps/iphone/Switchboard/Widgets/WidgetsView.swift:7-71`):
- The space's "Widgets" tab holds one full-width column with rules between cells.
- A cell showing only headings or captions collapses to 0 height.
- `cols`/`rows` are never read.

**Size hints:** `size.empty: "hide"` (Spotify) means hide the cell when it is empty. `aspect`, `ratio`, `min`, `preferred`, `max` and `grows` are stored as defaults, but only McpApp `ratio` is used today (iPhone).

### Inline chat widgets

`show_widget` (`packages/gateway/src/brain.ts:631-661`) takes one of:
- an app's widget (`app`, `name`, `input`), which must include `chat` in its `surfaces`;
- an existing `brain/<name>`;
- a new view (`title` plus `components` / `data`, or a `page` with a `height`).

A new view is validated by `surfaceOf` (`views.ts:86-140`), `onExcessProperty: "error"`, and kept as a blob named by its hash (`views.ts:144`). The tool then posts `PostMessage{space, text: title, widget: {app, name, input?}}`. The chat line stores only `{app, name, input?}` (`packages/brain/src/messages.ts:25-29,128`).

**Desktop** (`widgets/chat_widget.rs:42-65`):
- Key `<app>/<name>#<seq>`.
- Full column width between section rules.
- No title bar, no plate and no empty-hiding; nothing is drawn until the surface loads.
- It refreshes on its widget's `refresh` events like a placed one, so **a chat widget stays live**: the object keeps its own state, and every place it's drawn re-reads it.

**iPhone** `ChatWidget.swift`, used in:
- chat lines (`Views/ChatPane.swift:331`)
- the task feed (`TaskFeed.swift:79`)
- asks (`AskSheet.swift:436`)

**Items and asks:** an action item can carry widgets (`autonomy/src/app.ts:679-680, 837`, `ItemWidgets` wired at `packages/core/src/server.ts:524-537` without the chat-surface check). A feed update carries one widget (`autonomy/src/app.ts:1927-1947`).

**Own window** (desktop `widgets/window.rs:35-165`):
- 1000×740 with a drag band titled in the SIGN font. A root Document or Diff fills it and grows it to 1240×880.
- Opened by Document and Diff (`window::open(View{app, name: widget, input: {doc|diff}})`).
- iPhone uses a full-screen cover for Diff only.

**Published pages** (`/p/<token>`, web renderer) draw a static snapshot. They can't press, tick, poll a Feed or embed a Widget (`surface-html.ts:1326`).
