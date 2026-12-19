// Element traits: behaviors (`+trait`) stacked on ONE element, each on the real @ui-sdk/core helper
// (named in `sdk`) unless the package truly has nothing for it (`impl: "self"`, with the reason).
// The web modules are in src/render/web/families/element-traits.ts.

import type { Platform, Support } from "../ir"
import { defineTraits, type TraitDef } from "./core"

type P = Record<Platform, [Support, string]>

/** web is the @ui-sdk/core helper; gpui is ui-sdk-gpui's port of it (it has every behavior); SwiftUI is what it maps to. */
const on = (helper: string, gpui: string, swiftui: [Support, string]): P => ({
  web: ["native", `@ui-sdk/core ${helper}`],
  gpui: ["native", `ui-sdk-gpui ${gpui}`],
  swiftui,
})

const el = (d: Omit<TraitDef, "kind" | "impl"> & { impl?: TraitDef["impl"] }): TraitDef => ({ kind: "element", impl: "package", ...d })

defineTraits({
  dismissable: el({
    sdk: "bindLayer",
    doc: "Escape or a press outside sets its `#id` false (it hides while false) and fires its `!action` with the reason; joins the UI SDK layer stack, so a menu opened inside closes first. A `panel` binds its own layer: `card #tip =on +dismissable !dismissed`",
    platforms: on("bindLayer", "push_layer (Escape and outside clicks dismiss the top layer)", ["native", ".onExitCommand + a tap-outside overlay; sheets and popovers dismiss natively"]),
  }),
  trap: el({
    sdk: "keepFocus",
    impl: "self",
    doc: "a focus trap for a custom modal region: while it shows (its `#id` isn't false) focus moves in, Tab and Shift+Tab cycle inside, focus can't leave, and it returns to where it was when the region hides: `card #sheet =on +trap +dismissable`",
    platforms: {
      web: ["native", "Jot's own trap (Tab cycling + focusin guard) with @ui-sdk/core keepFocus to return focus; createPopup's modal focus trap only runs on a popup content part, and the tabbables/inertOutside helpers aren't exported"],
      gpui: ["native", "ui-sdk-gpui modal layer focus scope (FocusHandle trapping)"],
      swiftui: ["degraded", "no general focus trap: a .sheet/.fullScreenCover traps natively; an inline region uses @FocusState + .focusSection() on tvOS/macOS"],
    },
  }),
  float: el({
    sdk: "position",
    doc: "floats beside its anchor (the button that `toggles:` its #id, else its previous sibling), flipping and shifting at the viewport edges; `:above :below :left :right` pick the side; hides while its #id is false: `card #tip =off +float :right +dismissable`",
    platforms: on("position", "anchored() with flip and shift", ["degraded", ".popover(attachmentAnchor:arrowEdge:) when the anchor is the trigger; arbitrary anchors need GeometryReader + overlay"]),
  }),
  movable: el({
    sdk: "createMove",
    doc: "drag it anywhere inside its parent, or focus it and press the arrows (Alt+arrows per the UI SDK; Shift for a big step); its offset binds to `#id` as `{x,y}`; Escape cancels a drag; `step:` snaps: `card \"Note\" #note +movable step:8 !moved`",
    platforms: on("createMove", "create_move", ["degraded", "DragGesture + .offset; keyboard nudging needs .onMoveCommand (macOS) or custom focus code"]),
  }),
  resizable: el({
    sdk: "createResize",
    doc: "pull its right edge, bottom edge or corner (focusable handles; arrows resize, Shift for big steps, Escape cancels a drag); its size binds to `#id` as `{width,height}`: `card \"Notes\" #size +resizable !resized`",
    platforms: on("createResize", "create_resize", ["degraded", "DragGesture on handle overlays + .frame; no keyboard resizing without custom focus code"]),
  }),
  hold: el({
    sdk: "bindHold",
    doc: "its `!action` fires only after a long press (pointer, or Space/Enter held; Escape cancels; the button fills over `delay:`); a short press just says \"press and hold\": `button \"Delete project\" tone:danger +hold delay:1200 !delete`",
    platforms: on("bindHold", "bind_hold", ["native", ".onLongPressGesture(minimumDuration:) with a progress overlay; keyboard hold via .onKeyPress phases"]),
  }),
  repeat: el({
    sdk: "bindRepeat",
    doc: "steps once on press and keeps stepping while held (pointer or Space/Enter), each step doing its `inc:`/`dec:`/`set:` and firing its `!action`: `button icon:plus label:\"More\" inc:#qty +repeat`",
    platforms: on("bindRepeat", "bind_repeat", ["degraded", "a Stepper repeats natively; a custom button needs a long-press + Timer loop"]),
  }),
  pad: el({
    sdk: "createArea",
    doc: "a 2D pad: press or drag to pick a point, or focus its thumb and use the arrows (Shift, PageUp/PageDown, Home/End); `#id` holds `{x,y}` from 0 to 1 (y grows upward); its `!action` fires when a gesture settles: `col #mix +pad label:\"Mix\" h:[180px] !mixed`",
    platforms: on("createArea", "create_area", ["degraded", "a DragGesture on a shape + .accessibilityAdjustableAction for one axis; two axes need custom accessibility actions"]),
  }),
  pan: el({
    sdk: "createViewport",
    doc: "pans and zooms its content: drag empty space, scroll, pinch or Ctrl/Cmd+scroll; focus it and press + − 0 (and arrows); Space+drag pans from anywhere; `#id` holds `{x,y,zoom}`: `card \"Floor plan\" #view +pan h:[260px]`",
    platforms: on("createViewport", "create_viewport", ["degraded", "ScrollView with .scrollPosition + MagnifyGesture; keyboard zoom needs custom commands"]),
  }),
  connect: el({
    sdk: "createConnect",
    doc: "children marked `port` can be wired: drag from one port to another, or focus a port, press Enter, pick a port with the arrows and press Enter (Escape cancels, Delete unplugs); `#id` holds `[{from,to}]`: `row #wires +connect` with `card \"Prompt\" port` children",
    platforms: on("createConnect", "create_connect", ["degraded", "drag-to-connect with DragGesture + Canvas paths; keyboard connecting needs custom focus code"]),
  }),
  spans: el({
    sdk: "createSpans",
    doc: "ranges on tracks, like a schedule: drag empty track to draw, drag a span to move it, pull its ends to resize; focused span: arrows move, Shift+arrows resize, Up/Down change track, Delete removes; tracks are its options, spans its `@collection` (or `#id`) of `{id,track,start,end,title}`: `card \"Rooms\" @bookings +spans Atlas | Birch min:9 max:17 step:0.5 unit:h`",
    platforms: on("createSpans", "create_spans", ["degraded", "absolute-positioned views with DragGestures per span; no keyboard model without custom focus code"]),
  }),
  preview: el({
    sdk: "createPreview",
    doc: "its options preview before they're chosen: hover or arrow to an option and `#id` shows it, click/Enter/Space keeps it (firing `!action`), Escape or leaving puts it back; a press can slide across options: `row #font +preview Inter | Georgia | Menlo !font`",
    platforms: on("createPreview", "create_preview", ["degraded", ".onHover (macOS/iPadOS pointer) + focus changes write a preview binding; no press-and-slide"]),
  }),
  drag: el({
    sdk: "bindDrag",
    doc: "a drag of the element (3px threshold, pointer captured, Escape cancels) fires its `!action` with `{dx,dy}` when it ends, and writes that to `#id`; focused, the arrows send 10px steps (Shift 50): `card \"Drag me\" #delta +drag !dragged`",
    platforms: on("bindDrag", "bind_drag", ["native", "DragGesture(minimumDistance: 3) .onEnded; keyboard steps via .onMoveCommand / .onKeyPress"]),
  }),
  fling: el({
    sdk: "createVelocityTracker + projectDistance + solveSpring + rubberBand (@ui-sdk/core/gesture)",
    doc: "a card you throw sideways: momentum (velocity × projection) decides whether it flies off left or right or springs back, it rubber-bands past `limit:`, and a fling fires `!action` with the side and sets `#id`; Left/Right arrows fling, Escape springs back; it returns when `#id` is cleared: `card \"Swipe me\" #swiped +fling !swiped`",
    platforms: on("gesture (createVelocityTracker, projectDistance, solveSpring, rubberBand)", "gesture::{VelocityTracker, project_distance, solve_spring, rubber_band}", ["native", "DragGesture predictedEndTranslation + .spring animation; keyboard via .onKeyPress"]),
  }),
  shortcut: el({
    sdk: "registerShortcut (@ui-sdk/core/shortcuts), formatShortcut, ariaKeyshortcuts",
    doc: "a page-wide keyboard shortcut that presses the element; `key:` takes `mod` (Cmd on Apple, Ctrl elsewhere) `shift alt`; it shows the keys (⌘K / Ctrl+K) and sets aria-keyshortcuts: `button \"Search\" +shortcut key:\"mod+k\" !search`",
    platforms: on("registerShortcut", "keymap binding (KeyBinding + action)", ["native", ".keyboardShortcut(\"k\", modifiers: .command)"]),
  }),
  history: el({
    sdk: "createInputHistory",
    doc: "ArrowUp/ArrowDown in its input bring back earlier entries, like a terminal; Enter records the entry (and fires `!action`) and clears the field: `input #cmd \"Command\" +history !run`",
    platforms: on("createInputHistory", "create_input_history", ["degraded", "TextField + .onKeyPress(.upArrow/.downArrow) with the same history list"]),
  }),
  undo: el({
    sdk: "createUndoStack + matchesShortcut",
    doc: "Cmd/Ctrl+Z undoes and Shift+Cmd/Ctrl+Z (or Ctrl+Y) redoes the state changes made inside it (every #id and @collection of its children; a slider drag is one step); fires `!action` with `undo`/`redo`: `card \"Editor\" +undo`",
    platforms: on("createUndoStack", "UndoStack", ["native", "UndoManager from @Environment(\\.undoManager), registered on each change"]),
  }),
  persist: el({
    sdk: "createLocalStorage",
    doc: "its `#id` (or `@collection`, or every #id inside it when it has none) is kept in localStorage and comes back after a reload, in every tab; `persist:\"name\"` picks the storage key: `switch #dark \"Dark mode\" +persist`",
    platforms: on("createLocalStorage", "Storage (a JSON file in the app's data dir)", ["native", "@AppStorage / UserDefaults"]),
  }),
  announce: el({
    sdk: "announce",
    doc: "screen readers hear its text whenever it changes (polite; `tone:danger` or `urgent:true` is assertive): `text \"{#count} results\" +announce`",
    platforms: on("announce", "announce (platform accessibility notification)", ["native", "AccessibilityNotification.Announcement(text).post()"]),
  }),
  findable: el({
    sdk: "bindFindable + hiddenAttrs",
    doc: "while its `#id` is false it's hidden but searchable (hidden=until-found): the browser's find-in-page, or a link to an id inside it, finds the text, opens it and fires `!action`: `col #more =off +findable`",
    platforms: {
      web: ["native", "@ui-sdk/core bindFindable + hiddenAttrs (hidden=until-found, beforematch); a plain hidden fallback where unsupported"],
      gpui: ["unsupported", "gpui has no find-in-page; the content is just hidden"],
      swiftui: ["degraded", "no find-in-page for hidden views; .searchable must be wired to open it"],
    },
  }),
  collapse: el({
    sdk: "bindPanel",
    doc: "opens and closes with an animated height as its `#id` flips (a button with `toggles:#id` drives it; focus inside returns to that button when it closes); with `+findable` a closed one is searchable: `col #details =off +collapse`",
    platforms: on("bindPanel", "bind_panel (animated height)", ["native", "if-shown content with .transition(.opacity.combined(with: .move)) and withAnimation"]),
  }),
  avoidkeyboard: el({
    sdk: "bindAvoidKeyboard",
    doc: "a bar at the bottom lifts above the on-screen keyboard while a field has focus (it gets `data-keyboard` then): `row +avoidkeyboard` holding an input and a Send button",
    platforms: {
      web: ["native", "@ui-sdk/core bindAvoidKeyboard (visualViewport); a no-op on desktop"],
      gpui: ["unsupported", "desktop only: there is no on-screen keyboard"],
      swiftui: ["native", "SwiftUI's keyboard safe area does it by default (.ignoresSafeArea(.keyboard) opts out)"],
    },
  }),
})
