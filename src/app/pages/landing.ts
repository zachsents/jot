// The landing page: why Jot exists, the token comparison, then an example streaming token by token next to
// its live render.
import { SITE_EXAMPLES, type SiteExample } from "../examples"
import { SplitView } from "../split"
import { tokenBasis, tokenHeadline } from "../tokens"
import { $, esc, ic } from "../ui"
import { whyHTML } from "./why"

export let view: SplitView | null = null

function tokensHTML() {
  const grid = tokenHeadline(undefined, { layout: "row", compact: true })
  if (!grid) return ""
  const { n, tokenizer } = tokenBasis()
  return `<section class="tokens-band" aria-labelledby="tok-h">
    <div class="band-head">
      <h2 id="tok-h">Tokens to write the same widget</h2>
      <a class="band-link" href="#/bench">All ${n} widgets, rendered ${ic("arrow-right", 13)}</a>
    </div>
    ${grid}
    <p class="fine">Total across the ${n} benchmark widgets, counted by the ${tokenizer}. The JSX is hand-written; Intelligent UI is reconstructed from OpenAI's article.</p>
  </section>`
}

export function mount(el: HTMLElement, sub?: string) {
  el.innerHTML = `<div class="page page-landing">
    ${whyHTML({ number: false })}
    ${tokensHTML()}
    <section class="demo" aria-label="Examples">
      <div class="demo-head">
        <div class="ex-picker" role="tablist" aria-label="Example"></div>
        <p class="ex-blurb"></p>
      </div>
      <div class="demo-split"></div>
    </section>
  </div>`
  const picker = $(".ex-picker", el)
  const sv = new SplitView($(".demo-split", el))
  view = sv
  picker.innerHTML = SITE_EXAMPLES.map(
    (e) => `<button type="button" class="tab" role="tab" data-id="${esc(e.id)}" aria-selected="false" tabindex="-1">${esc(e.title)}</button>`,
  ).join("")

  let current: SiteExample | undefined
  const select = (id: string, focus = false) => {
    const ex = SITE_EXAMPLES.find((e) => e.id === id) ?? SITE_EXAMPLES[0]
    if (!ex) return
    current = ex
    for (const t of picker.querySelectorAll<HTMLElement>(".tab")) {
      const on = t.dataset.id === ex.id
      t.setAttribute("aria-selected", String(on))
      t.tabIndex = on ? 0 : -1
      if (on && focus) t.focus()
    }
    $(".ex-blurb", el).textContent = ex.blurb
    sv.load(ex)
    // the URL names the example once you pick one (replaceState: the router doesn't hear it)
    if (location.hash.includes("ex=") || ex.id !== SITE_EXAMPLES[0].id) history.replaceState(null, "", `#/?ex=${ex.id}`)
  }
  picker.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>(".tab")
    if (t) select(t.dataset.id!)
  })
  picker.addEventListener("keydown", (e) => {
    const list = [...picker.querySelectorAll<HTMLElement>(".tab")]
    const i = list.findIndex((t) => t.dataset.id === current?.id)
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : -1
    if (next >= 0 && next < list.length) {
      e.preventDefault()
      select(list[next].dataset.id!, true)
    }
  })
  const want = /ex=([\w-]+)/.exec(sub ?? "")?.[1]
  select(want ?? SITE_EXAMPLES[0]?.id ?? "")
  if (!SITE_EXAMPLES.length) $(".ex-blurb", el).textContent = "No examples yet."
  return () => {
    sv.destroy()
    if (view === sv) view = null
  }
}
