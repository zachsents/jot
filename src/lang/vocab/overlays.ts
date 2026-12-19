// The overlays family: dialogs, sheets, hints, notices and the disclosure/navigation chrome around them.
// dialog alert drawer tooltip hovercard toast accordion collapsible carousel nav menubar toolbar scroll split pane

import { defineComponents } from "./core"

defineComponents("overlays", {
  dialog: {
    sdk: "dialog",
    state: "boolean",
    parts: ["trigger", "backdrop", "popup", "title", "body"],
    doc: 'a modal dialog: title, description, children are its body; opened by `trigger:"…"` or any `button toggles:#id`; a `button … close` or `!action` inside closes it. `dialog #edit "Edit profile" "Saved to your account" trigger:"Edit"`',
    platforms: {
      swiftui: ["native", ".sheet / .alert presentation; the body is a VStack, focus trapping is the system's"],
    },
  },
  alert: {
    sdk: "alert-dialog",
    state: "boolean",
    parts: ["trigger", "backdrop", "popup", "title", "confirm", "cancel"],
    doc: 'a confirm/cancel alert dialog; confirming fires its events (`?x` waits for approval). `alert #del "Delete file?" "This can\'t be undone" confirm:"Delete" tone:danger ?delete`',
    platforms: {
      swiftui: ["native", ".confirmationDialog / .alert with a destructive Button role"],
    },
  },
  drawer: {
    sdk: "drawer",
    state: "boolean",
    parts: ["trigger", "backdrop", "popup", "handle", "title", "body"],
    doc: 'a sheet from an edge (`side:bottom|right|left|top`), drag to dismiss, `snap:[0.5,1]` snap points; children are its body. `drawer #cart "Cart" side:right trigger:"Cart"`',
    platforms: {
      swiftui: ["degraded", "bottom: .sheet with .presentationDetents for snap points; side drawers have no system sheet and slide in as an overlay"],
    },
  },
  tooltip: {
    sdk: "tooltip",
    parts: ["popup"],
    doc: 'a hint on hover and keyboard focus, wrapping its single child (alone: an info button). `tooltip "Copy link"` + child `button icon:copy !copy`; or `tip:"…"` on any element: `stat "Revenue" "$12.4k" tip:"Last 30 days"`',
    platforms: {
      swiftui: ["degraded", ".help() on macOS; iOS has no hover tooltip, it shows on long press via .contextMenu preview"],
    },
  },
  hovercard: {
    sdk: "hover-card",
    parts: ["trigger", "popup"],
    doc: 'a link that previews its children in a card while the pointer rests on it. `hovercard "Ada Lovelace" href:"/people/ada"`',
    platforms: {
      swiftui: ["degraded", "macOS: .popover on hover via onHover; iOS has no hover, the link just follows"],
    },
  },
  toast: {
    sdk: "toast",
    state: "boolean",
    parts: ["popup", "title", "action"],
    doc: 'a notification that shows when its #id turns true (then resets it); `action:"Undo"` + `!undo`, `sticky`, `duration:6000`. `toast #saved "Saved" "Your changes are live" tone:positive`',
    platforms: {
      swiftui: ["degraded", "no system toast: an overlay banner with a timer and an accessibility announcement"],
    },
  },
  accordion: {
    sdk: "accordion",
    parts: ["item", "trigger", "panel"],
    doc: 'stacked disclosures: `item "Title"` children whose own children are the panel; `multiple`; `#open` holds the open titles. `accordion #open multiple =Shipping`',
    platforms: {
      swiftui: ["native", "DisclosureGroup per item (a Bool per item; single-open is managed by Jot)"],
    },
  },
  collapsible: {
    sdk: "collapsible",
    state: "boolean",
    parts: ["trigger", "panel"],
    doc: 'one disclosure: a trigger and a body that shows while #id is true. `collapsible #more "Show details"`',
    platforms: {
      swiftui: ["native", "DisclosureGroup(isExpanded:)"],
    },
  },
  carousel: {
    sdk: "carousel",
    state: "number",
    collection: true,
    parts: ["slide", "prev", "next", "indicator"],
    doc: 'slides with previous/next, indicators and autoplay (`play:5` seconds, `loop`, `per:2`); children are slides, or one slide per row of `@collection`; `#page` from 1. `carousel @photos "Featured" play:5`',
    platforms: {
      swiftui: ["degraded", "TabView(.page) or a paging ScrollView; autoplay is a timer, indicators are the page dots"],
    },
  },
  nav: {
    sdk: "navigation-menu",
    parts: ["trigger", "popup", "link"],
    doc: 'site navigation: `item "Products"` children whose `link "Title" "Blurb" href:"…"` children open in a flyout; `link` children are top-level links. `nav "Main"`',
    platforms: {
      swiftui: ["degraded", "no flyout navigation bar: a Menu per item, or NavigationSplitView's sidebar"],
    },
  },
  menubar: {
    sdk: "menubar",
    parts: ["trigger", "popup", "item"],
    doc: 'an app menu bar: `menu "File"` children each holding `item "New" shortcut:"⌘N" !new`, `divider`, nested items (submenus), `checkbox` items. `menubar "App"`',
    platforms: {
      swiftui: ["degraded", "macOS: CommandMenu in the system menu bar; iOS: a row of Menu buttons"],
    },
  },
  toolbar: {
    sdk: "toolbar",
    parts: ["separator"],
    doc: 'a row of buttons, toggles, menus and `divider`s with one Tab stop and arrow keys between them (`vertical`). `toolbar "Formatting"`',
    platforms: {
      swiftui: ["degraded", "an HStack in .toolbar; one-tab-stop arrow navigation needs focusable() + onMoveCommand"],
    },
  },
  scroll: {
    sdk: "scroll-area",
    parts: ["scrollbar", "thumb"],
    doc: 'a scrolling region with slim custom scrollbars; give it `h:`; `stick` keeps the end in view as content grows. `scroll h:[240px]`',
    platforms: {
      swiftui: ["native", "ScrollView (system scrollbars); `stick` is defaultScrollAnchor(.bottom)"],
    },
  },
  split: {
    sdk: "resizable",
    state: "order",
    parts: ["pane", "handle"],
    doc: 'resizable panes: `pane` children with `size:30` (percent) `min:20` `collapse`; drag or arrow-key the handles (`vertical`); `!resize` on release, `#layout` holds the sizes. `split h:[280px]`',
    platforms: {
      swiftui: ["degraded", "HSplitView/VSplitView on macOS; iOS has no resizable split (NavigationSplitView columns are fixed)"],
    },
  },
  pane: {
    doc: 'one pane of a `split`: `pane "Files" size:30 min:20`; its children are the pane',
  },
})
