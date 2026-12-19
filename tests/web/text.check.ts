// The text family, rendered for real in headless Chrome: `markdown` (every construct as DOM nodes, links that only
// go somewhere safe, raw HTML kept as text, a ```md fence, a value from data that changes, every prefix of a long
// document while it streams) and `diff` (each kind of row, word runs, folds by mouse and by key, prose and code,
// wide and narrow); axe on both in light and dark; every gallery block of theirs, and every prefix of it.
// Run: bun tests/web/text.check.ts (JOT_URL picks the server; JOT_SHOTS=<dir> saves screenshots).
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

/** The harness, with Vite's HMR socket stubbed: other modules changing on disk must not reload the page mid-check. */
async function open(opts: { dark?: boolean; width?: number; height?: number } = {}) {
  const d = await Driver.open({ width: 1100, height: 1000, ...opts })
  await d.cdp.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => { const W = window.WebSocket; const S = function (url, p) { if (p === "vite-hmr" || p === "vite-ping") { const t = new EventTarget(); t.readyState = 0; t.send = () => {}; t.close = () => {}; return t } return new W(url, p) }; S.prototype = W.prototype; Object.assign(S, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }); window.WebSocket = S })()`,
  })
  await d.eval("window.__stale = 1")
  await d.cdp.send("Page.reload", {})
  if (!(await (d.cdp as any).waitFor("!window.__stale && !!window.jot", 30000))) throw new Error("the harness didn't reload")
  return d
}

const SHOTS = process.env.JOT_SHOTS
const require = createRequire(import.meta.url)
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8")
const q = (s: string) => JSON.stringify(s)

/** Every Markdown construct, once. */
const DOC = [
  "# Heading one",
  "## Heading two",
  "### Heading three",
  "#### Heading four",
  "",
  'A paragraph with **bold**, *em*, ~~strike~~, `code`, a [link](https://example.com/a "Example"), a [mail](mailto:hi@example.com), a [bad one](javascript:alert(1)) and &copy; 2026.',
  "",
  "Raw <script>alert(1)</script> and <b>bold tag</b> stay text.",
  "",
  "![A cat](https://example.com/cat.png) and ![no](javascript:alert(1)) and ![inline](data:image/png;base64,AAAA)",
  "",
  "- one",
  "- two",
  "  - nested",
  "",
  "3. three",
  "4. four",
  "",
  "- [x] done task",
  "- [ ] open task",
  "",
  "> quoted *words*",
  "",
  "| Left | Center | Right |",
  "|:-----|:------:|------:|",
  "| a | b | c |",
  "| d | e | f |",
  "",
  "---",
  "",
  "```js",
  "const x = 1 < 2",
  "```",
].join("\n")

/** A long document to stream (as a ```md fence: no fence of its own inside, so `~~~` for its code). */
const LONG = [
  "# Release notes",
  "",
  "Version **2.4** brings *faster* sync, ~~old~~ new menus, and `jot --watch`. See [the changelog](https://example.com/changes) or <https://example.com>.",
  "",
  "## What's new",
  "",
  "- Sync is **3× faster** on large spaces",
  "- Menus open where you pressed",
  "  - nested detail with a [link](https://example.com/a)",
  "- [x] Shipped the importer",
  "- [ ] Polish the exporter",
  "",
  "1. Open settings",
  "2. Choose *Sync*",
  "3. Press **Start**",
  "",
  "> A quote that runs",
  "> over two lines, with `code`.",
  "",
  "| Plan | Seats | Price |",
  "|:-----|:-----:|------:|",
  "| Free | 1 | $0 |",
  "| Pro | 10 | $12 |",
  "",
  "---",
  "",
  "~~~ts",
  "const x: number = 1",
  "function hi() {",
  '  return "hello"',
  "}",
  "~~~",
  "",
  "Last paragraph with a line break  ",
  "and an end.",
].join("\n")
/** `markdown` with a ```md fence of `body` under it; a fence still streaming has no closing line yet. */
const fence = (body: string, indent = "  ", close = true) => `markdown\n${indent}\`\`\`md\n${body.split("\n").map((l) => (l ? indent + l : "")).join("\n")}${close ? `\n${indent}\`\`\`` : ""}`

// diff rows: a document (prose) and a patch (code); a and b number the lines before and after
type R = { k: string; t: string; p?: [string, number][]; s?: string; a?: number; b?: number }
const numbered = (rows: R[]) => {
  let a = 0
  let b = 0
  return rows.map((r) => ({ ...r, ...(r.k !== "+" ? { a: ++a } : {}), ...(r.k !== "-" ? { b: ++b } : {}) }))
}
const PROSE = numbered([
  { k: "=", t: "Launch plan", s: "h1" },
  { k: "=", t: "We ship the new charts in two waves." },
  { k: "=", t: "Goals", s: "h2" },
  { k: "=", t: "Charts read wide data", s: "li" },
  { k: "=", t: "A missing value breaks the line", s: "li" },
  { k: "=", t: "A limit is a red rule", s: "li" },
  { k: "=", t: "Timeline", s: "h2" },
  { k: "~", t: "The beta opens on Thursday for design partners.", p: [["The beta opens on ", 0], ["Tuesday", -1], ["Thursday", 1], [" for ", 0], ["internal teams", -1], ["design partners", 1], [".", 0]] },
  { k: "-", t: "Docs follow a week later." },
  { k: "+", t: "Docs ship the same day." },
  { k: "=", t: "General availability follows." },
  { k: "=", t: "Risks", s: "h2" },
  { k: "=", t: "Old dashboards need a change", s: "li" },
  { k: "=", t: "Long series may need sampling", s: "li" },
  { k: "=", t: "Owners", s: "h2" },
  { k: "~", t: "Ana leads; Ben owns the docs.", p: [["Ana leads; ", 0], ["Dev", -1], ["Ben", 1], [" owns the docs.", 0]] },
  { k: "=", t: "Questions go to the channel." },
])
const CODE = numbered([
  { k: "=", t: "import { mountChart } from './chart'" },
  { k: "=", t: "" },
  { k: "=", t: "export function bars(n, rows) {" },
  { k: "=", t: "  const opts = new Set(n.options)" },
  { k: "~", t: "  const horizontal = n.props.horizontal", p: [["  const horizontal = ", 0], ["opts.has('horizontal')", -1], ["n.props.horizontal", 1]] },
  { k: "=", t: "  const stack = opts.has('stack')" },
  { k: "=", t: "  const enc = {}" },
  { k: "=", t: "  const mark = { type: 'bar' }" },
  { k: "=", t: "  const layers = [{ mark }]" },
  { k: "=", t: "  const legend = { orient: 'top' }" },
  { k: "=", t: "  enc.tooltip = []" },
  { k: "=", t: "  if (labels) layers.push(text(enc))" },
  { k: "=", t: "  if (ring) layers.push(ring)" },
  { k: "=", t: "  const spec = { encoding: enc, layer: layers }" },
  { k: "-", t: "  return mountChart(spec, rows)" },
  { k: "+", t: "  if (limit === undefined) return mountChart(spec, rows)" },
  { k: "+", t: "  return mountChart({ layer: [spec, rule] }, rows)" },
  { k: "=", t: "}" },
])

const d = await open()
const ev = <T = any>(js: string) => d.eval<T>(js)
const texts = (sel: string) => ev<string[]>(`[...document.querySelectorAll(${q(sel)})].map(e => e.textContent)`)
const count = (sel: string) => ev<number>(`document.querySelectorAll(${q(sel)}).length`)
const attr = (sel: string, a: string) => ev<string | null>(`document.querySelector(${q(sel)})?.getAttribute(${q(a)}) ?? null`)

try {
  // ------------------------------------------------------------------ markdown: every construct as DOM nodes
  await d.render(`card w:[640px]\n  markdown @doc`, { data: { doc: DOC as any }, final: true })
  await d.frames(2)
  check("md: headings h1-h4", JSON.stringify(await ev(`[...document.querySelectorAll(".jot-md :is(h1,h2,h3,h4)")].map(e => e.tagName + ":" + e.textContent)`)) === JSON.stringify(["H1:Heading one", "H2:Heading two", "H3:Heading three", "H4:Heading four"]))
  const para = ".jot-md > p:nth-of-type(1)"
  check("md: bold, em, strike, code", JSON.stringify(await ev(`[...document.querySelector(${q(para)}).querySelectorAll("strong, em, del, code")].map(e => e.tagName + ":" + e.textContent)`)) === JSON.stringify(["STRONG:bold", "EM:em", "DEL:strike", "CODE:code"]))
  const link = `${para} a[href="https://example.com/a"]`
  check("md: a link opens in a new tab, rel noopener noreferrer, with its title", (await attr(link, "target")) === "_blank" && (await attr(link, "rel")) === "noopener noreferrer" && (await attr(link, "title")) === "Example")
  check("md: a mailto link is a link", (await attr(`${para} a[href="mailto:hi@example.com"]`, "rel")) === "noopener noreferrer")
  check("md: a javascript: link stays text", (await count(`.jot-md a[href^="javascript"]`)) === 0 && (await count(`${para} a`)) === 2 && (await ev<string>(`document.querySelector(${q(para)}).textContent`)).includes("a bad one and"))
  check("md: entities read as their characters", (await ev<string>(`document.querySelector(${q(para)}).textContent`)).includes("© 2026"))
  check("md: raw HTML stays text (no script, no b)", (await count(".jot-md script, .jot-md b")) === 0 && (await ev<string>(`document.querySelector(".jot-md > p:nth-of-type(2)").textContent`)) === "Raw <script>alert(1)</script> and <b>bold tag</b> stay text.")
  check("md: an http(s) picture is an img with its alt; others are their alt text", (await count(".jot-md img")) === 1 && (await attr(".jot-md img", "alt")) === "A cat" && (await attr(".jot-md img", "src")) === "https://example.com/cat.png" && (await ev<string>(`document.querySelector(".jot-md > p:nth-of-type(3)").textContent`)) === " and no and inline")
  check("md: nested lists", (await texts(".jot-md > ul:first-of-type > li > ul > li")).join() === "nested" && (await count(".jot-md > ul:first-of-type > li")) === 2)
  check("md: an ordered list keeps its start", (await attr(".jot-md ol", "start")) === "3" && (await texts(".jot-md ol > li")).join("|") === "three|four")
  check("md: task items are disabled checkboxes, named by their words", JSON.stringify(await ev(`[...document.querySelectorAll(".jot-md [role=checkbox]")].map(e => [e.getAttribute("aria-checked"), e.getAttribute("aria-disabled"), document.getElementById(e.getAttribute("aria-labelledby"))?.textContent])`)) === JSON.stringify([["true", "true", "done task"], ["false", "true", "open task"]]))
  check("md: a quote", (await texts(".jot-md blockquote em")).join() === "words")
  check("md: a table with its header and alignment", (await count(".jot-md table thead th[scope=col]")) === 3 && (await count(".jot-md table tbody tr")) === 2 && (await ev(`[...document.querySelectorAll(".jot-md table tbody tr:first-child td")].map(e => e.style.textAlign).join("|")`)) === "left|center|right")
  check("md: a rule", (await count(".jot-md hr")) === 1)
  check("md: a fenced code block in mono with its language", (await texts(".jot-md pre code")).join() === "const x = 1 < 2" && (await texts(".jot-md .jot-md-lang")).join() === "js" && /mono|Menlo|Consolas/i.test(await ev(`getComputedStyle(document.querySelector(".jot-md pre")).fontFamily`)))
  check("md: the copy button is icon-only with a tooltip", (await attr(".jot-md-copy", "aria-label")) === "Copy code" && (await ev(`document.querySelector(".jot-md-copy").closest("ui-tooltip")?.querySelector("ui-tooltip-content")?.textContent`)) === "Copy")
  await ev(`(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.__copied = t } } }); return 1 })()`)
  // the picture above loads (or fails) first, so the button stays where the press goes
  await ev(`Promise.all([...document.querySelectorAll(".jot-md img")].map(i => { i.loading = "eager"; return i.decode().catch(() => 0) })).then(() => 1)`)
  await d.frames(2)
  await d.click(".jot-md-copy")
  await d.frames(2)
  check("md: copy puts the code on the clipboard and says so", (await ev(`window.__copied`)) === "const x = 1 < 2" && (await attr(".jot-md-copy", "aria-label")) === "Copied")
  const tags = await ev<string[]>(`[...new Set([...document.querySelectorAll(".jot-md *")].map(e => e.tagName.toLowerCase()))]`)
  const allowed = new Set("div p h1 h2 h3 h4 h5 h6 strong em del mark code a span img br ul ol li blockquote table thead tbody tr th td hr pre button svg path ui-tooltip ui-tooltip-trigger ui-tooltip-content".split(" "))
  check("md: only the reader's own elements", tags.every((t) => allowed.has(t)), tags.join())

  // a code line wider than the block scrolls, and then takes a Tab stop as a named region
  await d.render(`card w:[300px]\n  markdown @doc`, { data: { doc: "~~~js\nconst aVeryLongName = someFunction(withArguments, andMore, andEvenMoreOfThem)\n~~~\n\nshort" as any }, final: true })
  await d.frames(4)
  check("md: a code block that scrolls is a Tab stop, a named region", (await attr(".jot-md pre", "tabindex")) === "0" && (await attr(".jot-md pre", "role")) === "region" && (await attr(".jot-md pre", "aria-label")) === "Code (js)")
  await d.render(`card w:[600px]\n  markdown @doc`, { data: { doc: "~~~\nshort\n~~~" as any }, final: true })
  await d.frames(4)
  check("md: one that fits is not", (await attr(".jot-md pre", "tabindex")) === null && (await attr(".jot-md pre", "role")) === null)

  // the string, and a ```md fence under it
  await d.render(`markdown "# Hi **there**"`, { final: true })
  check("md: from its string", (await texts(".jot-md h1 strong")).join() === "there")
  await d.render(`card w:[480px]\n  ${fence("# Fenced\n\n- a\n- b", "    ")}`, { final: true })
  check("md: from a ```md fence", (await texts(".jot-md h1")).join() === "Fenced" && (await count(".jot-md li")) === 2)

  // a value from data that changes: it draws again, and the blocks that didn't change keep their elements
  await d.render(`card w:[480px]\n  markdown @notes`, { data: { notes: "# One\n\nFirst para" as any }, final: true })
  check("md: from data", (await texts(".jot-md h1")).join() === "One")
  await ev(`document.querySelector(".jot-md p").__kept = 1`)
  await ev(`jot.renderer.setState("notes", "# Two\\n\\nFirst para\\n\\n- new item")`)
  await d.frames(2)
  check("md: data that changes draws again", (await texts(".jot-md h1")).join() === "Two" && (await texts(".jot-md li")).join() === "new item")
  check("md: a block that didn't change keeps its element", (await ev(`document.querySelector(".jot-md p").__kept`)) === 1)

  // streaming: what's still open draws as far as it got
  await d.render(fence("Some **bold te", "  ", false), { final: false })
  check("md streaming: an unclosed ** is bold so far", (await texts(".jot-md strong")).join() === "bold te")
  await d.render(fence("Read [the gui", "  ", false), { final: false })
  check("md streaming: a link still coming looks like a link, goes nowhere yet", (await count(".jot-md a")) === 0 && (await texts(".jot-md .jot-md-pending")).join() === "the gui")
  await d.render(fence("~~~js\nlet a = 1", "  ", false), { final: false })
  check("md streaming: an open fence shows its code so far", (await texts(".jot-md pre code")).join() === "let a = 1")
  await d.render(fence("| A | B |\n|:--|", "  ", false), { final: false })
  check("md streaming: a table's header shows before its rows", (await count(".jot-md th")) === 2)

  // every prefix of a long document, a character at a time: never throws, never breaks, never jumps back
  await d.render("col w:[600px]\n  text \"start\"", { final: false })
  const body = LONG
  let thrown = ""
  let worstShrink = 0
  let lastH = 0
  let kept = true
  // the heading is whole once the blank line after it has come: from there on it keeps its element
  const whole = body.indexOf("\n\n") + 2
  await ev(`window.__h1 = null`)
  for (let i = 1; i <= body.length; i++) {
    const src = `col w:[600px]\n  ${fence(body.slice(0, i), "    ", false)}`
    const r = await ev<any>(`(() => { try { jot.render(${q(src)}, { keep: true, final: false }); if (document.querySelector(".jot-broken")) return "broken"; const md = document.querySelector(".jot-md"); if (!md) return { h: 0, same: true }; const f = md.querySelector("h1"); ${i === whole ? "window.__h1 = f;" : ""} return { h: md.getBoundingClientRect().height, same: !window.__h1 || window.__h1 === f } } catch (e) { return "throw: " + e.message } })()`)
    if (typeof r === "string") {
      thrown ||= `at ${i}: ${r}`
      continue
    }
    if (r.h && lastH) worstShrink = Math.max(worstShrink, lastH - r.h)
    lastH = r.h || lastH
    if (!r.same) kept = false
  }
  check("md streaming: every prefix of a long document renders", !thrown, thrown)
  check("md streaming: it never shrinks by more than a line between characters", worstShrink <= 24, `${worstShrink}px`)
  check("md streaming: the heading drawn first keeps its element to the end", kept)
  // the fence closes: what streamed in ends as a fresh render of the whole document draws
  await ev(`jot.render(${q(`col w:[600px]\n  ${fence(body, "    ")}`)}, { keep: true, final: true }), 1`)
  await d.frames(2)
  const streamed = await ev<string>(`(() => { const m = document.querySelector(".jot-md"); return [...m.querySelectorAll("*")].map(e => e.tagName).join(",") + "|" + m.textContent })()`)
  await d.render(`col w:[600px]\n  ${fence(body, "    ")}`, { final: true })
  const fresh = await ev<string>(`(() => { const m = document.querySelector(".jot-md"); return [...m.querySelectorAll("*")].map(e => e.tagName).join(",") + "|" + m.textContent })()`)
  check("md streaming: the streamed document ends as a fresh one draws", streamed === fresh, streamed.length + " vs " + fresh.length)

  // ------------------------------------------------------------------ diff: prose, wide
  await d.render(`card w:[900px]\n  diff "Plan" @rows prose before:"v1" after:"v2"`, { data: { rows: PROSE }, final: true })
  await d.frames(3)
  check("diff: prose, side by side when wide", (await attr(".jot-diff", "data-mode")) === "prose" && (await ev(`document.querySelector(".jot-diff").hasAttribute("data-wide")`)) === true)
  check("diff: its head: title, versions, words added and cut", (await texts(".jot-diff-title")).join() === "Plan" && (await texts(".jot-diff-versions")).join() === "v1 → v2" && (await texts(".jot-diff-counts .jot-diff-sr")).join("") === "9 words added, 9 words removed", await ev(`document.querySelector(".jot-diff-counts").textContent`))
  check("diff: a list of rows", (await attr(".jot-diff-body", "role")) === "list" && (await count(".jot-diff-body > [role=listitem]")) === (await count(".jot-diff-body > *")))
  check("diff: every kind of row (kept, gone, new, changed: before and after)", JSON.stringify(await ev(`[...new Set([...document.querySelectorAll(".jot-diff-cell")].map(e => e.dataset.shown))].sort()`)) === JSON.stringify(["added", "after", "before", "cut", "kept"]))
  check("diff wide: a gone row beside its replacement", JSON.stringify(await ev(`[...document.querySelectorAll(".jot-diff-row")].filter(r => r.querySelector('[data-shown=cut]')).map(r => [...r.querySelectorAll(".jot-diff-cell")].map(c => c.dataset.shown + ":" + c.querySelector(".jot-diff-text").textContent.replace(/^(Removed|Added)[^:]*: /, "")))`)) === JSON.stringify([["cut:Docs follow a week later.", "added:Docs ship the same day."]]))
  check("diff wide: a changed row's before and after, side by side", (await count(".jot-diff-row[data-k='~'] .jot-diff-side")) === 4 && (await count(".jot-diff-cell[data-shown=before]")) === 2 && (await count(".jot-diff-cell[data-shown=after]")) === 2)
  check("diff: word runs are del and ins, each saying what it is", JSON.stringify(await texts(".jot-diff-del")) === JSON.stringify(["removed: Tuesday", "removed: internal teams", "removed: Dev"]) && JSON.stringify(await texts(".jot-diff-ins")) === JSON.stringify(["added: Thursday", "added: design partners", "added: Ben"]), JSON.stringify(await texts(".jot-diff-del")))
  check("diff: the said words are hidden from sight", (await ev(`getComputedStyle(document.querySelector(".jot-diff-del .jot-diff-sr")).position`)) === "absolute")
  check("diff: colors are the house's soft tones", (await ev(`getComputedStyle(document.querySelector(".jot-diff-cell[data-shown=cut]")).backgroundColor`)) === (await ev(`(() => { const e = document.createElement("div"); e.style.background = "var(--c-danger-soft)"; document.querySelector(".jot-root").append(e); const c = getComputedStyle(e).backgroundColor; e.remove(); return c })()`)))
  check("diff: unchanged stretches fold, saying how many lines", JSON.stringify(await texts(".jot-diff-fold")) === JSON.stringify(["6 unchanged lines", "3 unchanged lines"]) && (await attr(".jot-diff-fold", "aria-label")) === "Show 6 unchanged lines")
  check("diff: a fold is a button", (await ev(`document.querySelector(".jot-diff-fold").tagName`)) === "BUTTON")
  check("diff prose: a reading measure", (await ev(`getComputedStyle(document.querySelector(".jot-diff-text")).maxWidth`)) !== "none")
  check("diff prose: headings read as headings", Number.parseFloat(await ev(`getComputedStyle(document.querySelector(".jot-diff-text[data-s=h2]")).fontSize`)) > 15)
  await d.click(".jot-diff-fold")
  await d.frames(2)
  check("diff: a press unfolds", (await count(".jot-diff-fold")) === 1 && (await count(".jot-diff-row[data-i='0']")) === 1)
  check("diff: reading goes on from the first line it showed", (await ev(`document.activeElement?.dataset?.i`)) === "0")
  await d.focus(".jot-diff-fold")
  await d.key("Enter")
  await d.frames(2)
  check("diff: Enter on a fold unfolds it", (await count(".jot-diff-fold")) === 0 && (await count(".jot-diff-row[data-i='12']")) === 1)
  await ev(`jot.renderer.setState("rows", ${JSON.stringify([...PROSE, { k: "+", t: "A new closing line.", b: 18 }])})`)
  await d.frames(2)
  check("diff: new rows draw, and folds opened stay open", (await ev(`[...document.querySelectorAll(".jot-diff-text")].some(e => e.textContent.includes("A new closing line."))`)) === true && (await count(".jot-diff-fold")) === 0)

  // narrow: the versions interleaved
  await d.render(`card w:[420px]\n  diff @rows prose`, { data: { rows: PROSE }, final: true })
  await d.frames(3)
  check("diff narrow: one column", (await ev(`document.querySelector(".jot-diff").hasAttribute("data-wide")`)) === false && (await count(".jot-diff-side")) === 0)
  check("diff narrow: a changed row reads as before then after", JSON.stringify(await ev(`[...document.querySelectorAll(".jot-diff-row[data-k='~']")].map(r => r.dataset.shown)`)) === JSON.stringify(["before", "after", "before", "after"]))
  check("diff narrow: gone then new", JSON.stringify(await ev(`[...document.querySelectorAll(".jot-diff-row[data-k='-'], .jot-diff-row[data-k='+']")].map(r => r.dataset.shown)`)) === JSON.stringify(["cut", "added"]))
  check("diff narrow: a row says what it is", (await ev(`document.querySelector(".jot-diff-row[data-shown=cut] .jot-diff-text .jot-diff-sr").textContent`)) === "Removed: ")
  check("diff: no head when it has nothing to say", (await ev(`document.querySelector(".jot-diff-head").hidden`)) === true)
  // a change in place as one line (m): what went struck out beside what came
  await d.render(`card w:[420px]\n  diff @rows prose`, { data: { rows: [{ k: "~", m: true, t: "Ships Thursday", p: [["Ships ", 0], ["Tuesday", -1], ["Thursday", 1]], a: 1, b: 1 }] }, final: true })
  await d.frames(2)
  check("diff: a merged change is one line, its cut struck out", (await count(".jot-diff-row[data-shown=merged]")) === 1 && (await ev(`getComputedStyle(document.querySelector(".jot-diff-del")).textDecorationLine`)) === "line-through" && (await ev(`document.querySelector(".jot-diff-row[data-shown=merged] .jot-diff-text").textContent`)) === "Changed: Ships removed: Tuesday added: Thursday")

  // code: numbered, mono, three lines around a change
  await d.render(`card w:[560px]\n  diff "bars.ts" @patch`, { data: { patch: CODE }, final: true })
  await d.frames(3)
  check("diff code: the default, in mono", (await attr(".jot-diff", "data-mode")) === "code" && /mono|Menlo|Consolas/i.test(await ev(`getComputedStyle(document.querySelector(".jot-diff-cell")).fontFamily`)))
  check("diff code: line numbers in the gutter (before for a gone line, after for a new one)", JSON.stringify(await ev(`[...document.querySelectorAll(".jot-diff-row[data-k='-'], .jot-diff-row[data-k='+']")].map(r => r.querySelector(".jot-diff-num").textContent)`)) === JSON.stringify(["15", "15", "16"]))
  check("diff code: the gutter isn't read twice", (await attr(".jot-diff-num", "aria-hidden")) === "true" && (await ev(`document.querySelector(".jot-diff-row[data-k='-'] .jot-diff-sr").textContent`)) === "Removed, line 15: ")
  check("diff code: three lines kept around each change (a lone line stays)", JSON.stringify(await texts(".jot-diff-fold")) === JSON.stringify(["3 unchanged lines"]) && (await count(".jot-diff-row[data-i='0']")) === 1)
  check("diff code: lines added and cut", (await texts(".jot-diff-counts .jot-diff-sr")).join("") === "3 lines added, 2 lines removed", (await texts(".jot-diff-counts .jot-diff-sr")).join(""))

  // rows from a row's field, and none
  await d.render(`col @files gap:2\n  diff rows:^changes`, { data: { files: [{ id: "f1", changes: CODE.slice(0, 6) }] }, final: true })
  check("diff: rows:^field reads the row's rows", (await count(".jot-diff-row[data-k]")) >= 6)
  await d.render(`diff @none`, { data: { none: [] }, final: true })
  check("diff: no rows says so", (await ev(`!document.querySelector(".jot-diff-empty").hidden && document.querySelector(".jot-diff-empty").textContent`)) === "No changes")

  // ------------------------------------------------------------------ axe, light and dark
  await d.eval(`${AXE}\n;1`)
  await d.eval(`(() => { const s = document.createElement("style"); s.textContent = "html, body { background: var(--bg); color: var(--fg); }"; document.head.append(s); return 1 })()`)
  const axe = () =>
    ev<any[]>(`(async () => { const r = await axe.run(jot.root(), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] }); return r.violations.map(v => ({ id: v.id, n: v.nodes.length, t: v.nodes[0].target.join(" "), s: (v.nodes[0].failureSummary || "").slice(0, 200) })) })()`)
  for (const theme of ["light", "dark"]) {
    await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] })
    await d.eval(`document.documentElement.dataset.theme = ${q(theme)}`)
    await d.render(`card w:[640px]\n  markdown @doc`, { data: { doc: DOC as any }, final: true })
    await d.frames(3)
    const md = await axe()
    check(`axe (${theme}): markdown is clean`, md.length === 0, JSON.stringify(md))
    await d.render(`card w:[320px]\n  markdown @doc`, { data: { doc: DOC as any }, final: true })
    await d.frames(4)
    const narrow = await axe()
    check(`axe (${theme}): markdown, narrow (its table and code scroll), is clean`, narrow.length === 0, JSON.stringify(narrow))
    await d.render(`col gap:4\n  card w:[900px]\n    diff "Plan" @rows prose before:"v1" after:"v2"\n  card w:[420px]\n    diff "bars.ts" @patch`, { data: { rows: PROSE, patch: CODE }, final: true })
    await d.frames(3)
    const df = await axe()
    check(`axe (${theme}): diff (wide prose, narrow code) is clean`, df.length === 0, JSON.stringify(df))
  }
  await d.eval(`delete document.documentElement.dataset.theme`)
  await d.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] })

  // ------------------------------------------------------------------ the gallery: every block of theirs, every prefix
  const gallery = readFileSync(new URL("../../src/gallery/content.jot", import.meta.url), "utf8")
  const blocks = gallery
    .split(/^(?=\/\/ --- )/m)
    .filter((b) => b.startsWith("// --- "))
    .map((b) => ({ name: /^\/\/ --- ([\w-]+)/.exec(b)![1], src: b }))
    .filter((b) => /^(markdown|diff)/.test(b.name))
  for (const want of ["markdown", "markdown-data", "diff", "diff-code"]) check(`gallery: has ${want}`, blocks.some((b) => b.name === want))
  for (const b of blocks) {
    await d.render(b.src)
    const errs = await d.settledErrors(6000, 300)
    check(`gallery ${b.name}: renders clean`, errs.length === 0 && (await count(".jot-broken")) === 0 && (await count(b.name.startsWith("diff") ? ".jot-diff-row" : ".jot-md > *")) > 0, JSON.stringify(errs))
    const lines = b.src.split("\n")
    let bad = ""
    for (let k = 1; k <= lines.length; k++) {
      const head = lines.slice(0, k - 1).join("\n")
      const line = lines[k - 1]
      for (const cut of [line, line.slice(0, Math.ceil(line.length / 2))]) {
        const prefix = head ? `${head}\n${cut}` : cut
        const r = await ev(`(() => { try { jot.render(${q(prefix)}, { keep: true, final: false }); return document.querySelectorAll(".jot-broken").length } catch (e) { return "throw: " + e.message } })()`)
        if (r !== 0) bad ||= `line ${k}: ${String(r)}`
      }
    }
    check(`gallery ${b.name}: every prefix renders`, !bad, bad)
  }
  const logs = d.logs().filter((l) => /^(exception|console\.error)/.test(l) && !/Failed to load resource|net::|404/i.test(l))
  check("no uncaught page errors", logs.length === 0, JSON.stringify(logs.slice(0, 3)))
} finally {
  await d.close()
}

// screenshots of each block, light and dark, wide and narrow (JOT_SHOTS=<dir>)
if (SHOTS) {
  const gallery = readFileSync(new URL("../../src/gallery/content.jot", import.meta.url), "utf8")
  const blocks = gallery
    .split(/^(?=\/\/ --- )/m)
    .filter((b) => /^\/\/ --- (markdown|diff)/.test(b))
    .map((b) => ({ name: /^\/\/ --- ([\w-]+)/.exec(b)![1], src: b }))
  for (const dark of [false, true])
    for (const width of [1100, 390]) {
      const s = await open({ dark, width, height: 1400 })
      try {
        for (const b of blocks) {
          await s.render(b.src)
          await s.settledErrors(6000, 400)
          await s.frames(3)
          await s.shot(`${SHOTS}/${b.name}-${dark ? "dark" : "light"}-${width < 600 ? "narrow" : "wide"}.png`, ".jot-root > *:not([hidden])")
        }
      } finally {
        await s.close()
      }
    }
}
done()
