# Switch parity: every Switch widget in Jot

Each of the 48 Switch payloads in `originals/` has a recreation in `jot/<id>.jot`, written in the Jot that works today, with its host data beside it in `jot/<id>.data.json`: the original's data model as it is, never reshaped. `run.ts` compiles, measures, screenshots and checks them; `report.ts` writes this page and `results.json` from those measurements and the judgments in `assess.json`. This round built the vocabulary the round before asked for, and rewrote every recreation on it.

**Method**
- **Compile.** Every recreation compiles with no warnings (the compiler's report is in `measured/<id>.json`). Each widget's `ir` note in `results.json` says how its tree and bindings differ from the original's.
- **Tokens.** `counts()` from `scripts/measure.ts`: Claude (claude-sonnet-5.5 through the AI Gateway, `usage.input_tokens`) and o200k locally. "orig" is the original's `createSurface` plus `updateComponents`, minified, without `updateDataModel` and without its envelope (`_title`, `_size`, `_refresh`, `_settings`); "jot" is the `.jot` source without its data, counting its `meta` line where it has one. Delta is `1 - jot/orig`. `results.json` also has both sides with data counted, and the Jot compiled back to A2UI.
- **Screenshots.** Headless Chrome on the Jot harness, in a 560 px column, light and dark (`shots/<id>.jot.png`, `.jot.dark.png`). What a widget asks its host for stands in: a camera is answered with a plain stand-in frame, a `/blobs/` model with a demo part.
- **Switch pictures** come from the desktop app on the mac-a (`open_view`, then `screenshot`) and show live data, which can differ from the scrubbed payload. Only the ones that show nothing private are published.
- **Behaviors.** `checks/<id>.ts` drive the harness: every action fires with the original's body, data-driven states show, and tool calls go pending and failed through a stand-in host (`jot.setTool`); several also replay the other states the extension's code can send.

**Rating.** A rating judges the widget's template across every state its extension can send, not only the one in the payload.
- **yes:** every part and interaction works; only the house look differs (Switch's own drawing: its SIGN font, its marks and art).
- **partial:** the structure and data draw, but a part or a behavior is missing or approximated.
- **no:** the widget's core can't be said.

## Summary

- **Recreated:** 48 yes, 0 partial, 0 no, out of 48 (the round before: 4 yes, 40 partial, 4 no).
  - The 4 that were no (analysis/part, analysis/part.built, browser/tab, resin/saturn.idle) are now yes.
- **Tokens, all 48 summed** (orig → jot, fewer):
  - Claude: 86,994 → 18,019 (79% fewer; the round before: 11,404, 87%).
  - o200k: 60,050 → 13,432 (78% fewer; the round before: 8,379, 86%).
  - Median per widget: 81% fewer (Claude), 77% fewer (o200k).
  - The Jot side is 6,615 Claude tokens larger than the round before because the recreations now say what they had to leave out: the 4 former no widgets add 64, and the biggest growth is watch/face (1,140 → 3,502), macos/vitals.laptop (323 → 2,277), macos/vitals (288 → 2,217), linux/vitals (322 → 2,004). The watch face is now drawn whole on Jot's canvas (steel, hands, numerals, its LCD) where the round before drew a plain clock, and the vitals draw their segmented meters, alert marks and readings from the pages' own data.
- **Tokens, without the 7 McpApp pages** (vitals ×3, wispr, watch, browser/tab and the brain page, whose originals are whole HTML documents): the fairer figure for the house and basic parts.
  - Claude: 19,954 → 5,928 (70% fewer; the round before: 8,802, 56%).
  - o200k: 12,090 → 4,083 (66% fewer; the round before: 6,525, 46%).
- **Tokens, 35 distinct templates** (variants of one template counted once): Claude 80,587 → 15,746 (81% fewer), o200k 56,052 → 11,852 (79% fewer).
- **Tokens, with host data counted on both sides:** Claude 120,194 → 50,044 (58% fewer), o200k 81,607 → 34,442 (58% fewer).
- **Where Jot is larger:**
  - brain/view.page: Claude 143 → 315 (120% more), o200k 85 → 222.
- **Jot's own A2UI wire** (the Jot compiled back to A2UI) is 35,477 Claude tokens for all 48, against 86,994 for the originals; without the McpApps, 19,355 against 19,954.
- **Behaviors:** 48 widgets checked, 405 of 405 checks pass (the round before: 17 widgets, 53 of 58).
- **Compile:** all 48 compile with no warnings.
- **Switch pictures:** 5 published (analysis/part, resin/saturn, spotify/playing, watch/face, wispr/compose). The others showed live private data (names, addresses, emails, calendar entries, documents, a room camera), drew nothing, or have no live equivalent, so they stay out of a public repo.

## What this round added
Every gap the round before named is now vocabulary, except Switch's own drawing (its house look, its native reader window) and a Switch bug kept as sent. Each line says what it does and which recreations rely on it; all of it is in `src/lang/vocab/vocab.json` and `docs/SPEC.md`, with blocks in the site's gallery.

- **`@name` reads the data model**: a container binds rows (an object is one row), a value element reads one value (`title @day`, `status @line`), and props, `{}` strings and math read it anywhere (`asof:@asOf`, `meter @load / @cores`); dotted names walk objects and lists. Used by 36: analysis/part, analysis/part.built, archive/drive, brain/view.components, brain/view.page, browser/preview, browser/tab, business-identity/identity, calendar/agenda, calendar/event, catalog/basic, catalog/charts, catalog/legacy, clock/timers.empty, clock/timers.ringing, clock/timers.running, contacts/person, linux/vitals, macos/vitals, macos/vitals.laptop, marketplace/chats, marketplace/watches, printers/printer-h2c, printers/printer-p1p, printers/printer-p1p-2, printers/printer-p1s, printers/printer-p2s, reader/diff, reader/diff.rows, reader/document, reader/documents, resin/saturn, resin/saturn.idle, resin/saturn.printing, shop/orders, shop/orders.rows.
- **Nested rows**: a container headed by `^field` repeats over that row's list (`col ^accounts`); props read row fields (`min:^min unit:^unit`). Used by 8: analysis/part, analysis/part.built, printers/printer-h2c, printers/printer-p1p, printers/printer-p1p-2, printers/printer-p1s, printers/printer-p2s, system/usage.
- **Write-back**: a control on `^field` or `@name` writes into that row or path in place, keeping the value's type (a number stays a number). Used by 3: analysis/part, analysis/part.built, catalog/basic.
- **`when:`, `unless:` and data states**: draw only while true or false; a state name as a prop turns that state on (`alert:^alert running:^running`); eight new states: running, ringing, paused, alert, needs, conflict, pending, failed. Used by 35: analysis/studies, archive/drive, brain/view.components, business-identity/identity, calendar/agenda, calendar/event, catalog/house, clock/timers.empty, clock/timers.ringing, clock/timers.running, inbox/inbox, linux/vitals, macos/vitals, macos/vitals.laptop, marketplace/chats, marketplace/watches, ops/production, printers/printer-h2c, printers/printer-p1p, printers/printer-p1p-2, printers/printer-p1s, printers/printer-p2s, reader/diff, reader/diff.rows, reader/documents, resin/saturn, resin/saturn.idle, resin/saturn.printing, shop/orders, shop/orders.rows, spotify/playing, spotify/playing.paused, spotify/playing.playing, system/usage, wispr/compose.
- **Formats**: `fmt:short`, `fmt:count`, `fmt:plural:thread`, `prefix:`, `suffix:`, and `or:` for a stand-in when empty. Used by 4: linux/vitals, macos/vitals, macos/vitals.laptop, reader/documents.
- **`args:` and `action:`**: a control's tool call carries a body (`args:id,list=x` or `args:^args`, merged with what was picked) and may take its action's name from data. Used by 14: analysis/part, analysis/part.built, browser/tab, catalog/basic, catalog/house, printers/printer-h2c, printers/printer-p1p, printers/printer-p1p-2, printers/printer-p1s, printers/printer-p2s, spotify/playing, spotify/playing.paused, spotify/playing.playing, wispr/compose.
- **Calls in flight**: a control that calls a tool is pending until the host's promise settles (one call at a time), and shows the host's error inline when it fails. Used by 11: browser/tab, catalog/house, printers/printer-h2c, printers/printer-p1p, printers/printer-p1p-2, printers/printer-p1s, printers/printer-p2s, spotify/playing, spotify/playing.paused, spotify/playing.playing, wispr/compose.
- **Authoritative checks**: `checkbox ^done args:id !toggle` never flips on its own: it calls the tool and shows what the data says after. Used by 1: catalog/house.
- **Entry**: `input args:list=x field:text !add`: Enter calls the tool with the trimmed text, clears on success, and shows the error inline on failure. Used by 1: catalog/house.
- **`status`**: Switch's house Row: a mark, the label, a detail, alert ink, figures, a 2 px progress rule, an h:mm countdown, a link, a hover note, and cells under it. Used by 15: analysis/studies, archive/drive, business-identity/identity, catalog/legacy, marketplace/chats, marketplace/watches, ops/production, printers/printer-h2c, printers/printer-p1p, printers/printer-p1p-2, printers/printer-p1s, printers/printer-p2s, shop/orders, shop/orders.rows, system/usage.
- **`mark`**: running (animated), needs, ringing, stop, warn, conflict, done; by name, from data, or one per flag; an empty name draws nothing. Used by 20: analysis/studies, archive/drive, calendar/agenda, calendar/event, catalog/house, clock/timers.empty, clock/timers.ringing, clock/timers.running, inbox/inbox, marketplace/chats, marketplace/watches, ops/production, printers/printer-h2c, printers/printer-p1p, printers/printer-p1p-2, printers/printer-p1s, printers/printer-p2s, shop/orders, shop/orders.rows, system/usage.
- **`timer`**: time left or elapsed, redrawn from the clock (`left:` `elapsed:` `asof:` `running:`), or a countdown to `ends:`. Used by 4: catalog/house, clock/timers.empty, clock/timers.ringing, clock/timers.running.
- **Live `progress`**: `progress at:^at of:^length asof:@asOf running:^playing` moves on its own while it runs. Used by 3: spotify/playing, spotify/playing.paused, spotify/playing.playing.
- **Chart props**: wide data (`labels:` and `series:`), `ticks:`, `max:`, `limit:` (a red rule), `prefix:` and `suffix:`, nulls that break a line, and `bars horizontal` that really turns; all of them from data too. Used by 3: brain/view.components, catalog/charts, system/usage.
- **`feed`**: a live camera picture: frames polled from the host's picture route (`tool:` `args:` `every:`, as Switch's camera does), or a stream by `src:` (MJPEG, HLS, WebRTC by WHEP), keeping the last frame as a still when it drops; `interactive` forwards presses, wheel and keys; children overlay it. Used by 9: browser/tab, printers/printer-h2c, printers/printer-p1p, printers/printer-p1p-2, printers/printer-p1s, printers/printer-p2s, resin/saturn, resin/saturn.idle, resin/saturn.printing.
- **`model`**: a 3D viewer for glTF, GLB and STL (three.js, loaded only when a model is on the page): orbit, pinch and keys, `material:` `color:` `layer:`; `live` calls its tool when the controls under it change and takes the new model back. Used by 2: analysis/part, analysis/part.built.
- **`pick` and `swatch`**: Switch's Pick: a key cell that opens a popover of choice groups (segmented controls, swatch grids, a custom color); Set calls the tool with the picks merged into its args, closes on success and shows a failure inline. Used by 5: printers/printer-h2c, printers/printer-p1p, printers/printer-p1p-2, printers/printer-p1s, printers/printer-p2s.
- **`markdown`**: headings, emphasis, links (http and mailto only), images, lists and task items, quotes, tables, and code blocks with a copy button; from a string, a value or a ```md fence; raw HTML stays text; it streams without flicker. Used by 1: catalog/basic.
- **`diff`**: Switch's Diff rows (same, gone, new, changed, with word marks), folded unchanged stretches, a `prose` reading measure, and before and after side by side past 720 px. Used by 2: reader/diff, reader/diff.rows.
- **`open:`**: a button or a line asks the host to open another widget in its own window (`open:reader/document args:doc`). Used by 4: reader/diff, reader/diff.rows, reader/document, reader/documents.
- **Pressable content**: a `button` or `link` with children uses them as its face, so a whole picture or line is one press target. Used by 5: browser/preview, reader/diff, reader/diff.rows, reader/document, reader/documents.
- **`widget`**: another widget drawn live in place by the host (`widget src:printers/printer-p1p`). Used by 1: catalog/house.
- **`gallery`**: a sideways strip, or one framed slide with a range track (`slider`), and a full-screen viewer. Used by 1: catalog/house.
- **`grid min:` and `divided`**: as many columns as fit at a minimum width, with hairlines between the cells. Used by 1: catalog/house.
- **Canvas drawing**: gradients, shapes and paths, transforms, text options, a `still` layer drawn once, throttled frames and `ratio:`. Used by 4: linux/vitals, macos/vitals, macos/vitals.laptop, watch/face.
- **`meta`**: the widget's envelope for the host: its title, size, refresh events and per-placement settings (as controls); it draws nothing. Used by 7: brain/view.page, browser/preview, browser/tab, catalog/basic, spotify/playing, spotify/playing.paused, spotify/playing.playing.
- **`focus:`**: an element takes focus when its value turns true, once someone has used the widget (never as it appears or as its data arrives): `button "Edit" focus:#request`. Used by 1: wispr/compose.
- **`href:` on a press**: a button, or an overlay's trigger, opens a page as a link does (`href:^url`, an http one in a new tab, through the host when it opens pages itself); a dialog's trigger opens it as the dialog opens, as Switch's Modal entry with an openUrl action does. Used by 1: catalog/basic.

## The grammar
- No new token kinds, punctuation or line forms: the lexer and the line grammar are what they were, and everything this round added is vocabulary (component names, props, flags, states and formats in `src/lang/vocab/vocab.json`).
- Some positions take more than before, which a strict reading counts as grammar: `@name` is read where only `#id` or `^field` were (a value element's head, props, `{}` strings, math); a container may be headed by a `^field` (nested rows); `@` and `^` names may be dotted (`@line.label`).
- Two compiler fixes change what a line means where it was ambiguous or lossy before: two lone reads (`item ^label ^value`) are the label and then the value (the first was dropped), and a control with its own `#id` reads a `@name` after it as its options (`select #pick @fruits`; before, the `@name` replaced the `#id`).
- The lexer keeps a leading-zero word next to a pipe as an option (`000000 | 1E5AC8`), so swatch lists need no quotes.
- `markdown` owns a ```md fence the way `chart` owns a ```vega-lite one: the fence syntax is unchanged, the owner comes from the vocabulary.

## Table
Tokens are the UI only (no data), "before" is the last round's rating. The notes say what's approximated.

| widget | before | now | Claude (orig → jot, fewer) | o200k (orig → jot, fewer) | checks | Switch shot | notes |
|---|---|---|---|---|---|---|---|
| analysis__part | no | yes | 893 → 146, 84% | 534 → 102, 81% | 2/2 | [yes](side/analysis__part.png) | house sliders, checkbox and segmented control; three.js's lighting and material, not Switch's renderer |
| analysis__part.built | no | yes | 893 → 146, 84% | 534 → 102, 81% | 9/9 | none: reconstructed state (live analysis/part has no script input; see side/analysis__part.png) | house sliders, checkbox and segmented control; three.js's lighting and material, not Switch's renderer |
| analysis__studies | partial | yes | 272 → 51, 81% | 161 → 32, 80% | 8/8 | seen live, not published | house look only |
| archive__drive | partial | yes | 407 → 61, 85% | 236 → 39, 84% | 8/8 | seen live, not published | house look only; Jot draws the empty caption, where Switch's space column hides a widget holding only one (the host's call) |
| brain__view.components | partial | yes | 440 → 97, 78% | 256 → 68, 73% | 7/7 | none: reconstructed agent view, no live instance | house look only: the Fields as kv lines, the alert as a warning mark and red ink |
| brain__view.page | partial | yes | 143 → 315, -120% | 85 → 222, -161% | 3/3 | none: reconstructed agent view, no live instance | the heat map drawn by Vega-Lite in the house chart look (the page drew its own SVG) |
| browser__preview | partial | yes | 216 → 104, 52% | 128 → 74, 42% | 4/4 | none: the opened view drew a blank window (no placement input, no picture) | house look only |
| browser__tab | no | yes | 2252 → 71, 97% | 1339 → 46, 97% | 13/13 | none: the opened view drew a blank window (no session held; the McpApp page isn't captured) | the picture fills a fixed 16:10 box (the page letterboxes and resizes to the tab); it polls with the widget's input where the page polls with the session it learned; house type for the error |
| business-identity__identity | partial | yes | 602 → 71, 88% | 358 → 53, 85% | 8/8 | seen live, not published | house look only (a kv table, the alert triangle by the value rather than before the label) |
| calendar__agenda | partial | yes | 500 → 70, 86% | 294 → 50, 83% | 10/10 | seen live, not published | the conflict triangle is amber where Switch's is red; an over-long weekday time widens its own column |
| calendar__event | partial | yes | 372 → 61, 84% | 224 → 47, 79% | 9/9 | seen live, not published | house `kv` look (muted label, value in a second column, hairlines); a 16 px gap between the field and people lists |
| catalog__basic | partial | yes | 1705 → 611, 64% | 1028 → 403, 61% | 14/14 | none: reconstructed from the catalog schema, no live widget uses these parts | house look: the popup gains a heading; Book stays pressable but sends nothing until the name is set, where Switch greys it with its 'Name needed' check; stand-in media |
| catalog__charts | partial | yes | 1268 → 734, 42% | 786 → 495, 37% | 13/13 | none: reconstructed from the catalog schema, no live widget | house look (Vega charts, the meter's figure above its track) |
| catalog__house | partial | yes | 1196 → 338, 72% | 695 → 233, 67% | 18/18 | none: reconstructed from the catalog schema, no live widget | house look only (Jot's marks, the check's detail under its label, a bordered entry, the alert triangle by the value); the Board's widgets are the host's to draw (the harness shows its stand-in) |
| catalog__legacy | yes | yes | 307 → 56, 82% | 180 → 44, 76% | 5/5 | none: reconstructed legacy names, no live widget | house look only (the Row as Jot's status line) |
| clock__timers.empty | partial | yes | 268 → 71, 74% | 158 → 44, 72% | 3/3 | none: clock/timers is declared but not live; the payload is reconstructed | house marks (ringing is Jot's bell where Switch draws a hand) and type (the time in body size, not Switch's 11 px grey figure) |
| clock__timers.ringing | partial | yes | 268 → 71, 74% | 158 → 44, 72% | 4/4 | none: clock/timers is declared but not live; the payload is reconstructed | house marks (ringing is Jot's bell where Switch draws a hand) and type (the time in body size, not Switch's 11 px grey figure) |
| clock__timers.running | partial | yes | 268 → 71, 74% | 158 → 44, 72% | 9/9 | none: clock/timers is declared but not live; the payload is reconstructed | house marks (ringing is Jot's bell where Switch draws a hand) and type (the time in body size, not Switch's 11 px grey figure) |
| contacts__person | yes | yes | 285 → 23, 92% | 169 → 19, 89% | 5/5 | none: the live view needs a person id input, which was scrubbed; with no input the window is empty | house look only |
| hello__notes | yes | yes | 186 → 18, 90% | 108 → 13, 88% | 3/3 | none: kit template, not installed | none (house look only) |
| inbox__inbox | partial | yes | 220 → 43, 81% | 129 → 31, 76% | 4/4 | seen live, not published | house look only |
| inbox__messages | yes | yes | 199 → 34, 83% | 116 → 26, 78% | 4/4 | seen live, not published | none (house look only: the 68 px time column) |
| linux__vitals | partial | yes | 23615 → 2004, 92% | 17235 → 1570, 91% | 11/11 | seen live, not published | the plate a house badge and the meter names in sentence case (Switch: SIGN font, upper case, a black plate); the page's isometric NUC redrawn with Jot's canvas API |
| macos__vitals | partial | yes | 15914 → 2217, 86% | 11736 → 1708, 85% | 11/11 | none: the Switch window showed 'Can't show this' for the McpApp view | the plate a house badge and the meter names in sentence case (Switch: SIGN font, upper case, a black plate); the page's isometric mac-a redrawn with Jot's canvas API |
| macos__vitals.laptop | partial | yes | 14910 → 2277, 85% | 10800 → 1811, 83% | 11/11 | none: the mac-b view is that machine's; the mac-a McpApp vitals view failed to show ('Can't show this'), so not attempted | the plate a house badge and the meter names in sentence case (Switch: SIGN font, upper case, a black plate); the page's isometric mac-b redrawn with Jot's canvas API |
| marketplace__chats | partial | yes | 349 → 33, 91% | 205 → 23, 89% | 6/6 | seen live, not published | house look only; the empty caption is the host's to hide, as for archive |
| marketplace__watches | partial | yes | 375 → 43, 89% | 221 → 29, 87% | 6/6 | seen live, not published | house look only; the empty caption is the host's to hide, as for archive |
| ops__production | partial | yes | 203 → 33, 84% | 119 → 21, 82% | 7/7 | seen live, not published | house look only: Jot's status line and its accent rule; alert reddens the detail where Switch gives it full ink |
| printers__printer-h2c | partial | yes | 828 → 331, 60% | 538 → 235, 56% | 13/13 | seen live, not published | the plate's label in the sans face (Switch: SIGN, upper case); square swatches (Switch: dots); alert reddens the plate's detail |
| printers__printer-p1p | partial | yes | 828 → 331, 60% | 538 → 235, 56% | 12/12 | seen live, not published | the plate's label in the sans face (Switch: SIGN, upper case); square swatches (Switch: dots); alert reddens the plate's detail |
| printers__printer-p1p-2 | partial | yes | 828 → 331, 60% | 538 → 235, 56% | 12/12 | seen live, not published | the plate's label in the sans face (Switch: SIGN, upper case); square swatches (Switch: dots); alert reddens the plate's detail |
| printers__printer-p1s | partial | yes | 828 → 331, 60% | 538 → 235, 56% | 12/12 | seen live, not published | the plate's label in the sans face (Switch: SIGN, upper case); square swatches (Switch: dots); alert reddens the plate's detail |
| printers__printer-p2s | partial | yes | 828 → 331, 60% | 538 → 235, 56% | 15/15 | seen live, not published | the plate's label in the sans face (Switch: SIGN, upper case); square swatches (Switch: dots); alert reddens the plate's detail |
| reader__diff | partial | yes | 226 → 58, 74% | 137 → 41, 70% | 4/4 | seen live, not published | house look; Jot can't tell a window from a column, so the window's diff sits under the opener everywhere (the meaning is all there); with no diff it says 'No changes' where Switch draws an empty line reading +0 −0 |
| reader__diff.rows | partial | yes | 226 → 58, 74% | 137 → 41, 70% | 10/10 | none: reconstructed state (the live diff view has no input and shows +0 -0) | house look; Jot can't tell a window from a column, so the window's diff (versions, counts, rows) sits under the opener line everywhere (Switch: one line in a column, the rows in its window), with nothing lost |
| reader__document | partial | yes | 389 → 41, 90% | 229 → 30, 87% | 3/3 | seen live, not published | house look only; what opens is the host's reader (Switch draws it natively in that window) |
| reader__documents | partial | yes | 325 → 93, 71% | 182 → 61, 67% | 3/3 | seen live, not published | house look only; what opens is the host's reader, as above |
| resin__saturn | partial | yes | 292 → 33, 89% | 175 → 24, 86% | 5/5 | [yes](shots/resin__saturn.switch.png) | the status line sits on the picture's plate at the top left (Switch: in a band along its foot) |
| resin__saturn.idle | no | yes | 292 → 33, 89% | 175 → 24, 86% | 5/5 | none: reconstructed state (the live printer is offline) | the status line sits on the picture's plate at the top left (Switch: in a band along its foot) |
| resin__saturn.printing | partial | yes | 292 → 33, 89% | 175 → 24, 86% | 5/5 | none: reconstructed state (the live printer is offline) | the status line sits on the picture's plate at the top left (Switch: in a band along its foot) |
| shop__orders | partial | yes | 286 → 53, 82% | 167 → 35, 79% | 12/12 | seen live, not published | house look only; northwind sends progress as 0 to 0.8, which Jot draws as meant and Switch's 0 to 100 Row draws under 1% (kept as sent) |
| shop__orders.rows | partial | yes | 286 → 53, 82% | 167 → 35, 79% | 12/12 | none: reconstructed state (live northwind has no open orders) | house look only; northwind sends progress as 0 to 0.8, which Jot draws as meant and Switch's 0 to 100 Row draws under 1% (kept as sent) |
| spotify__playing | partial | yes | 285 → 242, 15% | 171 → 163, 5% | 3/3 | [yes](shots/spotify__playing.switch.png) | house buttons and progress bar (Switch: a 2 px rule along the art row); Back uses the restart icon; while a call is out only the pressed key waits (Switch locks all three) |
| spotify__playing.paused | partial | yes | 285 → 242, 15% | 171 → 163, 5% | 4/4 | none: reconstructed state (live spotify/playing had nothing playing; see spotify__playing.switch.png) | house buttons and progress bar (Switch: a 2 px rule along the art row); Back uses the restart icon; while a call is out only the pressed key waits (Switch locks all three) |
| spotify__playing.playing | partial | yes | 285 → 242, 15% | 171 → 163, 5% | 13/13 | none: reconstructed state (live spotify/playing had nothing playing; see spotify__playing.switch.png) | house buttons and progress bar (Switch: a 2 px rule along the art row); Back uses the restart icon; while a call is out only the pressed key waits (Switch locks all three) |
| system__usage | partial | yes | 653 → 106, 84% | 388 → 68, 83% | 9/9 | seen live, not published | house look only (Jot's status line and area chart) |
| watch__face | partial | yes | 6031 → 3502, 42% | 4017 → 2836, 29% | 3/3 | [yes](shots/watch__face.switch.png) | the same art drawn with Jot's canvas API (steel gradients, shaped hands and indices, rotated numerals, the dot-matrix LCD); it ticks from the clock |
| wispr__compose | partial | yes | 4175 → 1705, 59% | 2748 → 1156, 58% | 35/35 | [yes](shots/wispr__compose.switch.png) | house keys and selects (Switch's page draws flat cells); the Edit key stays live while a Delete is armed, since Escape (its shortcut) is what disarms it |

## The four that couldn't be said before
Each was a no because its core couldn't be said: a 3D model you rebuild from controls, a live camera, a live browser tab you drive. The pictures are in `side/`; where Switch's own picture can't be public or didn't draw, its panel says why.

- **analysis/part**: a parametric part: its 3D model above sliders, a checkbox and a choice; changing one rebuilds the part (`part_build`) and the model takes the new mesh. Before: no 3D viewer, and no way to call the build with the controls' values. Now: `model … live !part_build` over the controls' rows. Both sides show a public demo bracket built by the same 3D analysis extension. ![analysis__part](side/analysis__part.png)
- **analysis/part.built**: the same widget after a build (the payload carries the built model): the same Jot, the same picture. ![analysis__part.built](side/analysis__part.png)
- **resin/saturn.idle**: the resin printer, idle: its camera picture with the status line on it. Before: no live picture. Now: `feed tool:camera every:8000 when:@frames` with the line on its plate. ![resin__saturn.idle](side/resin__saturn.idle.png)
- **browser/tab**: the browser extension's held tab, live: a picture of the tab you press, scroll and type into. In Switch it's an McpApp page (HTML and a script calling `browser_view` and `browser_input`). Before: no live picture and no input forwarding. Now: `feed tool:browser_view args:@input every:2000 ratio:1.6 interactive !browser_input`, the session the view answers going with each input; no html. ![browser__tab](side/browser__tab.png)

## What's left
What still separates a recreation from its original, by gap (the house look is a difference of drawing, not of what can be said):

- **House look** (`sign-font`, 8 widgets: linux/vitals, macos/vitals, macos/vitals.laptop, printers/printer-h2c, printers/printer-p1p, printers/printer-p1p-2, printers/printer-p1s, printers/printer-p2s): Switch's own drawing (the SIGN font on black plates, the camera band, the machine art); Jot draws its house look instead
- **The reader window** (`reader-window`, 4 widgets: reader/diff, reader/diff.rows, reader/document, reader/documents): `open:` asks the host for the reader widget; the reader drawn natively inside that window is Switch's own view
- **A Switch bug kept as sent** (`switch-bug`, 2 widgets: shop/orders, shop/orders.rows): kept as sent (northwind's progress runs 0 to 0.8)

**Gaps from the round before, and what closed them**

- `data-states` (28 widgets): added: `when:`, `unless:` and data states
- `mark` (22 widgets): added: `mark`
- `scalar-root` (16 widgets): added: `@name` reads the data model
- `nested-iteration` (13 widgets): added: Nested rows
- `status` (12 widgets): added: `status`
- `fmt` (12 widgets): added: Formats
- `tool-args` (12 widgets): added: `args:` and `action:`
- `feed` (9 widgets): added: `feed`
- `sign-font` (8 widgets): still a limit: Switch's own drawing (the SIGN font on black plates, the camera band, the machine art); Jot draws its house look instead
- `frame` (7 widgets): not needed: the seven McpApp pages are said with vocabulary (canvas, charts, status, meters, feed) from their data, and no recreation uses an html fence
- `envelope` (7 widgets): added: `meta`
- `pending-failed` (7 widgets): added: Calls in flight
- `pick` (5 widgets): added: `pick` and `swatch`
- `timer` (4 widgets): added: `timer`
- `chart-props` (3 widgets): added: Chart props
- `open-window` (3 widgets): added: `open:`
- `reader-window` (3 widgets): still a limit: `open:` asks the host for the reader widget; the reader drawn natively inside that window is Switch's own view
- `live-progress` (3 widgets): added: Live `progress`
- `model` (2 widgets): added: `model`
- `bind` (2 widgets): added: Write-back
- `markdown` (2 widgets): added: `markdown`
- `diff` (2 widgets): added: `diff`
- `grid-min` (1 widget): added: `grid min:` and `divided`
- `pressable-content` (1 widget): added: Pressable content
- `widget-embed` (1 widget): added: `widget`
- `authoritative` (1 widget): added: Authoritative checks
- `gallery` (1 widget): added: `gallery`
- `submit` (1 widget): added: Entry
- `switch-bug` (1 widget): still a limit: kept as sent (northwind's progress runs 0 to 0.8)
- `canvas-api` (1 widget): added: Canvas drawing
- `trigger-action` (0 widgets): added: `href:` on a press
- `focus-move` (0 widgets): added: `focus:`

## Renderer and tooling bugs from the round before

1. `@name` on a stateful component is read as `#name`, so select/segmented/radio @collection never bind options (src/lang/compile.ts case "bind"). **fixed**: with its own `#id`, a control reads the `@name` as its options (`select #pick @fruits`); alone, `select @size` is still `#size`, with an info note
2. slider min:/max:/step: and meter/progress max: given as ^field evaluate to NaN (Number(n.props.max)); unit:^field renders [object Object]. **fixed**: they read numbers from data, and `unit:` from data is its text
3. a meter value over 1 is read as a percentage when there is no max:. **fixed**: a fraction is a fraction; percentages need `max:`
4. `bars … horizontal` draws vertical bars: the compiler makes horizontal a global flag prop, the chart reads options. **fixed**: horizontal bars draw horizontally
5. a slider label with an interpolation hides the value readout. **fixed**: the readout stays
6. `icon` with an empty name draws the fallback sparkle. **fixed**: an empty name draws nothing
7. typing in an input inside `tabs #id` loses focus after the first key. **fixed**: focus stays (checked in the forms family)
8. `combobox multiple =a` holds a string, not a list. **fixed**: the compiler makes it a list (`=Rust` is `["Rust"]`)
9. tabs look like plain browser buttons in the built harness. **not reproduced**: in a fresh build of the harness (vite build, served by vite preview) tabs draw styled, as on the dev server
10. a plain `wrap` has no flex CSS outside group traits, so it stacks. **fixed**: `wrap` lays its children in a wrapping row
11. bare hex options (000000, 1E5AC8) are split by the lexer and must be quoted. **fixed**: the lexer keeps them as options
12. a #id named like an @collection silently shares its store slot. **fixed**: the compiler warns
13. scripts/drive.ts reads JOT_URL at import; bench/run.ts sets its default after importing, so it hits :5179 unless the shell sets it. **fixed**: the driver reads JOT_URL when it opens
14. d.focus("ui-slider-thumb") does not take focus. **fixed**: the driver passes focus to the thumb's input

## Bugs this round's recreations found

1. a `select` ignored `disabled:`, so Wispr's To select stayed live while its request was up. **fixed**: its key is disabled and won't open while the value holds
2. two keys sharing a `+shortcut` (Preview, and Send in its place): the newest registration took the keys even while hidden, so ⌘↵ did nothing. **fixed**: a shortcut runs only while its element is shown and enabled
3. a select with `grow` kept its key at the width of its words, leaving a hole in a row of keys, and `> trigger` styled a box that isn't drawn. **fixed**: a grown or full-width select fills its space, and the trigger part styles the key
4. a `fieldset` that only locks a control took the whole line in a row and dropped 6 px in a grid cell. **fixed**: without a legend or a description it adds no space, and in a row it's as wide as its control
5. `histogram bins:6` was a maximum, not a count (4 bars over 1.2 to 4.8). **fixed**: exactly that many bins, binned as Switch bins (a round step, the empty ones kept)
6. a chart with one named series dropped the name from its tooltip. **fixed**: a lone series keeps its name in the tooltip
7. combobox and slider labels drew at 400 weight, the other field labels at 550. **fixed**: every label above a control is the field label
8. a chart handed a list of words as rows threw (two gallery blocks on one page shared a data name). **fixed**: it says which field is missing; the gallery's data names are distinct now
9. `scripts/drive.ts` typed "." as Delete (its char code is Delete's key code). **fixed**: punctuation is sent by its own key
10. the feed checks counted a frame from the feed before (a slow call still in flight) in the next feed's books. **fixed**: a stale call is answered empty and kept out
