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
