# OpenAI parity: their demo widgets in Jot

OpenAI shows Intelligent UI in two posts: [GPT-6 and Intelligent UI for everyone](https://openai.com/index/gpt-6-for-everyone/) and [How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/). This page rebuilds every widget they show in Jot, as close to their frame as Jot gets, and writes each one in their format too, so the two can be counted side by side.

**Method**
- **Their frames** (`theirs/`) were taken from the two pages in Chrome. Widgets the page draws live (bike, the everyday-question responses) were shot as DOM. The learning demos are screen-recorded videos, so those are single frames at the moment named in each widget's source. The interactive-tool demos are HTML pages the post embeds; they were shot at their first screen.
- **Jot** (`jot/<id>.jot`) is written with today's vocabulary and escapes, with no change to the compiler or renderer. `run.ts shots` renders it in headless Chrome at their column width, on their page color, in their color scheme, and clicks it into the state their frame shows.
- **Their format** (`iui/<id>.iui.mdx`) follows [bench/iui/FORMAT.md](../iui/FORMAT.md). OpenAI hasn't published the grammar or the component library: the article shows one full example. Every rule there is marked stated or guessed, and every guess takes the shortest plausible form, so this column is a floor for their format. Guesses made for a single widget are marked `[guess]` in its notes.
- **Tokens** are counted with `counts()` from `scripts/measure.ts`: Claude's own tokenizer (Messages API `usage.input_tokens`, claude-sonnet-5.5, through the AI Gateway) and o200k_base. Host data isn't counted on either side; inline data is.
- **Side-by-sides** (`side/<id>.png`): their frame left, Jot right, scaled to one height, with the user's prompt bubble cropped off theirs.
- **Ratings.** close: same parts, content and behavior, with only house-look differences. partial: the structure and data draw, but some parts or behaviors are approximated or missing. no: the core can't be expressed.
- Each gap is called either a **vocabulary we could add** (a component, prop or token name, since Jot's grammar is frozen and grows only by vocabulary) or a **stated limit** (something Jot doesn't do by design).

`bun bench/openai-parity/run.ts all <id>` reruns one widget; `totals` and `report` rebuild `results.json` and the generated part of this page.

## Catalog

Every subject the two posts show, and what became of it.

| subject | post | what it is | here |
|---|---|---|---|
| World of Words film | GPT-6 | the post's hero video | not a widget |
| 7-speed bike | GPT-6 | live widget: exploded drawing, slider, system chips | [bike](#bike) |
| Planning a Sunday roast | GPT-6 | everyday question, GPT-6 side: photo collage, menu cards, guest stepper that scales a shopping list, cooking checklist | [roast](#roast) |
| Building a wardrobe | GPT-6 | everyday question, GPT-6 side: outfit gallery and day-by-day plan | [wardrobe](#wardrobe) |
| Planning a road trip | GPT-6 | everyday question, GPT-6 side: itinerary with region filters and a map | [road-trip](#road-trip) |
| GPT-5.6 sides of the three | GPT-6 | the plain Markdown answers they're compared against | not widgets |
| Central limit theorem | GPT-6 | learning video; rebuilt: the sample-size histogram | [clt](#clt) |
| GDP explained simply | GPT-6 | learning video; rebuilt: the grow-an-economy sliders | [gdp](#gdp) |
| Understanding drone photography | GPT-6 | learning video; rebuilt: market categories and size stats | [drone](#drone) |
| Monty Hall problem | GPT-6 | learning video; rebuilt: try all three possibilities | [monty](#monty) |
| Bill splitter | GPT-6 | interactive tool (HTML page) | [bill-splitter](#bill-splitter) |
| Retirement savings calculator | GPT-6 | interactive tool (HTML page) | [roth-ira](#roth-ira) |
| Retro game | GPT-6 | interactive tool (HTML page): a handheld with Snake, Breakout and Pong | [retro-game](#retro-game) |
| American life since 1970 (`theirs/american-life.png`) | GPT-6 | GPT-5.6 vs GPT-6 response-speed videos; the answer is Markdown prose and a table | not a widget |
| Eval charts (agentic, search traffic, hard web search) | GPT-6 | article charts | not widgets |
| Response source header (`theirs/hero.png`) | Intelligent UI | decorative header that builds a heading from three blocks | hero art |
| Six prompt tiles (`theirs/gallery.png`) | Intelligent UI | gallery art; each tile opens one of the next six widgets | hero art |
| Star trails | Intelligent UI | widget | [star-trails](#star-trails) |
| Eight 5Ks | Intelligent UI | widget | [5k](#5k) |
| Draft diff | Intelligent UI | widget | [draft-diff](#draft-diff) |
| Bagel recipe | Intelligent UI | widget | [bagels](#bagels) |
| Time zones | Intelligent UI | widget | [time-zones](#time-zones) |
| Clap three against two | Intelligent UI | widget | [clapping](#clapping) |
| Weather, before | Intelligent UI | the prebuilt weather cards ChatGPT used to show | [weather-before](#weather-before) |
| Weather, after | Intelligent UI | the same answer composed in Intelligent UI | [weather](#weather) |
| Bake sale | Intelligent UI | the one full example, with its source (`theirs/bake-sale-source.png`) | [bake-sale](#bake-sale) |
| Wristwatch dimensions | Intelligent UI | widget | [watch-sizes](#watch-sizes) |
| Sunset direction | Intelligent UI | widget | [sunset](#sunset) |
| Launch tasks | Intelligent UI | the widget inside the architecture diagram | [launch-tasks](#launch-tasks) |
| Architecture, formats table, streaming timeline, sandbox, red team (`theirs/response-stack.png`, `formats.png`, `streaming.png`, `sandbox.png`, `daybreak.png`) | Intelligent UI | article figures | not widgets |

## What it shows

On OpenAI's own demos Jot doesn't save tokens. Summed over all 23, it's 5% larger with both tokenizers, and it's larger in 16 of the 23 with Claude's. On the 15 gauntlet widgets it's 21% smaller than the same reconstructed format. The files show three reasons:

- **Their demos are mostly answers, not apps.** Prose, headings, bold runs and bullets sit around the widget, and Markdown is already the cheapest way to write prose. Jot text has no inline marks or lists, so a bold lead-in or a bullet becomes a row or an html fence (weather, draft-diff, sunset, watch-sizes, roast, road-trip).
- **Computed values.** Their JS goes inline (`{usd(total)}`). Jot's math is `+ - * /`, so formatting and anything past arithmetic moves into a logic block with `derive` (5k, clt, time-zones, sunset, roth-ira, bill-splitter).
- **Looks their column gets for free.** FORMAT.md gives their side the shortest plausible reading, so a chart takes a guessed `highlight` or `labels` prop, while Jot spells the same look out in a Vega-Lite or canvas block. Three widgets (5k, weather-before, clt) account for 956 of the 1,487 Claude tokens Jot is over.

Jot comes out smaller where one of its components carries a whole part or behavior: launch-tasks, star-trails, bagels, bike, wardrobe, gdp and retro-game.

Every widget was written by one builder and then tightened by a second reviewer, who checked both forms for padding and made sure both carry the same content (see the `tighten` commits). Their column is still a reconstruction that leans short, so read it as a floor.

## Top gaps

All are vocabulary we could add unless marked. Jot's grammar is frozen, so each is a new name, not new syntax.

1. **Markdown inside text:** inline bold, strike and highlight, and bullet lists, e.g. an `md` component or Markdown in text strings. 6 widgets: weather, draft-diff, sunset, watch-sizes, roast, road-trip.
2. **Value formatting:** `fmt:` on text (usd, time, mm:ss, date) and `prefix:` on slider, so formatting stops needing a logic block. 7 widgets: 5k, time-zones, sunset, gdp, roth-ira, bill-splitter, roast.
3. **Shapes:** separate filter chips (`variant:chips` on segmented), a full-width segmented, round radios in their style. `radius:full` now makes pill buttons, pill tabs and segmented controls and round checks; most of the house-look gaps left are shapes like these.
4. **Chart and slider details:** `highlight:` and point labels on `lines`/`area`, a gradient area, `ticks:` on slider. 5 widgets: 5k, weather-before, clt, roth-ira, draft-diff.
5. **Smaller ones:**
   - a `:checked` strike (launch-tasks, wardrobe)
   - read-only `spans` and a two-part `meter` (time-zones, roth-ira)
   - a `map` component (road-trip)
   - a copy-to-clipboard action (roast, bill-splitter)
   - `#id` state readable in html fences (sunset)
   - `tone:` on card (clapping)
   - a conditional `show:` (bill-splitter)
   - a `def` that takes a collection (weather-before, wardrobe)
6. **Stated limits:**
   - the house look: slider values in mono, the JS badge on code blocks, the card header band
   - no image search, so drone's and watch-sizes' photos are placeholders
   - drawn line art and icons, done in canvas or svg

## Bugs found along the way

These were in src/, which the parity work itself didn't change. The renderer ones are fixed now (checks in tests/web/core-fixes.check.ts), and roast, bagels, clapping and retro-game were rerun on the fixes:

- Fixed: `button dec:#n min:1` didn't clamp on a plain button, only with `+hold` or `+repeat`, so roast's and bagels' steppers went below 1. Now `inc:`/`dec:` stay within `min:`/`max:` and the button at its bound is `aria-disabled`.
- Fixed: `caption` and `heading` had no styling on the web. A heading is a section title a step under `title`; a caption is small `--fg-3` text (AA).
- Fixed: `button` ignored `radius:`. An icon-only button's tokens landed on its tooltip wrapper, so its radius, variant and tone did nothing; they reach the button now. `radius:` also rounds a segmented control, tabs (a pill track), a checkbox or `checks` (round checks) and a plain col, row or grid.
- Fixed: `on("pick")` on a segmented control read the old value from `state`: the event reached the logic before the change did. Changes now go to the logic ahead of the event that follows them. (A control with no `!pick` fires no `pick`, as before.)
- Fixed: a `checks` default like `="a,b"` reached logic as a string; the control now seeds its #id as a list, and the compiler emits the default as one (`["a", "b"]`, `[]` with no default).
- Fixed: numeric row ids on a `+select` group came back as strings (`#step` turned from 1 into "3" after a click). The hang in clapping's screenshot step didn't reproduce on current main or on the renderer the widget was written against; clapping now uses numeric ids and shoots cleanly.
- Fixed: a `def` instance given a `@collection` dropped it. `plist @people` over `def plist` / `list` compiled to a list with no bind, and a parameter `rows:@people` read as `list ^rows` was dropped too. An instance's `@collection` now lands on the def's root like its other tokens, and a parameter can hold one.

## Summary

<!-- generated by `bun bench/openai-parity/run.ts report`: start -->
- **Widgets rebuilt:** 23. 13 close, 10 partial, 0 no.
- **Tokens, all 23 summed (their format → Jot):**
  - Claude: 31,664 → 33,185 (Jot 5% larger).
  - o200k: 22,255 → 23,464 (Jot 5% larger).
  - Per widget, Claude: median +7%; Jot is smaller in 7 of 23.
  - Per widget, o200k: median +9%; Jot is smaller in 8 of 23.

| widget | post | match | Claude (theirs → Jot, change) | o200k (theirs → Jot, change) | Jot as A2UI wire (o200k) |
|---|---|---|---:|---:|---:|
| [5k](#5k) | Intelligent UI | close | 347 → 629, +81% | 276 → 443, +61% | 698 |
| [bagels](#bagels) | Intelligent UI | close | 285 → 251, -12% | 212 → 187, -12% | 621 |
| [bake-sale](#bake-sale) | Intelligent UI | close | 67 → 76, +13% | 50 → 55, +10% | 228 |
| [bike](#bike) | GPT-6 | close | 2027 → 1784, -12% | 1573 → 1410, -10% | 1704 |
| [bill-splitter](#bill-splitter) | GPT-6 | partial | 2571 → 3041, +18% | 1812 → 2155, +19% | 3918 |
| [clapping](#clapping) | Intelligent UI | close | 422 → 479, +14% | 320 → 366, +14% | 770 |
| [clt](#clt) | GPT-6 | partial | 328 → 558, +70% | 261 → 390, +49% | 619 |
| [draft-diff](#draft-diff) | Intelligent UI | partial | 238 → 304, +28% | 137 → 196, +43% | 364 |
| [drone](#drone) | GPT-6 | partial | 395 → 444, +12% | 259 → 302, +17% | 908 |
| [gdp](#gdp) | GPT-6 | close | 441 → 415, -6% | 333 → 313, -6% | 915 |
| [launch-tasks](#launch-tasks) | Intelligent UI | partial | 118 → 75, -36% | 75 → 47, -37% | 230 |
| [monty](#monty) | GPT-6 | close | 374 → 449, +20% | 287 → 337, +17% | 681 |
| [retro-game](#retro-game) | GPT-6 | close | 4403 → 4196, -5% | 3159 → 3075, -3% | 4608 |
| [road-trip](#road-trip) | GPT-6 | partial | 5194 → 5268, +1% | 3430 → 3517, +3% | 4551 |
| [roast](#roast) | GPT-6 | close | 3841 → 3996, +4% | 2556 → 2674, +5% | 4514 |
| [roth-ira](#roth-ira) | GPT-6 | close | 724 → 734, +1% | 531 → 527, -1% | 1297 |
| [star-trails](#star-trails) | Intelligent UI | close | 596 → 428, -28% | 413 → 314, -24% | 440 |
| [sunset](#sunset) | Intelligent UI | partial | 2917 → 3131, +7% | 2173 → 2360, +9% | 3152 |
| [time-zones](#time-zones) | Intelligent UI | partial | 705 → 753, +7% | 520 → 568, +9% | 812 |
| [wardrobe](#wardrobe) | GPT-6 | close | 2368 → 2153, -9% | 1516 → 1370, -10% | 2259 |
| [watch-sizes](#watch-sizes) | Intelligent UI | partial | 2431 → 2557, +5% | 1815 → 1926, +6% | 2520 |
| [weather-before](#weather-before) | Intelligent UI | partial | 407 → 851, +109% | 282 → 555, +97% | 1250 |
| [weather](#weather) | Intelligent UI | close | 465 → 613, +32% | 265 → 377, +42% | 860 |
| **total** | | | **31,664 → 33,185, +5%** | **22,255 → 23,464, +5%** | 37,919 |

## Widgets

### 5k

**close.** Line chart with the selected run circled, the two readouts with the green delta and the 1 to 8 chips all work, and a chip changes the selection. The chart is a Vega-Lite block and a logic block formats the times; chips are a segmented bar, not circles. [guess] `highlight` on their chart circles the point at that x, and `format` formats its y-axis labels. Source: their frame theirs/5k.png. Files: [jot](jot/5k.jot), [their format](iui/5k.iui.mdx), [their frame](theirs/5k.png).

![5k: theirs left, Jot right](side/5k.png)

- **chart with a highlighted point** (vocabulary we could add): Needs a Vega-Lite block fed by a derived collection. A `highlight:#run` prop on `lines` would replace it and the derive.
- **mm:ss formatting** (vocabulary we could add): Time text and the axis labels need a logic block and a Vega-Lite labelExpr; a `fmt:mmss` on text and on `lines` would drop both.
- **round chips** (vocabulary we could add): Their chips are circles with the pick filled white. `segmented` with `radius:full` and `variant:outline` would match.
- **readout colors and size** (stated limit): House type is smaller and the muted tone differs from their grey.


### bagels

**close.** Stepper, emoji title and three scaled rows with dividers between them match. Jot's type is a step smaller. [guess] Their divider inside a .map() is HTML `<hr/>`, the JSX form of Markdown's `---`. Source: their frame theirs/bagels.png. Files: [jot](jot/bagels.jot), [their format](iui/bagels.iui.mdx), [their frame](theirs/bagels.png).

![bagels: theirs left, Jot right](side/bagels.png)



### bake-sale

**close.** Same parts, state and math. The look differs only in house defaults. Source: their frame theirs/bake-sale.png. Files: [jot](jot/bake-sale.jot), [their format](iui/bake-sale.iui.mdx), [their frame](theirs/bake-sale.png).

![bake-sale: theirs left, Jot right](side/bake-sale.png)

- **pill button** (vocabulary we could add): Their button is a full pill; Jot's house button is a rounded rectangle. A `radius:full` value on button would match.


### bike

**close.** A canvas draws the same exploded line art; the slider assembles it and the chips dim every system but the chosen one and swap the heading and sentence. The frame only shows All, so the other systems' text is ours. Their chips are a `radio` and the canvas is inline HTML reading the slider and chip through data attributes, as in FORMAT.md. Source: their frame theirs/bike.png. Files: [jot](jot/bike.jot), [their format](iui/bike.iui.mdx), [their frame](theirs/bike.png).

![bike: theirs left, Jot right](side/bike.png)

- **filter chips** (vocabulary we could add): Their chips are separate pills with a filled selected one. Jot's segmented control draws one joined bar; a `variant:chips` on segmented would match.
- **bare slider** (vocabulary we could add): Their slider is a thick pill track with no value. A slider with `w:` and no label drops Jot's value too, but keeps the thin track; a `bare` flag on slider would say it plainly.
- **line art** (stated limit): Jot has no drawing vocabulary, so the bike is a canvas script, and it carries Jot's JS badge.


### bill-splitter

**partial.** All three sections work: names, itemized dishes with who shared them, tax and tip, the summary, split with per-person shares, and a copy block. Only the first screen of theirs is shown, so the side-by-side compares first screens; the clipboard look is only a tan board with a dark sheet. [guess] Their board color is a `style` background on an outer `card`, the tip slider takes `max` (min 0 and step 1 are its defaults), and the copied text shows in a `textarea readOnly`. Source: cdn.openai.com/ctf-cdn/intelligent-ui/bill-splitter-v5.html, the 'Bill splitter' tab, first screen. Files: [jot](jot/bill-splitter.jot), [their format](iui/bill-splitter.iui.mdx), [their frame](theirs/bill-splitter.png).

![bill-splitter: theirs left, Jot right](side/bill-splitter.png)

- **clipboard clip and paper look** (stated limit): House look: no clip, paper texture, rounded board or uppercase eyebrow styling beyond a nested card with bg colors.
- **copy to clipboard** (vocabulary we could add): Logic blocks have no clipboard access, so Copy split shows the text to select. A `copy:` prop or `!copy` host action on button would do it.
- **per-row editors in lists** (vocabulary we could add): Item rows are a list with a divider, not separate bordered cards; a `variant:cards` or per-row card on list would match.
- **round check buttons and field styling** (stated limit): Checkboxes are Jot squares and inputs use the house fill, not their round checks and outlined fields.
- **conditional show** (vocabulary we could add): Hiding the receipt, tip modes use `col #flag +collapse` plus derived booleans; a `show:#flag` token would be shorter.
- **currency and number format** (vocabulary we could add): Dollar text, fixed 2 decimals and grouping are hand-written in the logic block (no Intl); a `fmt:usd` on text and number would drop it.


### clapping

**close.** Step tiles select, Next pulse steps 1 to 6 and wraps, and the hand cards switch between Clap and Rest. The beat bars are meters (progress in their form); which hand claps on a step is worked out in a small logic block, and the hands are emoji. [guess] Their tiles are buttons with a `selected` prop. Source: their frame theirs/clapping.png. Files: [jot](jot/clapping.jot), [their format](iui/clapping.iui.mdx), [their frame](theirs/clapping.png).

![clapping: theirs left, Jot right](side/clapping.png)

- **hand icon** (vocabulary we could add): Their hands are tinted glyphs. Jot's icon set has no hand, so it uses emoji; an `icon hand` that takes `fg:` would match.
- **styles that depend on a step** (vocabulary we could add): Clap or Rest and each card's colors come from a derive in a logic block. A lookup token like `pick:#step` over a row's list would drop the block.
- **tinted card** (vocabulary we could add): Their card takes `tone` and tints its fill and border for free; Jot's card ignores tone, so the logic hands it bg and border colors. `tone:` on card (the soft fill and tone line) would match.
- **tile padding** (stated limit): Jot's grid items pad 12 px, so the beat bars in each 36 px tile are shorter than theirs.


### clt

**partial.** Slider card, tick labels, green bars, dashed orange mean line and axes draw, and the bars change with the slider. The bars are the exact sampling distribution, not a random draw, and the slider is Jot's house slider. [guess] their chart takes x2, xTitle and mean props for the bin ends, the axis title and the dashed mean line. Source: frame at 0:34 of the 'Central limit theorem' learning video (vimeo 1233627618), light mode. Files: [jot](jot/clt.jot), [their format](iui/clt.iui.mdx), [their frame](theirs/clt.png).

![clt: theirs left, Jot right](side/clt.png)

- **pill slider and tick marks** (vocabulary we could add): Their slider is a flat grey pill with 1/30/60/100 labels under it. A `ticks:1|30|60|100` prop and `variant:pill` on slider would match.
- **value label font** (stated limit): Jot shows the slider value in its mono house style; theirs is bold sans.
- **histogram of random samples and y gridlines** (stated limit): Theirs is a noisy simulated draw with faint gridlines; ours is the exact gamma density, via a Vega-Lite layer, and carries a Vega-Lite badge.


### draft-diff

**partial.** Tabs and the three views match, with the legend's swatch on both sides. The inline diff needs an html fence because Jot text has no inline marks. [guess] Their tabs are `<tabs>` with `<tab label>` children that hold each panel and keep their own state. Source: their frame theirs/draft-diff.png. Files: [jot](jot/draft-diff.jot), [their format](iui/draft-diff.iui.mdx), [their frame](theirs/draft-diff.png).

![draft-diff: theirs left, Jot right](side/draft-diff.png)

- **inline strike/highlight in text** (vocabulary we could add): Their diff strikes and highlights words inside a sentence. Jot text is one run; inline `del`/`ins` marks (or Markdown inside text) would replace the html fence.
- **pill tabs** (vocabulary we could add): Their tabs are a pill segmented style; Jot's tabs underline. A `variant:pill` on tabs would match.


### drone

**partial.** Three cards with titles and captions, both paragraphs, the section heading, two stats and their source chips all draw. The three photos are neutral grey placeholders (no public image URLs known), and the chips have no favicon. The chips wrap under their label in Jot's narrower column. Source: frame at 0:34 of the 'Understanding drone photography' learning video (vimeo 1233623735), light mode. Files: [jot](jot/drone.jot), [their format](iui/drone.iui.mdx), [their frame](theirs/drone.png).

![drone: theirs left, Jot right](side/drone.png)

- **photos** (stated limit): Placeholders only: grey boxes with aspect 4/3 stand in for the three drone photos; Jot has no image search and we have no public URLs.
- **source chips with favicon** (vocabulary we could add): Theirs are pills with a small logo. A `badge` with `image:` or `avatar` inside, or a `chip` component, would match.


### gdp

**close.** Title, GDP total, green change line, four sliders and the reset button all work and the total and change are live. Jot's sliders are blue-filled, and their $710B readouts are a def row over a bare slider. Start values (600/200/170/30) and slider ranges are guessed. Source: frame at 0:46 of the 'GDP explained simply' learning video (vimeo 1233622912), light mode. Files: [jot](jot/gdp.jot), [their format](iui/gdp.iui.mdx), [their frame](theirs/gdp.png).

![gdp: theirs left, Jot right](side/gdp.png)

- **dollar prefix on the slider value** (vocabulary we could add): Theirs reads $710B, which Jot draws as a def row of label and value over a slider with no head. A `prefix:"$"` prop beside `unit:` on slider would make each one line.
- **trend icon** (vocabulary we could add): There is no trending-up icon; we use the ↗ character. `icon trend` would match.
- **flat grey pill sliders, uppercase caption, pill reset button** (stated limit): House look: Jot's slider is a blue-filled line, and the button is a squarer outline.


### launch-tasks

**partial.** Checkboxes, count and divider match. The frame's bordered box is their widget frame (the article's bake-sale example gets the same box with no card), so their form has none and Jot draws it with a card. At their 127 px column Jot's card padding wraps the labels. Source: their frame theirs/launch-tasks.png. Files: [jot](jot/launch-tasks.jot), [their format](iui/launch-tasks.iui.mdx), [their frame](theirs/launch-tasks.png).

![launch-tasks: theirs left, Jot right](side/launch-tasks.png)

- **strike-through when checked** (vocabulary we could add): Their checked label is struck through. Jot has no text decoration token; a `strike` flag usable after `:checked` would do it.
- **round check** (vocabulary we could add): Their check is a circle. A `variant:round` on checkbox would match.
- **card padding at tiny widths** (stated limit): The house card padding is fixed; at 127 px it leaves little room for the label.


### monty

**close.** Title, hint, radio, three tinted door tiles and the verdict all draw, and the radio drives the verdict and which door the host opens. Both forms tint the tiles by tone, and the goat and door are emoji in both. Jot's card has a header rule and a blue radio, theirs is plain with a black one. Source: frame at 0:16 of the 'Monty Hall problem' learning video (vimeo 1233623228), light mode. Files: [jot](jot/monty.jot), [their format](iui/monty.iui.mdx), [their frame](theirs/monty.png).

![monty: theirs left, Jot right](side/monty.png)

- **card without a header band, black radio dot** (stated limit): House look: the card title sits in a ruled header and the accent is blue.


### retro-game

**close.** Same handheld, scores, power and level line, and all three games play in a canvas from the d-pad, A/B, SELECT/START and the keyboard; the overlay and game art are drawn in the canvas. Their source is one HTML block; ours in their format keeps the title, tabs and help text as primitives and puts the handheld in inline HTML. [guess] The mode tabs are a `radio` and the script reads the mode through `data-mode`, as in FORMAT.md. Source: cdn.openai.com/ctf-cdn/intelligent-ui/retro-game-player-v4-260d6798.html, the 'Retro game' tab. Files: [jot](jot/retro-game.jot), [their format](iui/retro-game.iui.mdx), [their frame](theirs/retro-game.png).

![retro-game: theirs left, Jot right](side/retro-game.png)

- **mode tabs** (vocabulary we could add): Their tabs are separate outlined pills with a filled yellow selected one. Jot's segmented draws one joined bar; a `variant:chips` on segmented would match.
- **tilted buttons** (vocabulary we could add): Their A/B pair and SELECT/START pills are tilted. `radius:full` makes A/B circles and SELECT/START pills, but Jot has no rotate token; a `rotate:` token would close it.
- **shortcut hints** (vocabulary we could add): Jot draws a key hint on each button with a shortcut; their keys are bare. A `+shortcut quiet` form would drop the hint.
- **game art** (stated limit): Jot has no drawing vocabulary, so the games and their overlay are a canvas script, with Jot's JS badge and its canvas text font.


### road-trip

**partial.** Same text, the photo collage, chips, ten day rows, budget table, three bullets and the three radio groups; the region filter really filters the days and Expand adds map height. Their Mapbox map with route, pins and place cards has nothing in Jot, so it is a neutral placeholder; images are the public ones from images.openai.com and cdn.openai.com. [guess] In their format the map is `<image query>`, the region filter is a `select` over `days.filter(...)`, and the budget `table` takes `<column field>` indexes into row arrays. Source: the GPT-6 side of 'Planning a road trip' (everyday questions tabs), whole response. Files: [jot](jot/road-trip.jot), [their format](iui/road-trip.iui.mdx), [their frame](theirs/road-trip.png).

![road-trip: theirs left, Jot right](side/road-trip.png)

- **map with route, pins and place cards** (vocabulary we could add): Their Mapbox map draws a route and emoji pins with a card carousel. A `map @places` component (`lat`/`lng` fields, `route`, pins, `filter:#zone`) would draw it; here it is a dark placeholder.
- **filter by a field** (vocabulary we could add): `filter:#id` is a substring over every value of the row, so the region is a marker field (`~or~`) and the All option is an empty value. `filter:#zone field:zone` would match one field.
- **inline bold in text** (vocabulary we could add): '10-day adventure through Oregon and Washington' and 'Best time:' are bold runs inside a paragraph. Jot text is one run, so they are plain. Markdown or `**bold**` inside text would match.
- **bullet list** (vocabulary we could add): Each bullet is a row of a dot and a text. A `bullets` component or `list` marker would say it once.
- **circle radios and filled pill button** (stated limit): Round dark radios and the white pill button are their house look.
- **house look** (stated limit): Type scale, card fills, the table style and the dividers are Jot's.


### roast

**close.** Same text, images, stepper that scales the six quantities, and a checklist that checks, strikes and counts. Images are the public ones from the page (images.openai.com); copy-to-clipboard only fires an action, and bullets with bold lead-ins and the quantity rows are two small defs. [guess] Their checklist `checkbox` takes `label`, `description` and its time as children. Source: the GPT-6 side of 'Planning a Sunday roast' (everyday questions tabs), whole response. Files: [jot](jot/roast.jot), [their format](iui/roast.iui.mdx), [their frame](theirs/roast.png).

![roast: theirs left, Jot right](side/roast.png)

- **inline bold and bullet lists in text** (vocabulary we could add): Their '**Style:** Cozy' bullets are Markdown. Jot text is one run with no list marker, so a def draws each as a row of a dot, a bold text and a text. Markdown or `bullets` inside text would replace it.
- **computed lists** (vocabulary we could add): A `derive` that returns rows doesn't update a bound `list`, so the quantities are a def over five derived values and #n. A derived collection that re-binds would let one `list @shop` do it.
- **rounding and number format in expressions** (vocabulary we could add): Expressions have no ceil/round or `toFixed`, so the quantities need a logic block. `round()`/`ceil()` and a `fmt:` would remove it.
- **copy to clipboard** (vocabulary we could add): Copy shopping list fires !copy but Jot has no clipboard action; a `copy:` prop on button would do it.
- **house look** (stated limit): Type scale, card fill and control styling are Jot's, not theirs.


### roth-ira

**close.** Same numbers, three sliders with ticks, legend and footnote, all live. The two-color bar is a small canvas, the tick rows a def, and the sliders keep Jot's look. Source: cdn.openai.com/ctf-cdn/intelligent-ui/roth-calculator-v5-55435c8f.html, the 'Retirement savings calculator' tab. Files: [jot](jot/roth-ira.jot), [their format](iui/roth-ira.iui.mdx), [their frame](theirs/roth-ira.png).

![roth-ira: theirs left, Jot right](side/roth-ira.png)

- **two-part bar** (vocabulary we could add): A `meter` with a second segment (`meter #a + #b`, or `split` of two values and tones) would replace the canvas.
- **slider value format** (vocabulary we could add): Their readout is $500; `unit:` is only a suffix. A `prefix:"$"` prop (or `fmt:usd`) would match.
- **slider tick labels** (vocabulary we could add): Drawn by a three-caption def; a `ticks:` prop on slider would do it.
- **slider look and value placement** (stated limit): Jot's filled track and small mono readout beside the label are the house look.


### star-trails

**close.** The canvas draws the same arcs, pole and captions, and the slider drives it. Source: their frame theirs/star-trails.png. Files: [jot](jot/star-trails.jot), [their format](iui/star-trails.iui.mdx), [their frame](theirs/star-trails.png).

![star-trails: theirs left, Jot right](side/star-trails.png)

- **JS badge on code blocks** (stated limit): Jot marks every code-block surface with a small JS badge; their frame has none.
- **slider value in mono** (stated limit): Jot's slider shows its value in a mono face; theirs uses the body face.


### sunset

**partial.** Prose, the sea illustration, the orbit diagram, the three season labels and the interactive dial all draw, and the slider and season buttons drive the date and bearing. Jot text has no inline bold, so the bold phrases and bullet leads are plain. [guess] The month slider has no label, and we take it to show no value without a prop. [guess] Inline HTML sits in an `<html>` element, as in time-zones. Source: their frame theirs/sunset.png. Files: [jot](jot/sunset.jot), [their format](iui/sunset.iui.mdx), [their frame](theirs/sunset.png).

![sunset: theirs left, Jot right](side/sunset.png)

- **inline bold in prose** (vocabulary we could add): Their prose bolds phrases mid-sentence (23.4° axial tilt, 60°). Jot text is one run; inline marks (Markdown `**` inside text) would match.
- **bulleted list** (vocabulary we could add): Their bullets have a hanging indent and a bold lead. Jot writes them as text lines starting with a dot; a `bullets` component (or Markdown lists in text) would match.
- **state in html fences** (vocabulary we could add): Their dial is SVG with live {expr} attributes. Jot's html fence can't read state, so the dial is a canvas script; `{#id}` interpolation in html attributes would let it stay SVG.
- **full-width pill segmented** (vocabulary we could add): Their Winter/Spring/Summer are three wide outlined pills. Jot's segmented is a compact inline group; `w:full` stretching its items (or `variant:pill`) would match.
- **date formatting** (vocabulary we could add): Day of year to "June 21" needs a month list and a derive in logic; a `fmt:date` on text would drop them.
- **house look** (stated limit): Jot's slider has an accent fill and thin track, cards have a surface fill, and code blocks carry a JS badge.


### time-zones

**partial.** Clocks, states, the three tracks and the scrubber work. The timeline is a canvas, and the slider shows its value where theirs doesn't. Source: their frame theirs/time-zones.png. Files: [jot](jot/time-zones.jot), [their format](iui/time-zones.iui.mdx), [their frame](theirs/time-zones.png).

![time-zones: theirs left, Jot right](side/time-zones.png)

- **read-only range bars** (vocabulary we could add): The day tracks are spans on a 24 h axis. Jot's `+spans` is an editor; a read-only `spans` view (tracks of {start,end}) would replace the canvas.
- **time formatting** (vocabulary we could add): 12-hour clock text needs a logic block with derive; a `fmt:time` on text would drop it.


### wardrobe

**close.** Same text, the four inspiration photos, seven day cards, a packing checklist with three packed and a live 3/14 bar, and the three radio groups with their picks. The checklist is two `checks` groups. Images are the public ones from cdn.openai.com; their Day 7 photo is blank in the frame but loads in Jot. Their format has no grid, so its four looks are one row of four, not two by two. Source: the GPT-6 side of 'Building a wardrobe' (everyday questions tabs), whole response. Files: [jot](jot/wardrobe.jot), [their format](iui/wardrobe.iui.mdx), [their frame](theirs/wardrobe.png).

![wardrobe: theirs left, Jot right](side/wardrobe.png)

- **circle checks and radios in their style** (stated limit): Round dark check circles with a white tick, and the filled pill button, are their house look.
- **checked items struck through** (vocabulary we could add): Their packed items are struck through and faded. `checks` draws no mark on a checked option's label; a `:checked` state on its `label` part (`> label :checked strike`) would match.
- **progress bar thickness** (vocabulary we could add): Their bar is a thin green line; `progress` has no `size:` for track height.
- **row number** (vocabulary we could add): Each day row carries its number, where their map uses its index. A `^index` field in a bound template would drop it.
- **house look** (stated limit): Type scale, card fills and dividers are Jot's.


### watch-sizes

**partial.** Both diagrams, the callouts, the table, the three size tiles and the prose all draw; the diagrams are SVG in html fences and the tiles a def. Jot text has no inline bold, and the wrist photos are neutral gray placeholders since their image URLs aren't known. [guess] Inline HTML sits in an `<html>` element, as in time-zones. Source: their frame theirs/watch-sizes.png. Files: [jot](jot/watch-sizes.jot), [their format](iui/watch-sizes.iui.mdx), [their frame](theirs/watch-sizes.png).

![watch-sizes: theirs left, Jot right](side/watch-sizes.png)

- **inline bold in prose** (vocabulary we could add): Their lead and closing sentences bold a phrase mid-paragraph. Jot text is one run; inline marks (Markdown `**` inside text) would match.
- **plain table** (vocabulary we could add): Theirs is a plain Markdown table with hairlines that wraps every cell. Jot's table is a bordered surface with sort controls, and the first column's width had to be set so the names wrap; a `variant:plain` table that sizes its columns to content would match.
- **photos** (stated limit): The wrist photos are gray tiles: their URLs aren't known and Jot doesn't search for images, while their format writes an image query.
- **radius on a box** (vocabulary we could add): `radius:` on a plain col sets a variable nothing reads, so the placeholder tiles are square; radius on layout boxes would round them.
- **card title bar** (stated limit): Jot's card puts its title in a header strip on a surface fill; theirs is a bordered black card with the title inline.


### weather-before

**partial.** Both cards, the six-day strips with Sunday highlighted, the Temperature picker and the labelled hourly line draw. The big temperature is smaller, icons are emoji and the chart is a Vega-Lite block. [guess] in the iui form: select, and a chart labels prop. Source: their frame theirs/weather-before.png. Files: [jot](jot/weather-before.jot), [their format](iui/weather-before.iui.mdx), [their frame](theirs/weather-before.png).

![weather-before: theirs left, Jot right](side/weather-before.png)

- **hero number size** (vocabulary we could add): Their 53° is about 4x body text. `size:3xl` or `size:4xl` on text would match; 2xl is the largest.
- **hourly line with point labels and fade** (vocabulary we could add): Needed a Vega-Lite block. A `lines` option for `labels`, `points` and `area` with a gradient would replace it.
- **weather icons** (stated limit): Their drawn sun and cloud icons are images; Jot uses emoji, with no weather icon set.
- **a def can't take a collection** (vocabulary we could add): The city card is a def, but each city's strip and chart name their own @collection; a `@rows` prop on a def would let one def hold both.
- **inline picker** (stated limit): Their picker is a bare label with a chevron; Jot's select is a bordered button.


### weather

**close.** Two city cards side by side with every figure, then the Markdown sections and bullets, all present in both forms. Jot's cards are one def and theirs two cards of Markdown; the differences are house look: boxed stats, smaller type, and inline bold needs html blocks. Source: their frame theirs/weather.png. Files: [jot](jot/weather.jot), [their format](iui/weather.iui.mdx), [their frame](theirs/weather.png).

![weather: theirs left, Jot right](side/weather.png)

- **inline bold and bullets in prose** (vocabulary we could add): Text has no Markdown, so bold runs and the bullet list are html blocks. A `md` component, or `**bold**` in text, would drop them.
- **section heading size** (vocabulary we could add): `heading` is far larger than their small section titles, so text weight:semibold stands in. A `size:` on heading would fit.
- **drawn weather icons** (stated limit): Their line icons for fog and sun are images; Jot uses emoji.
- **flat stat** (stated limit): Jot's stat draws a boxed tile; theirs is plain muted label over value.
<!-- generated: end -->
