# OpenAI Intelligent UI format, as reconstructed for the token baseline

Source: [How we built Intelligent UI in ChatGPT](https://openai.com/index/how-we-built-intelligent-ui/) (OpenAI Engineering, 2026-12-18). The article doesn't publish the grammar or the component library. It shows one complete example, one shortened diagram and one decorative header, plus prose about the design. Everything below is marked **[stated]** (the article says or shows it) or **[guess]** (our reconstruction, chosen to be the most token-frugal plausible reading so the comparison doesn't flatter Jot).

## The one full example [stated]

```mdx
## Bake sale

const [n, setN] = useState(10)

${n * 2} raised
<button onClick={() => setN(n + 1)}>
  Sell a cookie
</button>
```

The article shows these as three panes, Markdown, JavaScript and JSX. How they're joined in the raw output isn't shown.

## Rules

| Rule | Status | Detail |
|---|---|---|
| Markdown for prose: headings, paragraphs, `---` dividers, lists | **[stated]** | "composed from Markdown, JavaScript, and JSX"; Markdown is "quite token efficient". |
| JSX tags from their own primitive library, lowercase: `box`, `text`, `button`, `checkbox` | **[stated]** | The names are from the article. `Heading` appears capitalised in the decorative header only. |
| Every component looks right with no props | **[stated]** | "Every component had to look good with no properties set". We write no styling props unless the widget needs a specific look. |
| State and callbacks are React-style: `const [x, setX] = useState(init)`, `onClick={() => …}`, `{expr}` in text | **[stated]** (by example) | |
| JS goes in blocks with "special delimiters", written just before the control that uses it | **[stated]** that delimiters exist; **[guess]** what they are | We use a fenced block (opened by a ```` ```js ```` line and closed by ```` ``` ````): two short lines, about 3 to 4 tokens per block. A one-token custom delimiter would save about 2 tokens per block. |
| Self-closing tags, e.g. `<checkbox …/>` | **[stated]** | |
| Other primitives: `input`, `textarea`, `select`/`option`, `slider`, `switch`, `radio`, `image`, `table`, `chart`, `tabs`, `dialog`, `menu`, `progress`, `badge`, `avatar`, `icon` | **[guess]** | Lowercase, by analogy with `box`, `text` and `button`. The article only names a slider in prose. |
| Layout: `<box>` with `direction="row"`, `gap`, `align` and `padding` props | **[guess]** | `box` replaces `div`. Its props aren't shown, so we use short, obvious names. |
| Two-way binding: `value={x} onChange={setX}` | **[guess]** | The article mentions "bindings" without showing them. |
| Lists from data: `{rows.map(r => <box key={r.id}>…</box>)}` | **[guess]** | Standard JSX; no list example is shown. |
| Host data arrives as JS values already in scope (`orders`, `events`, …), not counted | **[guess]** | This matches how the Jot, JSX and A2UI forms are measured: host data is never counted. |
| Actions to the server or model: `action("name", payload)` from a callback | **[guess]** | "The code can also perform actions through a limited API". The API isn't shown. |
| An action that waits for approval: `confirm("…")` before `action` | **[guess]** | Not mentioned; written the cheapest plausible way. |
| Images by search query: `<image query="…"/>` | **[guess]** | "it can write a search query where the image belongs". The tag isn't shown. |
| Charts: `<chart type="line" data={rows} x="day" y="value"/>` | **[guess]** | Charts appear in demos, but no component is named. |
| Escape hatch: inline HTML (with script) for things the library can't do, e.g. WebGL/WebGPU or Web Audio | **[stated]** that it exists; **[guess]** its syntax | "we let the model write HTML inline". We write raw HTML in the MDX. |
| Behaviors like keyboard reordering, typeahead, roving focus, drag between lists | **[guess]** | Nothing says they're built in. Where a widget needs one, we use a plausible prop (`<list sortable>`) instead of writing it by hand, which favours their format. |

Bias note: wherever we had to guess, we picked the shorter option. The baseline is meant as a fair-to-generous estimate of what their model writes, not a worst case.

## Further guesses

Made while writing the 15 `bench/scenarios/<id>/widget.iui.mdx` files, where the rules above don't decide. Each is the shortest reading we found plausible.

| Guess | Used in | Why |
|---|---|---|
| The widget's title is a Markdown `##` heading and section titles are `###`. There's no outer card and no width: the host frames and sizes the widget. | all | The bake-sale example opens with `## Bake sale` and has no wrapper. |
| Markdown works inside a JSX element when it sits on its own lines (headings, `**bold**`, paragraphs, `---`, lists). Inside a `.map()` callback it's plain JSX, so text there goes in `<text>`. | most | This is MDX's own rule. |
| One fenced `js` block per widget, after the title, holding all state and handlers. | all | The example puts its JS right after the heading. |
| Controls take their visible label and help text as props: `label`, `description`. `label` is also the accessible name of an icon-only button. | most | Labels as props are shorter than separate label elements, and the stated `<checkbox …/>` is self-closing. |
| `radio` is a group with `<option>` children, like `select`. An option takes `value` when it differs from its text, and `description` for a second line. Segmented pickers (theme, filter, date range) are `radio` too: both are radiogroups. | settings, todo, signup, checkout, onboarding, dashboard, product-card | Same shape as the listed `select`/`option`, and no extra component. |
| `onChange` passes the new value, for every control: a boolean for `switch`/`checkbox`, a number for `slider` and `type="number"`, an array for `list`/`tree`/`table` selections. Forms bind many fields through a one-line `bind(k)` helper that returns `{ value, onChange }`, spread with `{...bind("name")}`. | most | Extends the stated `value={x} onChange={setX}`. The helper is plain JS. |
| `<input>` takes HTML's `type` (`email`, `password`, `number`, `time`), `placeholder`, `required`, `minLength`, `pattern`. `onSubmit` on an input fires on Enter. A `type="number"` input is the quantity stepper. | todo, signup, checkout, calendar, chat, product-card, kanban, file-browser | HTML attributes the model already knows; the native number input has step buttons. |
| `<form onSubmit>` runs the browser's checks, shows the errors, and calls `onSubmit` only when every field is valid; `<button type="submit">` submits it. | signup, checkout | The prompts ask for validation on submit. Writing it by hand would cost far more. |
| `confirm("…")` is synchronous and returns a boolean, so `?x` is written `confirm("…") && (effect, action("x", payload))`. Each `!x` is a plain `action("x", payload)`. The payload is what the agent needs: the row, the value or the form state. | every widget with actions | The cheapest form of the rule above. |
| `<card>` is a bordered surface (KPI tiles, chart panels, plan cards, board columns). | dashboard, pricing, kanban | `box` has no border prop, and `<card>` is shorter than adding one. |
| `tone` (`danger`, `accent`, `positive`, …) on `button`, `badge`, `progress`, `icon` and `card`, used only where the color carries meaning: destructive actions, status badges, the strength meter, the highlighted plan. | settings, signup, data-table, dashboard, pricing, chat, kanban | The prompts ask for these looks. Everything else gets default styling. |
| The children of `<box direction="row">` share its width equally, so 2-, 3- and 4-column grids, and the dashboard's 5fr/4fr/4fr, are all a row. | checkout, dashboard, pricing, kanban, calendar, file-browser | No grid primitive is listed. Equal columns are a close enough default. |
| Icons: `<icon name="check"/>`, and `icon="plus"` on a `button`. | several | Shorter than nesting an `<icon>` in every button. |
| `slider` shows its value, with `unit` as a suffix (`%`, `:00`), and defaults to 0 to 100. | settings, onboarding, analytics, music-player | The Jot and JSX forms both show the value. |
| `<chart>` takes `type` `line`, `area` or `bar`, and `series="field"` for one line per value. Vega-Lite details (monotone curve, points, axis titles, a y-domain floor, dashed projection, height) fall back to the chart's defaults. | dashboard, analytics | `series` is the one prop needed to tell actuals from the projection. The rest is styling. |
| `<table data>` takes `<column label field/>` children. A column's optional child is a function from the row to its cell. | data-table, analytics | Mirrors the column templates in the Jot and JSX forms. |
| Inline HTML is HTML: string attributes, plus `{expr}` attribute values that stay live. The contents of `<script>` and `<style>` are raw text, so JS braces in them aren't parsed as expressions. A script runs once, when it mounts. The shader reads the slider through `data-g={growth}` on every frame, and the WebGPU setup (adapter, pipeline, uniform buffer, full-screen triangle, the `centered` and `palette` helpers) is written out. | analytics | Without some way for the HTML to see JS state, the banner couldn't react to the slider. A data attribute is the cheapest bridge. |
| Accordion and collapsible are HTML `<details>`/`<summary>`. A shared `name` makes the FAQ open one answer at a time. | pricing, product-card | Native HTML, so nothing new has to be invented. |
| New components, lowercase like the rest: `calendar` (value is an ISO date); `stepper` with `<step title description>` children, `finish` for the last button's label, `onChange` with the step index and `onFinish`; `tree` (`data` with nested `children`, value is the selected ids); `toolbar` (`label`, arrow keys move between its buttons). `dialog` takes `title`, `description`, and `trigger` (the label of a button it renders) or `open`/`onChange`; a `button close` inside closes it. | calendar, onboarding, file-browser, chat | The Jot form has each of these as a built-in. The JSX form gets them from libraries (react-day-picker, react-arborist, Radix). |
| `menu label="…"` renders a "more" icon button as its trigger, and its `<button>` children are the items. | chat | Shortest form of the listed `menu`. |
| `avatar` takes `name` (it shows the initials) or `src`. Product photos use `<image query>`. An image URL that comes from host data uses `<image src>`. | chat, music-player, product-card | `query` is the stated way the model gets images; album art is already a URL in the data. |
| A star rating is Unicode in Markdown: `★★★★☆ 4.6 · 212 reviews`. | product-card | No component needed, and it matches the JSX's four filled stars. |
| Behavior props: `list sortable` (drag, or Space and the arrow keys, reorders; `value`/`onChange` hold the array and the children are matched to items by `key`; it draws its own grip handle); `group="board"` on sortable lists (cards move between lists in the same group, and both lists' `onChange` fire); `list stick` (a scroll area that stays pinned to the newest item); `table sortable selectable filter={q}` (header sorting, a checkbox column, a text filter over every field; value is the selected ids); `tree multiple typeahead` (multi-select, type to jump); `input tags` (chips: Enter or a comma adds one, Backspace removes); `input type="password" reveal` (a show/hide toggle); `radio swatch` (each option is a color swatch of its CSS color value). | todo, kanban, music-player, chat, data-table, analytics, file-browser, onboarding, signup, product-card | The behavior rule above: one prop each, no hand-written behavior. |
| New rows get `id: Date.now()`. | todo, calendar, chat, kanban, file-browser | The shortest unique id. |
