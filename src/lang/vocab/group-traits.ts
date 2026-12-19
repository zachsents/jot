// Group behaviors: `+trait` on a container (list, col, row, grid, wrap, stack) whose items are its children,
// or one per row of its `@collection`. Each is a module composed into the group primitive
// (src/render/web/families/group-traits.ts) on a real @ui-sdk/core helper, and they stack on one list:
//   list @rows +roving +typeahead +sortable +multiselect +swipe +editable …
//
// Keys when they stack (lower runs first): swipe actions 2, a carried item (+transfer / +sortable) owns
// every key, typeahead letters 10, +editable Enter/F2 12, +select Space/Enter 15, +sortable 20, +wheel 40,
// +grid / +spatial / +virtual arrows 44-46, roving 50. With +select, Space and Enter select, so a sortable
// item moves with Alt+Arrow (and is still picked up with the pointer).

import { defineTraits } from "./core"

defineTraits({
  roving: {
    kind: "group",
    impl: "package",
    sdk: "createRovingFocus",
    doc: "one Tab stop; arrows, Home and End move focus between items (on by default in a group; `loop:false` stops at the ends): `list @rows +roving`",
    platforms: {
      web: ["native", "@ui-sdk/core createRovingFocus"],
      gpui: ["native", "ui-sdk-gpui RovingFocus"],
      swiftui: ["native", "focusable() items + onKeyPress arrows; a focusSection gives one Tab stop"],
    },
  },
  typeahead: {
    kind: "group",
    impl: "package",
    sdk: "createTypeahead, labelOf",
    doc: "type letters to jump to an item by its label: `list @people +typeahead`",
    platforms: {
      web: ["native", "@ui-sdk/core createTypeahead"],
      gpui: ["native", "ui-sdk-gpui create_typeahead"],
      swiftui: ["degraded", "List on macOS has type-select; custom stacks need onKeyPress + the same matcher"],
    },
  },
  sortable: {
    kind: "group",
    impl: "package",
    sdk: "createReorder (its createAutoScroll is on)",
    doc: "drag to reorder (scrolls at the edges); Space picks up, arrows move, Space drops, Escape cancels; Alt+Arrow moves one place: `list @tasks +sortable !reorder`",
    platforms: {
      web: ["native", "@ui-sdk/core createReorder"],
      gpui: ["native", "ui-sdk-gpui create_reorder"],
      swiftui: ["degraded", "List.onMove covers dragging; keyboard pick-up needs custom focus code"],
    },
  },
  select: {
    kind: "group",
    impl: "package",
    sdk: "createSelection",
    doc: "pick one item: click, Space or Enter selects; the value binds to `#id` (else `#<collection>_selected`), `:selected` styles it, `!action` gets it: `list #plan @plans +select !pick`",
    platforms: {
      web: ["native", "@ui-sdk/core createSelection; aria-selected on options"],
      gpui: ["native", "ui-sdk-gpui create_selection"],
      swiftui: ["native", "List(selection:) with a single optional binding"],
    },
  },
  multiselect: {
    kind: "group",
    impl: "package",
    sdk: "createSelection (multiple)",
    doc: "pick many: Ctrl/Cmd-click or Space toggles, Shift-click and Shift+Arrow select ranges, Ctrl/Cmd+A all, Escape clears; binds a list of values: `list #picked @files +multiselect`",
    platforms: {
      web: ["native", "@ui-sdk/core createSelection (multiple); aria-multiselectable"],
      gpui: ["native", "ui-sdk-gpui create_selection(multiple)"],
      swiftui: ["degraded", "List(selection: Set) is native on macOS (Shift/Cmd ranges); iOS needs edit mode for many"],
    },
  },
  grid: {
    kind: "group",
    impl: "package",
    sdk: "createGridFocus",
    doc: "2D arrow keys over items wrapped in rows (`cols:4`, else the measured columns); Home/End row ends, Ctrl+Home/End corners, PageUp/PageDown: `grid @photos +grid +multiselect cols:4`",
    platforms: {
      web: ["native", "@ui-sdk/core createGridFocus; replaces the group's roving focus"],
      gpui: ["native", "ui-sdk-gpui create_grid_focus"],
      swiftui: ["degraded", "LazyVGrid has no 2D keyboard model: onMoveCommand + @FocusState by row and column"],
    },
  },
  spatial: {
    kind: "group",
    impl: "package",
    sdk: "spatialMove, nearestInDirection",
    doc: "arrows move to the visually nearest item in that direction, for free layouts (wraps, masonry, boards): `wrap @tiles +spatial`",
    platforms: {
      web: ["native", "@ui-sdk/core spatialMove over measured rects"],
      gpui: ["native", "ui-sdk-gpui spatial_move"],
      swiftui: ["degraded", "native on tvOS (the focus engine is spatial); macOS/iOS need onKeyPress + the same nearest search"],
    },
  },
  transfer: {
    kind: "group",
    impl: "package",
    sdk: "createTransfer",
    doc: "drag or carry items between lists that share `group:name` (a kanban); Space picks up, arrows place, Left/Right change list, Alt+Arrow moves at once; both collections update and it's announced: `list @todo +transfer group:board !move`",
    platforms: {
      web: ["native", "@ui-sdk/core createTransfer, one per group name; needs @collection lists"],
      gpui: ["native", "ui-sdk-gpui create_transfer"],
      swiftui: ["degraded", "draggable()/dropDestination() move items between lists by pointer; keyboard carrying needs custom code"],
    },
  },
  lasso: {
    kind: "group",
    impl: "package",
    sdk: "createLasso",
    doc: "drag a rectangle from empty space to select the items it touches (Shift adds, Escape cancels); shares +multiselect's selection: `wrap @photos +multiselect +lasso`",
    platforms: {
      web: ["native", "@ui-sdk/core createLasso"],
      gpui: ["native", "ui-sdk-gpui create_lasso"],
      swiftui: ["degraded", "macOS List/Table rubber-band natively; custom layouts need a DragGesture + rect hit test"],
    },
  },
  virtual: {
    kind: "group",
    impl: "package",
    sdk: "createVirtualizer",
    doc: "render only the visible rows of a big `@collection` in a fixed-height list (10,000 rows stay fast); Home/End/PageUp/PageDown reach unrendered rows: `list @log +virtual h:[400px]`",
    platforms: {
      web: ["native", "@ui-sdk/core createVirtualizer; rows absolutely placed, measured, aria-setsize/posinset"],
      gpui: ["native", "ui-sdk-gpui create_virtualizer (gpui uniform_list/list)"],
      swiftui: ["native", "List / LazyVStack render lazily on their own"],
    },
  },
  stick: {
    kind: "group",
    impl: "package",
    sdk: "createStickToBottom",
    doc: "a log that follows new rows unless the reader scrolled up, with a jump-to-latest button: `list @messages +stick h:[320px]`",
    platforms: {
      web: ["native", "@ui-sdk/core createStickToBottom; new rows announced politely; a Jump to latest button when scrolled up"],
      gpui: ["native", "ui-sdk-gpui create_stick_to_bottom"],
      swiftui: ["native", "ScrollView + defaultScrollAnchor(.bottom) / scrollPosition; the jump button is a plain overlay"],
    },
  },
  wheel: {
    kind: "group",
    impl: "package",
    sdk: "bindScrollPicker (+ createSelection)",
    doc: "an iOS-style wheel picker: scroll, drag or arrow keys; the centered item is the value `#id`: `list #hour @hours +wheel`",
    platforms: {
      web: ["native", "@ui-sdk/core bindScrollPicker over the listbox"],
      gpui: ["native", "ui-sdk-gpui bind_scroll_picker"],
      swiftui: ["degraded", "Picker(.wheel) on iOS; macOS has no wheel style (a menu Picker)"],
    },
  },
  swipe: {
    kind: "group",
    impl: "package",
    sdk: "createSwipeActions",
    doc: "swipe a row aside to reveal its actions (item children `row > actions`, or `button \"…\" swipe`); a full swipe runs the first; Left/Right on a row opens them, Escape closes: `list @mail +swipe`",
    platforms: {
      web: ["native", "@ui-sdk/core createSwipeActions (vertical lists)"],
      gpui: ["native", "ui-sdk-gpui create_swipe_actions"],
      swiftui: ["native", ".swipeActions(edge:allowsFullSwipe:) in a List; outside a List it degrades to a context menu"],
    },
  },
  editable: {
    kind: "group",
    impl: "package",
    sdk: "createInlineEdit",
    doc: "Enter, F2 or double-click edits an item's text in place (the `field:` prop, else the first `^field` it shows); Enter saves, Escape cancels, `!action` gets it: `list @files +editable field:name !rename`",
    platforms: {
      web: ["native", "@ui-sdk/core createInlineEdit; needs @collection rows"],
      gpui: ["native", "ui-sdk-gpui create_inline_edit"],
      swiftui: ["native", "a TextField swapped in with @FocusState, onSubmit saves, onExitCommand cancels"],
    },
  },
  recover: {
    kind: "group",
    impl: "package",
    sdk: "createFocusRecovery",
    doc: "when the focused item is removed, focus moves to its neighbor (on in every group; `recover:false` turns it off): `list @todos +recover`",
    platforms: {
      web: ["native", "@ui-sdk/core createFocusRecovery"],
      gpui: ["native", "ui-sdk-gpui create_focus_recovery"],
      swiftui: ["degraded", "@FocusState is reassigned by hand in onChange of the collection"],
    },
  },
  autoscroll: {
    kind: "group",
    impl: "package",
    sdk: "createAutoScroll",
    doc: "a drag near a scroller's edge scrolls it: on by default in +sortable/+transfer; +autoscroll adds it to +lasso and sets `edge:` and `speed:`: `list @rows +transfer +autoscroll edge:64`",
    platforms: {
      web: ["native", "@ui-sdk/core createAutoScroll (built into createReorder/createTransfer)"],
      gpui: ["native", "ui-sdk-gpui create_auto_scroll"],
      swiftui: ["degraded", "List drags autoscroll natively; custom ScrollView drags need a timer near the edge"],
    },
  },
})
