// The lists family: choosing from collections. combobox autocomplete listbox command tree mention
// waterfall pagination timeline stepper, each on its @ui-sdk/web element, plus their child names
// (`event`, `step`; `item` and `section` are core names these components read as options and groups).

import { defineComponents } from "./core"

defineComponents("lists", {
  combobox: {
    sdk: "combobox",
    collection: true,
    parts: ["input", "popup", "item", "chip"],
    doc:
      'type to filter, then choose: options from `a | b`, `item` children, `section "Group"` children or `@rows` (`^label`/`^name`); `multiple` shows chips, `creatable` offers the query; `!action` on choose. `combobox #fruit "Fruit" apple | banana | cherry !pick`',
    platforms: {
      swiftui: ["degraded", "no combobox: a TextField with a filtered List in a popover (iPhone: a sheet); `multiple` chips are a custom flow layout"],
    },
  },
  autocomplete: {
    sdk: "autocomplete",
    collection: true,
    parts: ["input", "popup", "item"],
    doc: 'free text with suggestions (`a | b`, `item` children or `@rows`); the value is the text, `!action` on choosing a suggestion or Enter. `autocomplete #city "City" Lisbon | Porto | Faro !go`',
    platforms: {
      swiftui: ["degraded", "TextField + textInputSuggestions on macOS 15+; on iPhone a List under the field"],
    },
  },
  listbox: {
    sdk: "listbox",
    collection: true,
    parts: ["item", "group"],
    doc: 'an inline list to choose one (or several with `multiple`); type to jump, `section "Group"` children group options. `listbox #size "Size" small | medium | large !pick`',
    platforms: {
      swiftui: ["native", "List(selection:) with Section; macOS has typeahead, iPhone has none"],
    },
  },
  command: {
    sdk: "command",
    parts: ["input", "item", "group"],
    doc:
      'a command palette: a search field over `item "Label" icon:x shortcut:"mod+k" !action` children, grouped by `section "Group"`; running an item fires its `!action` (and the palette\'s). Works inline or in a dialog. `command "Search commands…"`',
    platforms: {
      swiftui: ["degraded", "a .searchable List in a sheet; shortcuts via .keyboardShortcut; no fuzzy ranking"],
    },
  },
  tree: {
    sdk: "tree",
    collection: true,
    parts: ["item", "label"],
    doc:
      'a tree: nested `item "Label"` children (`open` starts expanded) or `@rows` with a `children` field; arrows expand and collapse, `#id` holds the selection (or the checked values with `checks`); `+sortable` drags rows and nests them (createTreeReorder). `tree #file @files checks +sortable !open`',
    platforms: {
      swiftui: ["degraded", "OutlineGroup / List(children:) draws it; tri-state checks are custom Toggles; onMove can't nest, so +sortable only reorders siblings"],
    },
  },
  mention: {
    sdk: "trigger-menu",
    collection: true,
    parts: ["input", "popup", "item"],
    doc: 'a message field where typing the trigger (`trigger:@`, default `@`) opens a menu of `@rows` or `item` children; a `section "/"` child adds a trigger of its own. `!action` on choose. `mention #msg "Message" trigger:@ @people !mention`',
    platforms: {
      swiftui: ["degraded", "TextEditor with a custom popover anchored at the caret (no caret-rect API on iOS: placed under the field)"],
    },
  },
  waterfall: {
    sdk: "waterfall",
    collection: true,
    parts: ["row", "bar", "axis"],
    doc: 'a timing waterfall over `@spans` rows with `^start` `^end` (ms) and `^label` (`^parent` nests); arrows move, Enter selects a span into `#id` and fires `!action`. `waterfall #span @spans !inspect`',
    platforms: {
      swiftui: ["degraded", "Swift Charts BarMark(xStart:xEnd:y:) draws it; no treegrid keyboard, rows don't collapse"],
    },
  },
  pagination: {
    sdk: "pagination",
    parts: ["item", "current"],
    doc: "page links with previous and next; `#id` holds the page (from 1), `pages:` the count (or `total:` and `size:`). `pagination #page pages:12 !page`",
    platforms: {
      swiftui: ["degraded", "no pagination control: an HStack of Buttons with the same range"],
    },
  },
  timeline: {
    sdk: "timeline",
    collection: true,
    parts: ["item", "marker"],
    doc: 'events on a line: `event "Title" "detail" time:"9:41" status:current icon:check` children, or `@rows` (`^title` `^detail` `^time` `^status`); `horizontal` runs it sideways. `timeline "Activity"`',
    platforms: {
      swiftui: ["degraded", "a VStack with drawn markers and connectors; no roving focus between events"],
    },
  },
  event: { doc: 'an event on a timeline: `event "Deployed" "v2.4.1 is live" time:"2:32 PM" status:complete`' },
  stepper: {
    sdk: "stepper",
    parts: ["item", "panel", "indicator"],
    doc:
      'steps in order: `step "Title" "desc"` children whose children are each step\'s panel, with Back and Next (`finish:"Place order"` on the last); `#id` holds the current step, `!action` on each change. `stepper #step`',
    platforms: {
      swiftui: ["degraded", "SwiftUI's Stepper is a +/- number control: a custom step header over a paged TabView"],
    },
  },
  step: { doc: 'a step of a stepper; its children are its panel: `step "Payment" "Card or wallet"`' },
})
