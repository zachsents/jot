// scripts/measure.ts
import { Tiktoken } from "js-tiktoken/lite";
import o200k from "js-tiktoken/ranks/o200k_base";

// src/lang/parser.ts
var FENCE_OWNERS = new Set(["shader", "canvas", "chart", "data", "html", "json", "style", "logic"]);

// src/lang/vocab/core.ts
var COMPONENTS = {
  card: { doc: "a surface with an optional title", parts: ["title", "body"] },
  section: { doc: "a titled group inside a card", parts: ["title"] },
  row: { doc: "horizontal stack" },
  col: { doc: "vertical stack" },
  grid: { doc: "grid, `cols:3`" },
  divider: { doc: "a hairline" },
  spacer: { doc: "pushes siblings apart" },
  text: { doc: "text; `size:` `tone:` `weight:`" },
  title: { doc: "a heading" },
  badge: { doc: "a small label" },
  icon: { doc: "an icon from the uniform set: `icon bed`" },
  avatar: { doc: "an image url, emoji or initials" },
  image: { doc: "an image, `src:` or a value" },
  stat: { doc: "a label over a big value" },
  kbd: { doc: "a key cap" },
  link: { doc: "a link, `href:`; external links open in a new tab" },
  button: { doc: "a button; `!action` or `?action`", parts: ["icon"] },
  toggle: { state: "boolean", doc: "a pressed/unpressed button" },
  switch: { state: "boolean", doc: "on/off switch", parts: ["thumb"] },
  checkbox: { state: "boolean", doc: "checkbox", parts: ["indicator"] },
  slider: { state: "number", doc: "slider, `1..14 =5`", parts: ["track", "thumb", "value"] },
  segmented: { state: "string", doc: "segmented control, `a | b | c`", parts: ["item", "indicator"] },
  select: { state: "string", doc: "select, `a | b | c`", parts: ["trigger", "popup", "item"] },
  tabs: { state: "string", doc: 'tabs; children `tab "Label"`', parts: ["list", "tab", "panel"] },
  tab: { doc: "a tab and its panel" },
  input: { state: "string", doc: "a text field" },
  rating: { state: "number", doc: "stars, `=4`", parts: ["star"] },
  meter: { doc: "a meter; its value is an expression 0..1 or `max:`", parts: ["track", "indicator"] },
  progress: { doc: "progress; value 0..1", parts: ["track", "indicator"] },
  popover: { state: "boolean", doc: "a trigger and a popup; `> popup :above`", parts: ["trigger", "popup"] },
  menu: { state: "boolean", doc: "a menu button; children are items", parts: ["trigger", "popup", "item"] },
  item: { doc: "an item in a menu or list" },
  panel: { state: "boolean", doc: "a panel shown while its #id is true; pair with +dismissable" },
  list: { state: "order", collection: true, doc: "repeats its children per item of `@collection`", parts: ["item"] },
  shader: {
    escape: ["wgsl"],
    doc: "a WGSL fragment shader: `fn frag(uv: vec2f) -> vec4f`; uniforms u.time u.mouse u.res + every numeric #id",
    platforms: {
      web: ["native", "WebGPU; a poster when WebGPU is unavailable"],
      swiftui: ["degraded", "WGSL must be translated to MSL (naga/tint) and drawn in an MTKView"],
      gpui: ["degraded", "upstream gpui has no custom shader API: needs offscreen wgpu rendering to a texture, or a gpui fork"]
    }
  },
  canvas: {
    escape: ["js", "javascript"],
    doc: "a sandboxed draw script with a tiny draw API",
    platforms: {
      web: ["native", "OffscreenCanvas in a sandboxed Worker"],
      swiftui: ["degraded", "Canvas view; the script runs in JavaScriptCore"],
      gpui: ["degraded", "gpui canvas() paints paths, but the script needs an embedded JS engine (QuickJS)"]
    }
  },
  chart: {
    escape: ["vega-lite", "vegalite", "json"],
    doc: "a Vega-Lite spec; `@collection` fills its data",
    platforms: {
      web: ["native", "Vega-Lite via vega-embed"],
      swiftui: ["degraded", "Swift Charts covers line/bar/area/point marks; other specs need Vega in a web view"],
      gpui: ["degraded", "no chart library: Vega renders to SVG offscreen and is shown as a static image"]
    }
  },
  data: { escape: ["json"], doc: "`data @name` + a JSON fence: a collection" },
  html: {
    escape: ["html"],
    doc: "raw HTML",
    platforms: {
      web: ["native", "sanitized HTML"],
      swiftui: ["degraded", "a WKWebView island"],
      gpui: ["unsupported", "gpui has no web view; shown as its text"]
    }
  },
  json: { escape: ["json"], doc: "a raw widget-IR node in JSON" },
  style: {
    escape: ["css"],
    doc: "CSS scoped to this widget",
    platforms: {
      web: ["native", "scoped stylesheet"],
      swiftui: ["degraded", "only declarations that map to tokens (color, padding, radius, gap) apply"],
      gpui: ["degraded", "only declarations that map to tokens (color, padding, radius, gap) apply"]
    }
  },
  logic: {
    escape: ["js", "javascript"],
    doc: "sandboxed JS that may only read and write this widget's state",
    platforms: {
      web: ["native", "a Worker with no DOM and no network"],
      swiftui: ["degraded", "JavaScriptCore context with the same API"],
      gpui: ["degraded", "needs an embedded JS engine (QuickJS); not in ui-sdk-gpui"]
    }
  }
};
function defineComponents(family, defs) {
  for (const [k, v] of Object.entries(defs))
    COMPONENTS[k] = { family, ...COMPONENTS[k], ...v };
}
function defineTraits(defs) {
  for (const [k, v] of Object.entries(defs))
    TRAITS[k] = { ...TRAITS[k], ...v };
}
var TRAITS = {
  roving: {
    doc: "one Tab stop; arrows, Home and End move focus between children",
    sdk: "createRovingFocus",
    platforms: {
      web: ["native", "@ui-sdk/core createRovingFocus"],
      gpui: ["native", "ui-sdk-gpui RovingFocus"],
      swiftui: ["native", "focusable() + onKeyPress arrows"]
    }
  },
  typeahead: {
    doc: "type letters to jump to a child by its label",
    sdk: "createTypeahead",
    platforms: {
      web: ["native", "@ui-sdk/core createTypeahead"],
      gpui: ["native", "ui-sdk-gpui create_typeahead"],
      swiftui: ["degraded", "no native typeahead in custom stacks: onKeyPress + the same matcher"]
    }
  },
  sortable: {
    doc: "drag to reorder; Space picks up, arrows move, Space drops, Escape cancels",
    sdk: "createReorder",
    platforms: {
      web: ["native", "@ui-sdk/core createReorder"],
      gpui: ["native", "ui-sdk-gpui create_reorder"],
      swiftui: ["degraded", "List.onMove covers dragging; keyboard pick-up needs custom focus code"]
    }
  },
  dismissable: {
    doc: "Escape or a press outside closes it",
    sdk: "bindLayer",
    platforms: {
      web: ["native", "@ui-sdk/core bindLayer"],
      gpui: ["native", "ui-sdk-gpui push_layer"],
      swiftui: ["native", "popover/sheet dismissal"]
    }
  }
};
var STATES = new Set([
  "checked",
  "unchecked",
  "open",
  "selected",
  "highlighted",
  "pressed",
  "hover",
  "focus",
  "disabled",
  "dragging",
  "moving",
  "empty"
]);
var STYLE_KEYS = new Set([
  "tone",
  "size",
  "weight",
  "variant",
  "w",
  "h",
  "minw",
  "maxw",
  "minh",
  "maxh",
  "gap",
  "pad",
  "padx",
  "pady",
  "radius",
  "align",
  "justify",
  "cols",
  "bg",
  "fg",
  "grow",
  "wrap",
  "mono",
  "border",
  "shadow",
  "aspect",
  "opacity",
  "center"
]);
var FLAGS = new Set(["grow", "wrap", "mono", "center"]);
var GLOBAL_FLAGS = new Set(["multiple", "required", "disabled", "readonly", "vertical", "horizontal"]);
// src/lang/vocab/data.ts
var chartNotes = (swift, web = "Vega-Lite (compiled from the Jot line), drawn by the chart escape renderer") => ({
  web: ["native", web],
  swiftui: ["native", `Swift Charts: ${swift}`],
  gpui: ["degraded", "no chart library in ui-sdk-gpui: needs a chart painter (scales, axes and marks drawn as paths and quads in a gpui canvas()); until then the Vega-Lite spec renders to SVG offscreen and shows as a static image"]
});
var defs = {
  table: {
    doc: 'a data grid over `@rows`; children `column "Name" ^field` (a column\'s own children are its cell template). Flags: `select` (checkbox column), props `sort:#s` `filter:#q` `limit:`, `h:` for a scrolling height; `!sort` `!select` `!activate` `!copy`. `table @people #picked select sort:#by filter:#q h:[360px]`',
    impl: "self",
    behaviors: ["createGridFocus", "byCell", "createCellRange", "byCellRange", "cellsToText", "createSelection", "createVirtualizer"],
    collection: true,
    parts: ["header", "row", "cell", "selected"],
    platforms: {
      web: ["native", "Jot's own grid primitive (UI SDK has no table component) on @ui-sdk/core createGridFocus + createCellRange + createSelection + createVirtualizer"],
      swiftui: ["degraded", "SwiftUI Table (macOS/iPadOS) covers sortable columns and row selection; cell-range selection and TSV copy need custom focus code, and iPhone collapses it to the first column"],
      gpui: ["degraded", "no table in ui-sdk-gpui: a uniform_list of rows with the same grid focus, cell range and selection behaviors from ui-sdk-gpui; the sticky header and column widths are laid out by hand"]
    }
  },
  column: {
    a2ui: "TableColumn",
    doc: 'a table column: header text, then the cell\'s value; its own children are a cell template drawn per row. `align:end mono w:[120px]`. `column "Status" ^status` / `column "Done"` + child `checkbox ^done`',
    impl: "self",
    platforms: {
      web: ["native", "a column of the table grid"],
      swiftui: ["native", "TableColumn"],
      gpui: ["degraded", "a column in the drawn grid"]
    }
  },
  bars: {
    doc: "a bar chart: `x:` category, `y:` value; `color:field` groups (add `stack` to stack), `horizontal` flips it; `h:` height. `bars @sales x:month y:revenue color:region stack h:[220px]`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("BarMark (stacked/grouped with foregroundStyle(by:) and position(by:))")
  },
  lines: {
    doc: "a line chart: `x:` (dates, numbers or categories) and `y:`, `color:field` for one line per series. `lines @visits x:day y:count color:source`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("LineMark + PointMark")
  },
  area: {
    doc: "an area chart, like `lines`; `stack` stacks the series. `area @usage x:day y:gb color:plan stack`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("AreaMark (stacked with foregroundStyle(by:))")
  },
  scatter: {
    doc: "a scatter plot: `x:` `y:` numbers, `color:` series, `size:` a field for bubble size. `scatter @cars x:hp y:mpg color:origin`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("PointMark (symbolSize(by:) for size)")
  },
  donut: {
    doc: "a donut chart: `theta:` the value, `color:` the category (or `y:` / `x:`). `donut @share theta:value color:browser`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("SectorMark(angle:innerRadius:) (iOS 17 / macOS 14)")
  },
  histogram: {
    doc: "a histogram of one numeric field: `x:` the field, `bins:` how many. `histogram @orders x:total bins:20`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("BarMark over bins computed in Swift (Charts has no bin transform)")
  },
  sparkline: {
    doc: "a tiny line with no axes for a trend inline: `y:` the value (`x:` optional, else the row order); `area` fills under it. `sparkline @trend y:v tone:positive`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("LineMark with chartXAxis(.hidden) and chartYAxis(.hidden)")
  },
  heatmap: {
    doc: "a calendar heatmap: one square per day by week (columns) and weekday (rows), shaded by `y:`. `heatmap @days x:date y:count tone:positive`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("RectangleMark on week × weekday with a foregroundStyle gradient")
  },
  video: {
    doc: 'a video with native controls: `src:` the file, `poster:` a still, `captions:` a VTT track; flags `autoplay muted loop`; `!play` `!ended`. `video "Launch film" src:"/media/film.mp4" poster:"/media/film.jpg"`',
    impl: "self",
    platforms: {
      web: ["native", "the native <video> element with its controls"],
      swiftui: ["native", "AVKit VideoPlayer"],
      gpui: ["unsupported", "gpui has no video surface; shows the poster with a link to the file"]
    }
  },
  audio: {
    doc: 'an audio player: play/pause, a seek slider, time and mute; the first string is the title, a second the artist. `audio "Episode 12" "The data issue" src:"/media/ep12.mp3"`',
    impl: "self",
    behaviors: ["ui-slider"],
    platforms: {
      web: ["native", "a hidden <audio> driven by Jot buttons and a UI SDK ui-slider for seeking"],
      swiftui: ["native", "AVPlayer with a Slider and Buttons"],
      gpui: ["degraded", "the player UI draws (ui-sdk-gpui Slider and Buttons) but playback needs an audio crate (rodio) wired in"]
    }
  },
  empty: {
    doc: 'an empty state: a title, a description, `icon:`; children are its actions. `empty "No results" "Try another search" icon:search`',
    impl: "self",
    platforms: {
      web: ["native", "a status region with an icon, title and actions"],
      swiftui: ["native", "ContentUnavailableView"],
      gpui: ["native", "a centered stack of an icon, labels and buttons"]
    }
  },
  avatars: {
    doc: "an overlapping group of avatars from `@people` (each row's `avatar`/`photo`/`image` or its `name` initials), `max:4` then +N. `avatars @team max:4`",
    impl: "self",
    collection: true,
    platforms: {
      web: ["native", "overlapping avatars in a labelled group"],
      swiftui: ["native", "an HStack with negative spacing of AsyncImage circles"],
      gpui: ["native", "ui-sdk-gpui Avatar elements with negative margins"]
    }
  },
  kv: {
    doc: 'a key/value list: children `item "Label" "value"` (or `item "Label" ^field`, or the item\'s own children as the value). `kv` + `item "Plan" "Pro"`',
    impl: "self",
    platforms: {
      web: ["native", "a <dl> of <dt>/<dd> pairs in two columns"],
      swiftui: ["native", "LabeledContent rows in a Form or Grid"],
      gpui: ["native", "a two-column grid of labels and values"]
    }
  }
};
defineComponents("data", defs);

// src/lang/vocab/lists.ts
defineComponents("lists", {
  combobox: {
    sdk: "combobox",
    collection: true,
    parts: ["input", "popup", "item", "chip"],
    doc: 'type to filter, then choose: options from `a | b`, `item` children, `section "Group"` children or `@rows` (`^label`/`^name`); `multiple` shows chips, `creatable` offers the query; `!action` on choose. `combobox #fruit "Fruit" apple | banana | cherry !pick`',
    platforms: {
      swiftui: ["degraded", "no combobox: a TextField with a filtered List in a popover (iPhone: a sheet); `multiple` chips are a custom flow layout"]
    }
  },
  autocomplete: {
    sdk: "autocomplete",
    collection: true,
    parts: ["input", "popup", "item"],
    doc: 'free text with suggestions (`a | b`, `item` children or `@rows`); the value is the text, `!action` on choosing a suggestion or Enter. `autocomplete #city "City" Lisbon | Porto | Faro !go`',
    platforms: {
      swiftui: ["degraded", "TextField + textInputSuggestions on macOS 15+; on iPhone a List under the field"]
    }
  },
  listbox: {
    sdk: "listbox",
    collection: true,
    parts: ["item", "group"],
    doc: 'an inline list to choose one (or several with `multiple`); type to jump, `section "Group"` children group options. `listbox #size "Size" small | medium | large !pick`',
    platforms: {
      swiftui: ["native", "List(selection:) with Section; macOS has typeahead, iPhone has none"]
    }
  },
  command: {
    sdk: "command",
    parts: ["input", "item", "group"],
    doc: 'a command palette: a search field over `item "Label" icon:x shortcut:"mod+k" !action` children, grouped by `section "Group"`; running an item fires its `!action` (and the palette\'s). Works inline or in a dialog. `command "Search commands…"`',
    platforms: {
      swiftui: ["degraded", "a .searchable List in a sheet; shortcuts via .keyboardShortcut; no fuzzy ranking"]
    }
  },
  tree: {
    sdk: "tree",
    collection: true,
    parts: ["item", "label"],
    doc: 'a tree: nested `item "Label"` children (`open` starts expanded) or `@rows` with a `children` field; arrows expand and collapse, `#id` holds the selection (or the checked values with `checks`); `+sortable` drags rows and nests them (createTreeReorder). `tree #file @files checks +sortable !open`',
    platforms: {
      swiftui: ["degraded", "OutlineGroup / List(children:) draws it; tri-state checks are custom Toggles; onMove can't nest, so +sortable only reorders siblings"]
    }
  },
  mention: {
    sdk: "trigger-menu",
    collection: true,
    parts: ["input", "popup", "item"],
    doc: 'a message field where typing the trigger (`trigger:@`, default `@`) opens a menu of `@rows` or `item` children; a `section "/"` child adds a trigger of its own. `!action` on choose. `mention #msg "Message" trigger:@ @people !mention`',
    platforms: {
      swiftui: ["degraded", "TextEditor with a custom popover anchored at the caret (no caret-rect API on iOS: placed under the field)"]
    }
  },
  waterfall: {
    sdk: "waterfall",
    collection: true,
    parts: ["row", "bar", "axis"],
    doc: "a timing waterfall over `@spans` rows with `^start` `^end` (ms) and `^label` (`^parent` nests); arrows move, Enter selects a span into `#id` and fires `!action`. `waterfall #span @spans !inspect`",
    platforms: {
      swiftui: ["degraded", "Swift Charts BarMark(xStart:xEnd:y:) draws it; no treegrid keyboard, rows don't collapse"]
    }
  },
  pagination: {
    sdk: "pagination",
    parts: ["item", "current"],
    doc: "page links with previous and next; `#id` holds the page (from 1), `pages:` the count (or `total:` and `size:`). `pagination #page pages:12 !page`",
    platforms: {
      swiftui: ["degraded", "no pagination control: an HStack of Buttons with the same range"]
    }
  },
  timeline: {
    sdk: "timeline",
    collection: true,
    parts: ["item", "marker"],
    doc: 'events on a line: `event "Title" "detail" time:"9:41" status:current icon:check` children, or `@rows` (`^title` `^detail` `^time` `^status`); `horizontal` runs it sideways. `timeline "Activity"`',
    platforms: {
      swiftui: ["degraded", "a VStack with drawn markers and connectors; no roving focus between events"]
    }
  },
  event: { doc: 'an event on a timeline: `event "Deployed" "v2.4.1 is live" time:"2:32 PM" status:complete`' },
  stepper: {
    sdk: "stepper",
    parts: ["item", "panel", "indicator"],
    doc: 'steps in order: `step "Title" "desc"` children whose children are each step\'s panel, with Back and Next (`finish:"Place order"` on the last); `#id` holds the current step, `!action` on each change. `stepper #step`',
    platforms: {
      swiftui: ["degraded", "SwiftUI's Stepper is a +/- number control: a custom step header over a paged TabView"]
    }
  },
  step: { doc: 'a step of a stepper; its children are its panel: `step "Payment" "Card or wallet"`' }
});

// src/lang/vocab/base.ts
var both = (gpui, swiftui) => ({ gpui: ["native", gpui], swiftui: ["native", swiftui] });
defineComponents("layout", {
  card: { doc: 'a surface with an optional title and subtitle: `card "Stays" "3 nights" w:[420px]`', parts: ["title", "body"], platforms: both("a div with the house surface style", "a GroupBox / rounded background") },
  section: { doc: 'a titled group inside a card: `section "Network"`', parts: ["title"], platforms: both("div + title", "Section") },
  row: { doc: "horizontal stack: `row gap:2 align:between`", platforms: both("flex row div", "HStack") },
  col: { doc: "vertical stack: `col gap:1`", platforms: both("flex column div", "VStack") },
  grid: { doc: "a grid: `grid cols:3 gap:2`", platforms: both("taffy grid", "LazyVGrid / Grid") },
  stack: { doc: "children layered on top of each other (the last on top): `stack h:[200px]`", platforms: both("absolute children in a relative div", "ZStack") },
  wrap: { doc: "a row that wraps: `wrap gap:1` (tags, chips)", platforms: { gpui: ["native", "flex_wrap"], swiftui: ["degraded", "no wrapping HStack: a custom Layout (FlowLayout)"] } },
  divider: { doc: "a hairline: `divider` (or `divider vertical`)", sdk: "separator", platforms: both("ui-sdk-gpui Separator", "Divider") },
  spacer: { doc: 'pushes siblings apart: `row` → `text "a"`, `spacer`, `text "b"`', platforms: both("flex_grow div", "Spacer") }
});
defineComponents("content", {
  text: { doc: 'text, live: `text "{#n} left" size:sm tone:muted`', a2ui: "Text", basic: true, platforms: both("text element", "Text") },
  title: { doc: 'a heading: `title "Aurora"`', platforms: both("text_xl", "Text .font(.title3)") },
  heading: { doc: 'a section heading: `heading "Recent"`', platforms: both("text_lg", "Text .font(.headline)") },
  caption: { doc: 'small secondary text: `caption "Updated 2m ago"`', platforms: both("text_xs muted", "Text .font(.caption)") },
  code: { doc: 'inline code: `code "npm i jot"`', platforms: both("mono text", "Text .monospaced()") },
  badge: { doc: 'a small label: `badge "New" tone:accent icon:sparkle`', platforms: both("div pill", "Text in a Capsule") },
  icon: { doc: "an icon from the uniform set: `icon bed` (or `icon ^kind`)", a2ui: "Icon", basic: true, platforms: both("svg path", "Image(systemName:) mapped") },
  avatar: { doc: 'an image url, emoji or initials: `avatar ^photo` / `avatar "Zach Sents"`', sdk: "avatar", platforms: { gpui: ["native", "ui-sdk-gpui Avatar"], swiftui: ["native", "AsyncImage in a Circle"] } },
  image: { doc: 'an image: `image src:^url aspect:[16/9] alt:"Lisbon"`', a2ui: "Image", basic: true, platforms: both("img()", "AsyncImage") },
  stat: { doc: 'a label over a big value: `stat "Revenue" "$12.4k" delta:4.2`', platforms: both("two texts", "VStack of Texts") },
  kbd: { doc: 'a key cap: `kbd "⌘K"`', platforms: both("bordered mono text", "Text in a bordered RoundedRectangle") },
  link: { doc: 'a link; external links open in a new tab: `link "Docs" href:"https://ui-sdk.dev"`', platforms: { gpui: ["native", "a pressable text that opens the URL"], swiftui: ["native", "Link"] } },
  item: { doc: 'an item in a menu, list, accordion or tree: `item "Copy" icon:copy !copy`', platforms: both("a row", "a row / Button") }
});
defineComponents("controls", {
  button: { doc: 'a button; `!action` reports, `?action` waits for approval, `toggles:#id` flips a boolean, `inc:#n` steps a number: `button "Save" tone:accent !save` / `button icon:trash label:"Delete" ?delete`', sdk: "button", a2ui: "Button", basic: true, parts: ["icon"], platforms: both("ui-sdk-gpui Button", "Button") },
  tabs: { doc: 'tabs: `tabs #view` with `tab "Overview"` children whose children are the panel', sdk: "tabs", state: "string", a2ui: "Tabs", basic: true, parts: ["list", "tab", "panel"], platforms: both("ui-sdk-gpui Tabs", "TabView(.page) or a segmented Picker + content") },
  tab: { doc: 'one tab and its panel: `tab "Activity" icon:bell badge:3`', platforms: both("ui-sdk-gpui Tabs tab", "a tab item") },
  meter: { doc: 'a meter, 0..1 or `max:`: `meter ^price / 400` / `meter #cpu max:100 "CPU"`', sdk: "meter", parts: ["track", "indicator"], platforms: both("ui-sdk-gpui Meter", "Gauge(.linearCapacity)") },
  progress: { doc: "progress, 0..1 (or a percentage); no value is indeterminate: `progress #pct / 100 tone:accent`", sdk: "progress", parts: ["track", "indicator"], platforms: both("ui-sdk-gpui Progress", "ProgressView") },
  popover: { doc: 'a trigger and a popup of any content: `popover "Filters" icon:settings > popup :below`', sdk: "popover", state: "boolean", parts: ["trigger", "popup"], platforms: { gpui: ["native", "ui-sdk-gpui Popover"], swiftui: ["degraded", "iPhone presents popovers as sheets unless presentationCompactAdaptation(.popover)"] } },
  menu: { doc: 'a menu button; children are `item`s (nested items are submenus), `divider`s, `checkbox` items: `menu icon:more label:"Actions"`', sdk: "menu", state: "boolean", parts: ["trigger", "popup", "item"], platforms: both("ui-sdk-gpui Menu", "Menu") },
  panel: { doc: "a panel shown while its #id is true; pair with `+dismissable` and a `button toggles:#id`: `panel #help +dismissable > popup :below`", state: "boolean", platforms: both("a deferred overlay", "an overlay / popover") },
  list: { doc: "a list over `@collection`; its children repeat per row (`^field` reads it); stack behaviors: `list @todos +sortable +typeahead`", state: "order", collection: true, a2ui: "List", basic: true, parts: ["item"], platforms: both("a uniform_list with ui-sdk-gpui behaviors", "List / LazyVStack") }
});

// src/lang/vocab/forms.ts
var on = (sdk, swiftui, gpui) => ({
  web: ["native", `@ui-sdk/web ui-${sdk}`],
  ...gpui ? { gpui } : {},
  swiftui
});
defineComponents("forms", {
  input: {
    sdk: "input",
    a2ui: "TextField",
    basic: true,
    state: "string",
    parts: ["icon"],
    platforms: on("input", ["native", "TextField; `kind:email` sets .keyboardType(.emailAddress) and .textContentType(.emailAddress)"]),
    doc: 'a one-line text field; `kind:email|url|tel|search`, `placeholder:`, `icon:`, `required` (validated inside a `field`); Enter fires its events: `input #email kind:email placeholder:"you@example.com" required`'
  },
  checkbox: {
    sdk: "checkbox",
    a2ui: "CheckBox",
    basic: true,
    state: "boolean",
    parts: ["indicator"],
    platforms: on("checkbox", ["degraded", "Toggle(.checkbox) on macOS; iOS has no checkbox style, so a Toggle with a checkmark button style"]),
    doc: 'a checkbox with its label and an optional description; `^field` binds it to a row: `checkbox #terms "I agree to the terms" "Required to continue"`'
  },
  switch: {
    sdk: "switch",
    state: "boolean",
    parts: ["thumb"],
    platforms: on("switch", ["native", "Toggle (the switch style)"]),
    doc: 'an on/off switch beside its label: `switch #wifi "Wi-Fi" =on`'
  },
  slider: {
    sdk: "slider",
    a2ui: "Slider",
    basic: true,
    state: "number",
    parts: ["track", "thumb", "value"],
    platforms: on("slider", ["native", "Slider(value:in:step:)"]),
    doc: 'a slider over a range with its value shown; `step:` `unit:`: `slider #nights 1..14 =5 "Nights"`'
  },
  select: {
    sdk: "select",
    state: "string",
    parts: ["trigger", "popup", "item"],
    platforms: on("select", ["native", "Picker(.menu)"]),
    doc: 'a select from options, children `item`s or a bound `@collection`; `multiple`, `placeholder:`, `> popup :above`: `select #room "Room" single | double | suite`'
  },
  segmented: {
    sdk: "segmented-control",
    state: "string",
    parts: ["item", "indicator"],
    platforms: on("segmented-control", ["native", "Picker(.segmented)"]),
    doc: "a segmented control; tone names as options draw swatches: `segmented #sort price | rating | distance`"
  },
  rating: {
    sdk: "rating",
    state: "number",
    parts: ["star"],
    platforms: on("rating", ["degraded", "no rating control: an HStack of star Buttons with .accessibilityAdjustableAction"]),
    doc: "stars; `max:` (5), `readonly`, or a value expression to show one: `rating #stars =4`"
  },
  toggle: {
    sdk: "toggle",
    state: "boolean",
    platforms: on("toggle", ["native", "Toggle(.button)"]),
    doc: 'a button that stays pressed; `icon:` for an icon-only one: `toggle #pin "Pin" icon:star`'
  },
  textarea: {
    sdk: "textarea",
    a2ui: "TextField",
    basic: true,
    state: "string",
    platforms: on("textarea", ["native", "TextField(axis: .vertical) grows with its text (TextEditor when `rows:` is fixed)"]),
    doc: 'multi-line text that grows as you type (auto-resize); `placeholder:`, `rows:`, `max:` adds a character count, `required`; Cmd/Ctrl+Enter fires its events: `textarea #bio "Bio" placeholder:"A line about you" max:280`'
  },
  password: {
    sdk: "password-input",
    a2ui: "TextField",
    basic: true,
    state: "string",
    parts: ["toggle"],
    platforms: on("password-input", ["degraded", "SecureField; the show/hide toggle swaps it for a TextField (SwiftUI has no reveal state on SecureField)"]),
    doc: 'a password field with a show/hide toggle; `new` asks password managers for a new password, `required`, `min:` a minimum length; Enter fires its events: `password #pw "Password" new required`'
  },
  number: {
    sdk: "number-input",
    state: "number",
    parts: ["decrement", "increment", "scrub"],
    platforms: on("number-input", ["degraded", "TextField(value:format:) beside a Stepper; no scrub gesture (a DragGesture on the label can add one)"]),
    doc: 'a number field with − and + buttons, arrow keys and a drag-to-scrub label; a range clamps it, `step:`, `unit:`: `number #qty "Quantity" 0..99 =1 step:1`'
  },
  otp: {
    sdk: "otp-input",
    state: "string",
    parts: ["slot"],
    platforms: on("otp-input", ["degraded", "no OTP control: one TextField with .textContentType(.oneTimeCode) drawn as boxes; autofill from Messages still works"]),
    doc: "a one-time code in boxes; `length:` (6), `letters` or `alphanumeric`; filling every box fires its events: `otp #code length:6 !verify`"
  },
  tokens: {
    sdk: "token-input",
    state: "order",
    parts: ["token"],
    platforms: on("token-input", ["degraded", "no token field on iOS (macOS has NSTokenField via NSViewRepresentable): chips in a flow layout before a TextField"]),
    doc: 'tag entry: type and press Enter or a comma to add a tag, Backspace or × removes one; its value is a list; options are the starting tags: `tokens #tags "Tags" design | research`'
  },
  file: {
    sdk: "file-input",
    parts: ["dropzone", "trigger", "list", "item"],
    platforms: on("file-input", ["degraded", "fileImporter(isPresented:allowedContentTypes:) behind a button, and dropDestination on iPad and Mac; iPhone has no drop zone"]),
    doc: 'files from a drop zone, a paste or the picker, listed with remove buttons; `accept:"image/*,.pdf"`, `multiple`, `max:` files, `size:` max bytes; its value is a list of { name size type }: `file #docs "Attachments" accept:".pdf,image/*" multiple`'
  },
  color: {
    sdk: "color-picker",
    state: "string",
    parts: ["area", "hue", "swatch", "input"],
    platforms: on("color-picker", ["degraded", "ColorPicker opens the system color panel; no inline area, hue slider or preset row"]),
    doc: 'a color picker: a saturation/brightness area, a hue slider, a hex input and presets (options, else a house palette); its value is hex: `color #brand "Brand" ="#3a63f0"`'
  },
  cropper: {
    sdk: "image-cropper",
    parts: ["viewport", "selection", "handle", "zoom"],
    platforms: on("image-cropper", ["degraded", "no cropper view: the image under a draggable, resizable overlay built from gestures; keyboard nudging needs focusable() + onKeyPress"]),
    doc: 'crop an image: drag or arrow-key the selection, resize from its handles, zoom, rotate and flip; `src:`, `aspect:1`, `circle`, `frame` (pan the image under a fixed frame); its value is the crop { x y width height rotation flipX flipY }: `cropper #crop src:"https://…/photo.jpg" aspect:1 circle`'
  },
  field: {
    sdk: "field",
    parts: ["label", "description", "error"],
    platforms: on("field", ["degraded", "LabeledContent in a Form, with the message as a Text below; no native constraint validation, so `required`/`kind:email` checks run in Swift"]),
    doc: 'labels, describes and validates the control inside it: errors show after a submit attempt or when you leave a filled field, from the browser\'s checks (`required`, `kind:email`) or from `error:"…"` / `error:#id`; a `?submit`/`!submit` button waits until every field is valid: `field "Email" "We never share it"` with `input #email kind:email required` inside'
  },
  fieldset: {
    sdk: "field-set",
    a2ui: "FieldSet",
    parts: ["legend", "description"],
    platforms: on("field-set", ["native", "Form Section with a header and footer"]),
    doc: 'groups fields under a legend and an optional description; `disabled:` disables every control in it: `fieldset "Shipping" "Where we send your order"` with `field`s inside'
  },
  label: {
    sdk: "label",
    platforms: on("label", ["native", "Text, or the title of a LabeledContent"]),
    doc: 'a form label; `for:#id` names that control and a press on it reaches it: `label "Plan" for:#plan`'
  },
  radio: {
    sdk: "radio-group",
    a2ui: "ChoicePicker",
    basic: true,
    state: "string",
    parts: ["radio", "indicator"],
    platforms: on("radio-group", ["degraded", "Picker(.radioGroup) on macOS; iOS has no radio style, so Picker(.inline) in a Form"]),
    doc: 'one of several options, arrows move and check; options, or children `item "Label" "description" value:x`; `row` lays them out in a line: `radio #size "Size" s | m | l`'
  },
  checks: {
    sdk: "checkbox-group",
    a2ui: "ChoicePicker",
    basic: true,
    state: "order",
    parts: ["checkbox", "indicator"],
    platforms: on("checkbox-group", ["degraded", "a ForEach of Toggle(.checkbox) on macOS, of checkmark rows on iOS"]),
    doc: 'several of several options; its value is the list checked, in option order; `=a` or `="a,b"` checks some at first, `row` lays them out in a line: `checks #days mon | tue | wed`'
  },
  toggles: {
    sdk: "toggle-group",
    state: "order",
    parts: ["item"],
    platforms: on("toggle-group", ["degraded", "an HStack of Toggle(.button)s sharing one value; no single tab stop or arrow keys"]),
    doc: "a row of toggle buttons with one tab stop; an option that names an icon draws it (named by its tooltip); one pressed (its value) or `multiple` (a list): `toggles #fmt bold | italic | underline multiple`"
  },
  date: {
    sdk: "date-picker",
    a2ui: "DateTimeInput",
    basic: true,
    state: "string",
    parts: ["input", "trigger", "popup", "day"],
    platforms: on("date-picker", ["native", "DatePicker(.compact); `range` has no native control, so two compact pickers"]),
    doc: 'type a date or pick it from a calendar popup; `min:` `max:` (ISO dates), `range` for a start and end (a list), `> popup :above`; its value is an ISO date: `date #due "Due" =2026-12-24`'
  },
  dateinput: {
    sdk: "date-input",
    a2ui: "DateInput",
    state: "string",
    parts: ["segment"],
    platforms: on("date-input", ["degraded", "DatePicker(.field) on macOS; iOS has no segmented typing, so DatePicker(.compact)"]),
    doc: 'a date typed one segment at a time in the locale\'s order; `time` (or `granularity:minute`) adds the time; its value is ISO: `dateinput #birthday "Birthday"`'
  },
  time: {
    sdk: "time-input",
    a2ui: "TimeInput",
    state: "string",
    parts: ["segment"],
    platforms: on("time-input", ["native", "DatePicker(displayedComponents: .hourAndMinute)"]),
    doc: 'a time typed one segment at a time on the locale\'s clock; `cycle:24`, `seconds`; its value is 24-hour `HH:MM`: `time #at "Starts at" =09:30`'
  },
  calendar: {
    sdk: "calendar",
    state: "string",
    parts: ["day", "heading"],
    platforms: on("calendar", ["degraded", "DatePicker(.graphical) for one date, MultiDatePicker for `mode:multiple`; a range has no native control (custom grid)"]),
    doc: "a month grid; `mode:range` (a [start, end] list) or `mode:multiple` (a list), `months:2`, `min:` `max:`: `calendar #stay mode:range months:2`"
  }
});

// src/lang/vocab/overlays.ts
defineComponents("overlays", {
  dialog: {
    sdk: "dialog",
    state: "boolean",
    parts: ["trigger", "backdrop", "popup", "title", "body"],
    doc: 'a modal dialog: title, description, children are its body; opened by `trigger:"…"` or any `button toggles:#id`; a `button … close` or `!action` inside closes it. `dialog #edit "Edit profile" "Saved to your account" trigger:"Edit"`',
    platforms: {
      swiftui: ["native", ".sheet / .alert presentation; the body is a VStack, focus trapping is the system's"]
    }
  },
  alert: {
    sdk: "alert-dialog",
    state: "boolean",
    parts: ["trigger", "backdrop", "popup", "title", "confirm", "cancel"],
    doc: 'a confirm/cancel alert dialog; confirming fires its events (`?x` waits for approval). `alert #del "Delete file?" "This can\'t be undone" confirm:"Delete" tone:danger ?delete`',
    platforms: {
      swiftui: ["native", ".confirmationDialog / .alert with a destructive Button role"]
    }
  },
  drawer: {
    sdk: "drawer",
    state: "boolean",
    parts: ["trigger", "backdrop", "popup", "handle", "title", "body"],
    doc: 'a sheet from an edge (`side:bottom|right|left|top`), drag to dismiss, `snap:[0.5,1]` snap points; children are its body. `drawer #cart "Cart" side:right trigger:"Cart"`',
    platforms: {
      swiftui: ["degraded", "bottom: .sheet with .presentationDetents for snap points; side drawers have no system sheet and slide in as an overlay"]
    }
  },
  tooltip: {
    sdk: "tooltip",
    parts: ["popup"],
    doc: 'a hint on hover and keyboard focus, wrapping its single child (alone: an info button). `tooltip "Copy link"` + child `button icon:copy !copy`',
    platforms: {
      swiftui: ["degraded", ".help() on macOS; iOS has no hover tooltip, it shows on long press via .contextMenu preview"]
    }
  },
  hovercard: {
    sdk: "hover-card",
    parts: ["trigger", "popup"],
    doc: 'a link that previews its children in a card while the pointer rests on it. `hovercard "Ada Lovelace" href:"/people/ada"`',
    platforms: {
      swiftui: ["degraded", "macOS: .popover on hover via onHover; iOS has no hover, the link just follows"]
    }
  },
  toast: {
    sdk: "toast",
    state: "boolean",
    parts: ["popup", "title", "action"],
    doc: 'a notification that shows when its #id turns true (then resets it); `action:"Undo"` + `!undo`, `sticky`, `duration:6000`. `toast #saved "Saved" "Your changes are live" tone:positive`',
    platforms: {
      swiftui: ["degraded", "no system toast: an overlay banner with a timer and an accessibility announcement"]
    }
  },
  accordion: {
    sdk: "accordion",
    parts: ["item", "trigger", "panel"],
    doc: 'stacked disclosures: `item "Title"` children whose own children are the panel; `multiple`; `#open` holds the open titles. `accordion #open multiple =Shipping`',
    platforms: {
      swiftui: ["native", "DisclosureGroup per item (a Bool per item; single-open is managed by Jot)"]
    }
  },
  collapsible: {
    sdk: "collapsible",
    state: "boolean",
    parts: ["trigger", "panel"],
    doc: 'one disclosure: a trigger and a body that shows while #id is true. `collapsible #more "Show details"`',
    platforms: {
      swiftui: ["native", "DisclosureGroup(isExpanded:)"]
    }
  },
  carousel: {
    sdk: "carousel",
    state: "number",
    collection: true,
    parts: ["slide", "prev", "next", "indicator"],
    doc: 'slides with previous/next, indicators and autoplay (`play:5` seconds, `loop`, `per:2`); children are slides, or one slide per row of `@collection`; `#page` from 1. `carousel @photos "Featured" play:5`',
    platforms: {
      swiftui: ["degraded", "TabView(.page) or a paging ScrollView; autoplay is a timer, indicators are the page dots"]
    }
  },
  nav: {
    sdk: "navigation-menu",
    parts: ["trigger", "popup", "link"],
    doc: 'site navigation: `item "Products"` children whose `link "Title" "Blurb" href:"…"` children open in a flyout; `link` children are top-level links. `nav "Main"`',
    platforms: {
      swiftui: ["degraded", "no flyout navigation bar: a Menu per item, or NavigationSplitView's sidebar"]
    }
  },
  menubar: {
    sdk: "menubar",
    parts: ["trigger", "popup", "item"],
    doc: 'an app menu bar: `menu "File"` children each holding `item "New" shortcut:"⌘N" !new`, `divider`, nested items (submenus), `checkbox` items. `menubar "App"`',
    platforms: {
      swiftui: ["degraded", "macOS: CommandMenu in the system menu bar; iOS: a row of Menu buttons"]
    }
  },
  toolbar: {
    sdk: "toolbar",
    parts: ["separator"],
    doc: 'a row of buttons, toggles, menus and `divider`s with one Tab stop and arrow keys between them (`vertical`). `toolbar "Formatting"`',
    platforms: {
      swiftui: ["degraded", "an HStack in .toolbar; one-tab-stop arrow navigation needs focusable() + onMoveCommand"]
    }
  },
  scroll: {
    sdk: "scroll-area",
    parts: ["scrollbar", "thumb"],
    doc: "a scrolling region with slim custom scrollbars; give it `h:`; `stick` keeps the end in view as content grows. `scroll h:[240px]`",
    platforms: {
      swiftui: ["native", "ScrollView (system scrollbars); `stick` is defaultScrollAnchor(.bottom)"]
    }
  },
  split: {
    sdk: "resizable",
    state: "order",
    parts: ["pane", "handle"],
    doc: "resizable panes: `pane` children with `size:30` (percent) `min:20` `collapse`; drag or arrow-key the handles (`vertical`); `!resize` on release, `#layout` holds the sizes. `split h:[280px]`",
    platforms: {
      swiftui: ["degraded", "HSplitView/VSplitView on macOS; iOS has no resizable split (NavigationSplitView columns are fixed)"]
    }
  },
  pane: {
    doc: 'one pane of a `split`: `pane "Files" size:30 min:20`; its children are the pane'
  }
});

// src/lang/vocab/element-traits.ts
var on2 = (helper, gpui, swiftui) => ({
  web: ["native", `@ui-sdk/core ${helper}`],
  gpui: ["native", `ui-sdk-gpui ${gpui}`],
  swiftui
});
var el = (d) => ({ kind: "element", impl: "package", ...d });
defineTraits({
  dismissable: el({
    sdk: "bindLayer",
    doc: "Escape or a press outside sets its `#id` false (it hides while false) and fires its `!action` with the reason; joins the UI SDK layer stack, so a menu opened inside closes first. A `panel` binds its own layer: `card #tip =on +dismissable !dismissed`",
    platforms: on2("bindLayer", "push_layer (Escape and outside clicks dismiss the top layer)", ["native", ".onExitCommand + a tap-outside overlay; sheets and popovers dismiss natively"])
  }),
  trap: el({
    sdk: "keepFocus",
    impl: "self",
    doc: "a focus trap for a custom modal region: while it shows (its `#id` isn't false) focus moves in, Tab and Shift+Tab cycle inside, focus can't leave, and it returns to where it was when the region hides: `card #sheet =on +trap +dismissable`",
    platforms: {
      web: ["native", "Jot's own trap (Tab cycling + focusin guard) with @ui-sdk/core keepFocus to return focus; createPopup's modal focus trap only runs on a popup content part, and the tabbables/inertOutside helpers aren't exported"],
      gpui: ["native", "ui-sdk-gpui modal layer focus scope (FocusHandle trapping)"],
      swiftui: ["degraded", "no general focus trap: a .sheet/.fullScreenCover traps natively; an inline region uses @FocusState + .focusSection() on tvOS/macOS"]
    }
  }),
  float: el({
    sdk: "position",
    doc: "floats beside its anchor (the button that `toggles:` its #id, else its previous sibling), flipping and shifting at the viewport edges; `:above :below :left :right` pick the side; hides while its #id is false: `card #tip =off +float :right +dismissable`",
    platforms: on2("position", "anchored() with flip and shift", ["degraded", ".popover(attachmentAnchor:arrowEdge:) when the anchor is the trigger; arbitrary anchors need GeometryReader + overlay"])
  }),
  movable: el({
    sdk: "createMove",
    doc: 'drag it anywhere inside its parent, or focus it and press the arrows (Alt+arrows per the UI SDK; Shift for a big step); its offset binds to `#id` as `{x,y}`; Escape cancels a drag; `step:` snaps: `card "Note" #note +movable step:8 !moved`',
    platforms: on2("createMove", "create_move", ["degraded", "DragGesture + .offset; keyboard nudging needs .onMoveCommand (macOS) or custom focus code"])
  }),
  resizable: el({
    sdk: "createResize",
    doc: 'pull its right edge, bottom edge or corner (focusable handles; arrows resize, Shift for big steps, Escape cancels a drag); its size binds to `#id` as `{width,height}`: `card "Notes" #size +resizable !resized`',
    platforms: on2("createResize", "create_resize", ["degraded", "DragGesture on handle overlays + .frame; no keyboard resizing without custom focus code"])
  }),
  hold: el({
    sdk: "bindHold",
    doc: 'its `!action` fires only after a long press (pointer, or Space/Enter held; Escape cancels; the button fills over `delay:`); a short press just says "press and hold": `button "Delete project" tone:danger +hold delay:1200 !delete`',
    platforms: on2("bindHold", "bind_hold", ["native", ".onLongPressGesture(minimumDuration:) with a progress overlay; keyboard hold via .onKeyPress phases"])
  }),
  repeat: el({
    sdk: "bindRepeat",
    doc: 'steps once on press and keeps stepping while held (pointer or Space/Enter), each step doing its `inc:`/`dec:`/`set:` and firing its `!action`: `button icon:plus label:"More" inc:#qty +repeat`',
    platforms: on2("bindRepeat", "bind_repeat", ["degraded", "a Stepper repeats natively; a custom button needs a long-press + Timer loop"])
  }),
  pad: el({
    sdk: "createArea",
    doc: 'a 2D pad: press or drag to pick a point, or focus its thumb and use the arrows (Shift, PageUp/PageDown, Home/End); `#id` holds `{x,y}` from 0 to 1 (y grows upward); its `!action` fires when a gesture settles: `col #mix +pad label:"Mix" h:[180px] !mixed`',
    platforms: on2("createArea", "create_area", ["degraded", "a DragGesture on a shape + .accessibilityAdjustableAction for one axis; two axes need custom accessibility actions"])
  }),
  pan: el({
    sdk: "createViewport",
    doc: 'pans and zooms its content: drag empty space, scroll, pinch or Ctrl/Cmd+scroll; focus it and press + − 0 (and arrows); Space+drag pans from anywhere; `#id` holds `{x,y,zoom}`: `card "Floor plan" #view +pan h:[260px]`',
    platforms: on2("createViewport", "create_viewport", ["degraded", "ScrollView with .scrollPosition + MagnifyGesture; keyboard zoom needs custom commands"])
  }),
  connect: el({
    sdk: "createConnect",
    doc: 'children marked `port` can be wired: drag from one port to another, or focus a port, press Enter, pick a port with the arrows and press Enter (Escape cancels, Delete unplugs); `#id` holds `[{from,to}]`: `row #wires +connect` with `card "Prompt" port` children',
    platforms: on2("createConnect", "create_connect", ["degraded", "drag-to-connect with DragGesture + Canvas paths; keyboard connecting needs custom focus code"])
  }),
  spans: el({
    sdk: "createSpans",
    doc: 'ranges on tracks, like a schedule: drag empty track to draw, drag a span to move it, pull its ends to resize; focused span: arrows move, Shift+arrows resize, Up/Down change track, Delete removes; tracks are its options, spans its `@collection` (or `#id`) of `{id,track,start,end,title}`: `card "Rooms" @bookings +spans Atlas | Birch min:9 max:17 step:0.5 unit:h`',
    platforms: on2("createSpans", "create_spans", ["degraded", "absolute-positioned views with DragGestures per span; no keyboard model without custom focus code"])
  }),
  preview: el({
    sdk: "createPreview",
    doc: "its options preview before they're chosen: hover or arrow to an option and `#id` shows it, click/Enter/Space keeps it (firing `!action`), Escape or leaving puts it back; a press can slide across options: `row #font +preview Inter | Georgia | Menlo !font`",
    platforms: on2("createPreview", "create_preview", ["degraded", ".onHover (macOS/iPadOS pointer) + focus changes write a preview binding; no press-and-slide"])
  }),
  drag: el({
    sdk: "bindDrag",
    doc: 'a drag of the element (3px threshold, pointer captured, Escape cancels) fires its `!action` with `{dx,dy}` when it ends, and writes that to `#id`; focused, the arrows send 10px steps (Shift 50): `card "Drag me" #delta +drag !dragged`',
    platforms: on2("bindDrag", "bind_drag", ["native", "DragGesture(minimumDistance: 3) .onEnded; keyboard steps via .onMoveCommand / .onKeyPress"])
  }),
  fling: el({
    sdk: "createVelocityTracker + projectDistance + solveSpring + rubberBand (@ui-sdk/core/gesture)",
    doc: 'a card you throw sideways: momentum (velocity × projection) decides whether it flies off left or right or springs back, it rubber-bands past `limit:`, and a fling fires `!action` with the side and sets `#id`; Left/Right arrows fling, Escape springs back; it returns when `#id` is cleared: `card "Swipe me" #swiped +fling !swiped`',
    platforms: on2("gesture (createVelocityTracker, projectDistance, solveSpring, rubberBand)", "gesture::{VelocityTracker, project_distance, solve_spring, rubber_band}", ["native", "DragGesture predictedEndTranslation + .spring animation; keyboard via .onKeyPress"])
  }),
  shortcut: el({
    sdk: "registerShortcut (@ui-sdk/core/shortcuts), formatShortcut, ariaKeyshortcuts",
    doc: 'a page-wide keyboard shortcut that presses the element; `key:` takes `mod` (Cmd on Apple, Ctrl elsewhere) `shift alt`; it shows the keys (⌘K / Ctrl+K) and sets aria-keyshortcuts: `button "Search" +shortcut key:"mod+k" !search`',
    platforms: on2("registerShortcut", "keymap binding (KeyBinding + action)", ["native", '.keyboardShortcut("k", modifiers: .command)'])
  }),
  history: el({
    sdk: "createInputHistory",
    doc: 'ArrowUp/ArrowDown in its input bring back earlier entries, like a terminal; Enter records the entry (and fires `!action`) and clears the field: `input #cmd "Command" +history !run`',
    platforms: on2("createInputHistory", "create_input_history", ["degraded", "TextField + .onKeyPress(.upArrow/.downArrow) with the same history list"])
  }),
  undo: el({
    sdk: "createUndoStack + matchesShortcut",
    doc: 'Cmd/Ctrl+Z undoes and Shift+Cmd/Ctrl+Z (or Ctrl+Y) redoes the state changes made inside it (every #id and @collection of its children; a slider drag is one step); fires `!action` with `undo`/`redo`: `card "Editor" +undo`',
    platforms: on2("createUndoStack", "UndoStack", ["native", "UndoManager from @Environment(\\.undoManager), registered on each change"])
  }),
  persist: el({
    sdk: "createLocalStorage",
    doc: 'its `#id` (or `@collection`, or every #id inside it when it has none) is kept in localStorage and comes back after a reload, in every tab; `persist:"name"` picks the storage key: `switch #dark "Dark mode" +persist`',
    platforms: on2("createLocalStorage", "Storage (a JSON file in the app's data dir)", ["native", "@AppStorage / UserDefaults"])
  }),
  announce: el({
    sdk: "announce",
    doc: 'screen readers hear its text whenever it changes (polite; `tone:danger` or `urgent:true` is assertive): `text "{#count} results" +announce`',
    platforms: on2("announce", "announce (platform accessibility notification)", ["native", "AccessibilityNotification.Announcement(text).post()"])
  }),
  findable: el({
    sdk: "bindFindable + hiddenAttrs",
    doc: "while its `#id` is false it's hidden but searchable (hidden=until-found): the browser's find-in-page, or a link to an id inside it, finds the text, opens it and fires `!action`: `col #more =off +findable`",
    platforms: {
      web: ["native", "@ui-sdk/core bindFindable + hiddenAttrs (hidden=until-found, beforematch); a plain hidden fallback where unsupported"],
      gpui: ["unsupported", "gpui has no find-in-page; the content is just hidden"],
      swiftui: ["degraded", "no find-in-page for hidden views; .searchable must be wired to open it"]
    }
  }),
  collapse: el({
    sdk: "bindPanel",
    doc: "opens and closes with an animated height as its `#id` flips (a button with `toggles:#id` drives it; focus inside returns to that button when it closes); with `+findable` a closed one is searchable: `col #details =off +collapse`",
    platforms: on2("bindPanel", "bind_panel (animated height)", ["native", "if-shown content with .transition(.opacity.combined(with: .move)) and withAnimation"])
  }),
  avoidkeyboard: el({
    sdk: "bindAvoidKeyboard",
    doc: "a bar at the bottom lifts above the on-screen keyboard while a field has focus (it gets `data-keyboard` then): `row +avoidkeyboard` holding an input and a Send button",
    platforms: {
      web: ["native", "@ui-sdk/core bindAvoidKeyboard (visualViewport); a no-op on desktop"],
      gpui: ["unsupported", "desktop only: there is no on-screen keyboard"],
      swiftui: ["native", "SwiftUI's keyboard safe area does it by default (.ignoresSafeArea(.keyboard) opts out)"]
    }
  })
});

// src/lang/vocab/group-traits.ts
defineTraits({
  roving: {
    kind: "group",
    impl: "package",
    sdk: "createRovingFocus",
    doc: "one Tab stop; arrows, Home and End move focus between items (on by default in a group; `loop:false` stops at the ends): `list @rows +roving`",
    platforms: {
      web: ["native", "@ui-sdk/core createRovingFocus"],
      gpui: ["native", "ui-sdk-gpui RovingFocus"],
      swiftui: ["native", "focusable() items + onKeyPress arrows; a focusSection gives one Tab stop"]
    }
  },
  typeahead: {
    kind: "group",
    impl: "package",
    sdk: "createTypeahead, labelOf",
    doc: "type letters to jump to an item by its label: `list @people +typeahead`",
    platforms: {
      web: ["native", "@ui-sdk/core createTypeahead"],
      gpui: ["native", "ui-sdk-gpui create_typeahead"],
      swiftui: ["degraded", "List on macOS has type-select; custom stacks need onKeyPress + the same matcher"]
    }
  },
  sortable: {
    kind: "group",
    impl: "package",
    sdk: "createReorder (its createAutoScroll is on)",
    doc: "drag to reorder (scrolls at the edges); Space picks up, arrows move, Space drops, Escape cancels; Alt+Arrow moves one place: `list @tasks +sortable !reorder`",
    platforms: {
      web: ["native", "@ui-sdk/core createReorder"],
      gpui: ["native", "ui-sdk-gpui create_reorder"],
      swiftui: ["degraded", "List.onMove covers dragging; keyboard pick-up needs custom focus code"]
    }
  },
  select: {
    kind: "group",
    impl: "package",
    sdk: "createSelection",
    doc: "pick one item: click, Space or Enter selects; the value binds to `#id` (else `#<collection>_selected`), `:selected` styles it, `!action` gets it: `list #plan @plans +select !pick`",
    platforms: {
      web: ["native", "@ui-sdk/core createSelection; aria-selected on options"],
      gpui: ["native", "ui-sdk-gpui create_selection"],
      swiftui: ["native", "List(selection:) with a single optional binding"]
    }
  },
  multiselect: {
    kind: "group",
    impl: "package",
    sdk: "createSelection (multiple)",
    doc: "pick many: Ctrl/Cmd-click or Space toggles, Shift-click and Shift+Arrow select ranges, Ctrl/Cmd+A all, Escape clears; binds a list of values: `list #picked @files +multiselect`",
    platforms: {
      web: ["native", "@ui-sdk/core createSelection (multiple); aria-multiselectable"],
      gpui: ["native", "ui-sdk-gpui create_selection(multiple)"],
      swiftui: ["degraded", "List(selection: Set) is native on macOS (Shift/Cmd ranges); iOS needs edit mode for many"]
    }
  },
  grid: {
    kind: "group",
    impl: "package",
    sdk: "createGridFocus",
    doc: "2D arrow keys over items wrapped in rows (`cols:4`, else the measured columns); Home/End row ends, Ctrl+Home/End corners, PageUp/PageDown: `grid @photos +grid +multiselect cols:4`",
    platforms: {
      web: ["native", "@ui-sdk/core createGridFocus; replaces the group's roving focus"],
      gpui: ["native", "ui-sdk-gpui create_grid_focus"],
      swiftui: ["degraded", "LazyVGrid has no 2D keyboard model: onMoveCommand + @FocusState by row and column"]
    }
  },
  spatial: {
    kind: "group",
    impl: "package",
    sdk: "spatialMove, nearestInDirection",
    doc: "arrows move to the visually nearest item in that direction, for free layouts (wraps, masonry, boards): `wrap @tiles +spatial`",
    platforms: {
      web: ["native", "@ui-sdk/core spatialMove over measured rects"],
      gpui: ["native", "ui-sdk-gpui spatial_move"],
      swiftui: ["degraded", "native on tvOS (the focus engine is spatial); macOS/iOS need onKeyPress + the same nearest search"]
    }
  },
  transfer: {
    kind: "group",
    impl: "package",
    sdk: "createTransfer",
    doc: "drag or carry items between lists that share `group:name` (a kanban); Space picks up, arrows place, Left/Right change list, Alt+Arrow moves at once; both collections update and it's announced: `list @todo +transfer group:board !move`",
    platforms: {
      web: ["native", "@ui-sdk/core createTransfer, one per group name; needs @collection lists"],
      gpui: ["native", "ui-sdk-gpui create_transfer"],
      swiftui: ["degraded", "draggable()/dropDestination() move items between lists by pointer; keyboard carrying needs custom code"]
    }
  },
  lasso: {
    kind: "group",
    impl: "package",
    sdk: "createLasso",
    doc: "drag a rectangle from empty space to select the items it touches (Shift adds, Escape cancels); shares +multiselect's selection: `wrap @photos +multiselect +lasso`",
    platforms: {
      web: ["native", "@ui-sdk/core createLasso"],
      gpui: ["native", "ui-sdk-gpui create_lasso"],
      swiftui: ["degraded", "macOS List/Table rubber-band natively; custom layouts need a DragGesture + rect hit test"]
    }
  },
  virtual: {
    kind: "group",
    impl: "package",
    sdk: "createVirtualizer",
    doc: "render only the visible rows of a big `@collection` in a fixed-height list (10,000 rows stay fast); Home/End/PageUp/PageDown reach unrendered rows: `list @log +virtual h:[400px]`",
    platforms: {
      web: ["native", "@ui-sdk/core createVirtualizer; rows absolutely placed, measured, aria-setsize/posinset"],
      gpui: ["native", "ui-sdk-gpui create_virtualizer (gpui uniform_list/list)"],
      swiftui: ["native", "List / LazyVStack render lazily on their own"]
    }
  },
  stick: {
    kind: "group",
    impl: "package",
    sdk: "createStickToBottom",
    doc: "a log that follows new rows unless the reader scrolled up, with a jump-to-latest button: `list @messages +stick h:[320px]`",
    platforms: {
      web: ["native", "@ui-sdk/core createStickToBottom; new rows announced politely; a Jump to latest button when scrolled up"],
      gpui: ["native", "ui-sdk-gpui create_stick_to_bottom"],
      swiftui: ["native", "ScrollView + defaultScrollAnchor(.bottom) / scrollPosition; the jump button is a plain overlay"]
    }
  },
  wheel: {
    kind: "group",
    impl: "package",
    sdk: "bindScrollPicker (+ createSelection)",
    doc: "an iOS-style wheel picker: scroll, drag or arrow keys; the centered item is the value `#id`: `list #hour @hours +wheel`",
    platforms: {
      web: ["native", "@ui-sdk/core bindScrollPicker over the listbox"],
      gpui: ["native", "ui-sdk-gpui bind_scroll_picker"],
      swiftui: ["degraded", "Picker(.wheel) on iOS; macOS has no wheel style (a menu Picker)"]
    }
  },
  swipe: {
    kind: "group",
    impl: "package",
    sdk: "createSwipeActions",
    doc: 'swipe a row aside to reveal its actions (item children `row > actions`, or `button "…" swipe`); a full swipe runs the first; Left/Right on a row opens them, Escape closes: `list @mail +swipe`',
    platforms: {
      web: ["native", "@ui-sdk/core createSwipeActions (vertical lists)"],
      gpui: ["native", "ui-sdk-gpui create_swipe_actions"],
      swiftui: ["native", ".swipeActions(edge:allowsFullSwipe:) in a List; outside a List it degrades to a context menu"]
    }
  },
  editable: {
    kind: "group",
    impl: "package",
    sdk: "createInlineEdit",
    doc: "Enter, F2 or double-click edits an item's text in place (the `field:` prop, else the first `^field` it shows); Enter saves, Escape cancels, `!action` gets it: `list @files +editable field:name !rename`",
    platforms: {
      web: ["native", "@ui-sdk/core createInlineEdit; needs @collection rows"],
      gpui: ["native", "ui-sdk-gpui create_inline_edit"],
      swiftui: ["native", "a TextField swapped in with @FocusState, onSubmit saves, onExitCommand cancels"]
    }
  },
  recover: {
    kind: "group",
    impl: "package",
    sdk: "createFocusRecovery",
    doc: "when the focused item is removed, focus moves to its neighbor (on in every group; `recover:false` turns it off): `list @todos +recover`",
    platforms: {
      web: ["native", "@ui-sdk/core createFocusRecovery"],
      gpui: ["native", "ui-sdk-gpui create_focus_recovery"],
      swiftui: ["degraded", "@FocusState is reassigned by hand in onChange of the collection"]
    }
  },
  autoscroll: {
    kind: "group",
    impl: "package",
    sdk: "createAutoScroll",
    doc: "a drag near a scroller's edge scrolls it: on by default in +sortable/+transfer; +autoscroll adds it to +lasso and sets `edge:` and `speed:`: `list @rows +transfer +autoscroll edge:64`",
    platforms: {
      web: ["native", "@ui-sdk/core createAutoScroll (built into createReorder/createTransfer)"],
      gpui: ["native", "ui-sdk-gpui create_auto_scroll"],
      swiftui: ["degraded", "List drags autoscroll natively; custom ScrollView drags need a timer near the edge"]
    }
  }
});

// src/examples/data.ts
var temps = [];
for (let m = 0;m <= 40; m += 2) {
  temps.push({ min: m, c: Math.round(Math.min(220, 25 + m * 18 - (m > 10 ? (m - 10) * 0.4 : 0)) + Math.sin(m) * 1.5), sensor: "nozzle" });
  temps.push({ min: m, c: Math.round(Math.min(65, 22 + m * 5) + Math.cos(m) * 0.8), sensor: "bed" });
  temps.push({ min: m, c: Math.round(Math.min(38, 22 + m * 0.6)), sensor: "chamber" });
}
var DATA = {
  stays: [
    { id: "alfama", name: "Alfama Loft", area: "Alfama", rating: 4.9, price: 212, distance: 0.8, photo: "\uD83C\uDFDB️" },
    { id: "baixa", name: "Baixa Studio", area: "Baixa", rating: 4.6, price: 148, distance: 0.3, photo: "\uD83D\uDECB️" },
    { id: "belem", name: "Belém River House", area: "Belém", rating: 4.8, price: 310, distance: 6.1, photo: "\uD83C\uDF0A" },
    { id: "chiado", name: "Chiado Rooftop", area: "Chiado", rating: 4.7, price: 265, distance: 0.6, photo: "\uD83C\uDF07" },
    { id: "graca", name: "Graça Garden Flat", area: "Graça", rating: 4.5, price: 119, distance: 1.4, photo: "\uD83C\uDF3F" },
    { id: "principe", name: "Príncipe Real Suite", area: "Príncipe Real", rating: 4.95, price: 355, distance: 1.1, photo: "\uD83C\uDFE1" }
  ],
  todos: [
    { id: "t1", title: "Write the launch post", done: true, tag: "copy", tone: "info" },
    { id: "t2", title: "Record the demo video", done: false, tag: "video", tone: "warning" },
    { id: "t3", title: "Ship the pricing page", done: false, tag: "web", tone: "accent" },
    { id: "t4", title: "Email the beta list", done: false, tag: "email", tone: "positive" },
    { id: "t5", title: "Post in the forum", done: false, tag: "community", tone: "info" }
  ],
  temps
};

// scripts/measure.ts
var CLAUDE_MODEL = "anthropic/claude-sonnet-5.5";
var enc = new Tiktoken(o200k);
var root = new URL("..", import.meta.url).pathname;
var datasets = { stays: { stays: DATA.stays }, todo: { todos: DATA.todos }, print: { temps: DATA.temps } };
async function claudeInput(content) {
  const key = process.env.AI_GATEWAY_API_KEY;
  for (let attempt = 0;attempt < 4; attempt++) {
    const r = await fetch("https://ai-gateway.vercel.sh/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: 1, messages: [{ role: "user", content }] })
    });
    if (r.ok)
      return (await r.json()).usage.input_tokens;
    await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
  }
  throw new Error("gateway failed");
}
var PREFIX = `Count this:
`;
var base = 0;
async function claude(text) {
  if (!process.env.AI_GATEWAY_API_KEY)
    return;
  if (!base)
    base = await claudeInput(PREFIX);
  return await claudeInput(PREFIX + text) - base;
}
async function counts(text, opts = {}) {
  return { claude: opts.claude === false ? undefined : await claude(text), o200k: enc.encode(text).length, chars: text.length };
}
if (false) {}

// server/repair.ts
function repairMessage(errors) {
  const parts = errors.slice(0, 8).map((e) => {
    const head = JSON.stringify({ event: "ui.escape_error", block: e.block, nodeId: e.nodeId, line: e.line, nodeLine: e.nodeLine, message: String(e.message ?? "").slice(0, 600) });
    const src = typeof e.source === "string" && e.source ? `
${e.source.slice(0, 6000).split(`
`).map((l, i) => `${String(i + 1).padStart(3)}| ${l}`).join(`
`)}` : "";
    return head + src;
  });
  return `The widget rendered, but these escaped blocks failed in the browser:

${parts.join(`

`)}

Fix only those blocks. Answer with nothing but, for each broken block, a line \`fix <nodeLine>\` followed by the whole corrected fence (opening \`\`\`lang line, the code, closing \`\`\`), for example:

fix 12
\`\`\`wgsl
fn frag(uv: vec2f) -> vec4f { return vec4f(uv, 0.5, 1.0); }
\`\`\`

Check the escape contracts: WGSL types and reserved names, the canvas API's real functions, strict JSON for Vega-Lite. No prose.`;
}

// server/generate.ts
var MODELS = ["anthropic/claude-sonnet-5.5", "anthropic/claude-opus-5.5", "anthropic/claude-haiku-5.5"];
var DEFAULT_MODEL = "anthropic/claude-sonnet-5.5";
function systemPrompt(spec, escapes, examples) {
  return `You write UI in Jot, a terse UI language, instead of HTML, JSX or MDX. Here is its complete spec and vocabulary:

${spec}

${escapes}

Examples:

${examples.join(`

`)}

Rules for your answer:
- Output only Jot: no prose, no markdown fence around the whole answer. Start with the root element (usually \`card "Title" w:[420px]\`).
- Use only the vocabulary in the spec. Prefer components and +behaviors; use fences (wgsl, js, vega-lite, css) only when the widget needs them, and keep them short.
- There is no host data in live mode: if a list, table or chart needs rows, add a \`data @name\` line with a short JSON fence FIRST, before the elements that use it, so the widget renders as it streams.
- Keep it to roughly 10 to 40 lines, unless asked for something big.
- Every fence must run first time: follow the escape contracts exactly (the WGSL harness and its types, the canvas API's real functions, strict JSON for Vega-Lite). A block that fails comes back to you as a \`ui.escape_error\` to fix.`;
}
async function streamModel(key, system, body, signal) {
  const prompt = String(body.prompt ?? "").slice(0, 4000);
  if (!prompt)
    throw new Error("empty prompt");
  const model = MODELS.includes(String(body.model)) ? String(body.model) : DEFAULT_MODEL;
  const messages = [{ role: "user", content: prompt }];
  if (typeof body.previous === "string" && body.previous.trim() && Array.isArray(body.errors) && body.errors.length) {
    messages.push({ role: "assistant", content: body.previous.slice(0, 60000) }, { role: "user", content: repairMessage(body.errors) });
  }
  const upstream = await fetch("https://ai-gateway.vercel.sh/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 12000, stream: true, system, messages }),
    signal
  });
  if (!upstream.ok || !upstream.body)
    throw new Error(`model call failed: ${upstream.status} ${(await upstream.text()).slice(0, 400)}`);
  const reader = upstream.body.getReader();
  const dec = new TextDecoder;
  const enc = new TextEncoder;
  let buf = "";
  let raw = "";
  let sent = false;
  return new ReadableStream({
    async pull(ctrl) {
      for (;; ) {
        const { value, done } = await reader.read();
        if (done) {
          if (!sent)
            console.error(`[generate] ${model}: the stream ended with no text: ${raw.slice(0, 400)}`);
          ctrl.close();
          return;
        }
        const piece = dec.decode(value, { stream: true });
        if (raw.length < 400)
          raw += piece;
        buf += piece;
        let out = "";
        let i;
        while ((i = buf.indexOf(`
`)) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line.startsWith("data:"))
            continue;
          try {
            const ev = JSON.parse(line.slice(5));
            if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta")
              out += ev.delta.text;
            if (ev.type === "error")
              throw new Error(ev.error?.message ?? "model error");
          } catch (e) {
            if (e.message && !(e instanceof SyntaxError))
              throw e;
          }
        }
        if (out) {
          sent = true;
          ctrl.enqueue(enc.encode(out));
          return;
        }
      }
    },
    cancel() {
      reader.cancel();
    }
  });
}
function passOk(req) {
  const want = process.env.JOT_LIVE_PASSCODE;
  if (!want)
    return true;
  const got = req.headers.get("x-jot-pass") ?? "";
  if (got.length !== want.length)
    return false;
  let diff = 0;
  for (let i = 0;i < want.length; i++)
    diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

// server/hosted/count.ts
async function POST(req) {
  const { texts } = await req.json().catch(() => ({})) ?? {};
  const out = {};
  for (const [k, v] of Object.entries(texts ?? {}).slice(0, 4))
    out[k] = await counts(String(v).slice(0, 20000), { claude: passOk(req) }).catch(() => null);
  return Response.json(out);
}
export {
  POST
};
