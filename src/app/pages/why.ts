// Why Jot exists, in a few short paragraphs. Shown on top of the landing page and alone at #/why.
import { headline } from "../results"
import { esc, ic, pct } from "../ui"

const ext = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`

export function whyHTML(opts: { standalone?: boolean; number?: boolean } = {}) {
  const h = opts.number === false ? null : headline()
  const number = h
    ? ` In <a href="#/bench">the benchmark</a> it takes <strong class="num">${pct(h.saved)} fewer tokens</strong> than the same widgets in hand-written JSX.`
    : ""
  return `<article class="why${opts.standalone ? " why-page" : ""}" aria-labelledby="why-title">
    <h1 id="why-title">Why Jot</h1>
    <div class="why-body">
    <p>Agents can make UI now, right in the conversation. OpenAI ${ext("https://openai.com/index/how-we-built-intelligent-ui/", "went with an MDX-like format")} and their own component library: the model gets nouns, like cards, lists and buttons, and fills them in.</p>
    <p>Nouns get you a page. An app also needs verbs: a list you reorder by dragging or from the keyboard, a menu that closes on Escape, a button that waits for your OK before it books. ${ext("https://ui-sdk.dev", "UI SDK")} already does those well. Jot hands them to the agent as traits it can stack: <code>list @stays +sortable +typeahead +roving</code>.</p>
    <p>It's terse, so it's cheaper to write.${number} Every prefix renders, so you watch the widget build while it streams. It compiles to native widgets: gpui on the Mac, SwiftUI on the iPhone, and the web.</p>
    <p>When the vocabulary runs out, the agent drops into a language it already knows: CSS, sandboxed JS, WGSL shaders, Vega-Lite charts.</p>
    </div>
    ${opts.standalone ? `<p class="why-next"><a class="ab" href="#/">${ic("play", 14)}<span>Watch one stream</span></a><a class="ab" href="#/spec">${ic("book", 14)}<span>Read the spec</span></a><a class="ab" href="#/integrate">${ic("layers", 14)}<span>Use it</span></a></p>` : ""}
  </article>`
}

export function mount(el: HTMLElement) {
  el.innerHTML = `<div class="page page-read">${whyHTML({ standalone: true })}</div>`
  return () => {}
}
