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
          Jot is a UI language for agents that generate interactive widgets in chat.
          OpenAI uses <ExtLink href="https://openai.com/index/how-we-built-intelligent-ui/">an MDX-like format</ExtLink> with its own component library. The model fills in components such as cards, lists and buttons.
        </p>
        <p>
          In Jot, an agent can combine <ExtLink href="https://ui-sdk.dev">UI SDK</ExtLink> behaviors as traits on one component. For example, a menu can close on Escape. A button can require your approval before it confirms a reservation.
          Drag a row or use the keyboard to reorder this list. It supports typeahead and arrow keys:{" "}
          <code>list @stays +sortable +typeahead +roving</code>.
        </p>
        <p>
          Jot uses a compact syntax to reduce token costs.
          {h ? (
            <>
              {" "}
              In <Link to="/bench">the benchmark</Link>, Jot used <strong className="num">{pct(h.saved)} fewer tokens</strong> than hand-written JSX for the same widgets.
            </>
          ) : null}{" "}
          The renderer displays each prefix of the stream as it arrives. Jot compiles to native widgets for the web, gpui on Mac and SwiftUI on iPhone.
        </p>
        <p>For features outside the Jot vocabulary, agents can use CSS, sandboxed JS, WGSL shaders or Vega-Lite charts.</p>
      </div>
      {standalone ? (
        <p className="why-next">
          <Btn render={<Link to="/" />}>
            <Icon name="play" size={14} />
            <span>View a live stream</span>
          </Btn>
          <Btn render={<Link to="/spec" />}>
            <Icon name="book" size={14} />
            <span>Read the spec</span>
          </Btn>
          <Btn render={<Link to="/integrate" />}>
            <Icon name="layers" size={14} />
            <span>Integrate Jot</span>
          </Btn>
        </p>
      ) : null}
    </article>
  )
}
