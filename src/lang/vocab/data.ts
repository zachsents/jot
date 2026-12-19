// The data family: a real data grid (table + column), semantic charts that compile to Vega-Lite
// (bars lines area scatter donut histogram sparkline heatmap), media (video, audio) and small display
// pieces (empty, avatars, kv).

import type { Platform, Support } from "../ir"
import { defineComponents, type ComponentDef } from "./core"

/** A component def that also says whether it's drawn by a UI SDK package or by Jot itself, over which behaviors. */
type DataDef = ComponentDef & { impl?: "package" | "self"; behaviors?: string[] }
type Notes = Partial<Record<Platform, [Support, string]>>

const chartNotes = (swift: string, web = "Vega-Lite (compiled from the Jot line), drawn by the chart escape renderer"): Notes => ({
  web: ["native", web],
  swiftui: ["native", `Swift Charts: ${swift}`],
  gpui: ["degraded", "no chart library in ui-sdk-gpui: needs a chart painter (scales, axes and marks drawn as paths and quads in a gpui canvas()); until then the Vega-Lite spec renders to SVG offscreen and shows as a static image"],
})

const defs: Record<string, DataDef> = {
  table: {
    doc: 'a data grid over `@rows`; children `column "Name" ^field` (a column\'s own children are its cell template). Flags: `select` (checkbox column), props `sort:#s` `filter:#q` `limit:`, `h:` for a scrolling height; `!sort` `!select` `!activate` `!copy`. `table @people #picked select sort:#by filter:#q h:[360px]`',
    impl: "self",
    behaviors: ["createGridFocus", "byCell", "createCellRange", "byCellRange", "cellsToText", "createSelection", "createVirtualizer"],
    collection: true,
    parts: ["header", "row", "cell", "selected"],
    platforms: {
      web: ["native", "Jot's own grid primitive (UI SDK has no table component) on @ui-sdk/core createGridFocus + createCellRange + createSelection + createVirtualizer"],
      swiftui: ["degraded", "SwiftUI Table (macOS/iPadOS) covers sortable columns and row selection; cell-range selection and TSV copy need custom focus code, and iPhone collapses it to the first column"],
      gpui: ["degraded", "no table in ui-sdk-gpui: a uniform_list of rows with the same grid focus, cell range and selection behaviors from ui-sdk-gpui; the sticky header and column widths are laid out by hand"],
    },
  },
  column: {
    a2ui: "TableColumn",
    doc: 'a table column: header text, then the cell\'s value; its own children are a cell template drawn per row. `align:end mono w:[120px]`. `column "Status" ^status` / `column "Done"` + child `checkbox ^done`',
    impl: "self",
    platforms: {
      web: ["native", "a column of the table grid"],
      swiftui: ["native", "TableColumn"],
      gpui: ["degraded", "a column in the drawn grid"],
    },
  },
  bars: {
    doc: "a bar chart: `x:` category, `y:` value; `color:field` groups (add `stack` to stack), `horizontal` flips it; `h:` height. `bars @sales x:month y:revenue color:region stack h:[220px]`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("BarMark (stacked/grouped with foregroundStyle(by:) and position(by:))"),
  },
  lines: {
    doc: "a line chart: `x:` (dates, numbers or categories) and `y:`, `color:field` for one line per series. `lines @visits x:day y:count color:source`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("LineMark + PointMark"),
  },
  area: {
    doc: "an area chart, like `lines`; `stack` stacks the series. `area @usage x:day y:gb color:plan stack`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("AreaMark (stacked with foregroundStyle(by:))"),
  },
  scatter: {
    doc: "a scatter plot: `x:` `y:` numbers, `color:` series, `size:` a field for bubble size. `scatter @cars x:hp y:mpg color:origin`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("PointMark (symbolSize(by:) for size)"),
  },
  donut: {
    doc: "a donut chart: `theta:` the value, `color:` the category (or `y:` / `x:`). `donut @share theta:value color:browser`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("SectorMark(angle:innerRadius:) (iOS 17 / macOS 14)"),
  },
  histogram: {
    doc: "a histogram of one numeric field: `x:` the field, `bins:` how many. `histogram @orders x:total bins:20`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("BarMark over bins computed in Swift (Charts has no bin transform)"),
  },
  sparkline: {
    doc: "a tiny line with no axes for a trend inline: `y:` the value (`x:` optional, else the row order); `area` fills under it. `sparkline @trend y:v tone:positive`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("LineMark with chartXAxis(.hidden) and chartYAxis(.hidden)"),
  },
  heatmap: {
    doc: "a calendar heatmap: one square per day by week (columns) and weekday (rows), shaded by `y:`. `heatmap @days x:date y:count tone:positive`",
    impl: "self",
    behaviors: ["vega-lite"],
    platforms: chartNotes("RectangleMark on week × weekday with a foregroundStyle gradient"),
  },
  video: {
    doc: 'a video with native controls: `src:` the file, `poster:` a still, `captions:` a VTT track; flags `autoplay muted loop`; `!play` `!ended`. `video "Launch film" src:"/media/film.mp4" poster:"/media/film.jpg"`',
    impl: "self",
    platforms: {
      web: ["native", "the native <video> element with its controls"],
      swiftui: ["native", "AVKit VideoPlayer"],
      gpui: ["unsupported", "gpui has no video surface; shows the poster with a link to the file"],
    },
  },
  audio: {
    doc: 'an audio player: play/pause, a seek slider, time and mute; the first string is the title, a second the artist. `audio "Episode 12" "The data issue" src:"/media/ep12.mp3"`',
    impl: "self",
    behaviors: ["ui-slider"],
    platforms: {
      web: ["native", "a hidden <audio> driven by Jot buttons and a UI SDK ui-slider for seeking"],
      swiftui: ["native", "AVPlayer with a Slider and Buttons"],
      gpui: ["degraded", "the player UI draws (ui-sdk-gpui Slider and Buttons) but playback needs an audio crate (rodio) wired in"],
    },
  },
  empty: {
    doc: 'an empty state: a title, a description, `icon:`; children are its actions. `empty "No results" "Try another search" icon:search`',
    impl: "self",
    platforms: {
      web: ["native", "a status region with an icon, title and actions"],
      swiftui: ["native", "ContentUnavailableView"],
      gpui: ["native", "a centered stack of an icon, labels and buttons"],
    },
  },
  avatars: {
    doc: "an overlapping group of avatars from `@people` (each row's `avatar`/`photo`/`image` or its `name` initials), `max:4` then +N. `avatars @team max:4`",
    impl: "self",
    collection: true,
    platforms: {
      web: ["native", "overlapping avatars in a labelled group"],
      swiftui: ["native", "an HStack with negative spacing of AsyncImage circles"],
      gpui: ["native", "ui-sdk-gpui Avatar elements with negative margins"],
    },
  },
  kv: {
    doc: 'a key/value list: children `item "Label" "value"` (or `item "Label" ^field`, or the item\'s own children as the value). `kv` + `item "Plan" "Pro"`',
    impl: "self",
    platforms: {
      web: ["native", "a <dl> of <dt>/<dd> pairs in two columns"],
      swiftui: ["native", "LabeledContent rows in a Form or Grid"],
      gpui: ["native", "a two-column grid of labels and values"],
    },
  },
}

defineComponents("data", defs)
