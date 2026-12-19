// Integrate: docs/INTEGRATE.md, rendered like the spec, with a copy button on every code block.
import doc from "../../../docs/INTEGRATE.md?raw"
import { markdown } from "../markdown"
import { REPO, esc, ic, iconBtn, setIconBtn } from "../ui"

export function mount(el: HTMLElement, sub?: string) {
  const { html, headings } = markdown(doc)
  const toc = headings.filter((h) => h.level === 2 || h.level === 3)
  el.innerHTML = `<div class="page page-spec page-integrate">
    <aside class="spec-toc" aria-label="On this page">
      <div class="toc-title">On this page</div>
      ${toc.map((h) => `<a href="#/integrate?h=${h.id}" data-anchor="${h.id}" class="toc-l${h.level}">${esc(h.text)}</a>`).join("")}
      <a class="toc-src" href="${REPO}/blob/main/docs/INTEGRATE.md" target="_blank" rel="noopener noreferrer">${ic("github", 14)}<span>INTEGRATE.md on GitHub</span></a>
    </aside>
    <article class="md">${html}</article>
  </div>`
  const article = el.querySelector(".md")!
  // the spec lives on this site: link to its page instead of GitHub
  for (const a of article.querySelectorAll<HTMLAnchorElement>('a[href$="/docs/SPEC.md"]')) {
    a.href = "#/spec"
    a.removeAttribute("target")
    a.removeAttribute("rel")
  }
  // each code block gets a head: its language and a copy button, above the code instead of over it
  for (const block of article.querySelectorAll<HTMLElement>(".md-code")) {
    const lang = block.querySelector(".md-lang")
    const head = document.createElement("div")
    head.className = "md-code-head"
    if (lang) head.append(lang)
    head.insertAdjacentHTML("beforeend", iconBtn({ icon: "copy", label: "Copy", cls: "sm ghost copy-btn", size: 14 }))
    block.prepend(head)
  }
  const timers = new Set<number>()
  const go = (id: string, smooth = true) => {
    const t = document.getElementById(id)
    if (!t) return
    t.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" })
    history.replaceState(null, "", `#/integrate?h=${id}`)
  }
  el.firstElementChild!.addEventListener("click", (e) => {
    const target = e.target as HTMLElement
    const copy = target.closest<HTMLElement>(".copy-btn")
    if (copy) {
      const code = copy.closest(".md-code")?.querySelector("pre")?.textContent ?? ""
      void navigator.clipboard?.writeText(code).then(
        () => {
          setIconBtn(copy, "check", "Copied", 14)
          const t = window.setTimeout(() => setIconBtn(copy, "copy", "Copy", 14), 1600)
          timers.add(t)
        },
        () => setIconBtn(copy, "copy", "Couldn't copy: select the text instead", 14),
      )
      return
    }
    const a = target.closest<HTMLElement>("[data-anchor]")
    if (!a) return
    e.preventDefault()
    go(a.dataset.anchor!)
  })
  const want = /h=([\w-]+)/.exec(sub ?? "")?.[1]
  if (want) requestAnimationFrame(() => go(want, false))
  return () => timers.forEach((t) => clearTimeout(t))
}
