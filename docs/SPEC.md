# Jot language specification

Jot is a compact UI language for agents. Agents can use Jot instead of HTML, JSX or MDX. Jot compiles to a platform-neutral IR that extends [A2UI v1.0](IR.md). The native render targets are the web (this repo), gpui on Mac and SwiftUI on iPhone.

**The grammar on this page is fixed.** Jot adds names for components, behaviors, states and tokens without changes to the syntax. For other features, use a fenced block in an existing language.

## Lines

- Write one element per line. Indent children by 2 spaces. Omit closing tags.
- Start each line with a component name (`card`, `slider`, `table`). A line that starts with `"text"` defines a `text` element.
- Jot renders every prefix of the stream, even a partial line. An unclosed string ends at the end of the line. An open fence displays its code in the space for the result.
- A `// comment` extends to the end of the line.

## Tokens on a line

| Token | Meaning |
|---|---|
| `"Hello {#name}"` | Jot interpolates `{expr}` in the content. A second string sets the subtitle. Text supports inline Markdown: `**bold**` `*em*` `~~strike~~` `==highlight==` `` `code` `` `[link](url)`. Start a list item with `- ` or `1. `. Use `fmt:` to format the values in both strings. |
| `#id` | Stores state, such as a slider number, switch boolean, list order or list of selected values. |
| `=value` | Sets the default (`=5`, `=on`, `="Lisbon"`, `=mon,wed` for a list). |
| `@name` | References host data. A container repeats its children once per row without a loop. An object counts as one row. A value element uses the data directly (`title @day`, `status @line.label`). Props, strings and expressions can reference the value (`asof:@asOf`, `"{@line.label}"`, `meter @load / @cores`). Use dots for nested fields (`@line.cells`, `^current.type`). Use `.0` to select a list element. A word after a word list tests membership (`@alerting.cpu`). |
| `^field` | Reads a field from the current row. A container with a list in its `^field` head repeats its children for each item (`col ^accounts`). |
| `^done ^label` | Two fields on a control: the first is what it holds, the second its label (`checkbox ^done ^label`). On an `item`, a label and its value. On an `event`, `step` or `title`, a title and its detail. A string after the first field is the second line there too (`item ^name "by {^who}"`). |
| `^price * #qty` | Use `+ - * /` with numbers, `^fields`, `#ids` and `@names`. |
| `+trait` | Combines behaviors on one element: `+sortable +roving +typeahead +multiselect +dismissable`. |
| `!action` | After hook. Jot sends the value, row and state to the agent after the action. |
| `?action` | Before hook. Jot runs the action only if the agent approves it. |
| `:state` | The tokens that follow apply in this state: `:checked tone:accent`. |
| `:above` `:below` `:left` `:right` | Sets the popup position. |
| `key:value` | Sets a semantic token (`tone:danger size:sm gap:2 w:[372px]`) or a prop (`step:0.5 icon:plus sort:#by`). Values can reference `#id`, `^field` or `@name`, a whole value at a time: `{^field}` inside a prop's string stays as written (`href:^url`, not `href:"/rooms/{^id}"`). |
| `[raw]` | an arbitrary value: `w:[372px]` `bg:[#0b1020]` |
| `1..14` | a range |
| `a \| b \| c` | options (words, numbers, labels like `7d` or `2026-07`, or "strings") |
| `multiple` `required` | A flag without a value sets a boolean prop. |
| `> part` | Selects a part: `select #room > popup :above`. On a separate line, `> item :selected tone:accent` styles the parent’s part. Use `#room > popup ...` to style a part of an element elsewhere. |
| `grow` `mono` `wrap` `center` `strike` `truncate` | Style flags. Use `:checked strike` to cross out a completed item. The `truncate` flag limits text to one line with a final … |

With `@rows`, each item child (`item`, `event`, `step`, `tab`, `link`, `button`) is a template: its words, props, `when:`, actions and children read the current row, including at each level of a tree. Without a template the component reads its usual fields from the row.

**Style tokens**

- `tone`: `neutral accent positive warning danger info muted`
- `size`: `xs sm md lg xl 2xl 3xl 4xl`
- `weight` and `variant` (`solid soft outline ghost` for `variant`)
- `w h minw maxw`: units of 4px, `full` or `[raw]`
- `gap pad padx pady`, `radius`, `align` (`start center end between`), `cols`
- `bg fg border shadow aspect opacity`

**Formats**

Use `fmt:` on text, stat, slider and chart elements.

- `usd` or any currency code, `pct`, `int`, `compact`, `0`–`9` decimals
- `mmss`, `date`, `time`
- `short`: one decimal for values below ten
- `count`: the length of a list
- `plural:thread` or `plural:child/children`

**States**

Jot supports `checked unchecked selected highlighted open pressed hover focus disabled dragging moving empty`. A prop or a tool call can set additional states. Use a prop with the same name, such as `alert:^alert`. Additional states: `running ringing paused alert needs conflict pending failed`.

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

Declare a Jot component with `def name`. The first string sets `^text`. The second sets `^sub`. An instance passes its tokens, `@collection` and events to the root of the definition. A parameter can also hold a collection: use `list ^rows` to read `rows:@people`.

Use `slot` to place the children of an instance. Each instance has its own local `#ids`.

## Fenced blocks for custom code

Indent a fence under an element to define its body. A fence right after an element that needs one (a `canvas` with no script, a `chart` with no spec) is its body too, however it is indented. Any other standalone fence creates a separate node. The IR preserves each fence as a node. You can address, diff or repair one node at a time. [ESCAPES.md](ESCAPES.md) defines each contract.

| Fence | Where | What it is |
|---|---|---|
| ` ```wgsl ` | `shader h:[240px]` | `fn frag(uv: vec2f) -> vec4f`, with `u.time`, `u.mouse`, `u.res` and every numeric `#id` as `u.<id>` |
| ` ```js ` | `canvas h:[280px]` | a sandboxed draw script: `frame(t => ...)`, `pointer`, `on`, `clear rect circle line path text` |
| ` ```js ` | alone (logic) | sandboxed: `state`, `set`, `push`, `on(action)`, `derive`, `every`, `after`; only its widget's state |
| ` ```vega-lite ` | `chart @rows` | a Vega-Lite spec; the collection is its data |
| ` ```md ` | `markdown` | Markdown: headings, lists, quotes, tables, code; raw HTML stays text |
| ` ```css ` | alone | CSS scoped to the widget |
| ` ```html ` | alone | sanitized HTML, no scripts; `{#id}` in it reads state, live |
| ` ```json ` | alone, or `data @name` | a raw IR node, or a collection's rows |

Code blocks run in a sandbox. A block can read and write its widget’s state, draw, and send or handle widget actions. It cannot access the network, files or DOM. Canvas code sends draw commands to the host.

The design uses WebAssembly across platforms: browser wasm on the web, wasmtime in a desktop app and wasmi, an interpreter, on iPhone. The iPhone lacks a JIT. QuickJS runs as wasm so agents can generate and repair JavaScript blocks quickly. For compute-intensive blocks, the design uses Rust, Zig or C compiled to wasm.

On the web, `logic` and `canvas` run in QuickJS as wasm inside a worker. The worker exchanges JSON values through four host functions (set, log, error, timer). Each call has a 3s deadline. The memory limit is 64 MB. Unknown names cause exceptions. The sandbox excludes `Intl`, `setTimeout` and `fetch`.

For a renderer without a web view, the Rust crate [`blocks/`](../blocks/src/lib.rs) runs the same QuickJS and preludes for `js` and `canvas` blocks, checks `wgsl` and translates it to Metal's language, and reads a `vega-lite` spec into a chart the host draws itself (a spec it can't comes back with why, for Vega to draw elsewhere). It draws nothing: a canvas answers with outlines and words to paint, and the host paints them. Switch's gpui and SwiftUI apps are being moved onto it.

## Errors go back to the agent

The renderer reports `{ block, nodeId, line, nodeLine, message }` for each failed block. It detects these errors:

- WGSL fails to compile or draw, or a shader displays one solid color.
- A script throws an exception immediately or later in a click handler.
- A Vega-Lite spec fails to parse or produces no output.
- The browser rejects CSS or corrects HTML.
- JSON fails to parse.

The agent returns only the failed blocks as `fix <line>` followed by the new fence. Jot replaces each block in place. Live mode makes up to 3 attempts before it shows the error. The block displays a small “fixing” indicator during repair.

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

119 components and 38 behaviors.

### Layout

- `card`: a surface with an optional title and subtitle: `card "Stays" "3 nights" w:[420px]`
- `section`: a titled group inside a card: `section "Network"`
- `row`: horizontal stack: `row gap:2 align:between`
- `col`: vertical stack: `col gap:1`
- `grid`: Set the column count with `cols:3` or the minimum width in pixels with `min:`. The last row stretches to fill the grid. Use `divided` for thin lines between cells. `grid cols:3 gap:2` / `grid min:220 divided`
- `divider`: a hairline: `divider` (or `divider vertical`)
- `spacer`: pushes siblings apart: `row` → `text "a"`, `spacer`, `text "b"`
- `stack`: children layered on top of each other (the last on top): `stack h:[200px]`
- `wrap`: a row that wraps: `wrap gap:1` (tags, chips)

### Content

- `text`: Jot updates the text as values change: `text "{#n} left" size:sm tone:muted`. Strings support inline Markdown: `**bold**` `*em*` `~~strike~~` `==highlight==` `` `code` `` `[link](url)`. Start a list item with `- ` or `1. `. Use `fmt:` for `usd`, `pct`, `int`, `compact`, `2` for decimals, `mmss`, `date`, `time` or any currency code. Use `fmt:int,mmss` for one format per `{value}`. Use `short` for one decimal below ten or `count` for list length. With `plural:thread`, Jot displays "1 thread" or "3 threads". Set `or:` for empty values. `text "**{#n}** raised" fmt:usd` / `"- **Warmer:** Portland by 3°F"`
- `title`: a heading: `title "Aurora"`
- `badge`: a small label: `badge "New" tone:accent icon:sparkle`
- `icon`: Select a standard icon with `icon bed` or `icon ^kind`. An empty name hides the icon.
- `avatar`: an image url, emoji or initials: `avatar ^photo` / `avatar "Zach Sents"`
- `image`: an image: `image src:^url aspect:[16/9] alt:"Lisbon"`
- `stat`: Jot displays a label above a large value. Use `fmt:`, `prefix:` and `suffix:` to format the value. `stat "Revenue" "$12.4k" delta:4.2` / `stat "Raised" #total fmt:usd`
- `kbd`: a key cap: `kbd "⌘K"`
- `link`: External links open in a new tab. Child elements, such as an image, form the clickable area. `link "Docs" href:"https://ui-sdk.dev"` / `link href:@url` + child `image src:@image`
- `item`: an item in a menu, list, accordion or tree: `item "Copy" icon:copy !copy`
- `heading`: a section heading: `heading "Recent"`
- `caption`: small secondary text, with inline Markdown and `fmt:` like `text`: `caption "Updated 2m ago"`
- `code`: inline code: `code "npm i jot"`
- `markdown`: Use a string, a value (`markdown ^body`, `markdown @notes`) or a nested ```md fence. Markdown supports headings, paragraphs, **bold** *em* `code` [links](url), lists, quotes, tables, rules and code blocks. Links open in a new tab. Jot displays raw HTML as text. `markdown ^notes`
- `diff`: Supply rows `{k, t, p, s, a, b}` with `@rows` or `rows:^rows`. The `k` field marks unchanged (`=`), removed (`-`), new (`+`) or changed (`~`) text. Use `t` for text, `p` for word runs `[[text, -1|0|1]]` and `s` for style (h1 h2 h3 li code). The `a` and `b` fields give the old and new line numbers. Press a collapsed section to show unchanged lines. Use `prose` to limit line length. Wide views show both versions side by side. `diff @rows prose`

### Controls

- `button`: Use `!action` to report an action or `?action` to require approval. Use `toggles:#id` to invert a boolean or `inc:#n` to increment a number. A `copy:` button copies text to the clipboard (`copy:#list` or a string with `{#id}`). With `confirm:"Confirm"`, the label changes for 3 s and the user must press again. Use `open:` for another widget (`open:reader/document args:doc`). Use `href:` for a page (`href:^url`). HTTP links open in a new tab. Children supply the button content. `button "Save" tone:accent !save` / `button icon:trash label:"Delete" ?delete` / `button "Copy list" icon:copy copy:#list` / `button "Delete" confirm:"Confirm" !forget`
- `tabs`: Use `tabs #view` with `tab "Overview"` children. Each tab’s children form its panel.
- `tab`: one tab and its panel: `tab "Activity" icon:bell badge:3`
- `meter`: The range is 0..1 by default. Set `max:` to a number, `^field`, `@name` or `#id`. The label and figure appear above the bar. Use `segments:20` for cells. Any positive value activates at least one cell. Options name the levels in order (`meter @pressure normal | warn | critical segments:3`). Use `figure:` to display a different number. Format it with `fmt:`, `prefix:` and `suffix:`. The suffix uses smaller text. The `alert:` prop adds a red indicator with a triangle. `meter ^price / 400` / `meter #cpu max:100 "CPU"` / `meter @load max:@cores "Load" segments:20 fmt:short alert:@alerting.load`
- `progress`: Use 0..1, a percentage or a value relative to `max:` (a number or data reference). Omit the value for indeterminate progress. For live updates, set `at:` and the duration `of:` in ms. The start time is `asof:` (ms since epoch) or the first render. Progress updates each second while `running:` is true. `progress #pct / 100 tone:accent` / `progress at:^at of:^length asof:^asOf running:^playing`
- `popover`: a trigger and a popup of any content: `popover "Filters" icon:settings > popup :below`
- `menu`: A menu button accepts `item`, `divider` and `checkbox` children. With `@rows`, it lists its children once per row. Nested items form submenus. `menu icon:more label:"Actions"`
- `panel`: The panel appears when its #id is true. Use it with `+dismissable` and `button toggles:#id`. `panel #help +dismissable > popup :below`
- `list`: Jot repeats the children for each `@collection` row. Use `^field` to read the row. Combine traits to add behaviors. `list @todos +sortable +typeahead`

### Forms

- `toggle`: a button that stays pressed; `icon:` for an icon-only one: `toggle #pin "Pin" icon:star`
- `switch`: an on/off switch beside its label: `switch #wifi "Wi-Fi" =on`
- `checkbox`: Add a label and an optional description. Use `^field` to bind a row. With `args:`, a press calls the tool action. The checkbox dims during the call and shows errors below it. Only the returned data sets the check mark. `checkbox #terms "I agree to the terms" "Required to continue"` / `checkbox ^done "{^label}" "{^detail}" args:id !todo_toggle`
- `slider`: The slider shows the value within a range. Each row can supply `min:`, `max:`, `step:` or `steps:` (count), and `unit:`, as in `min:^min`. Use `fmt:` as on `text`. Add `prefix:` and `suffix:` or `unit:` around the value. Use `ticks:1,30,60,100` for specific labels below the track or `ticks:5` for five equally spaced labels. Labels include attached units such as `%`. `slider #nights 1..14 =5 "Nights"` / `slider #save 0..7000 =500 prefix:"$" fmt:int ticks:0,3500,7000` / `slider ^value min:^min max:^max steps:^steps unit:^unit "{^label}"`
- `segmented`: Tone names display color swatches. Use `options:^choices` or `options:@name` to supply strings or `{label, value}` objects. Jot displays the label and stores the value. For a list, Jot displays the first item and keeps the list type. `segmented #sort price | rating | distance` / `segmented ^value options:^options "{^label}"`
- `select`: Supply options, `item` children or an `@collection`. With an explicit #id (`select #room @rooms`), rows supply the options. Jot displays `^label` or `^name` and stores `^value` or `^id`. Alone, `select @room` means `#room`. Use `multiple` for a list (`="a,b"` selects two). Options include `placeholder:` and `> popup :above`. `select #room "Room" single | double | suite`
- `input`: A single-line field supports `kind:email|url|tel|search`, `placeholder:` and `icon:`. A `field` validates `required`. Enter triggers events. With `args:`, Enter calls the action with text under `field:` (default `value`). The input clears only after success. `input #email kind:email placeholder:"you@example.com" required` / `input placeholder:"Add a step" args:list=move-in field:label !todo_add`
- `rating`: stars; `max:` (5), `readonly`, or a value expression to show one: `rating #stars =4`
- `textarea`: The multiline field grows as you type. Set `placeholder:`, `rows:` or `required` as needed. Use `max:` for a character count. Cmd/Ctrl+Enter triggers events. `textarea #bio "Bio" placeholder:"A line about you" max:280`
- `password`: The field includes a visibility toggle. Set `new` to request a new password from password managers. Use `required` and `min:` for validation and minimum length. Enter triggers events. `password #pw "Password" new required`
- `number`: Use − and + buttons or arrow keys to change the number. You can also drag the label. A range limits the value. Set `step:` and `unit:` as needed. `number #qty "Quantity" 0..99 =1 step:1`
- `otp`: Each box holds part of a one-time code. Set `length:` (6), `letters` or `alphanumeric`. The last entry triggers events when all boxes contain a character. `otp #code length:6 !verify`
- `tokens`: Options set the initial tags. Type a tag and press Enter or comma to add it to the list. Use Backspace or × to remove it. `tokens #tags "Tags" design | research`
- `file`: Drop, paste or select files. Each file has a remove button. Use `accept:"image/*,.pdf"`, `multiple`, `max:` for the file count and `size:` for the byte limit. The value is a list of { name size type }. `file #docs "Attachments" accept:".pdf,image/*" multiple`
- `color`: The picker includes saturation and brightness controls, a hue slider, a hex field and presets. Options override the default palette. The value is hex. Use `swatches` to show only presets, 8 per row. Add `custom` for a hex field. `color #brand "Brand" ="#3a63f0"` / `color #color swatches custom 000000 | FFFFFF | 1E5AC8`
- `cropper`: Set the image with `src:`. Drag the selection or use arrow keys. Resize with the handles. You can zoom, rotate or flip the image. Options include `aspect:1`, `circle` and `frame` (pan under a fixed frame). The value is { x y width height rotation flipX flipY }. `cropper #crop src:"https://…/photo.jpg" aspect:1 circle`
- `field`: The field labels and describes its control. It validates the control with browser checks (`required`, `kind:email`) or `error:"…"` / `error:#id`. Errors appear after a submit attempt or when you leave a nonempty field. A `?submit`/`!submit` button requires valid values in every field. `field "Email" "We never share it"` with `input #email kind:email required` inside
- `fieldset`: Group fields under a legend with an optional description. Use `disabled:` to disable all controls in the group. `fieldset "Shipping" "Where we send your order"` with `field`s inside
- `label`: Use `for:#id` to associate the label with a control. Press the label to activate the control. `label "Plan" for:#plan`
- `radio`: Select one option with the arrow keys. Supply options or `item "Label" "description" value:x` children. Use `row` for a horizontal layout. `radio #size "Size" s | m | l`
- `checks`: Select multiple options. The list retains option order. Use `=a` or `="a,b"` for initial values. Use `row` for a horizontal layout. `checks #days mon | tue | wed`
- `toggles`: The row has one Tab stop. Icon names display icons with tooltip labels. The value identifies the pressed button. Use `multiple` for a list. `toggles #fmt bold | italic | underline multiple`
- `date`: Enter a date or select one from the calendar popup. Use ISO dates for `min:` and `max:`. The value is an ISO date. Use `range` for a list with start and end dates. Position the popup with `> popup :above`. `date #due "Due" =2026-12-24`
- `dateinput`: Enter each segment in locale order. Use `time` or `granularity:minute` to include the time. The value uses ISO format. `dateinput #birthday "Birthday"`
- `time`: Enter each segment in the local clock format. Options include `cycle:24` and `seconds`. The value uses 24-hour `HH:MM` format. `time #at "Starts at" =09:30`
- `calendar`: Use `mode:range` for a [start, end] list or `mode:multiple` for a list of dates. The month grid supports `months:2`, `min:` and `max:`. `calendar #stay mode:range months:2`

### Lists and pickers

- `combobox`: Type to filter the options. Select an option to trigger `!action`. Supply `a | b`, `item` children, `section "Group"` children or `@rows` (`^label`/`^name`). Use `multiple` for chips and `creatable` to include the query as an option. `combobox #fruit "Fruit" apple | banana | cherry !pick`
- `autocomplete`: Enter free text. Suggestions come from `a | b`, `item` children or `@rows`. The field stores the text. Enter or a selection triggers `!action`. `autocomplete #city "City" Lisbon | Porto | Faro !go`
- `listbox`: Select one item in the inline list or use `multiple` for several. Type to find an item. Use `section "Group"` children to group options. `listbox #size "Size" small | medium | large !pick`
- `command`: The command palette searches `item "Label" icon:x shortcut:"mod+k" !action` children by `section "Group"`. A selection triggers `!action` on both the item and the palette. Use it inline or in a dialog. `command "Search commands…"`
- `tree`: Nest `item "Label"` children or provide `@rows` with a `children` field. Use `open` to expand an item initially. Arrow keys expand and collapse branches. The `#id` stores the selection or the checked values with `checks`. Use `+sortable` to drag and nest rows (createTreeReorder). `tree #file @files checks +sortable !open`
- `mention`: Type the trigger (`trigger:@`, default `@`) in the message field to open a menu. Supply `@rows` or `item` children. Each `section "/"` child adds a trigger. A selection triggers `!action`. `mention #msg "Message" trigger:@ @people !mention`
- `waterfall`: Provide `@spans` with `^start` and `^end` in ms and a `^label`. Use `^parent` for nested spans. Arrow keys move focus. Enter stores the span in `#id` and triggers `!action`. `waterfall #span @spans !inspect`
- `pagination`: Page links include Previous and Next. The `#id` stores the page number, starting at 1. Set the count with `pages:` or with `total:` and `size:`. `pagination #page pages:12 !page`
- `timeline`: Supply `event "Title" "detail" time:"9:41" status:current icon:check` children or `@rows` (`^title` `^detail` `^time` `^status`). Use `horizontal` for a horizontal timeline. `timeline "Activity"`
- `event`: an event on a timeline: `event "Deployed" "v2.4.1 is live" time:"2:32 PM" status:complete`
- `stepper`: Each `step "Title" "desc"` child contains a panel. Back and Next change the step. Use `finish:"Place order"` on the last step. The `#id` stores the current step. Each change triggers `!action`. `stepper #step`
- `step`: a step of a stepper; its children are its panel: `step "Payment" "Card or wallet"`

### Overlays and navigation

- `dialog`: Supply a title and description. Children form the modal body. Use `trigger:"…"` or any `button toggles:#id` to open the dialog. With `href:`, the trigger also opens a page. A `button … close` or `!action` inside closes the dialog. `dialog #edit "Edit profile" "Saved to your account" trigger:"Edit"`
- `alert`: Choose confirm or cancel. Confirmation triggers events. Use `?x` to require approval. `alert #del "Delete file?" "This can't be undone" confirm:"Delete" tone:danger ?delete`
- `drawer`: Select an edge with `side:bottom|right|left|top`. Children form the body. Drag to close the drawer. Set snap points with `snap:[0.5,1]`. `drawer #cart "Cart" side:right trigger:"Cart"`
- `tooltip`: Hover or use keyboard focus to show a hint. Wrap one child with `tooltip "Copy link"` + child `button icon:copy !copy`. Without a child, Jot displays an info button. Use `tip:"…"` on any element. `stat "Revenue" "$12.4k" tip:"Last 30 days"`
- `hovercard`: Hover over the link to preview its children in a card. `hovercard "Ada Lovelace" href:"/people/ada"`
- `toast`: The notification appears when #id becomes true. Jot then resets #id. Options include `action:"Undo"` + `!undo`, `sticky` and `duration:6000`. `toast #saved "Saved" "Your changes are live" tone:positive`
- `accordion`: Each `item "Title"` contains a panel. Use `multiple` to keep several panels open. The `#open` list stores their titles. `accordion #open multiple =Shipping`
- `collapsible`: A trigger controls one panel. The body appears when #id is true. `collapsible #more "Show details"`
- `carousel`: Supply slides as children or use one slide per `@collection` row. The carousel includes Previous, Next and indicators. Options include autoplay (`play:5` seconds), `loop` and `per:2`. The first `#page` is 1. `carousel @photos "Featured" play:5`
- `nav`: Nest `link "Title" "Blurb" href:"…"` under `item "Products"` for a flyout. Direct `link` children appear at the top level. `nav "Main"`
- `menubar`: Add a `menu "File"` child for each menu. Menus support `item "New" shortcut:"⌘N" !new`, `divider` and `checkbox` items. Nested items form submenus. `menubar "App"`
- `toolbar`: The toolbar groups buttons, toggles, menus and `divider` elements at one Tab stop. Arrow keys move focus. Use `vertical` for a column. `toolbar "Formatting"`
- `scroll`: Set `h:` for a region with slim custom scrollbars. Use `stick` to keep the end visible as content grows. `scroll h:[240px]`
- `split`: Add `pane` children with `size:30` (percent), `min:20` and `collapse`. Drag a handle or use arrow keys. Use `vertical` for a vertical split. Release triggers `!resize`. The `#layout` value stores pane sizes. `split h:[280px]`
- `pane`: one pane of a `split`: `pane "Files" size:30 min:20`; its children are the pane

### Data, charts and media

- `table`: Bind the grid to `@rows`. Add `column "Name" ^field` children. Each column’s children define its cell template. Use `select` for a checkbox column. Props include `sort:#s`, `filter:#q`, `limit:` and `h:` for scroll height. Events: `!sort` `!select` `!activate` `!copy`. `table @people #picked select sort:#by filter:#q h:[360px]`
- `column`: Specify the header text before the cell value. Children define the cell template for each row. Style options: `align:end mono w:[120px]`. `column "Status" ^status` / `column "Done"` + child `checkbox ^done`
- `bars`: Set `x:` for categories and `y:` for values. For wide data, use `labels:` and `series:` (`[{name, values}]`). Group bars with `color:field` or add `stack` to stack them. Use `horizontal` for horizontal bars and `h:` for height. The `highlight:#v` prop highlights the bar at x = v. Use `labels` to show values and `fmt:`, `prefix:` or `suffix:` to format them. Set the upper bound with `max:` and a red line with `limit:`. `bars @sales x:month y:revenue color:region stack h:[220px]` / `bars labels:@days series:@series suffix:" g"`
- `lines`: Use dates, numbers or categories for `x:`. Set `y:` for values and `color:field` for separate series. Wide data uses `labels:` and `series:` (`[{name, values}]`). A null value breaks the line. Use `highlight:#v` to circle the point at x = v and `labels` to label each point. The `fmt:`, `prefix:` and `suffix:` props format axis values, labels and tooltips. Set y-axis ticks with `ticks:` and the upper bound with `max:`. Use `limit:` for a red line. `lines @visits x:day y:count color:source` / `lines @runs x:run y:secs highlight:#run fmt:mmss` / `lines labels:@days series:@series max:100 limit:100 suffix:%`
- `area`: Area charts support the same options as `lines`: `highlight:`, `labels`, `fmt:`, `labels:` + `series:`, `ticks:` `max:` `limit:` `prefix:` `suffix:`. Use `stack` to stack series. `area @usage x:day y:gb color:plan stack`
- `scatter`: Use numeric `x:` and `y:` values. Set `color:` for each series and `size:` for the bubble size field. Use `highlight:`, `labels` and `fmt:` as on `lines`. `scatter @cars x:hp y:mpg color:origin`
- `donut`: a donut chart: `theta:` the value, `color:` the category (or `y:` / `x:`). `donut @share theta:value color:browser`
- `histogram`: a histogram of one numeric field: `x:` the field, `bins:` how many. `histogram @orders x:total bins:20`
- `sparkline`: This inline trend line has no axes. Set `y:` for values. If you omit `x:`, Jot uses row order. Use `area` to fill the space below the line. `sparkline @trend y:v tone:positive`
- `heatmap`: Each square represents a day. Columns group weeks and rows group weekdays. The `y:` value sets the shade. `heatmap @days x:date y:count tone:positive`
- `video`: The video uses native controls. Set `src:` for the file, `poster:` for a still and `captions:` for a VTT track. Flags: `autoplay muted loop`. Events: `!play` `!ended`. `video "Launch film" src:"/media/film.mp4" poster:"/media/film.jpg"`
- `audio`: The player includes play/pause, a seek slider, time and mute. The first string sets the title. The second sets the artist. `audio "Episode 12" "The data issue" src:"/media/ep12.mp3"`
- `empty`: an empty state: a title, a description, `icon:`; children are its actions. `empty "No results" "Try another search" icon:search`
- `avatars`: Rows in `@people` supply `avatar`, `photo` or `image` for each overlapping avatar. Jot uses initials from `name` as a fallback. Use `max:4` to show +N after four avatars. `avatars @team max:4`
- `kv`: Supply key/value pairs as `item "Label" "value"` or `item "Label" ^field`. Children can supply the value. Format it with `fmt:`, `prefix:` and `suffix:`. With `@rows`, Jot repeats the `item` for each row. Use `alert:` to change the value color and add a mark. `kv` + `item "Plan" "Pro"` / `kv @fields` + `item ^label ^value alert:^alert`
- `gallery`: The horizontal strip shows pictures or other components edge to edge. Pictures retain their proportions at 160 px high, with a maximum width of 420. Other components use a width of 280. Use `slider` for one frame with a seek track, such as a Z-stack, timelapse or before/after series. The `#id` stores the current frame number from 1. Press a picture to open the full-screen gallery there. Arrow keys change pictures. Escape closes the gallery. Supply children directly or repeat them for each `@collection` row. `gallery @photos` + `image src:^url alt:^caption` / `gallery @layers slider`

### Live and from the host

- `status`: A status line has a mark, label, `detail:` and final figures (`values:` list). Set `ends:` in ms since epoch or ISO for an h:mm countdown. The 2px bottom bar accepts `progress:` from 0..1 or a percentage. With `max:`, progress uses that scale (`max:100` treats 1 as 1%). Use `alert:` to color the detail. Set `href:` to open a new tab from the whole line. Set `note:` for hover text. Flags add glyphs as on `mark` (`running:^running needs:^needsYou`). One object can supply all fields (`status @line`). Child cells wrap below the line at `min:` px (72). `status ^label mark:^mark detail:^detail alert:^alert values:^values progress:^progress ends:^endsAt href:^url`
- `mark`: Each glyph has a tooltip and an accessible name. Use `running` for an animated runner or `needs` (also `needsYou`) for a hand that indicates required input. Other names: `ringing`, `stop`, `warn` (or `alert`), `conflict`, `done`. Supply a name (`mark warn`) or data (`mark ^mark`). An empty value hides the glyph. Each true flag adds its glyph (`mark running:^running needs:^needsYou conflict:^conflict`). `mark ^mark` / `mark running:^running ringing:^ringing`
- `timer`: Use `left:` for a countdown or `elapsed:` for elapsed time in ms. While `running:` is true, the timer updates in m:ss or h:mm:ss. It starts at `asof:` (ms since epoch) or the first render. Use `ends:` (ms since epoch or ISO) for an h:mm countdown to a specific time. The timer stops at 0:00. `timer left:^remainingMs elapsed:^elapsedMs asof:@asOf running:^running` / `timer ends:^endsAt`
- `feed`: Poll a tool for frames (`tool:camera args:^args every:1000`). Switch skips unchanged frames at no cost and discards frames older than 10 s. Alternatively, use `src:` for MJPEG, a still every `every:` ms, HLS or WebRTC with `kind:whep`. Set `aspect:` (16/9). With `interactive`, clicks, wheel input and keystrokes trigger `!action` with `{kind, x, y, dy, text, key}` in image pixels. Events include other tool response fields such as a browser view’s `session`. The first child overlays the top left (a `spacer` leaves it bare). Other children form a band at the bottom. Tool errors such as an offline camera or no active hold appear on the picture. Only feed errors such as a missing source or playback failure reach the agent. `feed tool:camera args:@camera every:1000` / `feed src:"https://cam.local/stream.mjpg"`
- `model`: Load a 3D model in glTF, GLB or STL format with `src:`. Set `name:` for its name. Rotate by drag, touch or arrow keys. Zoom with Ctrl/⌘ and the wheel, a pinch or + and −. The wheel alone scrolls the page. Press 0 to reset. Use `autorotate` for rotation while the model is idle and `up:z` for Z-up files (the STL default). Set `color:` in hex. Choose `material:` from matte, silk, glossy, metal, resin or Switch names such as pla_matte. The default frame is 4:3 unless you set `h:` or `aspect:`. With `live`, Jot calls `!action` 80 ms after `args:` changes. Jot sends one call at a time with the latest values. The result supplies `src:`, `name:` and `error:`. Jot displays file load errors on the model and sends them to the agent. `model src:^src up:z autorotate` / `model src:@src color:@color live !part_build args:script,params,sliders`
- `pick`: Press a key cell to open a popover with choice groups. Set requires a selection in each group. It calls the action with `args:` and the selections. A spinner shows progress. Success closes the popover. Failure displays the error. Use `segmented #type PLA | PETG` for text or `color #color swatches custom 000000 | FFFFFF` for colors. Alternatively, supply `groups:^groups` from data (`{key, choices, swatches, custom}`). Props include `swatch:`, `title:`, `current:` for initial selections and `strong`. Selections stay local to the picker. Without groups, the cell displays a value and opens nothing. When `press:` is true, the cell displays an outlined action key. With no groups, that key calls the action immediately. `pick ^label swatch:^swatch title:^title current:^current args:^args !set_filament`
- `swatch`: Use hex with or without `#`, a CSS color or a tone. An empty value gives a hollow square. The tooltip identifies the color. `swatch ^hex` / `swatch "#1E5AC8" label:"Cobalt"`
- `meta`: Jot passes metadata to the host without a visible element. Set `title:`, `aspect:` (wide square tall), `ratio:`, `empty:hide` or `grows`. Use `refresh:` for comma-separated reload events (`*.x` matches any app). Specify `size:`, `min:` and `max:` in columns × rows (`4x3`). The host displays child controls in its settings for each placement. It passes their values to the widget tool. `meta title:"Web page" ratio:1.6 refresh:browser.preview` + `select #every "Refresh" 5m | 30m | 60m =30m`
- `widget`: The host renders a nested widget with independent data, refresh and actions. Specify `src:app/name` and `input:` (an object from data or JSON in brackets). Hosts without support display a message. `widget src:printers/printer-p1p` / `widget src:browser/preview input:@page`

### Fenced blocks

- `shader`: a WGSL fragment shader: `fn frag(uv: vec2f) -> vec4f`; uniforms u.time u.mouse u.res + every numeric #id
- `canvas`: Place a sandboxed script in a `js` fence (ESCAPES.md). It supports shape fills and strokes, SVG paths, gradients, transforms and stretched or rotated text. Use a `still` layer under `frame(fn, { fps })`. Set a fixed height with `h:[280px]` or scale with width using `ratio:1` or `ratio:16/9`. Unpainted areas remain transparent. `canvas ratio:1`
- `chart`: a Vega-Lite spec; `@collection` fills its data
- `data`: `data @name` + a JSON fence: a collection
- `html`: raw HTML; `{#id}` in it reads state, live (escaped)
- `json`: a raw widget-IR node in JSON
- `style`: CSS scoped to this widget
- `logic`: sandboxed JS that may only read and write this widget's state

### Props any element takes

- `when:`: Show the element only for a true value (`^field`, `@name` or `#id`). Empty lists and strings count as false. `mark needs when:^needsYou`
- `unless:`: Show the element only for a false value. `row unless:^playing`
- `args:`: Use a tool call for the action. Supply an object (`args:^args`, `args:@camera`) or a list of keys. Set a key with `key=value` or read it from the row, then the data model (`args:id`, `args:list=move-in`, `args:script,params`). Controls add their value (`field:`). A `pick` adds its selections. The element uses `:pending` during the call. On failure, it uses `:failed` and displays the error.
- `action:`: Use data to specify the tool action. `pick ^label action:^action args:^args`
- `open:`: Press the element to open another widget in a separate window. Use `args:` for input. `row open:reader/document args:doc`
- `or:`: the text shown when the value is missing or empty: `text ^added or:0`
- `tip:`: a tooltip on any element: `stat "Revenue" "$12.4k" tip:"Last 30 days"`
- `focus:`: The element takes focus when the value becomes true after a click or keystroke in the widget. Initial display and data arrival do not move focus. Use `button "Edit" focus:#asked` to focus Edit on request. Use `textarea #text focus:#editing` to restore focus to the text.
- `running:`: A true state prop activates the corresponding styles. For example, `running:^running` activates `:running`. Other states: `ringing paused alert needs conflict pending failed disabled`.

### Behaviors on a container's items

- `+roving`: A group has one Tab stop by default. Use arrows, Home or End to move focus. Set `loop:false` to stop at the ends. `list @rows +roving` (`createRovingFocus`)
- `+typeahead`: Type letters to find an item by label. `list @people +typeahead` (`createTypeahead, labelOf`)
- `+sortable`: Drag to reorder items. The list scrolls at the edges. Press Space to select an item, arrow keys to move it and Space to drop it. Escape cancels. Alt+Arrow moves one position. `list @tasks +sortable !reorder` (`createReorder (its createAutoScroll is on)`)
- `+select`: Click, Space or Enter selects one item. Jot stores the value in `#id` or `#<collection>_selected`. Use `:selected` to style the selection. The `!action` event includes the value. `list #plan @plans +select !pick` (`createSelection`)
- `+multiselect`: Jot stores multiple values as a list. Ctrl/Cmd-click or Space toggles an item. Shift-click and Shift+Arrow select ranges. Ctrl/Cmd+A selects all. Escape clears the selection. `list #picked @files +multiselect` (`createSelection (multiple)`)
- `+grid`: Use arrow keys for 2D navigation across rows. Set `cols:4` or let Jot measure the columns. Home/End move to row ends. Ctrl+Home/End move to corners. PageUp/PageDown move by page. `grid @photos +grid +multiselect cols:4` (`createGridFocus`)
- `+spatial`: Arrow keys move to the nearest visible item in that direction. Use this for free layouts (wraps, masonry or boards). `wrap @tiles +spatial` (`spatialMove, nearestInDirection`)
- `+transfer`: Drag items between lists with the same `group:name`, as on a kanban board. Space selects an item. Arrow keys position it. Left/Right change lists. Alt+Arrow moves it immediately. Jot updates both collections and announces the move. `list @todo +transfer group:board !move` (`createTransfer`)
- `+lasso`: Drag from empty space to select items that touch the rectangle. Shift adds items. Escape cancels. The selection matches +multiselect. `wrap @photos +multiselect +lasso` (`createLasso`)
- `+virtual`: The fixed-height list renders only visible rows of an `@collection` to keep 10,000 rows responsive. Use Home/End/PageUp/PageDown to reach other rows. `list @log +virtual h:[400px]` (`createVirtualizer`)
- `+stick`: The log scrolls to new rows unless you scroll up. A button returns to the latest row. `list @messages +stick h:[320px]` (`createStickToBottom`)
- `+wheel`: Scroll, drag or use arrow keys on the iOS-style wheel. The center item sets `#id`. `list #hour @hours +wheel` (`bindScrollPicker (+ createSelection)`)
- `+swipe`: Swipe a row to show actions (`row > actions` children or `button "…" swipe`). A full swipe runs the first action. Left/Right show actions. Escape hides them. `list @mail +swipe` (`createSwipeActions`)
- `+editable`: Press Enter or F2, or double-click to edit text in place. Jot edits `field:` or the first visible `^field`. Enter saves. Escape cancels. The `!action` event includes the new value. `list @files +editable field:name !rename` (`createInlineEdit`)
- `+recover`: If you remove the focused item, focus moves to an adjacent item. Set `recover:false` to disable this default for a group. `list @todos +recover` (`createFocusRecovery`)
- `+autoscroll`: A drag near an edge scrolls the container. This behavior is the default for +sortable and +transfer. Use +autoscroll to add it to +lasso or set `edge:` and `speed:`. `list @rows +transfer +autoscroll edge:64` (`createAutoScroll`)

### Behaviors on an element

- `+dismissable`: Escape or an outside press sets `#id` to false and hides the element. The `!action` event includes the reason. The UI SDK layer stack closes nested menus first. A `panel` binds its own layer. `card #tip =on +dismissable !dismissed` (`bindLayer`)
- `+trap`: A custom modal takes focus when its `#id` is not false. Tab and Shift+Tab cycle inside the region. Focus cannot leave until the modal closes. Jot then restores the previous focus. `card #sheet =on +trap +dismissable` (Jot's own)
- `+float`: The element floats beside the button that `toggles:` its #id or beside its previous sibling. It flips or shifts at viewport edges. Set the side with `:above :below :left :right`. A false #id hides it. `card #tip =off +float :right +dismissable` (`position`)
- `+movable`: Drag within the parent or focus the element and use arrow keys (Alt+arrows in UI SDK). Shift increases the step. Use `step:` for snap intervals. Escape cancels a drag. The `#id` stores the offset as `{x,y}`. `card "Note" #note +movable step:8 !moved` (`createMove`)
- `+resizable`: Drag the right edge, bottom edge or corner. Focus a handle to resize with arrow keys. Shift increases the step. Escape cancels a drag. The `#id` stores `{width,height}`. `card "Notes" #size +resizable !resized` (`createResize`)
- `+hold`: Hold the pointer button, Space or Enter to trigger `!action`. The button fills over `delay:`. Escape cancels. A short press displays "press and hold". `button "Delete project" tone:danger +hold delay:1200 !delete` (`bindHold`)
- `+repeat`: Press once for one step. Hold the pointer button, Space or Enter to repeat. Each step applies `inc:`/`dec:`/`set:` and triggers `!action`. `button icon:plus label:"More" inc:#qty +repeat` (`bindRepeat`)
- `+pad`: Press or drag to select a point on a 2D pad. Focus the thumb to use arrows, Shift, PageUp/PageDown or Home/End. The `#id` stores `{x,y}` from 0 to 1. The y value increases upward. The gesture triggers `!action` when it ends. `col #mix +pad label:"Mix" h:[180px] !mixed` (`createArea`)
- `+pan`: Drag empty space, scroll, pinch or use Ctrl/Cmd+scroll to pan or zoom. With focus, use + − 0 or arrow keys. Space+drag pans from any point. The `#id` stores `{x,y,zoom}`. `card "Floor plan" #view +pan h:[260px]` (`createViewport`)
- `+connect`: Drag between `port` children to connect them. With the keyboard, focus a port and press Enter. Select another port with the arrow keys. Press Enter to connect. Escape cancels. Delete disconnects. The `#id` stores `[{from,to}]`. `row #wires +connect` with `card "Prompt" port` children (`createConnect`)
- `+spans`: Options define tracks. The `@collection` or `#id` stores spans as `{id,track,start,end,title,tone}`. Drag an empty track to add a span. Drag a span to move it or an end to resize it. With focus, arrows move the span and Shift+arrows resize it. Up/Down change tracks. Delete removes the span. Use `readonly` for display only. Use `mark:#v` for a line across all tracks at v. `card "Rooms" @bookings +spans Atlas | Birch min:9 max:17 step:0.5 unit:h` (`createSpans`)
- `+preview`: Hover or use arrows to preview an option in `#id`. You can slide across options during a press. Click, Enter or Space saves the value and triggers `!action`. Escape or pointer exit restores the original value. `row #font +preview Inter | Georgia | Menlo !font` (`createPreview`)
- `+drag`: A drag uses pointer capture and a 3px threshold. Escape cancels. At the end of the drag, Jot stores `{dx,dy}` in `#id` and sends it with `!action`. With focus, arrows move 10px per step (Shift 50). `card "Drag me" #delta +drag !dragged` (`bindDrag`)
- `+fling`: Swipe a card sideways. Momentum (velocity × projection) determines whether the card exits left or right or returns. The card resists movement beyond `limit:`. A fling sets `#id` and sends the side with `!action`. Left/Right trigger a fling. Escape restores the card. Clear `#id` to restore it after a fling. `card "Swipe me" #swiped +fling !swiped` (`createVelocityTracker + projectDistance + solveSpring + rubberBand (@ui-sdk/core/gesture)`)
- `+shortcut`: A page-wide shortcut activates the element. The `key:` prop accepts `mod` (Cmd on Apple, Ctrl elsewhere) and `shift alt`. Jot displays the keys (⌘K / Ctrl+K) and sets aria-keyshortcuts. `button "Search" +shortcut key:"mod+k" !search` (`registerShortcut (@ui-sdk/core/shortcuts), formatShortcut, ariaKeyshortcuts`)
- `+history`: Use ArrowUp/ArrowDown to recall earlier input as in a terminal. Enter records the entry and triggers `!action`. The field then clears. `input #cmd "Command" +history !run` (`createInputHistory`)
- `+undo`: Cmd/Ctrl+Z reverses changes to child state (every #id and @collection). One slider drag counts as one step. Shift+Cmd/Ctrl+Z or Ctrl+Y reapplies the change. The `!action` event includes `undo` or `redo`. `card "Editor" +undo` (`createUndoStack + matchesShortcut`)
- `+persist`: Jot saves `#id` or `@collection` in localStorage. Without either, it saves every child #id. All tabs restore the values on reload. Use `persist:"name"` to set the storage key. `switch #dark "Dark mode" +persist` (`createLocalStorage`)
- `+announce`: Screen readers announce text changes in polite mode. Use `tone:danger` or `urgent:true` for assertive mode. `text "{#count} results" +announce` (`announce`)
- `+findable`: A false `#id` hides the content with hidden=until-found. Browser search or a link to a nested id reveals the text and triggers `!action`. `col #more =off +findable` (`bindFindable + hiddenAttrs`)
- `+collapse`: Changes to `#id` animate the height as the panel opens or closes. Use a button with `toggles:#id` to control it. On close, focus inside returns to the button. Use `+findable` to search closed panels. `col #details =off +collapse` (`bindPanel`)
- `+avoidkeyboard`: The bottom bar moves above the on-screen keyboard while a field has focus. Jot sets `data-keyboard` during this time. `row +avoidkeyboard` with an input and a Send button (`bindAvoidKeyboard`)
