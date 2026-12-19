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

## Summary

<!-- generated by `bun bench/openai-parity/run.ts report`: start -->
<!-- generated: end -->
