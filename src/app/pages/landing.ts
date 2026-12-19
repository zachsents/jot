// The landing page: why Jot exists, then an example streaming token by token into the split view.
import { SITE_EXAMPLES, type SiteExample } from "../examples"
import { getResults, scenario } from "../results"
import { SplitView } from "../split"
import { $, esc, ic, num, pct } from "../ui"
import { whyHTML } from "./why"

export let view: SplitView | null = null

export function mount(el: HTMLElement, sub?: string) {
  el.innerHTML = `<div class="page page-landing">
    ${whyHTML()}
    <section class="demo" aria-label="Examples">
      <div class="demo-head">
        <div class="ex-picker" role="tablist" aria-label="Example"></div>
        <p class="ex-blurb"></p>
      </div>
      <div class="demo-split"></div>
    </section>
  </div>`
  const picker = $(".ex-picker", el)
  const sv = new SplitView($(".demo-split", el), { mode: "replay", asideTitle: "Tokens", asideDot: "dot-tok" })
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
    paintTokens(sv.aside, ex)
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

function bar(label: string, v: number | undefined, max: number, cls: string) {
  if (typeof v !== "number") return ""
  return `<div class="bar-row"><span class="bar-label">${label}</span><div class="bar-track"><div class="bar ${cls}" style="width:${Math.max(1, (v / max) * 100)}%"></div></div><span class="bar-num">${num(v)}</span></div>`
}

function paintTokens(host: HTMLElement, ex: SiteExample) {
  const r = getResults()
  const s = scenario(ex.id)
  const t = s?.tokens?.claude
  if (!r || !t || typeof t.jot !== "number") {
    host.innerHTML = `<p class="empty">Not measured yet for this example. ${r ? "" : "The benchmark hasn't written its results. "}<a href="#/bench">Bench</a> lists what is.</p>`
    return
  }
  const max = Math.max(t.jot ?? 0, t.jsx ?? 0, t.a2ui ?? 0)
  const o = s?.tokens?.o200k
  host.innerHTML = `<div class="tok-now">
      <div class="tok-title">${esc(ex.title)}, the same widget three ways</div>
      ${bar("Jot", t.jot, max, "b-jot")}
      ${bar("JSX", t.jsx, max, "b-jsx")}
      ${bar("A2UI JSON", t.a2ui, max, "b-a2ui")}
      <div class="savings">${t.jsx ? `<span><b>${pct(1 - t.jot / t.jsx)}</b> fewer than JSX</span>` : ""}${t.a2ui ? `<span><b>${pct(1 - t.jot / t.a2ui)}</b> fewer than A2UI</span>` : ""}</div>
    </div>
    <p class="fine">${esc(r.tokenizers?.claude?.label ?? "Claude tokenizer")}.${o?.jot ? ` o200k cross-check: ${num(o.jot)} · ${num(o.jsx)} · ${num(o.a2ui)}.` : ""} The JSX is hand-written. <a href="#/bench">All scenarios ${ic("arrow-right", 12)}</a></p>`
}
