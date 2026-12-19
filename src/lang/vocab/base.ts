// Base vocabulary metadata: layout, content, and the controls and overlays the core ships.
import { defineComponents } from "./core"

const both = (gpui: string, swiftui: string) => ({ gpui: ["native", gpui] as ["native", string], swiftui: ["native", swiftui] as ["native", string] })

defineComponents("layout", {
  card: { doc: 'a surface with an optional title and subtitle: `card "Stays" "3 nights" w:[420px]`', parts: ["title", "body"], platforms: both("a div with the house surface style", "a GroupBox / rounded background") },
  section: { doc: 'a titled group inside a card: `section "Network"`', parts: ["title"], platforms: both("div + title", "Section") },
  row: { doc: "horizontal stack: `row gap:2 align:between`", platforms: both("flex row div", "HStack") },
  col: { doc: "vertical stack: `col gap:1`", platforms: both("flex column div", "VStack") },
  grid: { doc: "a grid: `grid cols:3 gap:2`", platforms: both("taffy grid", "LazyVGrid / Grid") },
  stack: { doc: "children layered on top of each other (the last on top): `stack h:[200px]`", platforms: both("absolute children in a relative div", "ZStack") },
  wrap: { doc: "a row that wraps: `wrap gap:1` (tags, chips)", platforms: { gpui: ["native", "flex_wrap"], swiftui: ["degraded", "no wrapping HStack: a custom Layout (FlowLayout)"] } },
  divider: { doc: "a hairline: `divider` (or `divider vertical`)", sdk: "separator", platforms: both("ui-sdk-gpui Separator", "Divider") },
  spacer: { doc: "pushes siblings apart: `row` → `text \"a\"`, `spacer`, `text \"b\"`", platforms: both("flex_grow div", "Spacer") },
})

defineComponents("content", {
  text: { doc: 'text, live: `text "{#n} left" size:sm tone:muted`', a2ui: "Text", basic: true, platforms: both("text element", "Text") },
  title: { doc: 'a heading: `title "Aurora"`', platforms: both("text_xl", "Text .font(.title3)") },
  heading: { doc: 'a section heading: `heading "Recent"`', platforms: both("text_lg", "Text .font(.headline)") },
  caption: { doc: 'small secondary text: `caption "Updated 2m ago"`', platforms: both("text_xs muted", "Text .font(.caption)") },
  code: { doc: 'inline code: `code "npm i jot"`', platforms: both("mono text", "Text .monospaced()") },
  badge: { doc: 'a small label: `badge "New" tone:accent icon:sparkle`', platforms: both("div pill", "Text in a Capsule") },
  icon: { doc: "an icon from the uniform set: `icon bed` (or `icon ^kind`)", a2ui: "Icon", basic: true, platforms: both("svg path", "Image(systemName:) mapped") },
  avatar: { doc: "an image url, emoji or initials: `avatar ^photo` / `avatar \"Zach Sents\"`", sdk: "avatar", platforms: { gpui: ["native", "ui-sdk-gpui Avatar"], swiftui: ["native", "AsyncImage in a Circle"] } },
  image: { doc: "an image: `image src:^url aspect:[16/9] alt:\"Lisbon\"`", a2ui: "Image", basic: true, platforms: both("img()", "AsyncImage") },
  stat: { doc: 'a label over a big value: `stat "Revenue" "$12.4k" delta:4.2`', platforms: both("two texts", "VStack of Texts") },
  kbd: { doc: 'a key cap: `kbd "⌘K"`', platforms: both("bordered mono text", "Text in a bordered RoundedRectangle") },
  link: { doc: 'a link; external links open in a new tab: `link "Docs" href:"https://ui-sdk.dev"`', platforms: { gpui: ["native", "a pressable text that opens the URL"], swiftui: ["native", "Link"] } },
  item: { doc: 'an item in a menu, list, accordion or tree: `item "Copy" icon:copy !copy`', platforms: both("a row", "a row / Button") },
})

defineComponents("controls", {
  button: { doc: 'a button; `!action` reports, `?action` waits for approval, `toggles:#id` flips a boolean, `inc:#n` steps a number: `button "Save" tone:accent !save` / `button icon:trash label:"Delete" ?delete`', sdk: "button", a2ui: "Button", basic: true, parts: ["icon"], platforms: both("ui-sdk-gpui Button", "Button") },
  tabs: { doc: 'tabs: `tabs #view` with `tab "Overview"` children whose children are the panel', sdk: "tabs", state: "string", a2ui: "Tabs", basic: true, parts: ["list", "tab", "panel"], platforms: both("ui-sdk-gpui Tabs", "TabView(.page) or a segmented Picker + content") },
  tab: { doc: 'one tab and its panel: `tab "Activity" icon:bell badge:3`', platforms: both("ui-sdk-gpui Tabs tab", "a tab item") },
  meter: { doc: "a meter, 0..1 or `max:`: `meter ^price / 400` / `meter #cpu max:100 \"CPU\"`", sdk: "meter", parts: ["track", "indicator"], platforms: both("ui-sdk-gpui Meter", "Gauge(.linearCapacity)") },
  progress: { doc: "progress, 0..1 (or a percentage); no value is indeterminate: `progress #pct / 100 tone:accent`", sdk: "progress", parts: ["track", "indicator"], platforms: both("ui-sdk-gpui Progress", "ProgressView") },
  popover: { doc: 'a trigger and a popup of any content: `popover "Filters" icon:settings > popup :below`', sdk: "popover", state: "boolean", parts: ["trigger", "popup"], platforms: { gpui: ["native", "ui-sdk-gpui Popover"], swiftui: ["degraded", "iPhone presents popovers as sheets unless presentationCompactAdaptation(.popover)"] } },
  menu: { doc: 'a menu button; children are `item`s (nested items are submenus), `divider`s, `checkbox` items: `menu icon:more label:"Actions"`', sdk: "menu", state: "boolean", parts: ["trigger", "popup", "item"], platforms: both("ui-sdk-gpui Menu", "Menu") },
  panel: { doc: "a panel shown while its #id is true; pair with `+dismissable` and a `button toggles:#id`: `panel #help +dismissable > popup :below`", state: "boolean", platforms: both("a deferred overlay", "an overlay / popover") },
  list: { doc: "a list over `@collection`; its children repeat per row (`^field` reads it); stack behaviors: `list @todos +sortable +typeahead`", state: "order", collection: true, a2ui: "List", basic: true, parts: ["item"], platforms: both("a uniform_list with ui-sdk-gpui behaviors", "List / LazyVStack") },
})
