// The spec: docs/SPEC.md, rendered, with a table of contents.
import spec from "../../../docs/SPEC.md?raw"
import { markdown } from "../markdown"
import { REPO, esc, ic } from "../ui"

export function mount(el: HTMLElement, sub?: string) {
  const { html, headings } = markdown(spec)
  const toc = headings.filter((h) => h.level === 2)
  el.innerHTML = `<div class="page page-spec">
    <aside class="spec-toc" aria-label="On this page">
      <div class="toc-title">On this page</div>
      ${toc.map((h) => `<a href="#/spec?h=${h.id}" data-anchor="${h.id}">${esc(h.text)}</a>`).join("")}
      <a class="toc-src" href="${REPO}/blob/main/docs/SPEC.md" target="_blank" rel="noopener noreferrer">${ic("github", 14)}<span>SPEC.md on GitHub</span></a>
    </aside>
    <article class="md">${html}</article>
  </div>`
  const go = (id: string, smooth = true) => {
    const t = document.getElementById(id)
    if (!t) return
    t.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" })
    history.replaceState(null, "", `#/spec?h=${id}`)
  }
  el.firstElementChild!.addEventListener("click", (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>("[data-anchor]")
    if (!a) return
    e.preventDefault()
    go(a.dataset.anchor!)
  })
  const want = /h=([\w-]+)/.exec(sub ?? "")?.[1]
  if (want) requestAnimationFrame(() => go(want, false))
  return () => {}
}
