# Switch → Jot mapping

This maps every Switch part and widget (see `inventory.md`) onto Jot vocabulary, using the frozen grammar in `docs/SPEC.md`: vocabulary can grow, syntax can't. Each entry is marked with one of three labels:
- **MAPS**: existing Jot vocabulary covers it, and the entry names which.
- **NEW**: new vocabulary is needed. The entry proposes a name and its props.
- **LIMIT**: a stated limitation.

## 0. Cross-cutting model differences (settle these first)

| Switch / A2UI concept | Jot today | Proposal |
|---|---|---|
| Data model updated by the host: `updateDataModel` replaces the whole value on every refresh event | `data @name` (json fence), `@name` collections | **MAPS** for reading. A refresh replaces the data, and the IR must keep component identity across it: Switch applies only data after the first load (`host.rs:308-325`). Entity state (`#id`) must survive a data swap. |
| `{"@path":"/abs"}`, relative paths inside a template | `^field` (current item), `@name` | **MAPS**. Absolute reads from inside an item (`asOf: {"@path":"/asOf"}` in clock, `/now` in Spotify) need `@name.field`. **NEW (token form only):** allow `@asOf` as a scalar root read. |
| Template children `{componentId, path}` over an array **or an object's keys** | `@name` repeats children per item | **MAPS** for arrays. **NEW:** object-keyed iteration (`^key`). |
| Two-way binding: an input writes back to the bound `@path` in the shared data model, which the host and other parts read (Slider, CheckBox, ChoicePicker, TextField, DateTimeInput, Model's `src`) | `#id` is widget-local state | **NEW:** `bind:` token, e.g. `slider #width bind:^value`. The entity mirrors that path, and the IR carries the path, so a host round-trip (`part_build` context) sees it. Without it, analysis/part can't be expressed. |
| `@call formatString` / `formatNumber` / `formatCurrency` / `formatDate` / `pluralize` | `"{expr}"` interpolation, basic math | **NEW:** `fmt:` token on text and stat (`fmt:currency:USD`, `fmt:date:"EEE h:mm a"`, `fmt:number:1`, `fmt:plural:item`), plus `prefix:` and `suffix:` (charts and Meter use these everywhere). |
| Button `action.event {name, context}` → `POST /widgets/{app}/{name}` with the context; house parts call `action` with `args` merged with the values | `!action` (after-hook, event to the agent), `?action` (before-hook) | **MAPS** in shape (`!set_filament`). **NEW:** the target is the widget's *own extension tool*, not the agent. Proposed IR: `!tool` events with an `args:` token taking `^field` (e.g. `!heat args:^args`). Entity values are merged in by key. |
| `functionCall openUrl` | `link` | **MAPS:** `link`, or `button href:^url`. |
| A call's pending and error state, drawn in the part (Pick spinner, Check dim, Entry error, Model draft) | states: checked selected open pressed hover focus disabled dragging moving | **NEW states:** `:pending` and `:failed`. **NEW part:** `error`, the last failed call's message, addressed with `> error`. |
| `checks [{condition, message}]` on inputs, and a Button disabled while they fail | none | **NEW:** `+required`, `pattern:[regex]`, `minlen:`/`maxlen:`, `error:"msg"`. A button with `+valid` is disabled until its form passes. |
| Widget envelope: `title`, `surfaces` (chat/space), `size {aspect, ratio, min, preferred, max, grows, empty:"hide"}`, `refresh` event types, per-placement `settings` | `aspect` token | **LIMIT/NEW:** host metadata, outside the UI tree. Carry it in the IR envelope (`meta: {surfaces, size, refresh, settings}`), not as components. `empty:hide` needs a rule for when a widget counts as empty. Switch's rule: captions, headings and dividers don't count (`render.rs:246-320`). |
| Hide-when-empty per part (a caption never shows in a space column; heading-only Text doesn't count) | none | **NEW:** `+quiet`, meaning "doesn't count as content". Alternatively, define `empty` as never counting. |
| House look tokens: ink/ink2/ink3, line-1/line-2, go/yellow/orange/red, series-1..8, SIGN font for plates | `tone` (neutral accent positive warning danger info muted) | **MAPS** mostly: ink2/ink3 → `tone:muted`, `go` → `tone:positive`, `red` → `tone:danger`. **LIMIT:** the SIGN font (plates, window titles) and fixed series order are theme concerns. |

## (a) Catalog parts

### A2UI basic catalog

| Switch part | Jot | Status / notes |
|---|---|---|
| Text | `text "…"` | **MAPS.** Markdown body: **NEW** `text md` flag (or a ` ```md ` fence). Switch Text is full Markdown with tables, task lists and links. A leading `# ` → `title`. `variant:caption` → `text tone:muted size:sm +quiet`. |
| Image | `image ^url` | **MAPS.** `variant avatar` → `avatar`. `icon` → `image w:6 h:6`. `header` → `image h:[200px]`. `fit:` → **NEW** `fit:cover\|contain\|fill\|none\|scaledown` token. `description` → alt string. |
| Icon | `icon name` | **MAPS**, with a **LIMIT**: A2UI has 59 icon names and Jot about 32. Needs an alias table: calendarToday → calendar, skipNext → next, … The missing ones to add: mail, phone, lock, folder, download, upload, share, refresh, warning, error, home, cart, volume*, visibility. `{svgPath}` → **NEW** `icon path:[M…]`. |
| Video | `video ^url poster:^posterUrl` | **MAPS** (media `video`). Switch adds a house transport and lets only one player play at a time. Make that **NEW** behavior `+exclusive`. |
| AudioPlayer | `audio ^url "description"` | **MAPS**. `+exclusive` as for Video. |
| Row | `row` | **MAPS.** `weight:n` → `grow` (or **NEW** `grow:n`). `justify spaceBetween` → `align:between`. **NEW** align values `around`, `evenly`, `stretch`. |
| Column | `col` | **MAPS**, except the camera layout. A Column holding a Feed puts the picture edge to edge, Rows as black plates over its top-left, and the rest as a band on its foot. Express that with `stack` plus `> plate` positioning, or **NEW** `feed` with slots `> plate`, `> band` (see Feed). |
| List | `list` (vertical), `row`/`scroll` (horizontal) | **MAPS.** Switch's List is a plain repeat with no list chrome. Use `col @items` or `list @items`. |
| Card | `card` / `section` | **MAPS**, with a **LIMIT** on look: Switch's Card has no box, just a hairline after it. Use `section`, or `card variant:ghost`. |
| Tabs | `tabs` + `tab` | **MAPS.** The chosen tab is local state, as in Jot. |
| Modal | `dialog` | **MAPS:** a `dialog` with its trigger button. |
| Divider | `divider` | **MAPS.** `axis:vertical` → `divider vertical` (a **NEW** flag if it's missing). |
| Button | `button "…" !event` | **MAPS.** `variant:primary` → `tone:positive variant:solid` (Switch's green Go key). `borderless` → `variant:ghost`. `default` → `variant:outline`. A button whose child is a full-width image (browser/preview) needs `button` to wrap an `image` child. Nesting allows that; confirm the backends draw it edge to edge. |
| TextField | `input` / `textarea` / `password` / `number` | **MAPS.** `variant` picks the component. Needs `bind:` and checks (see §0). |
| CheckBox | `checkbox #id "label"` | **MAPS** (plus `bind:`). |
| ChoicePicker | `radio` (mutuallyExclusive), `checks` (multipleSelection), `tokens`/`segmented` (chips), `combobox` (filterable) | **MAPS.** The value is always a string array. `options` bound from data → `radio @options`. |
| Slider | `slider #id min..max` | **MAPS.** `steps` is a number of divisions, not a step size: convert `step = (max - min) / steps`. **NEW** `unit:` token. The drum-counter readout is a look (**LIMIT**, or `> value mono`). |
| DateTimeInput | `date`, `time` | **MAPS.** With both `enableDate` and `enableTime`, use **NEW** `datetime` or `date +time`. `min:` and `max:` as tokens. ISO string out. |

### Switch house parts

| Switch part | Jot | Status / proposal |
|---|---|---|
| **Line** (label, running, ringing, `left` counting down, `elapsed` counting up, `asOf`) | none | **NEW `timer`**, e.g. `timer "Tea" left:^remainingMs asof:@asOf :running` or `elapsed:^elapsedMs`. It renders mark, label and a time (m:ss / h:mm:ss). The time ticks in the renderer from `asof` while `:running` (Switch: desktop 125 ms, iPhone 1 s), and the page snapshot computes it once. Also **NEW states** `:running` and `:ringing` (hand mark). This is the core of clock/timers and resin's status line. |
| Marks (runner, hand, stop, warn), shared by Line, Slot, Row, Title | `badge`/`icon` | **NEW `mark`** content atom: `mark running\|needs\|stop\|warn`. `running` is an animated runner glyph that ticks on a beat. Used by 5 parts and almost every widget. |
| **Slot** (time, title, running, needsYou, conflict) | `row` + `text ^time w:[68px] tone:muted size:sm` + `mark` + `text ^title` | **MAPS** as a composition once `mark` exists. Optional sugar: **NEW** `slot`. Close to `timeline`, but Switch's version is flat lines with no rail. |
| **Field** (label, value, alert) | `kv` | **MAPS:** `kv ^label ^value`, with `:alert` or `tone:danger` plus `mark warn`. The value wraps to its own line when it doesn't fit (ViewThatFits); that should be a backend behavior of `kv`. |
| **Title** (label, needsYou) | `title` | **MAPS** (`title ^label` + `mark needs`). |
| **Row** (mark, label, detail, alert, values[], progress 0–100, endsAt countdown, url, children as wrapping cells ≥ `min`, `note` tooltip) | `row` + `mark` + `text` + `text tone:muted` + `stat` + `progress` + `link` + `tooltip` | **NEW `status`**, because the composition loses the house behaviors: the 2 px progress rule along the foot, the h:mm countdown to `ends:` (ticking every 30 s), the whole line as a link, children as min-width wrapping cells, and the plate look over a feed. Props: `status ^label mark:^mark detail:^detail :alert values:^values progress:^progress ends:^endsAt href:^url min:[72px]` with `> cells`. The countdown alone is `timer ends:^endsAt fmt:hm`. **Second most used part** (printers, usage, archive, northwind, ops, marketplace, analysis, business). |
| **Pick** (swatch/title/label key → popover of choice groups (words or RRGGBB swatches, plus a `custom` hex field) → Set calls `action(args + picks)`; `current`; `strong`; `press`) | `popover` + `segmented` (word groups) + `color` (swatches) + `button "Set" !action` | Partly **MAPS**: popover, segmented, color and button all exist. Two pieces are new. **NEW `swatch`** content atom: `swatch ^hex`, a color square. **NEW `pick`** sugar: `pick ^label swatch:^swatch title:^title groups:^groups current:^current !set_filament args:^args :strong`. It has form semantics: choices stay local until Set, the Set key is valid only once every group has a value, and it closes on success and shows the error on failure. `press:true` means it's an action key, not a reading (`button`). Groups bound from data, so each item offers its own (printer heat cells): that needs `@`-iteration inside the popover. |
| **Feed** (polled frame from `action(args)` every `every` ms, `ratio`; frames older than 10 s dropped; 204 = unchanged) | `image` | **NEW `feed`**: `feed !camera args:^camera every:1000 aspect:16/9`. An image whose source is a tool polled on an interval. It shows an error in place of the frame, and polls only while visible or active. With slots `> plate` (name-plate overlay) and `> band` (a strip under the picture), it covers the camera Column layout. **LIMIT:** page snapshots can't poll. |
| **Check** (ring calls `action(args)`; `done`; detail; no optimistic flip) | `checkbox ^done "label" !toggle` | **MAPS** with the §0 additions: it must be **server-authoritative** (the value comes from data, the press fires `!tool` and doesn't flip locally) and show `:pending`. Proposed `+authoritative` behavior, or the rule "a checkbox with `!tool` and no `#id` never flips locally". |
| **Entry** (Enter → `action(args + {field: text})`, cleared on success) | `input !add` | **MAPS** plus **NEW** behavior `+submit` (Enter fires, clears on success) and `field:` naming the arg key. |
| **Playing** (art, title, by, back/toggle/next tools, progress rule ticking from `at + (now − asOf)` over `length`; paused = one quiet line) | `row` + `image` + `text` + `button icon:… !previous/!toggle/!next` + `progress` | Composition **MAPS**. Missing: a **live progress** that runs from a clock. **NEW:** `progress at:^at of:^length asof:^asOf :running` (shared with `timer`), plus `:paused` state styling. Optional sugar: **NEW `nowplaying`**. Spotify hides entirely when `now` is empty. |
| **Document** (inline opener line → own-window reader with tools content/define/ask/highlight/…) | `row` + `link` | **LIMIT:** the reader is a native app view, not UI vocabulary. **NEW (generic):** `open:app/name input:^…` on any `row`/`button` to open another widget in its own window. Document then becomes `status ^title detail:"{^comments} comments" open:reader/document`. |
| **Diff** (title, before/after, ±counts, rows `{k,t,p,s,a,b,m}`, prose vs code, folded stretches, side by side when wide) | `code` | **NEW `diff`**: `diff @rows before:^before after:^after prose`, with inline mode = summary line plus `open:` into a window. **LIMIT** if kept out of core: use a `html`/`canvas` escape. |
| **Grid** (columns 1–6, `min` px per column, hairlines, short last row stretches) | `grid cols:3` | **MAPS.** **NEW** `min:[220px]` token (fewer columns when narrow) and a `divided` flag for hairlines. |
| **Gallery** `strip` (sideways scroll, images 160 tall, overflow count) / `slider` (one at a time, scrub track "12/40", swipe, full screen) | `carousel`, `scroll` + `row` | **MAPS:** strip → `scroll` + `row h:[160px]`; slider → `carousel`. **NEW:** `+scrub` (track with position "n/N") and `+lightbox` (full-screen viewer on press). |
| **Widget** (embed another widget live: app, name, input; own refresh and actions; depth ≤ 4) | none | **NEW `widget`**: `widget printers/printer-p1p input:^input`. An IR node the host resolves to another widget's tree, live. **LIMIT:** page snapshots draw nothing. Needed for agent dashboards: a Grid of Widgets. |
| **Model** (3D viewer: src, material, color, layer, error; on context change calls a tool after 80 ms, one at a time, and writes `src`/`name`/`error` back) | `canvas`/`shader` escape | **NEW `model`** media atom (`model ^src material:^material color:^color layer:0.2`), plus the "call a tool when these entities change, debounced" pattern as **NEW** behavior `+live !part_build every:80`. **LIMIT:** desktop/iPhone only; not in `catalog.ts`. |
| Legacy `Stack` / `Lines` / `Picture` / `Head` / `Empty` | `col` / `list` / `image` / `title` / `empty` | **MAPS** (`empty "No orders"` exists in Jot). |

### Charts (Jot: Vega-Lite underneath)

| Switch | Jot | Notes |
|---|---|---|
| BarChart (`labels`, `series` 1–8, `stacked`, `horizontal`, prefix/suffix, height) | `bars` | **MAPS.** Needs `stacked` and `horizontal` flags and `prefix:`/`suffix:`. The series shape `{name, values[]}` over shared `labels` must pivot to long-form Vega data, so the IR should accept the wide shape. |
| LineChart (`ticks`, `max`, `limit` red rule, nulls break lines) | `lines` | **MAPS.** **NEW** `ticks:`, `max:`, `limit:` (a rule mark in `tone:danger`). |
| AreaChart (+stacked) | `area` | **MAPS.** system/usage uses `max:100 limit:100 suffix:% h:[64px]`. |
| Sparkline (last point marked, one line tall) | `sparkline` | **MAPS.** |
| DonutChart (total in the middle, more than 6 slices fold into Other) | `donut` | **MAPS.** Folding into Other and the center total should be backend defaults. |
| ScatterChart (1–3 series, xLabel, yLabel) | `scatter` | **MAPS.** |
| Histogram (`bins`, Sturges' rule) | `histogram` | **MAPS.** |
| CalendarHeatmap (`days[{date, value}]`, weeks of squares, Sunday on top, 5 shades) | `heatmap` | **MAPS** if `heatmap` gets a calendar layout: **NEW** `heatmap kind:calendar`. |
| Meter (label, value, max 100, prefix/suffix) | `meter` | **MAPS.** |
| Hover/tap callouts, keyboard cursor; fixed palette never cycled | Vega tooltips | **LIMIT/look:** pin the series palette to `series-1..8` in order. |

### McpApp (custom HTML page)

| Switch | Jot | Status |
|---|---|---|
| McpApp `{title, htmlContent, data.paths.toolInput\|toolResult, allowedTools, csp, permissions}`: a sandboxed iframe or webview with the MCP Apps bridge (initialize, tool-input, tool-result, `tools/call` limited to allowedTools, size-changed, open-link, data-model-change) | `html` (sanitized, no script), `canvas` (sandboxed js), `logic` | **NEW escape `frame`**: ` ```html ` under `frame tools:wispr_route\|wispr_forget input:@input result:@` runs unsanitized in a sandbox with the MCP Apps bridge. **LIMIT:** Jot's `html` is sanitized, so the vitals, wispr, browser/tab and watch pages can't be recreated faithfully. Better parity: **recreate them natively** (vitals = `stat`/`meter` cells + `image`; watch = `canvas` with `frame(t => …)`; wispr = `select`/`textarea`/`button`; browser/tab = `feed` + pointer events → **NEW** `feed +input !browser_input`). |

## (b) Widgets

| Widget | Jot sketch | New vocabulary it needs |
|---|---|---|
| **printers/printer-\*** | `col` → `feed !camera args:@camera every:1000 aspect:16/9`, with `> plate`: `status @line mark:^mark detail:^detail progress:^progress ends:^endsAt :alert` and `> band`: cells `pick ^label swatch:^swatch title:^title !set_filament args:^args` + heat cells `pick … groups:^groups current:^current !^action args:^args` | `feed` (+plate/band slots), `status`, `mark`, `pick`, `swatch`, `:pending`/`:failed`, `!tool args:`, the action name taken from data (`!^action`, **NEW**: a dynamic action) |
| **spotify/playing** | `list @now` → `nowplaying` or `row`(image ^art, text ^title "^by", button icon:back !previous, button icon:pause !toggle, button icon:next !next) + `progress at:^at of:^length asof:^asOf :running`; envelope `empty:hide` | live `progress`, `:playing`/`:paused` styling, `empty:hide` |
| **macos/linux vitals** (McpApp) | Native: `card` → `row`(image machine-art, title ^machine) + `grid cols:6` of `stat`/`meter` (CPU, Load, Disk free, Memory, Pressure, Swap, Battery or Temp) with `:alert tone:danger` | none if recreated natively (the isometric picture becomes a static `image`); else `frame` |
| **shop/orders** | `col` → `list @rows` → `status ^label mark:^mark detail:^detail :alert values:^values progress:^progress href:^url`; `empty ^empty` | `status`, `mark` |
| **resin/saturn** | `col` → `col @frames` → `feed !camera every:8000 aspect:16/9`; `timer ^line` (Line with label only) | `feed`, `timer` (label-only Line = `text` + `mark`) |
| **system/usage** | `list @services` → `col`(title ^label, `list ^accounts` → `status ^label mark:^mark detail:^detail` → `list ^charts` → col(`status ^label detail:^detail values:^values`, `area ^series labels:^labels ticks:^ticks max:100 limit:100 suffix:% h:[64px]`)) | `status`, chart `ticks`/`max`/`limit`/`suffix`, nested `^field` iteration |
| **browser/preview** | `button variant:ghost href:@url` → `image @image fit:cover "^title"`; per-placement setting `every` | envelope `settings`, `fit:` |
| **browser/tab** (McpApp) | `feed !browser_view args:@input every:500 +input !browser_input` (click / scroll / type / key at x,y) | `feed` with pointer/keyboard input forwarding (**NEW** `+input`), or `frame` |
| **calendar/agenda** | `col` → `title "{@day}"`, `list @rows` → `slot`/row(`text ^time w:[68px] tone:muted`, `mark running/needs/warn`, `text ^title`), `empty @empty` | `mark` (`slot` optional) |
| **calendar/event** | `col` → `title @title`(+mark needs), `list @fields` → `kv ^label ^value`, `list @people` → `kv` | `mark` only |
| **contacts/person** | `col` → `title @name`, `list @facts` → `kv ^label ^value` | none |
| **inbox/inbox**, **inbox/messages** | `list @conversations` → slot(`^time`, `^line`, `mark needs` when `^needsYou`) | `mark` (+ conditional mark: `mark needs :^needsYou`, a **NEW** data-driven state) |
| **reader/document**, **reader/documents** | `status ^title detail:"{^comments} comments · {^threads} threads · {^detail}" open:reader/document input:{doc:^doc}` | `open:` (window), **LIMIT:** the reader view itself |
| **reader/diff** | `diff @rows before:@before after:@after prose:@prose` (inline: summary + `open:`) | `diff`, `open:` |
| **wispr/compose** (McpApp) | Native: `col` → `row`(select #source Flow\|Selection, button "Open draft" !wispr_restore, button "Delete" ?wispr_forget), `textarea #text`, `row`(select #to Draft\|Notes\|Switch, segmented Edit\|Preview, button "Save draft" !wispr_route) | none (dynamic button label from state: `"{…}"`) |
| **watch/face** (McpApp) | `canvas h:[…]` with a ` ```js ` fence: `frame(t => …)` drawing the SVG face | none (canvas escape) |
| **archive/drive** | `col` → `list @rows` → `status … progress:^progress ends:^endsAt`, `empty @empty` | `status` (ETA countdown) |
| **ops/production** | `list @rows` → `status ^label mark:^mark detail:^detail values:^values :alert` | `status` |
| **business-identity/identity** | `col` → `title`, `list @fields` → `kv`, `list @due` → `status`, `list @warnings` → `status :alert`, `empty` | `status` |
| **marketplace/watches**, **/chats** | `col` → `list @rows` → `status`, `empty @empty` | `status`, `mark` |
| **analysis/studies** | `list @studies` → `status … progress:^progress ends:^endsAt values:^values` | `status` |
| **analysis/part** | `col` → `model @src material:@material color:@color :failed +live !part_build`, `col @sliders` → `slider bind:^value min:^min max:^max steps:^steps unit:^unit "^label"`, `col @toggles` → `checkbox bind:^value`, `col @choices` → `tokens bind:^value options:^options` | `model`, `bind:`, `unit:`, bound min/max/steps/options, `+live` debounced tool call writing back |
| **clock/timers** | `list @clocks` → `timer ^name left:^remainingMs elapsed:^elapsedMs asof:@asOf :running:^running :ringing:^ringing` | `timer`, `:running`/`:ringing`, data-driven states |
| **brain views** | Whatever the agent writes in Jot. A Grid of live widgets = `grid cols:3 min:[220px]` → `widget printers/printer-p1p` … | `widget`, `min:` |

## Proposed new vocabulary (summary)

**Components**
- `status`: the house Row. mark, label, detail, values, progress rule, `ends:` countdown, `href`, wrapping cells.
- `timer`: the house Line. Live countdown or count-up from `asof`, or `ends:`.
- `mark`: running / needs / stop / warn glyph. The running glyph animates.
- `feed`: polled live image, with `> plate` / `> band` slots and optional `+input`.
- `pick`: key → popover of choice groups → Set calls a tool.
- `swatch`: a color square.
- `widget`: live embed of another widget.
- `model`: 3D viewer.
- `diff`: rows of kept / cut / added / changed, with prose or code modes.
- `nowplaying`: optional sugar over row + live progress.
- `slot`: optional sugar over the time-column row.
- `datetime`: date and time together.
- `frame` escape: a sandboxed HTML app with the MCP Apps bridge.

**Props / tokens**
- `bind:` (write-through to a data path)
- `fmt:` (number / currency / date / plural), `prefix:`, `suffix:`, `unit:`
- `fit:`
- `min:` (grid minimum column width)
- chart `ticks:`, `max:`, `limit:`, `stacked`, `horizontal`, `kind:calendar` on `heatmap`
- `args:` on `!tool` events, plus dynamic action names (`!^action`)
- `open:app/name input:` (open a widget in its own window)
- `icon path:`
- align `around`, `evenly`, `stretch`
- `grow:n`

**Behaviors**
- `+submit` (Enter fires and clears)
- `+authoritative` (a press never flips local state)
- `+live` (debounced tool call on entity change, with write-back)
- `+exclusive` (one media player at a time)
- `+scrub` and `+lightbox` (gallery)
- `+input` (forward pointer and keys from a feed)
- `+quiet` (doesn't count as content for hide-when-empty)
- validation: `+required`, `pattern:`, `minlen:`, `maxlen:`, `error:`, `+valid`

**States**
- `:pending`, `:failed` (plus an `> error` part)
- `:running`, `:ringing`, `:paused`, `:alert`
- data-driven states (`:running:^running`)

**Envelope (IR metadata, not UI)**
- `surfaces`, `size {aspect, ratio, min, preferred, max, grows, empty:hide}`, `refresh` event types, per-placement `settings`.

## Limitations to state in the parity report

1. **McpApp pages can't be reproduced inside Jot's sanitized `html`.** Vitals, wispr, browser/tab and the watch face need native recreations or a `frame` escape.
2. **Document's reader and Diff's window are app views,** outside the vocabulary. Jot can only draw the inline opener line, plus `open:`.
3. **Some things don't work in published-page snapshots** (Switch's web renderer has the same gaps). Timers don't tick, Feeds don't poll, Widgets don't embed, and nothing presses.
4. **Two real bugs to keep in the originals:**
   - `shop/orders` sends `progress` as 0–0.8 when the catalog says 0–100.
   - `printers` binds props the catalog doesn't declare (`note` on Row, `press` on Pick), and `analysis/part` binds Slider/ChoicePicker props that aren't in the basic schema. Jot's IR must tolerate extra props, or the parity test will fail on Switch's own payloads.
5. **Desktop and iPhone don't fully agree.**
   - iPhone doesn't draw Document.
   - iPhone McpApp is one-way.
   - Text Markdown is full on desktop and a subset on iPhone.
   - Chart interaction is hover on desktop and tap on iPhone.

   Parity should target the desktop behavior and note these iPhone differences.
