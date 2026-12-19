// Why Jot exists, in a few short paragraphs. On top of the overview, and alone at /why with the
// benchmark's number and three ways on.
import { Link } from "@tanstack/react-router"
import { pct } from "../lib/format"
import { headline, useResults } from "../lib/results"
import { Btn, ExtLink, Icon } from "./ui"

export function Why({ standalone = false }: { standalone?: boolean }) {
  useResults()
  const h = standalone ? headline() : null
  return (
    <article className={standalone ? "why why-page" : "why"} aria-labelledby="why-title">
      <h1 id="why-title">Why Jot</h1>
      <div className="why-body">
        <p>
          Agents can make UI now, right in the conversation. OpenAI <ExtLink href="https://openai.com/index/how-we-built-intelligent-ui/">went with an MDX-like format</ExtLink> and their own
          component library: the model gets nouns, like cards, lists and buttons, and fills them in.
        </p>
        <p>
          Nouns get you a page. An app also needs verbs: a list you reorder by dragging or from the keyboard, a menu that closes on Escape, a button that waits for your OK
          before it books. <ExtLink href="https://ui-sdk.dev">UI SDK</ExtLink> already does those well. Jot hands them to the agent as traits it can stack:{" "}
          <code>list @stays +sortable +typeahead +roving</code>.
        </p>
        <p>
          It's terse, so it's cheaper to write.
          {h ? (
            <>
              {" "}
              In <Link to="/bench">the benchmark</Link> it takes <strong className="num">{pct(h.saved)} fewer tokens</strong> than the same widgets in hand-written JSX.
            </>
          ) : null}{" "}
          Every prefix renders, so you watch the widget build while it streams. It compiles to native widgets: gpui on the Mac, SwiftUI on the iPhone, and the web.
        </p>
        <p>When the vocabulary runs out, the agent drops into a language it already knows: CSS, sandboxed JS, WGSL shaders, Vega-Lite charts.</p>
      </div>
      {standalone ? (
        <p className="why-next">
          <Btn render={<Link to="/" />}>
            <Icon name="play" size={14} />
            <span>Watch one stream</span>
          </Btn>
          <Btn render={<Link to="/spec" />}>
            <Icon name="book" size={14} />
            <span>Read the spec</span>
          </Btn>
          <Btn render={<Link to="/integrate" />}>
            <Icon name="layers" size={14} />
            <span>Use it</span>
          </Btn>
        </p>
      ) : null}
    </article>
  )
}
