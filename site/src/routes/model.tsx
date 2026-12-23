// /model: the small models that write Jot (jot-2b, jot-0.8b): a live demo running one in the browser, the
// eval against Claude Sonnet 5.5 (where they lose included), side-by-sides from the test set, and how to run them.
import { Link, createFileRoute } from "@tanstack/react-router"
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
      title: "Models · Jot",
      path: "/model",
      description: "Run jot-2b or jot-0.8b in your browser. These small open Qwen3.5 fine-tunes generate Jot from a prompt. Compare results with Claude Sonnet 5.5.",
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
            <th scope="col" className="n">Score of 4 or 5</th>
            <th scope="col" className="n">Wins or ties against Sonnet</th>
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
            <th scope="col">Environment</th>
            <th scope="col" className="n">First token</th>
            <th scope="col" className="n">First rendered line</th>
            <th scope="col" className="n">Complete widget</th>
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
  ["m-try", "Browser demo"],
  ["m-results", "Results"],
  ["m-race", "Speed test"],
  ["m-sbs", "Side by side"],
  ["m-run", "Local setup"],
  ["m-made", "Training data and method"],
] as const

function ModelPage() {
  useReady()
  return (
    <div className="page page-bench page-model">
      <header className="page-head">
        <div>
          <h1>Jot models</h1>
          <p className="lede">
            <ExtLink href={HF.big}>jot-2b</ExtLink> and <ExtLink href={HF.small}>jot-0.8b</ExtLink> are small open models that generate Jot from a short prompt.
            We fine-tuned Qwen3.5 on 19,804 widgets that Claude generated. You can run either model locally or in this tab, or call jot-2b through the <Link to="/model/api">hosted API</Link>.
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
        title="Run a model in your browser"
        lede="On the first run, your browser downloads the model from Hugging Face. Inference runs in this tab with a wasm build of llama.cpp. It uses WebGPU when available. Your prompt and the output stay in your browser."
      >
        <ModelDemo />
      </Section>

      <Section id="m-results" title="Results" lede="We compared both models with Claude Sonnet 5.5 on 300 held-out requests. Sonnet used the Jot system prompt.">
        <Quality />
        <p className="fine">
          Jot checked each response. A browser rendered each widget. Claude Sonnet 5.5 scored each widget from 1 to 5 based on its screenshot and source.
          For each request, we sent both widgets to Claude Opus 5.5 in random order. Opus returned a winner or a tie.
        </p>
        <p className="md-loses">
          <b>Design results:</b> Sonnet won 53% of comparisons against jot-2b and 64% against jot-0.8b. The jot-2b win or tie rate was 56% for requests with data and 42% for other requests.
          The small models passed the checker more often because the training set contained only widgets that passed. Design issues reduced their scores.
          Low scores for jot-2b usually reflected empty or missing sections, incorrect data bindings or unused data.
        </p>
        <h3 className="md-h3">Speed</h3>
        <Speed />
        <p className="fine">
          The table shows medians for 30 requests. We sent one request at a time, as an app does. On a GPU, jot-2b generated a complete widget about 5× faster than the API.
          On a Mac, the first line appeared sooner with jot-2b, but the full widget took longer. Use jot-0.8b on a Mac.
        </p>
      </Section>

      <Section id="m-race" title="Speed test" lede="We sent the same request to both models at the same time. Jot rendered both streams in real time. Each timer stopped when Jot finished the widget. The video shows the earlier version (v3) of both Jot models.">
        <figure className="md-video">
          <video src="/model/race.mp4" poster="/model/race-poster.jpg" width={1920} height={1080} controls muted playsInline preload="metadata" />
          <figcaption>
            <span>
              We chose the prompts before the test and recorded each run once. On an A100 with vLLM, jot-2b ran against Claude Sonnet 5.5 on three prompts.
              Times: 2.9 s vs 9.8 s, 1.1 s vs 3.6 s, 2.2 s vs 8.2 s. On an M4 Mac mini with llama.cpp, jot-0.8b took 10.1 s vs 9.7 s for Sonnet. Sonnet produced the better table.
            </span>
            <span className="dim">
              The three A100 prompts favored jot-2b. Two Sonnet widgets were empty because the sample data had incorrect indentation. Across 300 test requests, Sonnet won 63% of comparisons against v3 and 53% against the current jot-2b.
            </span>
          </figcaption>
        </figure>
      </Section>

      <Section id="m-sbs" title="Side by side" lede="We selected eight requests at random in proportion to the verdicts in the full test set. Each pair shows Sonnet on the left and jot-2b on the right.">
        <SideBySides />
      </Section>

      <Section id="m-run" title="Local setup">
        <div className="md-run-grid">
          <div>
            <p className="md-p">
              Download a Q8_0 GGUF for llama.cpp from <ExtLink href={HF.big}>zachsents/jot-2b</ExtLink> or <ExtLink href={HF.small}>zachsents/jot-0.8b</ExtLink> on Hugging Face. The jot-2b repo also includes bf16 safetensors for transformers and vLLM.
              Both models use Apache-2.0, like the original Qwen models. Start the server with a llama.cpp build that supports Qwen3.5:
            </p>
            <Code lang="sh" text={SERVE} />
            <p className="md-p">
              Send the raw prompt to <code>/completion</code> with <code>temperature: 0</code>. Stop at <code>{"<|im_end|>"}</code>. Data is optional. For each collection, include one block with the first three rows as JSON.
              The response contains plain Jot. Save it as <code>widget.jot</code>. Run this command for a live preview. Alternatively, pass it to the <code>render</code> tool in <ExtLink href={`${REPO}#readme`}>jot-mcp</ExtLink>.
            </p>
            <Code lang="sh" text={VIEW} />
          </div>
          <Code lang="prompt" text={PROMPT} />
        </div>
      </Section>

      <Section id="m-made" title="Training data and method">
        <p className="md-p">
          Claude Haiku 5.5 generated requests for widgets of different types and sizes across many domains. Some requests included data. Claude Opus 5.5 generated the responses with the Jot prompt. A later round with Sonnet 5.5 targeted common jot-2b errors, mainly with data.
        </p>
        <p className="md-p">
          We checked each response with Jot and rendered each widget in headless Chrome. A judge scored each widget. For failures or scores of 3 or less, we returned the response with an error report.
        </p>
        <p className="md-p">
          We kept widgets that passed all checks and scored 4 or 5. This gave us 19,804 widgets from 32,641 responses, or about 15.9M tokens. We ran a full fine-tune of each model on one A100 for 2 epochs (63 minutes for the 2B).
        </p>
        <p className="md-p">
          More training data produced the largest gains for jot-2b. These results show the mean score and the win or tie rate at each dataset size:
        </p>
        <ul className="md-p">
          {DATA_STEPS.map((d) => (
            <li key={d.samples}>{d.samples.toLocaleString("en-US")} samples: {d.judgeMean.toFixed(2)} and {d.winOrTie}%</li>
          ))}
        </ul>
        <p className="md-p">
          The last round targeted common errors. Most of the gain came from requests with data.
        </p>
        <p className="fine">
          <ExtLink href={HF.big}>
            The model card <Icon name="arrow-right" size={12} />
          </ExtLink>{" "}
          lists all results and training details.
        </p>
      </Section>
    </div>
  )
}
