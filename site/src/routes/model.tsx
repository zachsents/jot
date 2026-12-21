// /model: the small models that write Jot (jot-2b, jot-0.8b): a live demo running one in the browser, the
// eval against Claude Sonnet 5.5 (where they lose included), side-by-sides from the test set, and how to run them.
import { createFileRoute } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { CopyButton } from "../components/copy-button"
import { ModelDemo } from "../components/model-demo"
import { ExtLink, Icon } from "../components/ui"
import { REPO, ms } from "../lib/format"
import { DATA_STEPS, HF, QUALITY, SIDE_BY_SIDE, SPEED, SYSTEM_LINE } from "../lib/model"
import { useReady } from "../lib/ready"
import { seo } from "../lib/seo"

export const Route = createFileRoute("/model")({
  head: () =>
    seo({
      title: "Model · Jot",
      path: "/model",
      description: "jot-2b and jot-0.8b: small open models that write Jot from a prompt, fine-tuned from Qwen3.5. Their eval against Claude Sonnet 5.5, and a demo that runs one in your browser.",
    }),
  component: ModelPage,
})

function Section({ id, title, lede, children }: { id: string; title: string; lede?: ReactNode; children: ReactNode }) {
  return (
    <section className="bench-sec" id={id} aria-labelledby={`${id}-h`}>
      <div className="sec-head">
        <h2 id={`${id}-h`}>{title}</h2>
        {lede ? <p>{lede}</p> : null}
      </div>
      {children}
    </section>
  )
}

function Code({ lang, text }: { lang: string; text: string }) {
  return (
    <div className="md-code">
      <div className="md-code-head">
        <span className="md-lang">{lang}</span>
        <CopyButton text={text} />
      </div>
      <pre className="code-block">{text}</pre>
    </div>
  )
}

const pc = (n: number) => `${n.toFixed(1)}%`

function Quality() {
  return (
    <div className="table-box">
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Model</th>
            <th scope="col" className="n">Compiles</th>
            <th scope="col" className="n">Passes Jot's checker</th>
            <th scope="col" className="n">Judge score (of 5)</th>
            <th scope="col" className="n">Judge gives 4 or 5</th>
            <th scope="col" className="n">Side by side vs Sonnet: wins or ties</th>
          </tr>
        </thead>
        <tbody>
          {QUALITY.map((q) => (
            <tr key={q.name}>
              <th scope="row">{q.link ? <ExtLink href={q.link}>{q.name}</ExtLink> : q.name}</th>
              <td className="n">{pc(q.compiles)}</td>
              <td className="n">{pc(q.valid)}</td>
              <td className="n">{q.judgeMean.toFixed(2)}</td>
              <td className="n">{pc(q.judge4plus)}</td>
              <td className="n">
                {q.winOrTie === undefined ? (
                  <span className="dim">–</span>
                ) : (
                  <>
                    <span className="t1">{pc(q.winOrTie)}</span>
                    <span className="t2">
                      {q.wins} won, {q.ties} tied, {q.losses} lost
                    </span>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Speed() {
  return (
    <div className="table-box">
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Model</th>
            <th scope="col">Where</th>
            <th scope="col" className="n">First token</th>
            <th scope="col" className="n">First drawn line</th>
            <th scope="col" className="n">Whole widget</th>
            <th scope="col" className="n">Tokens/s</th>
          </tr>
        </thead>
        <tbody>
          {SPEED.map((s) => (
            <tr key={s.name + s.where}>
              <th scope="row">{s.name}</th>
              <td>{s.where}</td>
              <td className="n">{ms(s.firstToken)}</td>
              <td className="n">{s.estimated ? `about ${ms(s.firstLine)}` : ms(s.firstLine)}</td>
              <td className="n">{ms(s.whole)}</td>
              <td className="n">{s.tokS}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SideBySides() {
  return (
    <div className="md-sbs">
      {SIDE_BY_SIDE.map((s) => (
        <figure key={s.id} className="md-sbs-fig" data-verdict={s.verdict}>
          <div className="md-sbs-img">
            <img src={`/model/${s.id}.jpg`} width={s.w} height={s.h} decoding="async" alt={`${s.brief}: Claude Sonnet 5.5's widget on the left, jot-2b's on the right`} />
          </div>
          <figcaption>
            <span className={`sup ${s.verdict === "student" ? "sup-native" : "sup-unsupported"}`}>{s.verdict === "student" ? "jot-2b better" : "Sonnet better"}</span>
            <span>{s.brief}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  )
}

const PROMPT = `<|im_start|>system
${SYSTEM_LINE}<|im_end|>
<|im_start|>user
my todo list for this week, let me check things off and see what's overdue

@tasks (12 rows)
{"id":"t1","title":"Renew passport","due":"2026-12-16","done":false}
{"id":"t2","title":"Book dentist","due":"2026-12-22","done":true}
{"id":"t3","title":"Send invoices","due":"2026-12-19","done":false}<|im_end|>
<|im_start|>assistant
`

const SERVE = `llama-server -hf zachsents/jot-2b:Q8_0 -c 4096 --port 8090`
const VIEW = `npx -y -p github:zachsents/jot jot serve widget.jot`

const TOC = [
  ["m-try", "Try it"],
  ["m-results", "Results"],
  ["m-race", "Race"],
  ["m-sbs", "Side by side"],
  ["m-run", "Run it"],
  ["m-made", "How it was made"],
] as const

function ModelPage() {
  useReady()
  return (
    <div className="page page-bench page-model">
      <header className="page-head">
        <div>
          <h1>Model</h1>
          <p className="lede">
            Two small open models that write Jot from a short request: <ExtLink href={HF.big}>jot-2b</ExtLink> and <ExtLink href={HF.small}>jot-0.8b</ExtLink>. They're Qwen3.5 fine-tuned on 19,804 widgets
            Claude wrote, and they run on your own machine, or in this tab.
          </p>
        </div>
        <nav className="toc" aria-label="Sections">
          {TOC.map(([id, t]) => (
            <a key={id} href={`#${id}`}>
              {t}
            </a>
          ))}
        </nav>
      </header>

      <Section
        id="m-try"
        title="Try it in your browser"
        lede="The model runs here, in this tab, with llama.cpp compiled to wasm (on WebGPU where your browser has it). Nothing goes to a server. The first run downloads the model from Hugging Face."
      >
        <ModelDemo />
      </Section>

      <Section id="m-results" title="Results" lede="300 held-out test requests, against Claude Sonnet 5.5 with Jot's own system prompt.">
        <Quality />
        <p className="fine">
          Every answer goes through Jot's checker, is drawn in a browser, and gets a 1 to 5 score from a judge (Claude Sonnet 5.5, looking at the screenshot and the source). Then Claude Opus 5.5 sees both widgets for the same request,
          in random order, and picks the better one or calls a tie.
        </p>
        <p className="md-loses">
          <b>Where it loses:</b> side by side, Sonnet's widget is still preferred 53% of the time over jot-2b's, and 64% over jot-0.8b's. jot-2b does best on requests that come with data (56% wins or ties) and worse on the rest (42%).
          The small models pass the checker more often, since they only ever saw widgets that passed it, but they lose on design: on jot-2b's low scores the judge's most common complaints are sections left empty or missing, and
          data bound wrong or ignored.
        </p>
        <h3 className="md-h3">Speed</h3>
        <Speed />
        <p className="fine">
          One request at a time, the way an app calls it; medians over 30 test requests. On a GPU, jot-2b writes a whole widget about 5× faster than the API. On a Mac, it starts drawing sooner but finishes later, so jot-0.8b is
          the one to use there.
        </p>
      </Section>

      <Section id="m-race" title="Race" lede="The same request sent to both at the same instant, each streaming into Jot's renderer in real time. A timer stops when its widget is fully drawn. Recorded with the earlier version (v3) of both models.">
        <figure className="md-video">
          <video src="/model/race.mp4" poster="/model/race-poster.jpg" width={1920} height={1080} controls muted playsInline preload="metadata" />
          <figcaption>
            <span>
              Three prompts with jot-2b on an A100 (vLLM): 2.9 s vs 9.8 s, 1.1 s vs 3.6 s, 2.2 s vs 8.2 s against Claude Sonnet 5.5. Then jot-0.8b on an M4 Mac mini (llama.cpp): 10.1 s vs 9.7 s, and Sonnet's table is the
              better one. One take each, prompts fixed before any run.
            </span>
            <span className="dim">
              These three A100 prompts went jot-2b's way: two of Sonnet's widgets draw empty because it indented its sample data wrong. Across the 300 test requests, Sonnet's widget was preferred 63% of the time over v3's (53% over the current jot-2b).
            </span>
          </figcaption>
        </figure>
      </Section>

      <Section id="m-sbs" title="Side by side" lede="Eight test requests picked at random, in the same mix of verdicts as the whole test set: Sonnet's widget on the left, jot-2b's on the right.">
        <SideBySides />
      </Section>

      <Section id="m-run" title="Run it">
        <div className="md-run-grid">
          <div>
            <p className="md-p">
              Weights on Hugging Face: <ExtLink href={HF.big}>zachsents/jot-2b</ExtLink> (bf16 safetensors for transformers and vLLM, and a Q8_0 GGUF for llama.cpp) and <ExtLink href={HF.small}>zachsents/jot-0.8b</ExtLink> (Q8_0 GGUF).
              Apache-2.0, like the Qwen models they come from. With llama.cpp (a build that knows Qwen3.5):
            </p>
            <Code lang="sh" text={SERVE} />
            <p className="md-p">
              Send the raw prompt below to <code>/completion</code> with <code>temperature: 0</code> and stop at <code>{"<|im_end|>"}</code>. The data part is optional: one block per collection, its first three rows as JSON. The
              answer is plain Jot. To see it, save it as <code>widget.jot</code> and run Jot's live preview, or hand it to the <code>render</code> tool of <ExtLink href={`${REPO}#readme`}>jot-mcp</ExtLink>.
            </p>
            <Code lang="sh" text={VIEW} />
          </div>
          <Code lang="prompt" text={PROMPT} />
        </div>
      </Section>

      <Section id="m-made" title="How it was made">
        <p className="md-p">
          Claude Haiku 5.5 wrote UI requests across many kinds of widget, domain and size, some with data. Claude Opus 5.5 answered each with Jot's own prompt, then Sonnet 5.5 for a later round aimed at where jot-2b fell short (mostly data). Every
          answer went through Jot's checker, a render in headless Chrome and a judge; anything that failed or scored 3 or less went back with what was wrong. Only widgets that passed everything and scored 4 or 5 were kept: 19,804
          from 32,641 answers, about 15.9M tokens. Then a full fine-tune of each model on one A100, 2 epochs (63 minutes for the 2B).
        </p>
        <p className="md-p">
          More data helped most. jot-2b's judge score and side-by-side share went {DATA_STEPS.map((d) => `${d.judgeMean.toFixed(2)} and ${d.winOrTie}% at ${d.samples.toLocaleString("en-US")} samples`).join(", then ")}. The last step
          is the aimed round, and most of its gain is on requests with data.
        </p>
        <p className="fine">
          <ExtLink href={HF.big}>
            The model card <Icon name="arrow-right" size={12} />
          </ExtLink>{" "}
          has the full numbers and the training details.
        </p>
      </Section>
    </div>
  )
}
