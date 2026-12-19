# Switch parity: every Switch widget in Jot

Each of the 48 Switch payloads in `originals/` has a recreation in `jot/<id>.jot`, using only the Jot that works today. Host data sits beside it in `jot/<id>.data.json`, passed the way the bench scenarios pass it. `run.ts` compiles, measures, screenshots and behavior-checks them all, and `results.json` holds the same data as this page, machine-readable.

**Method**
- **Compile.** All 48 compile with no warnings. Each note in `results.json` (`ir`) says how the component tree and bindings differ from the original.
- **Tokens.** Counted with `counts()` from `scripts/measure.ts`: o200k locally, and Claude through the AI Gateway key the script finds.
  - "orig" is the original's `createSurface` plus `updateComponents`, minified, without `updateDataModel`. "jot" is the Jot source, without its data sidecar. Neither side counts host data, as in `bench/run.ts`.
  - Delta is `1 - jot/orig`.
  - `results.json` also has the Jot compiled back to A2UI wire, and both sides with data counted.
- **Screenshots.** Taken in headless Chrome against the built site (`JOT_URL=http://127.0.0.1:4796`), in a 560 px column, light (`shots/<id>.jot.png`) and dark (`.jot.dark.png`).
  - Switch pictures (`shots/<id>.switch.png`) come from the desktop app on the mac-a (`open_view`, then `screenshot`). 26 were taken; only 4 are published here (watch face, Saturn offline, Spotify and Wispr compose). The rest showed live, unscrubbed data (names, addresses, emails, calendar entries, documents, camera views of a room) or only a loading spinner, so they stay off a public repo.
  - They show **live** data, which can differ from the scrubbed payload. They exist only for live widgets that drew.
- **Behaviors.** `checks/<id>.ts` drive the harness and check that the right `!action` fires with the right row, state or value.

**Rating.** A rating judges the widget's template across every state it can show, not only the one state in the payload. For example, the northwind empty state draws the same in Jot, but its row branch needs the house Row, so it is partial.
- **yes:** every part and interaction works, with only house-look differences.
- **partial:** the structure and data draw, but parts or behaviors are missing or approximated.
- **no:** the widget's core can't be expressed: a 3D model, a live camera, or a scripted page.

## Summary

- **Recreated:** 4 yes, 40 partial, 4 no, out of 48.
  - The 4 yes are contacts/person, inbox/messages, hello/notes and the legacy part names.
  - The 4 no are analysis/part (both payloads: 3D model), resin/saturn idle (camera feed) and browser/tab (scripted page with a feed).
- **Tokens, all 48 summed:**
  - o200k: 60,050 → 8,379 (86% fewer).
  - Claude: 86,994 → 11,404 (87% fewer).
  - Median per widget: 73% fewer (o200k), 80% fewer (Claude).
- **Tokens, without the 7 McpApp pages:** these are vitals ×3, wispr, watch, browser/tab and brain page, whose originals are whole HTML documents.
  - o200k: 12,090 → 6,525 (46% fewer).
  - Claude: 19,954 → 8,802 (56% fewer).
  - This is the fairer figure for the house and basic parts.
- **Tokens, with host data counted on both sides:**
  - o200k: 81,607 → 28,691 (65% fewer).
  - Claude: 120,194 → 41,649 (65% fewer).
- **Where Jot is larger or barely smaller:**
  - **clock/timers ×3 are 58% larger.** Ticking needs a 13-line `logic` block, because there is no `timer`.
  - **printers ×5 are only 5% smaller.** Each heat and filament choice list is inline, where Switch reads it from each row's data (there is no `nested-iteration`).
  - **charts are 4% smaller.** The chart props are spelled out.
- **Jot's own A2UI wire** is 23,374 o200k for all 48, against 60,050 for the originals. Without the McpApps it is 17,956 against 12,090: one Switch house part becomes several Jot components on the wire.
- **Behaviors:** 17 widgets checked, 53 of 58 checks pass. The 5 failures are gaps listed below:
  - the slider range read from a row
  - ChoicePicker's array value
  - a picture as the press target
  - the authoritative Check
  - Spotify's paused one-liner
- **Switch pictures:** 26 of 48. The other 22 are reconstructed states with no live equivalent, McpApp windows that failed to draw, a view that needs a scrubbed input, or the MacBook's own view.

## Table

| widget | recreated | o200k (orig → jot, delta) | Claude (orig → jot, delta) | checks | Switch shot | missing |
|---|---|---|---|---|---|---|
| ops__production | partial | 119 → 40, 66% | 203 → 51, 75% | n/a | withheld (private data or spinner) | `status`, `mark`, `data-states`, `nested-iteration` |
| analysis__part.built | no | 534 → 90, 83% | 893 → 121, 86% | 4/6 | none (reconstructed) | `model`, `nested-iteration`, `fmt`, `bind`, `tool-args` |
| analysis__part | no | 534 → 90, 83% | 893 → 121, 86% | n/a | withheld (private data or spinner) | `model`, `nested-iteration`, `fmt`, `bind`, `tool-args` |
| analysis__studies | partial | 161 → 41, 74% | 272 → 51, 81% | n/a | withheld (private data or spinner) | `status`, `mark`, `data-states`, `nested-iteration` |
| archive__drive | partial | 236 → 53, 78% | 407 → 67, 84% | n/a | withheld (private data or spinner) | `status`, `mark`, `data-states`, `nested-iteration`, `scalar-root` |
| brain__view.components | partial | 256 → 67, 74% | 440 → 91, 79% | n/a | none (reconstructed) | `markdown`, `mark`, `data-states`, `chart-props`, `grid-min`, `fmt` |
| brain__view.page | partial | 85 → 65, 24% | 143 → 102, 29% | n/a | none (reconstructed) | `frame`, `envelope` |
| browser__preview | partial | 128 → 34, 73% | 216 → 47, 78% | 1/2 | none (blank/failed) | `pressable-content`, `scalar-root`, `envelope` |
| browser__tab | no | 1339 → 25, 98% | 2252 → 34, 98% | n/a | none (blank/failed) | `frame`, `feed`, `envelope` |
| business-identity__identity | partial | 358 → 97, 73% | 602 → 117, 81% | n/a | withheld (private data or spinner) | `data-states`, `mark`, `scalar-root` |
| calendar__agenda | partial | 294 → 60, 80% | 500 → 74, 85% | n/a | withheld (private data or spinner) | `mark`, `data-states`, `scalar-root` |
| calendar__event | partial | 224 → 54, 76% | 372 → 70, 81% | n/a | withheld (private data or spinner) | `mark`, `data-states`, `scalar-root` |
| catalog__basic | partial | 1028 → 364, 65% | 1705 → 547, 68% | 4/4 | none (reconstructed) | `markdown`, `envelope` |
| catalog__charts | partial | 786 → 753, 4% | 1268 → 1143, 10% | n/a | none (reconstructed) | `chart-props` |
| catalog__house | partial | 695 → 202, 71% | 1196 → 294, 75% | 4/5 | none (reconstructed) | `widget-embed`, `mark`, `timer`, `authoritative`, `gallery`, `submit`, `tool-args`, `pending-failed` |
| catalog__legacy | yes | 180 → 68, 62% | 307 → 84, 73% | n/a | none (reconstructed) | `scalar-root` |
| clock__timers.empty | partial | 158 → 249, -58% | 268 → 346, -29% | n/a | none (reconstructed) | `timer`, `mark`, `data-states`, `fmt`, `scalar-root` |
| clock__timers.ringing | partial | 158 → 249, -58% | 268 → 346, -29% | n/a | none (reconstructed) | `timer`, `mark`, `data-states`, `fmt`, `scalar-root` |
| clock__timers.running | partial | 158 → 249, -58% | 268 → 346, -29% | 3/3 | none (reconstructed) | `timer`, `mark`, `data-states`, `fmt`, `scalar-root` |
| contacts__person | yes | 169 → 36, 79% | 285 → 46, 84% | n/a | none (needs input) | `scalar-root` |
| hello__notes | yes | 108 → 12, 89% | 186 → 15, 92% | n/a | none (reconstructed) | nothing |
| inbox__inbox | partial | 129 → 35, 73% | 220 → 44, 80% | n/a | withheld (private data or spinner) | `mark`, `data-states` |
| inbox__messages | yes | 116 → 34, 71% | 199 → 43, 78% | n/a | withheld (private data or spinner) | nothing |
| shop__orders | partial | 167 → 84, 50% | 286 → 110, 62% | n/a | withheld (private data or spinner) | `status`, `mark`, `data-states`, `scalar-root` |
| shop__orders.rows | partial | 167 → 84, 50% | 286 → 110, 62% | 1/1 | none (reconstructed) | `status`, `mark`, `data-states`, `nested-iteration`, `switch-bug` |
| linux__vitals | partial | 17235 → 209, 99% | 23615 → 322, 99% | n/a | withheld (private data or spinner) | `frame`, `fmt`, `data-states`, `sign-font` |
| macos__vitals | partial | 11736 → 186, 98% | 15914 → 288, 98% | n/a | none (blank/failed) | `frame`, `fmt`, `data-states`, `sign-font` |
| macos__vitals.laptop | partial | 10800 → 206, 98% | 14910 → 323, 98% | n/a | none (other machine) | `frame`, `fmt`, `data-states`, `sign-font` |
| marketplace__chats | partial | 205 → 41, 80% | 349 → 52, 85% | n/a | withheld (private data or spinner) | `mark`, `data-states`, `scalar-root` |
| marketplace__watches | partial | 221 → 53, 76% | 375 → 67, 82% | n/a | withheld (private data or spinner) | `status`, `mark`, `data-states`, `scalar-root` |
| printers__printer-h2c | partial | 538 → 511, 5% | 828 → 658, 20% | 4/4 | withheld (private data or spinner) | `feed`, `pick`, `status`, `mark`, `data-states`, `tool-args`, `nested-iteration`, `pending-failed`, `sign-font` |
| printers__printer-p1p-2 | partial | 538 → 511, 5% | 828 → 658, 20% | 3/3 | withheld (private data or spinner) | `feed`, `pick`, `status`, `mark`, `data-states`, `tool-args`, `nested-iteration`, `pending-failed`, `sign-font` |
| printers__printer-p1p | partial | 538 → 511, 5% | 828 → 658, 20% | 3/3 | withheld (private data or spinner) | `feed`, `pick`, `status`, `mark`, `data-states`, `tool-args`, `nested-iteration`, `pending-failed`, `sign-font` |
| printers__printer-p1s | partial | 538 → 511, 5% | 828 → 658, 20% | 3/3 | withheld (private data or spinner) | `feed`, `pick`, `status`, `mark`, `data-states`, `tool-args`, `nested-iteration`, `pending-failed`, `sign-font` |
| printers__printer-p2s | partial | 538 → 511, 5% | 828 → 658, 20% | 4/4 | withheld (private data or spinner) | `feed`, `pick`, `status`, `mark`, `data-states`, `tool-args`, `nested-iteration`, `pending-failed`, `sign-font` |
| reader__diff | partial | 137 → 100, 27% | 226 → 128, 43% | n/a | withheld (private data or spinner) | `diff`, `fmt`, `open-window` |
| reader__diff.rows | partial | 137 → 100, 27% | 226 → 128, 43% | 2/2 | none (reconstructed) | `diff`, `nested-iteration`, `data-states`, `reader-window` |
| reader__document | partial | 229 → 29, 87% | 389 → 35, 91% | 1/1 | withheld (private data or spinner) | `reader-window`, `open-window`, `fmt` |
| reader__documents | partial | 182 → 46, 75% | 325 → 59, 82% | 2/2 | withheld (private data or spinner) | `open-window`, `reader-window`, `fmt` |
| resin__saturn.idle | no | 175 → 43, 75% | 292 → 56, 81% | n/a | none (reconstructed) | `feed`, `scalar-root` |
| resin__saturn | partial | 175 → 43, 75% | 292 → 56, 81% | n/a | yes | `feed`, `scalar-root` |
| resin__saturn.printing | partial | 175 → 43, 75% | 292 → 56, 81% | n/a | none (reconstructed) | `feed`, `scalar-root` |
| spotify__playing | partial | 171 → 110, 36% | 285 → 156, 45% | n/a | yes | `live-progress`, `data-states`, `tool-args`, `envelope` |
| spotify__playing.paused | partial | 171 → 110, 36% | 285 → 156, 45% | 4/5 | none (reconstructed) | `live-progress`, `data-states`, `tool-args`, `envelope` |
| spotify__playing.playing | partial | 171 → 110, 36% | 285 → 156, 45% | 4/4 | none (reconstructed) | `live-progress`, `data-states`, `tool-args`, `envelope` |
| system__usage | partial | 388 → 97, 75% | 653 → 123, 81% | n/a | withheld (private data or spinner) | `nested-iteration`, `chart-props`, `status`, `mark` |
| watch__face | partial | 4017 → 888, 78% | 6031 → 1140, 81% | n/a | yes | `canvas-api`, `frame` |
| wispr__compose | partial | 2748 → 275, 90% | 4175 → 393, 91% | 6/6 | yes | `tool-args`, `pending-failed`, `data-states`, `frame` |

## Gaps

Each gap names the widgets that need it and how many. All proposals add only vocabulary (component, prop, state or behavior names) within the frozen grammar. The full widget lists are in `results.json` (`gaps`).

### Proposed vocabulary, ranked by widgets blocked

1. **Data-driven states and visibility** (`data-states`): 28 widgets.
   - `when:^field` draws an element only while the field is truthy.
   - A state name used as a prop turns that state on: `alert:^alert`, `running:^running`, `ringing:^ringing`, `paused:^paused`, `needs:^needsYou`.
   - New state names: `:running`, `:ringing`, `:paused`, `:alert`, `:needs`.
   - Needed by: the marks shown only when a row's flag is set (agenda, event, inbox, status rows), Spotify's paused one-liner, the clock's running and ringing lines, the vitals alert ink, and wispr's disabled keys.
2. **`mark`** (`mark`): 22 widgets.
   - Usage: `mark running|needs|stop|warn|conflict`, or `mark ^mark` from data. An empty value draws nothing. The runner glyph animates.
   - Needed by: agenda, event, inbox, northwind, ops, archive, analysis/studies, marketplace ×2, business identity, printers ×5, clock ×3, system/usage, the brain view and the house catalog.
3. **Scalar root reads** (`scalar-root`): 16 widgets.
   - Usage: `@name` on an element that isn't a collection reads a top-level value of the data model: `title @day`, `caption @empty`, `asof:@asOf`.
   - Today, every recreation wraps those values in a one-row `@top` collection plus a `col @top`.
   - Needed by: agenda, event, contacts, archive, business identity, marketplace ×2, northwind, resin ×3, clock ×3, browser/preview and the legacy names.
4. **A row field as a collection** (`nested-iteration`): 13 widgets.
   - `col ^accounts` repeats its children over the current row's array, as `@name` does at the root.
   - `options:^choices` gives a picker its options from the row, along with `min:^min max:^max step:^step unit:^unit` (which today evaluate to NaN; see the bugs).
   - Needed by: printers ×5 (per-cell choice groups), system/usage (services, then accounts, then windows), analysis/part ×2 (per-control ranges and options), ops, archive, analysis/studies and northwind rows (`values[]`), and the diff rows.
5. **`status`**, the house Row (`status`): 12 widgets.
   - Usage: `status ^label mark:^mark detail:^detail alert:^alert values:^values progress:^progress ends:^endsAt href:^url`, with a `> cells` part.
   - It draws: the 2 px progress rule, an h:mm countdown to `ends:`, the whole line as a link, and wrapping cells at least `min:` wide.
   - Needed by: printers ×5, northwind ×2, ops, archive, analysis/studies, marketplace/watches and system/usage.
6. **`fmt:`** (`fmt`): 12 widgets.
   - Formats: `fmt:number:1`, `fmt:currency:USD`, `fmt:date:"EEE h:mm a"`, `fmt:plural:thread`, `fmt:count` (length of a list), and `fmt:duration` (m:ss).
   - Also needed: `prefix:` and `suffix:`, plus `or:` for a default when a field is missing (Switch shows "+0 −0" where Jot shows dashes).
   - Needed by: clock ×3, vitals ×3, reader ×3 (document, documents, diff), analysis/part ×2 and the brain view.
7. **Tool events** (`tool-args`): 12 widgets.
   - `args:^args` on an element with `!action` sends the row's args as the tool's body, merged with the picked values. `action:^action` takes the tool name from data.
   - The event already carries the row, so the checks pass. What's missing is the contract that the widget's own extension tool is called, not the agent.
   - Needed by: printers ×5, Spotify ×3, analysis/part ×2, wispr and the house catalog.
8. **`feed`** (`feed`): 9 widgets.
   - Usage: `feed !camera args:^args every:1000 aspect:16/9`, a picture polled from a tool, with `> plate` and `> band` parts for the camera layout, and `+input` to forward pointer and keys (browser/tab).
   - Needed by: printers ×5, resin ×3 and browser/tab.
9. **`frame`** (`frame`): 7 widgets.
   - A component holding an `html` fence that runs unsanitized in a sandbox, with the MCP Apps bridge (tool input and result, `tools/call` limited to `tools:a|b`).
   - Jot's `html` is sanitized and runs no scripts. So vitals ×3, wispr and watch were recreated natively instead, and browser/tab and the brain page couldn't be.
   - Also a limit: gpui has no web view.
10. **`:pending`, `:failed` and an `> error` part** (`pending-failed`): 7 widgets.
    - They cover a tool call in flight and its failure: the Pick spinner and inline error, the Check dimming, wispr's busy label.
    - Needed by: printers ×5, wispr and the house catalog.
11. **`pick` and `swatch`** (`pick`): 5 widgets.
    - Usage: `pick ^label swatch:^swatch title:^title groups:^groups current:^current action:^action args:^args`.
    - Pick is a key cell that opens a popover of choice groups and has form rules: Set is enabled only when every group is chosen, the popover closes on success and shows the error on failure. `swatch ^hex` is a color square.
    - Today it is `popover` + `segmented` + `color` + `button`, which works but has none of those rules.
    - Needed by: printers ×5.
12. **`timer`** (`timer`): 4 widgets.
    - Usage: `timer ^name left:^remainingMs elapsed:^elapsedMs asof:@asOf running:^running ringing:^ringing`.
    - The renderer ticks it from `asof`. Today that takes a 13-line `logic` block, which made the clock 58% larger than Switch.
    - Needed by: clock ×3 and the house catalog's Line.
13. **Chart props and wide data** (`chart-props`): 3 widgets.
    - Props: `ticks:`, `max:`, `limit:` (a red rule), `prefix:`, `suffix:`, and `labels:^labels series:^series`, which accepts Switch's wide shape without reshaping. Nulls should break a line.
    - Needed by: the chart catalog, system/usage and the brain view.
14. **`open:`** (`open-window`): 3 widgets.
    - Usage: `open:reader/document input:^…` on a row or button, opening another widget in its own window.
    - Needed by: reader document, documents and diff.
15. **Live `progress`** (`live-progress`): 3 widgets.
    - Usage: `progress at:^at of:^length asof:^asOf running:^playing`, which ticks while running.
    - Needed by: Spotify ×3.
16. **Two widgets each:**
    - `model`, a 3D viewer with `+live`, a debounced tool call on change with write-back (analysis/part ×2).
    - `bind:`, which writes an input through to a data path, so the value keeps the host's shape, e.g. ChoicePicker's string array (analysis/part ×2).
    - `text md` for Markdown text (catalog/basic, brain view).
    - `diff` for diff rows (k = - + ~, with word-level marks, folding, and prose or code modes) (reader/diff ×2).
17. **One widget each:**
    - grid `min:` and `divided` (brain view)
    - `button` or `link` wrapping content, e.g. a full-width picture (browser/preview, new key `pressable-content`)
    - `widget app/name input:` for a live embed (house catalog)
    - `+authoritative`, where a press fires the tool and never flips locally (house catalog)
    - gallery `+scrub` and `+lightbox` (house catalog)
    - `+submit`, where Enter fires with `field:` and clears on success (house catalog; `input +history !todo_add` fires and clears on Enter today, but it clears without waiting for the tool to succeed)
    - canvas gradients, filled polygons and rotated text (watch face, new key `canvas-api`)

### Limits (outside Jot's scope)

- **The host envelope** (`envelope`): 7 widgets. The widget's title, surfaces, size, aspect and ratio, `empty:hide`, refresh event types and per-placement settings (browser/preview's Refresh) are host metadata, not UI. They belong in an IR envelope (`meta`), not in the Jot. Needed by: Spotify ×3, browser ×2, the brain page and catalog/basic.
- **House look** (`sign-font`): 8 widgets. The SIGN font for name plates and titles, the black camera plate and band, the segmented 20-cell vitals bars and the isometric machine art, and the fixed chart series order are theme and asset concerns. Needed by: printers ×5 and vitals ×3.
- **Native app views** (`reader-window`): 3 widgets. The Document reader (sections, highlights, ask threads, define) and the Diff window are app views. Jot can draw the opener line and, with `open:`, open them. Needed by: reader document, documents and diff rows.
- **A bug in Switch's original** (`switch-bug`): 1 widget. northwind sends `progress` as 0 to 0.8 where the catalog says 0 to 100. The payload keeps it as sent. Jot's 0 to 1 progress happens to draw it right.

### Renderer and tooling bugs found (noted, not fixed)

1. **`@name` on a stateful component becomes `#name`.** So `select @rows`, `segmented @x` and `radio @x` never get bound options (`src/lang/compile.ts`, `case "bind"`). `listbox` works.
2. **Props given as `^field` evaluate to NaN.** `Number(n.props.max)` and the like give NaN for `slider min:/max:/step:` and `meter max:` / `progress max:` (`components/controls.ts:160,363`). `unit:^field` renders "[object Object]".
3. **A meter value over 1 is read as a percentage** when there is no `max:`. A load of 12.1 on 10 cores draws nearly empty.
4. **`bars … horizontal` draws vertical bars.** The compiler makes `horizontal` a global flag prop, but the chart reads it from the options (`families/data.ts:838`).
5. **A slider label with an interpolation (`"{^label}"`) hides the value readout.**
6. **`icon` with an empty name draws the fallback sparkle** instead of nothing.
7. **Typing in an `input` inside `tabs #id` loses focus after the first key.** Without the `#id` it works.
8. **`combobox multiple =a` holds a string,** not a list.
9. **In the built harness, tabs look like plain browser buttons.**
10. **A plain `wrap` doesn't wrap.** It has no flex CSS outside group traits.
11. **Bare hex options are split apart by the lexer.** Options like `000000` and `1E5AC8` become numbers or several words, so they must be quoted.
12. **A `#id` with the same name as an `@collection` silently shares its store slot.** A warning would help.
13. **`scripts/drive.ts` reads `JOT_URL` when it is imported.** `bench/run.ts` sets its default after its imports, so without the variable in the shell, its shots and checks hit the dev server on :5179, not :4796. `run.ts` here imports the driver after setting the variable.
14. **In the driver, `d.focus("ui-slider-thumb")` doesn't take focus.** Keyboard checks have to click the thumb first.
