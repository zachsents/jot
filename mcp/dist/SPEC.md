# Jot: the spec

Jot is a terse UI language an agent writes instead of HTML, JSX or MDX. It compiles to a platform-neutral IR, which is [A2UI v1.0](IR.md) plus a few fields, drawn natively by each backend: the web (this repo), gpui on the Mac and SwiftUI on the iPhone. **The grammar on this page is frozen.** Jot grows only by vocabulary: new component, behavior, state and token names, never new syntax. Anything the vocabulary can't say goes in a fenced block in a language that already exists.

## Lines

- One element per line. Indentation (2 spaces) nests. No closing tags.
- The first word is the component (`card`, `slider`, `table`). A line that starts with `"text"` is a `text`.
- Every prefix of a document renders: a half-written line draws as far as it got, an unclosed string ends at the line's end, an unclosed fence shows its code in the box it will fill. So a widget draws while it streams.
- `// comment` runs to the end of the line.

## Tokens on a line

| Token | Meaning |
|---|---|
| `"Hello {#name}"` | content; `{expr}` interpolates. A second string is the subtitle. A text's string takes inline Markdown (`**bold**` `*em*` `~~strike~~` `==highlight==` `` `code` `` `[link](url)`; a leading `- ` or `1. ` makes it a list item), and `fmt:` formats the values it shows |
| `#id` | a stateful value: a slider's number, a switch's boolean, a list's order, a multi-pick's list |
| `=value` | its default (`=5`, `=on`, `="Lisbon"`, `=mon,wed` for a list) |
| `@name` | binds a collection; the element's children repeat once per row, no loop syntax |
| `^field` | a field of the current row |
| `^price * #qty` | simple math: `+ - * /` with numbers, `^fields` and `#ids` |
| `+trait` | a behavior, stackable: `+sortable +roving +typeahead +multiselect +dismissable` |
| `!action` | after-hook: once it happens, the agent hears it (with the value, the row and the state) |
| `?action` | before-hook: waits for the agent's approval, and doesn't happen if refused |
| `:state` | the tokens after it apply in that state: `:checked tone:accent` |
| `:above` `:below` `:left` `:right` | where a popup part goes |
| `key:value` | a semantic token (`tone:danger size:sm gap:2 w:[372px]`) or a prop (`step:0.5 icon:plus sort:#by`); values can be `#id` or `^field` |
| `[raw]` | an arbitrary value: `w:[372px]` `bg:[#0b1020]` |
| `1..14` | a range |
| `a \| b \| c` | options (words, numbers, labels like `7d` or `2026-07`, or "strings") |
| `multiple` `required` | a bare flag word is a boolean prop |
| `> part` | a part: `select #room > popup :above`; on its own line, `> item :selected tone:accent` styles the parent's part; `#room > popup ...` styles a part of an element declared elsewhere |
| `grow` `mono` `wrap` `center` `strike` | style flags (`:checked strike` strikes a done item) |

Tokens: `tone` (neutral accent positive warning danger info muted), `size` (xs sm md lg xl 2xl 3xl 4xl), `weight`, `variant` (solid soft outline ghost), `w h minw maxw` (× 4px, `full`, or `[raw]`), `gap pad padx pady`, `radius`, `align` (start center end between), `cols`, `bg fg border shadow aspect opacity`. Formats (`fmt:` on text, stat, slider and charts): `usd` (or any currency code) `pct` `int` `compact` `0`–`9` decimals `mmss` `date` `time`. States: `checked unchecked selected highlighted open pressed hover focus disabled dragging moving empty`.

## Components of your own

```
def stat-card "Label" "0"
  card pad:4
    caption ^text
    title ^sub size:2xl
    slot
stat-card "Revenue" "$12.4k"
  sparkline @trend y:v
```

`def name` declares a component from Jot. Its first string arrives as `^text`, its second as `^sub`; tokens, an `@collection` and events on an instance land on the def's root (a parameter can hold one too: `rows:@people` read as `list ^rows`); `slot` is where an instance's children go. `#ids` inside a def are local to each instance.

## Fenced blocks: what the vocabulary can't say

A fence indented under an element is that element's body; a fence on its own line is a node of its own. Fences stay nodes in the IR, so they can be addressed, diffed and repaired one at a time. The exact contract of each is in [ESCAPES.md](ESCAPES.md).

| Fence | Where | What it is |
|---|---|---|
| ` ```wgsl ` | `shader h:[240px]` | `fn frag(uv: vec2f) -> vec4f`, with `u.time`, `u.mouse`, `u.res` and every numeric `#id` as `u.<id>` |
| ` ```js ` | `canvas h:[280px]` | a sandboxed draw script: `frame(t => ...)`, `pointer`, `on`, `clear rect circle line path text` |
| ` ```js ` | alone (logic) | sandboxed: `state`, `set`, `push`, `on(action)`, `derive`, `every`, `after`; only its widget's state |
| ` ```vega-lite ` | `chart @rows` | a Vega-Lite spec; the collection is its data |
| ` ```css ` | alone | CSS scoped to the widget |
| ` ```html ` | alone | sanitized HTML, no scripts; `{#id}` in it reads state, live |
| ` ```json ` | alone, or `data @name` | a raw IR node, or a collection's rows |

Code blocks run sandboxed with only the capabilities the widget hands them: read and write its own state, draw, fire and handle its actions. No network, no files, no DOM. The design is one WebAssembly runtime everywhere (the browser's wasm on the web, wasmtime in gpui, wasm3 on the iPhone, which has no JIT), with JavaScript running in QuickJS compiled to wasm so the agent can write and fix blocks fast; compiled languages (Rust, Zig, C to wasm) are for heavy blocks. Canvas code emits draw commands the host paints. On the web this ships today: `logic` and `canvas` run in QuickJS-in-wasm inside a worker, with four host functions (set, log, error, timer), values crossing as JSON, a 3s deadline per call and a 64 MB cap. Unknown names throw, and there is no `Intl`, `setTimeout` or `fetch`. gpui and SwiftUI don't run code blocks yet.

## Errors go back to the agent

Every block that fails in the real render reports `{ block, nodeId, line, nodeLine, message }`: a WGSL compile or draw error, a shader that paints one flat color, a script that throws (now or later, in a click handler), a Vega-Lite spec that doesn't parse or draws nothing, CSS the browser would drop, HTML it would patch up, JSON that doesn't parse. The agent fixes only the broken blocks (`fix <line>` and the new fence), spliced in place. Live mode does this before anyone sees the error, at most 3 times, with a quiet "fixing" state on the block meanwhile.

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
  button "Book" tone:accent ?book
```

## Vocabulary

<!-- generated by `bun scripts/spec.ts` from src/lang/vocab: edit the docs there -->

107 components and 38 behaviors.

### Layout

- `card`: a surface with an optional title and subtitle: `card "Stays" "3 nights" w:[420px]`
- `section`: a titled group inside a card: `section "Network"`
- `row`: horizontal stack: `row gap:2 align:between`
- `col`: vertical stack: `col gap:1`
- `grid`: a grid: `grid cols:3 gap:2`
- `divider`: a hairline: `divider` (or `divider vertical`)
- `spacer`: pushes siblings apart: `row` → `text "a"`, `spacer`, `text "b"`
- `stack`: children layered on top of each other (the last on top): `stack h:[200px]`
- `wrap`: a row that wraps: `wrap gap:1` (tags, chips)

### Content

- `text`: text, live: `text "{#n} left" size:sm tone:muted`. Its string takes inline Markdown: `**bold**` `*em*` `~~strike~~` `==highlight==` `` `code` `` `[link](url)`, and a string starting `- ` (or `1. `) is a list item; `fmt:` formats the values it shows (`usd` `pct` `int` `compact` `2` for decimals, `mmss` `date` `time`, any currency code; `fmt:int,mmss` one per `{value}`): `text "**{#n}** raised" fmt:usd` / `"- **Warmer:** Portland by 3°F"`
- `title`: a heading: `title "Aurora"`
- `badge`: a small label: `badge "New" tone:accent icon:sparkle`
- `icon`: an icon from the uniform set: `icon bed` (or `icon ^kind`)
- `avatar`: an image url, emoji or initials: `avatar ^photo` / `avatar "Zach Sents"`
- `image`: an image: `image src:^url aspect:[16/9] alt:"Lisbon"`
- `stat`: a label over a big value; `fmt:` `prefix:` `suffix:` format it: `stat "Revenue" "$12.4k" delta:4.2` / `stat "Raised" #total fmt:usd`
- `kbd`: a key cap: `kbd "⌘K"`
- `link`: a link; external links open in a new tab: `link "Docs" href:"https://ui-sdk.dev"`
- `item`: an item in a menu, list, accordion or tree: `item "Copy" icon:copy !copy`
- `heading`: a section heading: `heading "Recent"`
- `caption`: small secondary text, with inline Markdown and `fmt:` like `text`: `caption "Updated 2m ago"`
- `code`: inline code: `code "npm i jot"`

### Controls

- `button`: a button; `!action` reports, `?action` waits for approval, `toggles:#id` flips a boolean, `inc:#n` steps a number, `copy:` puts text on the clipboard (`copy:#list`, or a string that reads `{#id}`): `button "Save" tone:accent !save` / `button icon:trash label:"Delete" ?delete` / `button "Copy list" icon:copy copy:#list`
- `tabs`: tabs: `tabs #view` with `tab "Overview"` children whose children are the panel
- `tab`: one tab and its panel: `tab "Activity" icon:bell badge:3`
- `meter`: a meter, 0..1 or `max:`: `meter ^price / 400` / `meter #cpu max:100 "CPU"`
- `progress`: progress, 0..1 (or a percentage); no value is indeterminate: `progress #pct / 100 tone:accent`
- `popover`: a trigger and a popup of any content: `popover "Filters" icon:settings > popup :below`
- `menu`: a menu button; children are `item`s (nested items are submenus), `divider`s, `checkbox` items: `menu icon:more label:"Actions"`
- `panel`: a panel shown while its #id is true; pair with `+dismissable` and a `button toggles:#id`: `panel #help +dismissable > popup :below`
- `list`: a list over `@collection`; its children repeat per row (`^field` reads it); stack behaviors: `list @todos +sortable +typeahead`

### Forms

- `toggle`: a button that stays pressed; `icon:` for an icon-only one: `toggle #pin "Pin" icon:star`
- `switch`: an on/off switch beside its label: `switch #wifi "Wi-Fi" =on`
- `checkbox`: a checkbox with its label and an optional description; `^field` binds it to a row: `checkbox #terms "I agree to the terms" "Required to continue"`
- `slider`: a slider over a range with its value shown; `step:`, `fmt:` (as on `text`), `prefix:` and `suffix:` (or `unit:`) around the value, `ticks:1,30,60,100` labels those values under it (`ticks:5`: five, evenly; a unit glued to the number like `%` labels them too): `slider #nights 1..14 =5 "Nights"` / `slider #save 0..7000 =500 prefix:"$" fmt:int ticks:0,3500,7000`
- `segmented`: a segmented control; tone names as options draw swatches: `segmented #sort price | rating | distance`
- `select`: a select from options, children `item`s or a bound `@collection`; `multiple` (its value a list: `="a,b"` picks two), `placeholder:`, `> popup :above`: `select #room "Room" single | double | suite`
- `input`: a one-line text field; `kind:email|url|tel|search`, `placeholder:`, `icon:`, `required` (validated inside a `field`); Enter fires its events: `input #email kind:email placeholder:"you@example.com" required`
- `rating`: stars; `max:` (5), `readonly`, or a value expression to show one: `rating #stars =4`
- `textarea`: multi-line text that grows as you type (auto-resize); `placeholder:`, `rows:`, `max:` adds a character count, `required`; Cmd/Ctrl+Enter fires its events: `textarea #bio "Bio" placeholder:"A line about you" max:280`
- `password`: a password field with a show/hide toggle; `new` asks password managers for a new password, `required`, `min:` a minimum length; Enter fires its events: `password #pw "Password" new required`
- `number`: a number field with − and + buttons, arrow keys and a drag-to-scrub label; a range clamps it, `step:`, `unit:`: `number #qty "Quantity" 0..99 =1 step:1`
- `otp`: a one-time code in boxes; `length:` (6), `letters` or `alphanumeric`; filling every box fires its events: `otp #code length:6 !verify`
- `tokens`: tag entry: type and press Enter or a comma to add a tag, Backspace or × removes one; its value is a list; options are the starting tags: `tokens #tags "Tags" design | research`
- `file`: files from a drop zone, a paste or the picker, listed with remove buttons; `accept:"image/*,.pdf"`, `multiple`, `max:` files, `size:` max bytes; its value is a list of { name size type }: `file #docs "Attachments" accept:".pdf,image/*" multiple`
- `color`: a color picker: a saturation/brightness area, a hue slider, a hex input and presets (options, else a house palette); its value is hex: `color #brand "Brand" ="#3a63f0"`
- `cropper`: crop an image: drag or arrow-key the selection, resize from its handles, zoom, rotate and flip; `src:`, `aspect:1`, `circle`, `frame` (pan the image under a fixed frame); its value is the crop { x y width height rotation flipX flipY }: `cropper #crop src:"https://…/photo.jpg" aspect:1 circle`
- `field`: labels, describes and validates the control inside it: errors show after a submit attempt or when you leave a filled field, from the browser's checks (`required`, `kind:email`) or from `error:"…"` / `error:#id`; a `?submit`/`!submit` button waits until every field is valid: `field "Email" "We never share it"` with `input #email kind:email required` inside
- `fieldset`: groups fields under a legend and an optional description; `disabled:` disables every control in it: `fieldset "Shipping" "Where we send your order"` with `field`s inside
- `label`: a form label; `for:#id` names that control and a press on it reaches it: `label "Plan" for:#plan`
- `radio`: one of several options, arrows move and check; options, or children `item "Label" "description" value:x`; `row` lays them out in a line: `radio #size "Size" s | m | l`
- `checks`: several of several options; its value is the list checked, in option order; `=a` or `="a,b"` checks some at first, `row` lays them out in a line: `checks #days mon | tue | wed`
- `toggles`: a row of toggle buttons with one tab stop; an option that names an icon draws it (named by its tooltip); one pressed (its value) or `multiple` (a list): `toggles #fmt bold | italic | underline multiple`
- `date`: type a date or pick it from a calendar popup; `min:` `max:` (ISO dates), `range` for a start and end (a list), `> popup :above`; its value is an ISO date: `date #due "Due" =2026-12-24`
- `dateinput`: a date typed one segment at a time in the locale's order; `time` (or `granularity:minute`) adds the time; its value is ISO: `dateinput #birthday "Birthday"`
- `time`: a time typed one segment at a time on the locale's clock; `cycle:24`, `seconds`; its value is 24-hour `HH:MM`: `time #at "Starts at" =09:30`
- `calendar`: a month grid; `mode:range` (a [start, end] list) or `mode:multiple` (a list), `months:2`, `min:` `max:`: `calendar #stay mode:range months:2`

### Lists and pickers

- `combobox`: type to filter, then choose: options from `a | b`, `item` children, `section "Group"` children or `@rows` (`^label`/`^name`); `multiple` shows chips, `creatable` offers the query; `!action` on choose. `combobox #fruit "Fruit" apple | banana | cherry !pick`
- `autocomplete`: free text with suggestions (`a | b`, `item` children or `@rows`); the value is the text, `!action` on choosing a suggestion or Enter. `autocomplete #city "City" Lisbon | Porto | Faro !go`
- `listbox`: an inline list to choose one (or several with `multiple`); type to jump, `section "Group"` children group options. `listbox #size "Size" small | medium | large !pick`
- `command`: a command palette: a search field over `item "Label" icon:x shortcut:"mod+k" !action` children, grouped by `section "Group"`; running an item fires its `!action` (and the palette's). Works inline or in a dialog. `command "Search commands…"`
- `tree`: a tree: nested `item "Label"` children (`open` starts expanded) or `@rows` with a `children` field; arrows expand and collapse, `#id` holds the selection (or the checked values with `checks`); `+sortable` drags rows and nests them (createTreeReorder). `tree #file @files checks +sortable !open`
- `mention`: a message field where typing the trigger (`trigger:@`, default `@`) opens a menu of `@rows` or `item` children; a `section "/"` child adds a trigger of its own. `!action` on choose. `mention #msg "Message" trigger:@ @people !mention`
- `waterfall`: a timing waterfall over `@spans` rows with `^start` `^end` (ms) and `^label` (`^parent` nests); arrows move, Enter selects a span into `#id` and fires `!action`. `waterfall #span @spans !inspect`
- `pagination`: page links with previous and next; `#id` holds the page (from 1), `pages:` the count (or `total:` and `size:`). `pagination #page pages:12 !page`
- `timeline`: events on a line: `event "Title" "detail" time:"9:41" status:current icon:check` children, or `@rows` (`^title` `^detail` `^time` `^status`); `horizontal` runs it sideways. `timeline "Activity"`
- `event`: an event on a timeline: `event "Deployed" "v2.4.1 is live" time:"2:32 PM" status:complete`
- `stepper`: steps in order: `step "Title" "desc"` children whose children are each step's panel, with Back and Next (`finish:"Place order"` on the last); `#id` holds the current step, `!action` on each change. `stepper #step`
- `step`: a step of a stepper; its children are its panel: `step "Payment" "Card or wallet"`

### Overlays and navigation

- `dialog`: a modal dialog: title, description, children are its body; opened by `trigger:"…"` or any `button toggles:#id`; a `button … close` or `!action` inside closes it. `dialog #edit "Edit profile" "Saved to your account" trigger:"Edit"`
- `alert`: a confirm/cancel alert dialog; confirming fires its events (`?x` waits for approval). `alert #del "Delete file?" "This can't be undone" confirm:"Delete" tone:danger ?delete`
- `drawer`: a sheet from an edge (`side:bottom|right|left|top`), drag to dismiss, `snap:[0.5,1]` snap points; children are its body. `drawer #cart "Cart" side:right trigger:"Cart"`
- `tooltip`: a hint on hover and keyboard focus, wrapping its single child (alone: an info button). `tooltip "Copy link"` + child `button icon:copy !copy`; or `tip:"…"` on any element: `stat "Revenue" "$12.4k" tip:"Last 30 days"`
- `hovercard`: a link that previews its children in a card while the pointer rests on it. `hovercard "Ada Lovelace" href:"/people/ada"`
- `toast`: a notification that shows when its #id turns true (then resets it); `action:"Undo"` + `!undo`, `sticky`, `duration:6000`. `toast #saved "Saved" "Your changes are live" tone:positive`
- `accordion`: stacked disclosures: `item "Title"` children whose own children are the panel; `multiple`; `#open` holds the open titles. `accordion #open multiple =Shipping`
- `collapsible`: one disclosure: a trigger and a body that shows while #id is true. `collapsible #more "Show details"`
- `carousel`: slides with previous/next, indicators and autoplay (`play:5` seconds, `loop`, `per:2`); children are slides, or one slide per row of `@collection`; `#page` from 1. `carousel @photos "Featured" play:5`
- `nav`: site navigation: `item "Products"` children whose `link "Title" "Blurb" href:"…"` children open in a flyout; `link` children are top-level links. `nav "Main"`
- `menubar`: an app menu bar: `menu "File"` children each holding `item "New" shortcut:"⌘N" !new`, `divider`, nested items (submenus), `checkbox` items. `menubar "App"`
- `toolbar`: a row of buttons, toggles, menus and `divider`s with one Tab stop and arrow keys between them (`vertical`). `toolbar "Formatting"`
- `scroll`: a scrolling region with slim custom scrollbars; give it `h:`; `stick` keeps the end in view as content grows. `scroll h:[240px]`
- `split`: resizable panes: `pane` children with `size:30` (percent) `min:20` `collapse`; drag or arrow-key the handles (`vertical`); `!resize` on release, `#layout` holds the sizes. `split h:[280px]`
- `pane`: one pane of a `split`: `pane "Files" size:30 min:20`; its children are the pane

### Data, charts and media

- `table`: a data grid over `@rows`; children `column "Name" ^field` (a column's own children are its cell template). Flags: `select` (checkbox column), props `sort:#s` `filter:#q` `limit:`, `h:` for a scrolling height; `!sort` `!select` `!activate` `!copy`. `table @people #picked select sort:#by filter:#q h:[360px]`
- `column`: a table column: header text, then the cell's value; its own children are a cell template drawn per row. `align:end mono w:[120px]`. `column "Status" ^status` / `column "Done"` + child `checkbox ^done`
- `bars`: a bar chart: `x:` category, `y:` value; `color:field` groups (add `stack` to stack), `horizontal` flips it; `h:` height; `highlight:#v` keeps the bar whose x is v bright, `labels` writes each value, `fmt:` formats them. `bars @sales x:month y:revenue color:region stack h:[220px]`
- `lines`: a line chart: `x:` (dates, numbers or categories) and `y:`, `color:field` for one line per series; `highlight:#v` rings the point whose x is v, `labels` writes each value by its point, `fmt:` formats the values (axis, labels, tooltip). `lines @visits x:day y:count color:source` / `lines @runs x:run y:secs highlight:#run fmt:mmss`
- `area`: an area chart, like `lines` (`highlight:`, `labels`, `fmt:` too); `stack` stacks the series. `area @usage x:day y:gb color:plan stack`
- `scatter`: a scatter plot: `x:` `y:` numbers, `color:` series, `size:` a field for bubble size; `highlight:`, `labels`, `fmt:` as on `lines`. `scatter @cars x:hp y:mpg color:origin`
- `donut`: a donut chart: `theta:` the value, `color:` the category (or `y:` / `x:`). `donut @share theta:value color:browser`
- `histogram`: a histogram of one numeric field: `x:` the field, `bins:` how many. `histogram @orders x:total bins:20`
- `sparkline`: a tiny line with no axes for a trend inline: `y:` the value (`x:` optional, else the row order); `area` fills under it. `sparkline @trend y:v tone:positive`
- `heatmap`: a calendar heatmap: one square per day by week (columns) and weekday (rows), shaded by `y:`. `heatmap @days x:date y:count tone:positive`
- `video`: a video with native controls: `src:` the file, `poster:` a still, `captions:` a VTT track; flags `autoplay muted loop`; `!play` `!ended`. `video "Launch film" src:"/media/film.mp4" poster:"/media/film.jpg"`
- `audio`: an audio player: play/pause, a seek slider, time and mute; the first string is the title, a second the artist. `audio "Episode 12" "The data issue" src:"/media/ep12.mp3"`
- `empty`: an empty state: a title, a description, `icon:`; children are its actions. `empty "No results" "Try another search" icon:search`
- `avatars`: an overlapping group of avatars from `@people` (each row's `avatar`/`photo`/`image` or its `name` initials), `max:4` then +N. `avatars @team max:4`
- `kv`: a key/value list: children `item "Label" "value"` (or `item "Label" ^field`, or the item's own children as the value; `fmt:` `prefix:` `suffix:` format it). `kv` + `item "Plan" "Pro"`

### Fenced blocks

- `shader`: a WGSL fragment shader: `fn frag(uv: vec2f) -> vec4f`; uniforms u.time u.mouse u.res + every numeric #id
- `canvas`: a sandboxed draw script with a tiny draw API
- `chart`: a Vega-Lite spec; `@collection` fills its data
- `data`: `data @name` + a JSON fence: a collection
- `html`: raw HTML; `{#id}` in it reads state, live (escaped)
- `json`: a raw widget-IR node in JSON
- `style`: CSS scoped to this widget
- `logic`: sandboxed JS that may only read and write this widget's state

### Behaviors on a container's items

- `+roving`: one Tab stop; arrows, Home and End move focus between items (on by default in a group; `loop:false` stops at the ends): `list @rows +roving` (`createRovingFocus`)
- `+typeahead`: type letters to jump to an item by its label: `list @people +typeahead` (`createTypeahead, labelOf`)
- `+sortable`: drag to reorder (scrolls at the edges); Space picks up, arrows move, Space drops, Escape cancels; Alt+Arrow moves one place: `list @tasks +sortable !reorder` (`createReorder (its createAutoScroll is on)`)
- `+select`: pick one item: click, Space or Enter selects; the value binds to `#id` (else `#<collection>_selected`), `:selected` styles it, `!action` gets it: `list #plan @plans +select !pick` (`createSelection`)
- `+multiselect`: pick many: Ctrl/Cmd-click or Space toggles, Shift-click and Shift+Arrow select ranges, Ctrl/Cmd+A all, Escape clears; binds a list of values: `list #picked @files +multiselect` (`createSelection (multiple)`)
- `+grid`: 2D arrow keys over items wrapped in rows (`cols:4`, else the measured columns); Home/End row ends, Ctrl+Home/End corners, PageUp/PageDown: `grid @photos +grid +multiselect cols:4` (`createGridFocus`)
- `+spatial`: arrows move to the visually nearest item in that direction, for free layouts (wraps, masonry, boards): `wrap @tiles +spatial` (`spatialMove, nearestInDirection`)
- `+transfer`: drag or carry items between lists that share `group:name` (a kanban); Space picks up, arrows place, Left/Right change list, Alt+Arrow moves at once; both collections update and it's announced: `list @todo +transfer group:board !move` (`createTransfer`)
- `+lasso`: drag a rectangle from empty space to select the items it touches (Shift adds, Escape cancels); shares +multiselect's selection: `wrap @photos +multiselect +lasso` (`createLasso`)
- `+virtual`: render only the visible rows of a big `@collection` in a fixed-height list (10,000 rows stay fast); Home/End/PageUp/PageDown reach unrendered rows: `list @log +virtual h:[400px]` (`createVirtualizer`)
- `+stick`: a log that follows new rows unless the reader scrolled up, with a jump-to-latest button: `list @messages +stick h:[320px]` (`createStickToBottom`)
- `+wheel`: an iOS-style wheel picker: scroll, drag or arrow keys; the centered item is the value `#id`: `list #hour @hours +wheel` (`bindScrollPicker (+ createSelection)`)
- `+swipe`: swipe a row aside to reveal its actions (item children `row > actions`, or `button "…" swipe`); a full swipe runs the first; Left/Right on a row opens them, Escape closes: `list @mail +swipe` (`createSwipeActions`)
- `+editable`: Enter, F2 or double-click edits an item's text in place (the `field:` prop, else the first `^field` it shows); Enter saves, Escape cancels, `!action` gets it: `list @files +editable field:name !rename` (`createInlineEdit`)
- `+recover`: when the focused item is removed, focus moves to its neighbor (on in every group; `recover:false` turns it off): `list @todos +recover` (`createFocusRecovery`)
- `+autoscroll`: a drag near a scroller's edge scrolls it: on by default in +sortable/+transfer; +autoscroll adds it to +lasso and sets `edge:` and `speed:`: `list @rows +transfer +autoscroll edge:64` (`createAutoScroll`)

### Behaviors on an element

- `+dismissable`: Escape or a press outside sets its `#id` false (it hides while false) and fires its `!action` with the reason; joins the UI SDK layer stack, so a menu opened inside closes first. A `panel` binds its own layer: `card #tip =on +dismissable !dismissed` (`bindLayer`)
- `+trap`: a focus trap for a custom modal region: while it shows (its `#id` isn't false) focus moves in, Tab and Shift+Tab cycle inside, focus can't leave, and it returns to where it was when the region hides: `card #sheet =on +trap +dismissable` (Jot's own)
- `+float`: floats beside its anchor (the button that `toggles:` its #id, else its previous sibling), flipping and shifting at the viewport edges; `:above :below :left :right` pick the side; hides while its #id is false: `card #tip =off +float :right +dismissable` (`position`)
- `+movable`: drag it anywhere inside its parent, or focus it and press the arrows (Alt+arrows per the UI SDK; Shift for a big step); its offset binds to `#id` as `{x,y}`; Escape cancels a drag; `step:` snaps: `card "Note" #note +movable step:8 !moved` (`createMove`)
- `+resizable`: pull its right edge, bottom edge or corner (focusable handles; arrows resize, Shift for big steps, Escape cancels a drag); its size binds to `#id` as `{width,height}`: `card "Notes" #size +resizable !resized` (`createResize`)
- `+hold`: its `!action` fires only after a long press (pointer, or Space/Enter held; Escape cancels; the button fills over `delay:`); a short press just says "press and hold": `button "Delete project" tone:danger +hold delay:1200 !delete` (`bindHold`)
- `+repeat`: steps once on press and keeps stepping while held (pointer or Space/Enter), each step doing its `inc:`/`dec:`/`set:` and firing its `!action`: `button icon:plus label:"More" inc:#qty +repeat` (`bindRepeat`)
- `+pad`: a 2D pad: press or drag to pick a point, or focus its thumb and use the arrows (Shift, PageUp/PageDown, Home/End); `#id` holds `{x,y}` from 0 to 1 (y grows upward); its `!action` fires when a gesture settles: `col #mix +pad label:"Mix" h:[180px] !mixed` (`createArea`)
- `+pan`: pans and zooms its content: drag empty space, scroll, pinch or Ctrl/Cmd+scroll; focus it and press + − 0 (and arrows); Space+drag pans from anywhere; `#id` holds `{x,y,zoom}`: `card "Floor plan" #view +pan h:[260px]` (`createViewport`)
- `+connect`: children marked `port` can be wired: drag from one port to another, or focus a port, press Enter, pick a port with the arrows and press Enter (Escape cancels, Delete unplugs); `#id` holds `[{from,to}]`: `row #wires +connect` with `card "Prompt" port` children (`createConnect`)
- `+spans`: ranges on tracks, like a schedule: drag empty track to draw, drag a span to move it, pull its ends to resize; focused span: arrows move, Shift+arrows resize, Up/Down change track, Delete removes; tracks are its options, spans its `@collection` (or `#id`) of `{id,track,start,end,title,tone}`; `readonly` only shows them, `mark:#v` draws a line across the tracks at v: `card "Rooms" @bookings +spans Atlas | Birch min:9 max:17 step:0.5 unit:h` (`createSpans`)
- `+preview`: its options preview before they're chosen: hover or arrow to an option and `#id` shows it, click/Enter/Space keeps it (firing `!action`), Escape or leaving puts it back; a press can slide across options: `row #font +preview Inter | Georgia | Menlo !font` (`createPreview`)
- `+drag`: a drag of the element (3px threshold, pointer captured, Escape cancels) fires its `!action` with `{dx,dy}` when it ends, and writes that to `#id`; focused, the arrows send 10px steps (Shift 50): `card "Drag me" #delta +drag !dragged` (`bindDrag`)
- `+fling`: a card you throw sideways: momentum (velocity × projection) decides whether it flies off left or right or springs back, it rubber-bands past `limit:`, and a fling fires `!action` with the side and sets `#id`; Left/Right arrows fling, Escape springs back; it returns when `#id` is cleared: `card "Swipe me" #swiped +fling !swiped` (`createVelocityTracker + projectDistance + solveSpring + rubberBand (@ui-sdk/core/gesture)`)
- `+shortcut`: a page-wide keyboard shortcut that presses the element; `key:` takes `mod` (Cmd on Apple, Ctrl elsewhere) `shift alt`; it shows the keys (⌘K / Ctrl+K) and sets aria-keyshortcuts: `button "Search" +shortcut key:"mod+k" !search` (`registerShortcut (@ui-sdk/core/shortcuts), formatShortcut, ariaKeyshortcuts`)
- `+history`: ArrowUp/ArrowDown in its input bring back earlier entries, like a terminal; Enter records the entry (and fires `!action`) and clears the field: `input #cmd "Command" +history !run` (`createInputHistory`)
- `+undo`: Cmd/Ctrl+Z undoes and Shift+Cmd/Ctrl+Z (or Ctrl+Y) redoes the state changes made inside it (every #id and @collection of its children; a slider drag is one step); fires `!action` with `undo`/`redo`: `card "Editor" +undo` (`createUndoStack + matchesShortcut`)
- `+persist`: its `#id` (or `@collection`, or every #id inside it when it has none) is kept in localStorage and comes back after a reload, in every tab; `persist:"name"` picks the storage key: `switch #dark "Dark mode" +persist` (`createLocalStorage`)
- `+announce`: screen readers hear its text whenever it changes (polite; `tone:danger` or `urgent:true` is assertive): `text "{#count} results" +announce` (`announce`)
- `+findable`: while its `#id` is false it's hidden but searchable (hidden=until-found): the browser's find-in-page, or a link to an id inside it, finds the text, opens it and fires `!action`: `col #more =off +findable` (`bindFindable + hiddenAttrs`)
- `+collapse`: opens and closes with an animated height as its `#id` flips (a button with `toggles:#id` drives it; focus inside returns to that button when it closes); with `+findable` a closed one is searchable: `col #details =off +collapse` (`bindPanel`)
- `+avoidkeyboard`: a bar at the bottom lifts above the on-screen keyboard while a field has focus (it gets `data-keyboard` then): `row +avoidkeyboard` holding an input and a Send button (`bindAvoidKeyboard`)
