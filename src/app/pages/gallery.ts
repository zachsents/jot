// The gallery: every component and behavior, one live tile per block of src/gallery/*.jot. A file is blocks
// separated by `// --- name: one-line caption` lines. New files show up on their own (a glob import).
// A block that throws draws an error card in its tile; it never breaks the page.
import { compile } from "../../lang/compile"
import { WebRenderer } from "../../render/web"
import { highlightShorthand } from "../highlight"
import { inline } from "../markdown"
import { Outbox } from "../outbox"
import { $, $$, esc, ic, iconBtn, setIconBtn } from "../ui"

export interface Block {
  family: string
  name: string
  caption: string
  source: string
  index: number
}

const files = import.meta.glob<string>("../../gallery/*.jot", { query: "?raw", import: "default", eager: true })

export function parseGallery(family: string, text: string): Block[] {
  const out: Block[] = []
  let cur: Block | null = null
  const lines: string[] = []
  const flush = () => {
    if (cur) {
      // trim blank lines at both ends, keep the block's own indentation
      while (lines.length && !lines[0].trim()) lines.shift()
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
      cur.source = lines.join("\n")
      out.push(cur)
    }
    lines.length = 0
  }
  for (const line of text.split("\n")) {
    const m = /^\s*\/\/\s*---+\s*(.*?)\s*$/.exec(line)
    if (m) {
      flush()
      const head = m[1].replace(/\s*-+\s*$/, "")
      const i = head.indexOf(":")
      cur = { family, name: (i < 0 ? head : head.slice(0, i)).trim() || "untitled", caption: i < 0 ? "" : head.slice(i + 1).trim(), source: "", index: out.length }
      continue
    }
    if (cur) lines.push(line)
  }
  flush()
  return out
}

export function allBlocks(): Block[] {
  return Object.entries(files)
    .map(([path, text]) => ({ family: path.split("/").pop()!.replace(/\.jot$/, ""), text }))
    .sort((a, b) => (a.family === "core" ? -1 : b.family === "core" ? 1 : a.family.localeCompare(b.family)))
    .flatMap(({ family, text }) => parseGallery(family, text))
}

/** a family's file name as words: element-traits → Element traits */
const label = (f: string) => f.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase())

interface Tile {
  block: Block
  el: HTMLElement
  renderer: WebRenderer | null
  outbox: Outbox
  state: "waiting" | "ok" | "thrown"
  escapeErrors: number
  error?: string
}

/** What the site check reads. */
export const galleryState = { blocks: 0, tiles: 0, rendered: 0, thrown: [] as { family: string; name: string; error: string }[], escapeErrors: [] as { family: string; name: string; message: string }[] }

export function mount(el: HTMLElement, sub?: string) {
  const blocks = allBlocks()
  const families = [...new Set(blocks.map((b) => b.family))]
  const params = new URLSearchParams((sub ?? "").replace(/^\?/, ""))
  let family = families.includes(params.get("family") ?? "") ? params.get("family")! : "all"
  let query = ""
  galleryState.blocks = blocks.length
  galleryState.tiles = 0
  galleryState.rendered = 0
  galleryState.thrown = []
  galleryState.escapeErrors = []

  el.innerHTML = `<div class="page page-gallery">
    <header class="page-head">
      <div>
        <h1>Gallery</h1>
        <p class="lede">Every component and behavior, each one live. Press, drag and type in them; what a tile would send the agent shows under it.</p>
      </div>
    </header>
    <div class="toolbar">
      <div class="chips-filter" role="radiogroup" aria-label="Family"></div>
      <label class="search"><span class="search-icon">${ic("search", 15)}</span><input type="search" placeholder="Search ${blocks.length} examples" aria-label="Search the gallery" autocomplete="off" spellcheck="false"></label>
      <span class="count" aria-live="polite"></span>
    </div>
    <div class="tiles" role="list"></div>
    <p class="empty gallery-empty" hidden></p>
  </div>`

  const chips = $(".chips-filter", el)
  const counts = new Map<string, number>()
  for (const b of blocks) counts.set(b.family, (counts.get(b.family) ?? 0) + 1)
  chips.innerHTML = ["all", ...families]
    .map(
      (f) =>
        `<button type="button" class="fchip" role="radio" data-f="${esc(f)}" aria-checked="${f === family}"><span>${f === "all" ? "All" : esc(label(f))}</span><span class="fchip-n">${f === "all" ? blocks.length : counts.get(f)}</span></button>`,
    )
    .join("")

  const grid = $(".tiles", el)
  const tiles: Tile[] = []
  let lastFamily = ""
  for (const block of blocks) {
    if (block.family !== lastFamily) {
      lastFamily = block.family
      const h = document.createElement("div")
      h.className = "fam-head"
      h.dataset.family = block.family
      h.setAttribute("role", "presentation")
      h.innerHTML = `<h2>${esc(label(block.family))}</h2><span>${counts.get(block.family)}</span>`
      grid.append(h)
    }
    tiles.push(makeTile(block, grid))
  }
  galleryState.tiles = tiles.length

  // draw tiles a few per frame so the page stays responsive
  let i = 0
  let raf = 0
  const batch = () => {
    const t0 = performance.now()
    while (i < tiles.length && performance.now() - t0 < 24) renderTile(tiles[i++])
    if (i < tiles.length) raf = requestAnimationFrame(batch)
    else el.querySelector(".page-gallery")!.setAttribute("data-rendered", "1")
  }
  raf = requestAnimationFrame(batch)
  if (!tiles.length) el.querySelector(".page-gallery")!.setAttribute("data-rendered", "1")

  const apply = () => {
    const q = query.trim().toLowerCase()
    let shown = 0
    const famShown = new Map<string, number>()
    for (const t of tiles) {
      const b = t.block
      const ok = (family === "all" || b.family === family) && (!q || `${b.name} ${b.caption} ${b.family} ${b.source}`.toLowerCase().includes(q))
      t.el.hidden = !ok
      if (ok) {
        shown++
        famShown.set(b.family, (famShown.get(b.family) ?? 0) + 1)
      }
    }
    for (const h of $$(".fam-head", grid)) {
      const n = famShown.get(h.dataset.family!) ?? 0
      h.hidden = !n || family !== "all"
      h.querySelector("span")!.textContent = String(n)
    }
    for (const c of $$(".fchip", chips)) {
      c.setAttribute("aria-checked", String(c.dataset.f === family))
      c.tabIndex = c.dataset.f === family ? 0 : -1
    }
    $(".count", el).textContent = blocks.length ? `${shown} of ${blocks.length}` : ""
    const empty = $(".gallery-empty", el)
    empty.hidden = shown > 0
    empty.innerHTML = !blocks.length
      ? "No gallery files yet. Each family adds <code>src/gallery/&lt;family&gt;.jot</code>, and it shows up here."
      : `Nothing matches “${esc(query)}”.`
  }
  chips.addEventListener("click", (e) => {
    const c = (e.target as HTMLElement).closest<HTMLElement>(".fchip")
    if (!c) return
    family = c.dataset.f!
    history.replaceState(null, "", family === "all" ? "#/gallery" : `#/gallery?family=${encodeURIComponent(family)}`)
    apply()
  })
  chips.addEventListener("keydown", (e) => {
    const list = $$(".fchip", chips)
    const k = list.indexOf(document.activeElement as HTMLElement)
    const n = e.key === "ArrowRight" ? k + 1 : e.key === "ArrowLeft" ? k - 1 : -1
    if (k >= 0 && n >= 0 && n < list.length) {
      e.preventDefault()
      list[n].focus()
      list[n].click()
    }
  })
  const input = $<HTMLInputElement>(".search input", el)
  input.addEventListener("input", () => {
    query = input.value
    apply()
  })
  apply()

  const theme = () => tiles.forEach((t) => t.renderer?.onTheme())
  addEventListener("jot-theme", theme)
  return () => {
    cancelAnimationFrame(raf)
    removeEventListener("jot-theme", theme)
    for (const t of tiles) {
      t.outbox.clear()
      try {
        t.renderer?.destroy()
      } catch {}
    }
  }
}

function makeTile(block: Block, grid: HTMLElement): Tile {
  const el = document.createElement("article")
  el.className = "tile"
  el.setAttribute("role", "listitem")
  el.dataset.family = block.family
  el.dataset.name = block.name
  const id = `t-${block.family}-${block.index}`
  el.innerHTML = `
    <header class="tile-head">
      <div class="tile-title"><code class="tile-name">${esc(block.name)}</code><span class="tile-fam">${esc(label(block.family))}</span></div>
      <p class="tile-cap">${inline(block.caption)}</p>
    </header>
    <div class="tile-stage"><div class="tile-widget"></div></div>
    <footer class="tile-foot">
      <span class="tile-last" aria-live="polite"><span class="tile-last-text">No events yet</span></span>
      ${iconBtn({ icon: "inbox", label: "Show the events", cls: "sm ghost tile-ev-btn", size: 15, attrs: `aria-expanded="false" aria-controls="${id}-ev"` })}
      ${iconBtn({ icon: "code", label: "Show the source", cls: "sm ghost tile-src-btn", size: 15, attrs: `aria-expanded="false" aria-controls="${id}-src"` })}
    </footer>
    <div class="tile-panel tile-ev" id="${id}-ev" hidden></div>
    <pre class="tile-panel tile-src code-block" id="${id}-src" hidden></pre>`
  grid.append(el)
  const outbox = new Outbox($(".tile-ev", el), { compact: true, empty: "Nothing sent yet.", max: 12 })
  const tile: Tile = { block, el, renderer: null, outbox, state: "waiting", escapeErrors: 0 }
  const evBtn = $(".tile-ev-btn", el)
  const srcBtn = $(".tile-src-btn", el)
  const setPanel = (btn: HTMLElement, panel: HTMLElement, open: boolean, what: "events" | "source") => {
    panel.hidden = !open
    btn.setAttribute("aria-expanded", String(open))
    setIconBtn(btn, what === "events" ? "inbox" : "code", `${open ? "Hide" : "Show"} the ${what}`, 15)
    btn.classList.toggle("on", open)
  }
  evBtn.addEventListener("click", () => setPanel(evBtn, $(".tile-ev", el), !!$(".tile-ev", el).hidden, "events"))
  srcBtn.addEventListener("click", () => {
    const pre = $(".tile-src", el)
    if (!pre.innerHTML) pre.innerHTML = highlightShorthand(block.source).map((l) => `<span class="ln-t">${l || " "}</span>`).join("\n")
    setPanel(srcBtn, pre, !!pre.hidden, "source")
  })
  outbox.onChange = () => {
    const n = outbox.count
    const pend = outbox.pending[0]
    const last = $(".tile-last-text", el)
    if (pend) {
      last.innerHTML = `<code>?${esc(pend.ev.action)}</code> waits for approval`
      setPanel(evBtn, $(".tile-ev", el), true, "events")
    } else if (n) last.innerHTML = `${n} sent to the agent`
    else last.textContent = "No events yet"
    el.classList.toggle("has-events", n > 0)
  }
  return tile
}

function renderTile(t: Tile) {
  const host = $(".tile-widget", t.el)
  try {
    const c = compile(t.block.source)
    t.renderer = new WebRenderer(host, {
      emit: (ev) => t.outbox.event(ev),
      approve: (ev) => t.outbox.approve(ev),
      escapeError: (e) => {
        t.escapeErrors++
        t.outbox.error(e)
        galleryState.escapeErrors.push({ family: t.block.family, name: t.block.name, message: e.message })
      },
    })
    t.renderer.render(c.ir)
    t.state = "ok"
    galleryState.rendered++
  } catch (e) {
    t.state = "thrown"
    t.error = String((e as Error)?.message ?? e)
    galleryState.thrown.push({ family: t.block.family, name: t.block.name, error: t.error })
    try {
      t.renderer?.destroy()
    } catch {}
    t.renderer = null
    host.innerHTML = `<div class="err-card" role="alert"><span class="err-icon">${ic("alert", 16)}</span><div><strong>This block threw while rendering</strong><code>${esc(t.error.slice(0, 300))}</code></div></div>`
    t.el.classList.add("thrown")
  }
}
