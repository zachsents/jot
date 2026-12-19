// The overview: why Jot exists, the token comparison, then an example streaming token by token next to its
// live render. ?ex=<id> picks the example.
import { Link, createFileRoute, useHydrated } from "@tanstack/react-router"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { useState } from "react"
import { SplitView } from "../components/split-view"
import { TokenHeadline, tokenBasis } from "../components/tokens"
import { Icon } from "../components/ui"
import { Why } from "../components/why"
import { SITE_EXAMPLES } from "../lib/examples"
import { useReady } from "../lib/ready"
import { useResults } from "../lib/results"
import { seo } from "../lib/seo"

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { ex?: string } =>
    typeof s.ex === "string" && SITE_EXAMPLES.some((e) => e.id === s.ex) ? { ex: s.ex } : {},
  head: () => seo({ title: "Jot: you jot, it renders", path: "/" }),
  component: Home,
})

function Tokens() {
  const results = useResults()
  const grid = <TokenHeadline results={results} layout="row" compact />
  if (!results?.aggregate?.claude || typeof results.aggregate.claude.jot !== "number") return null
  const { n, tokenizer } = tokenBasis(results)
  return (
    <section className="tokens-band" aria-labelledby="tok-h">
      <div className="band-head">
        <h2 id="tok-h">Tokens to write the same widget</h2>
        <Link className="band-link" to="/bench">
          All {n} widgets, rendered <Icon name="arrow-right" size={13} />
        </Link>
      </div>
      {grid}
      <p className="fine">
        Total across the {n} benchmark widgets, counted by the {tokenizer}. The JSX is hand-written; Intelligent UI is reconstructed from OpenAI's article.
      </p>
    </section>
  )
}

function Home() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  // the prerendered page is the first example's: the URL's pick shows once the page is live, so the
  // first client render matches the server's HTML
  const hydrated = useHydrated()
  const ex = SITE_EXAMPLES.find((e) => e.id === (hydrated ? search.ex : undefined)) ?? SITE_EXAMPLES[0]
  const [drawn, setDrawn] = useState(false)
  useReady(drawn || !ex)

  const pick = (id: string | null) => {
    if (id && id !== ex?.id) void navigate({ search: { ex: id }, replace: true, resetScroll: false })
  }

  return (
    <div className="page page-landing">
      <Why />
      <Tokens />
      <Tabs className="demo" value={ex?.id ?? null} onValueChange={pick} render={<section aria-label="Examples" />}>
        <div className="demo-head">
          <TabsList className="ex-picker" aria-label="Example">
            {SITE_EXAMPLES.map((e) => (
              <TabsTab key={e.id} className="tab" value={e.id} data-id={e.id}>
                {e.title}
              </TabsTab>
            ))}
          </TabsList>
          <p className="ex-blurb">{ex ? ex.blurb : "No examples yet."}</p>
        </div>
        {ex ? (
          <TabsPanel className="demo-panel" value={ex.id}>
            <SplitView example={ex} onDrawn={() => setDrawn(true)} />
          </TabsPanel>
        ) : null}
      </Tabs>
    </div>
  )
}
