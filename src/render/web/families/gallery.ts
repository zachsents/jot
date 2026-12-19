// `gallery` (Switch's house Gallery): its parts one after another, edge to edge. A strip scrolls sideways (a
// picture 160 px tall at its own width, at most 420; anything else 280 wide); `slider` shows one at a time in
// one frame with a track to scrub through them. A press on a picture opens the gallery's pictures full screen
// at that one: arrows step, Escape closes, focus comes back to the picture.

import type { IRNode } from "../../../lang/ir"
import { registerComponent, type Ctx, type Entry } from "../core/registry"
import type { WebRenderer } from "../core/renderer"
import { h, icon, partClass, withTooltip } from "../components/dom"
import "./gallery.css"

type Pic = { src: string; alt: string }

const isSlider = (n: IRNode) => n.props.slider === true || !!n.options?.includes("slider")

function iconBtn(name: string, label: string, cls: string) {
  const b = h("button", `jot-btn jot-btn-icon ${cls}`) as HTMLButtonElement
  b.type = "button"
  b.setAttribute("aria-label", label)
  b.append(icon(name, 16))
  return { b, el: withTooltip(b, label) }
}

/** The picture a part shows, if it's a picture (an `image`, maybe inside a wrapper). */
function pictureIn(el: Element): Pic | null {
  const img = el.matches("img") ? (el as HTMLImageElement) : el.querySelector("img")
  if (!img || !img.getAttribute("src")) return null
  return { src: img.currentSrc || img.src, alt: img.alt || "" }
}

registerComponent("gallery", {
  build({ n, ctx, r }) {
    const slider = isSlider(n)
    const el = h("div", "jot-gallery")
    el.dataset.mode = slider ? "slider" : "strip"
    el.setAttribute("role", "group")
    el.setAttribute("aria-roledescription", "gallery")
    el.setAttribute("aria-label", r.ariaName(n, ctx) || "Gallery")
    const lane = h("div", `jot-gallery-lane ${partClass(n, "lane")}`)
    el.append(lane)
    const ratio = Number(r.prop(n, ctx, "ratio"))
    if (Number.isFinite(ratio) && ratio > 0) el.style.setProperty("--ratio", String(ratio))
    if (slider) {
      const track = h("div", `jot-gallery-track ${partClass(n, "track")}`)
      const s = h("ui-slider", "jot-gallery-scrub") as HTMLElement & { value: number }
      s.setAttribute("min", "1")
      s.setAttribute("max", "1")
      s.setAttribute("step", "1")
      s.innerHTML = `<ui-slider-control><ui-slider-track><ui-slider-indicator></ui-slider-indicator><ui-slider-thumb></ui-slider-thumb></ui-slider-track></ui-slider-control>`
      const count = h("span", "jot-gallery-count")
      count.setAttribute("aria-hidden", "true")
      track.append(s, count)
      el.append(track)
    }
    return { el }
  },
  reconcile({ entry, n, ctx, r }) {
    const d = entry.data!
    const sync = () => draw(entry, entry.node, ctx, r)
    sync()
    if (!d.watching) {
      d.watching = true
      let last: unknown = undefined
      r.watch(entry.el, () => {
        const rows = entry.node.bind ? r.read(entry.node.bind) : null
        if (rows !== last) {
          last = rows
          sync()
        }
      })
      wire(entry, n, ctx, r)
    }
  },
})

function draw(entry: Entry, n: IRNode, ctx: Ctx, r: WebRenderer) {
  const d = entry.data!
  const lane = entry.el.querySelector(":scope > .jot-gallery-lane") as HTMLElement
  const items = r.itemsOf(n, ctx)
  const cells = (d.cells ??= new Map<string, HTMLElement>()) as Map<string, HTMLElement>
  const els: HTMLElement[] = []
  for (const it of items) {
    let c = cells.get(it.key)
    if (!c) {
      c = h("div", `jot-gallery-item ${partClass(n, "item")}`)
      cells.set(it.key, c)
    }
    r.reconcile(c, it.nodes, it.ctx)
    els.push(c)
  }
  const live = new Set(items.map((i) => i.key))
  for (const k of [...cells.keys()]) if (!live.has(k)) cells.delete(k)
  r.place(lane, els)
  // each cell: a picture opens the viewer (one tab stop per cell, named as the picture)
  els.forEach((c, i) => {
    const pic = pictureIn(c)
    c.toggleAttribute("data-picture", !!pic)
    if (pic && isSlider(n)) {
      // the frame is the press target and the stepper; its slides are only shown
      c.removeAttribute("role")
      c.removeAttribute("tabindex")
      c.removeAttribute("aria-label")
    } else if (pic) {
      c.tabIndex = isSlider(n) ? -1 : 0
      c.setAttribute("role", "button")
      c.setAttribute("aria-label", `Open ${pic.alt || `picture ${i + 1}`}`)
    } else {
      c.removeAttribute("role")
      c.removeAttribute("aria-label")
      c.removeAttribute("tabindex")
    }
  })
  entry.el.toggleAttribute("data-empty", !els.length)
  if (isSlider(n)) showSlide(entry, n, ctx, r)
}

/** Slider mode: show the one at `#id` (from 1), the track and count follow. */
function showSlide(entry: Entry, n: IRNode, ctx: Ctx, r: WebRenderer, at?: number) {
  const lane = entry.el.querySelector(":scope > .jot-gallery-lane") as HTMLElement
  const cells = [...lane.children] as HTMLElement[]
  const total = cells.length
  const want = at ?? Number(n.id ? r.valueOf(n, ctx) : entry.data!.at) ?? 1
  const i = Math.min(Math.max(1, Math.round(Number.isFinite(want) && want >= 1 ? want : 1)), Math.max(1, total))
  entry.data!.at = i
  cells.forEach((c, k) => {
    const on = k === i - 1
    c.hidden = !on
    c.setAttribute("aria-hidden", on ? "false" : "true")
  })
  const s = entry.el.querySelector(".jot-gallery-scrub") as (HTMLElement & { value: number }) | null
  const count = entry.el.querySelector(".jot-gallery-count")
  if (s) {
    s.setAttribute("max", String(Math.max(1, total)))
    if (Number(s.value) !== i) s.value = i
    s.toggleAttribute("disabled", total < 2)
    const thumb = s.querySelector("ui-slider-thumb")
    const alt = cells[i - 1] ? pictureIn(cells[i - 1])?.alt : ""
    thumb?.setAttribute("aria-label", "Shown")
    thumb?.setAttribute("aria-valuetext", `${i} of ${total}${alt ? `: ${alt}` : ""}`)
  }
  if (count) count.textContent = total ? `${i} / ${total}` : ""
  const pic = cells[i - 1] ? pictureIn(cells[i - 1]) : null
  lane.setAttribute("role", pic ? "button" : "group")
  lane.setAttribute("aria-label", pic ? `${pic.alt || `Picture ${i}`}, ${i} of ${total}: open full screen` : `${i} of ${total}`)
}

function wire(entry: Entry, n: IRNode, ctx: Ctx, r: WebRenderer) {
  const el = entry.el
  const lane = el.querySelector(":scope > .jot-gallery-lane") as HTMLElement
  const open = (cell: HTMLElement) => {
    const cells = ([...lane.children] as HTMLElement[]).filter((c) => c.hasAttribute("data-picture"))
    const pics = cells.map((c) => pictureIn(c)!).filter(Boolean)
    const at = cells.indexOf(cell)
    if (at >= 0 && pics.length) viewer(pics, at, cell, r)
  }
  lane.addEventListener("click", (e) => {
    const cell = (e.target as Element).closest(".jot-gallery-item") as HTMLElement | null
    if (cell?.hasAttribute("data-picture") && !(e.target as Element).closest("a, button, input")) open(cell)
  })
  lane.addEventListener("keydown", (e) => {
    const cell = (e.target as Element).closest(".jot-gallery-item") as HTMLElement | null
    if (!cell?.hasAttribute("data-picture") || e.target !== cell) return
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      open(cell)
    }
  })
  if (isSlider(n)) {
    const s = el.querySelector(".jot-gallery-scrub") as HTMLElement & { value: number }
    s.addEventListener("valuechange", (e) => {
      const v = Number((e as CustomEvent).detail?.value ?? s.value)
      if (!Number.isFinite(v)) return
      if (n.id) r.putValue(entry.node, ctx, v)
      showSlide(entry, entry.node, ctx, r, v)
    })
    if (n.id) r.watch(el, () => showSlide(entry, entry.node, ctx, r))
    // the frame itself: arrows step, a press opens the viewer
    lane.tabIndex = 0
    lane.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight")
    lane.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0
      if (step) {
        e.preventDefault()
        const v = Number(entry.data!.at ?? 1) + step
        if (n.id) r.putValue(entry.node, ctx, v)
        showSlide(entry, entry.node, ctx, r, v)
      } else if ((e.key === "Enter" || e.key === " ") && e.target === lane) {
        e.preventDefault()
        const cell = lane.children[Number(entry.data!.at ?? 1) - 1] as HTMLElement | undefined
        if (cell?.hasAttribute("data-picture")) open(cell)
      }
    })
  }
}

/** The full-screen viewer: a modal dialog over everything, one picture at a time. */
function viewer(pics: Pic[], start: number, opener: HTMLElement, r: WebRenderer) {
  let at = start
  const dlg = h("dialog", "jot-gallery-viewer") as HTMLDialogElement
  dlg.setAttribute("aria-label", "Pictures")
  const img = h("img", "jot-gallery-big") as HTMLImageElement
  const cap = h("div", "jot-gallery-cap")
  cap.setAttribute("aria-live", "polite")
  const close = iconBtn("x", "Close", "jot-gallery-close")
  const prev = iconBtn("chevron-left", "Previous picture", "jot-gallery-prev")
  const next = iconBtn("chevron-right", "Next picture", "jot-gallery-next")
  const show = () => {
    const p = pics[at]
    img.src = p.src
    img.alt = p.alt
    cap.textContent = `${p.alt ? `${p.alt} · ` : ""}${at + 1} / ${pics.length}`
    prev.b.disabled = at === 0
    next.b.disabled = at === pics.length - 1
  }
  const step = (k: number) => {
    const to = Math.min(Math.max(0, at + k), pics.length - 1)
    if (to !== at) {
      at = to
      show()
    }
  }
  prev.b.addEventListener("click", () => step(-1))
  next.b.addEventListener("click", () => step(1))
  close.b.addEventListener("click", () => dlg.close())
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") (e.preventDefault(), step(1))
    else if (e.key === "ArrowLeft") (e.preventDefault(), step(-1))
  })
  // a press on the backdrop (outside the picture and its buttons) closes it
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close()
  })
  dlg.addEventListener("close", () => {
    dlg.remove()
    if (opener.isConnected) opener.focus()
  })
  const frame = h("div", "jot-gallery-frame")
  frame.append(img)
  const bar = h("div", "jot-gallery-bar")
  if (pics.length > 1) bar.append(prev.el, cap, next.el)
  else bar.append(cap)
  const top = h("div", "jot-gallery-top")
  top.append(close.el)
  dlg.append(top, frame, bar)
  // inside the widget's root, so its tokens and theme apply
  r.el.append(dlg)
  show()
  dlg.showModal()
  close.b.focus()
}
