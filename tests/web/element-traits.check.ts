// Element traits: every behavior in src/gallery/element-traits.jot, rendered and operated with real keys and
// real pointer events in headless Chrome: state, !events, roles, focus. Also every line prefix of every
// gallery block renders without throwing. Run: bun tests/web/element-traits.check.ts (dev server on :5179).
//
// Headless limits (checked as far as they go): +findable is driven by a fragment navigation (the browser's
// ⌘F find bar can't be opened headless); +avoidkeyboard by a simulated on-screen keyboard (a touch-emulated
// page whose visualViewport shrinks while a field has focus), not a real one.

import { readFileSync } from "node:fs"
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

const GALLERY = readFileSync(new URL("../../src/gallery/element-traits.jot", import.meta.url), "utf8")
const blocks = new Map(
  GALLERY.split(/^(?=\/\/ --- )/m)
    .filter((b) => b.trim())
    .map((b) => [b.match(/^\/\/ --- ([\w-]+)/)![1], b] as const),
)
const block = (name: string) => {
  const b = blocks.get(name)
  if (!b) throw new Error(`no gallery block ${name}`)
  return b
}

let d = await Driver.open()

// ------------------------------------------------------------------ helpers

/** A section's checks are committed only when the page didn't reload under it (the dev server is shared). */
let pending: { name: string; ok: boolean; detail?: unknown }[] = []
const ok = (name: string, cond: boolean, detail?: unknown) => pending.push({ name, ok: !!cond, detail })

async function section(name: string, fn: () => Promise<void>) {
  // ONLY=hold,spans runs some sections (while working on them)
  if (process.env.ONLY && !process.env.ONLY.split(",").includes(name)) return
  for (let attempt = 0; attempt < 3; attempt++) {
    pending = []
    let error: unknown
    try {
      await d.cdp.waitFor("!!window.jot", 20000)
      await d.eval("window.__epoch = 1")
      await fn()
    } catch (e) {
      error = e
    }
    const reloaded = !(await d.eval("window.__epoch === 1").catch(() => false))
    if (reloaded && attempt < 2) {
      await Bun.sleep(1500)
      continue
    }
    for (const p of pending) check(`${name}: ${p.name}`, p.ok, p.detail)
    if (error) check(`${name}: ran without throwing`, false, (error as Error).message ?? error)
    return
  }
}

const render = async (src: string, data?: Record<string, unknown[]>) => {
  await d.render(src, data ? { data } : {})
  await d.frames(3)
}
/** The CSS selector of the element a node with `#id` rendered. */
const byId = async (id: string) => {
  const key = await d.eval<string | null>(`(() => {
    const walk = (ns) => { for (const n of ns) { if (n.id === ${JSON.stringify(id)}) return n.key; const k = walk(n.children); if (k) return k } return null }
    return walk(jot.renderer.ir.nodes)
  })()`)
  if (!key) throw new Error(`no node #${id}`)
  return `.jot-root [data-key="${key}"]`
}
/** A selector for the first element of `tag` whose text is `text`. */
const byText = async (text: string, tag = "button") => {
  // a button's text is its label (not the keys or hints a trait adds to it)
  const i = await d.eval<number>(`[...document.querySelectorAll(${JSON.stringify(`.jot-root ${tag}`)})].findIndex(e => (e.querySelector(".jot-btn-label") ?? e).textContent.trim() === ${JSON.stringify(text)})`)
  if (i < 0) throw new Error(`no ${tag} "${text}"`)
  await d.eval(`(() => { document.querySelectorAll("[data-pick]").forEach(e => e.removeAttribute("data-pick")); [...document.querySelectorAll(${JSON.stringify(`.jot-root ${tag}`)})][${i}].setAttribute("data-pick", ${JSON.stringify(text)}) })()`)
  return `[data-pick=${JSON.stringify(text)}]`
}
const state = () => d.state()
const events = (action?: string) => d.events().then((ev) => ev.filter((e) => !action || e.action === action))
const attr = (sel: string, a: string) => d.eval<string | null>(`document.querySelector(${JSON.stringify(sel)})?.getAttribute(${JSON.stringify(a)}) ?? null`)
const hidden = (sel: string) => d.eval<boolean>(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !e || e.hidden || e.getClientRects().length === 0 })()`)
const box = (sel: string) => d.eval<{ x: number; y: number; w: number; h: number; top: number; bottom: number; left: number; right: number }>(
  `(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height, top: b.top, bottom: b.bottom, left: b.left, right: b.right } })()`,
)
const activeIn = (sel: string) => d.eval<boolean>(`!!document.querySelector(${JSON.stringify(sel)})?.contains(document.activeElement)`)
const KEYCODES: Record<string, [string, number, string?]> = { " ": ["Space", 32, " "], Enter: ["Enter", 13, "\r"], Escape: ["Escape", 27] }
async function keyDown(key: string) {
  const [code, kc, text] = KEYCODES[key]
  await d.cdp.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key, code, windowsVirtualKeyCode: kc, nativeVirtualKeyCode: kc, text, unmodifiedText: text })
}
async function keyUp(key: string) {
  const [code, kc] = KEYCODES[key]
  await d.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: kc, nativeVirtualKeyCode: kc })
}
async function press(sel: string) {
  const c = await d.center(sel)
  await d.mouse("mouseMoved", c.x, c.y)
  await d.mouse("mousePressed", c.x, c.y, 1)
  return c
}
async function wheel(sel: string, deltaX: number, deltaY: number, mods = 0) {
  const c = await d.center(sel)
  await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: c.x, y: c.y, deltaX, deltaY, modifiers: mods })
  await d.frames(2)
}
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol

try {
// ------------------------------------------------------------------ every prefix renders

await section("prefixes", async () => {
  for (const [name, src] of blocks) {
    const lines = src.split("\n")
    const prefixes: string[] = []
    for (let i = 1; i <= lines.length; i++) {
      const head = lines.slice(0, i - 1).join("\n")
      const line = lines[i - 1]
      prefixes.push(head ? `${head}\n${line.slice(0, Math.ceil(line.length / 2))}` : line.slice(0, Math.ceil(line.length / 2)))
      prefixes.push(lines.slice(0, i).join("\n"))
    }
    const bad = await d.eval<any[]>(`(() => {
      const out = []
      for (const p of ${JSON.stringify(prefixes)}) {
        try {
          jot.render(p, { final: false })
          const broken = jot.root().querySelectorAll(".jot-broken").length
          const failed = jot.statuses.filter((s) => s.ok === false && String(s.kind).startsWith("+"))
          if (broken || failed.length) out.push({ at: p.slice(-50), broken, failed })
        } catch (e) { out.push({ at: p.slice(-50), error: String(e) }) }
      }
      return out
    })()`)
    await d.frames(3)
    const thrown = d.logs().filter((l) => l.startsWith("exception"))
    ok(`every prefix of ${name} (${prefixes.length}) renders`, bad.length === 0 && thrown.length === 0, JSON.stringify(bad[0] ?? thrown[0]))
  }
})

// ------------------------------------------------------------------ +dismissable

await section("dismissable", async () => {
  await render(block("dismissable"))
  const tip = await byId("tip")
  ok("starts shown", !(await hidden(tip)))
  await d.focus(await byText("Show tip"))
  await d.key("Escape")
  ok("Escape sets #tip false", (await state()).tip === false)
  ok("hidden once false", await hidden(tip))
  const ev = await events("dismissed")
  ok("!dismissed fires with the reason", ev.at(-1)?.value === "escape-key", JSON.stringify(ev.at(-1)?.value))
  await d.click(await byText("Show tip"))
  ok("its toggle reopens it (pointer)", (await state()).tip === true && !(await hidden(tip)))
  await d.click(`${tip} .jot-text`)
  ok("a press inside keeps it open", (await state()).tip === true)
  const card = await box(".jot-card-title")
  await d.clickAt(card.left + 4, card.top + 4)
  ok("a press outside closes it", (await state()).tip === false)
  ok("…with reason outside-press", (await events("dismissed")).at(-1)?.value === "outside-press")
  await d.focus(await byText("Show tip"))
  await d.key("Enter")
  ok("keyboard reopens it", (await state()).tip === true)
})

// ------------------------------------------------------------------ +trap

await section("trap", async () => {
  await render(block("trap"))
  const region = await byId("rename")
  ok("hidden while #rename is false", await hidden(region))
  await d.click(await byText("Rename…"))
  await d.frames(2)
  ok("opens", !(await hidden(region)))
  ok("role dialog + aria-modal", (await attr(region, "role")) === "dialog" && (await attr(region, "aria-modal")) === "true")
  ok("named", (await attr(region, "aria-label")) === "Rename file")
  ok("focus moves in (to the field)", (await d.active())?.tag === "input" && (await activeIn(region)))
  await d.key("Tab")
  ok("Tab → Cancel", (await d.active())?.label === "Cancel")
  await d.key("Tab")
  ok("Tab → Save", (await d.active())?.label === "Save")
  await d.key("Tab")
  ok("Tab wraps to the field", (await d.active())?.tag === "input")
  await d.key("Tab", { shift: true })
  ok("Shift+Tab wraps back to Save", (await d.active())?.label === "Save")
  await d.focus(await byText("Rename…"))
  ok("focus can't leave", await activeIn(region))
  await d.key("Escape")
  await Bun.sleep(150)
  ok("Escape (+dismissable) closes it", (await state()).rename === false && (await hidden(region)))
  ok("focus returns to the button that opened it", (await d.active())?.label === "Rename…", JSON.stringify(await d.active()))
  await d.click(await byText("Rename…"))
  await d.frames(2)
  await d.click(await byText("Cancel"))
  await Bun.sleep(150)
  ok("Cancel (pointer) closes it", (await state()).rename === false)
  ok("…and focus returns to Rename…", (await d.active())?.label === "Rename…", JSON.stringify(await d.active()))
})

// ------------------------------------------------------------------ +float

await section("float", async () => {
  await render(block("float"))
  const pop = await byId("share")
  ok("hidden while #share is false", await hidden(pop))
  await d.click(await byText("Share"))
  await d.frames(3)
  const b = await box(await byText("Share"))
  const p = await box(pop)
  ok("opens beside its toggle, below it", !(await hidden(pop)) && p.top >= b.bottom - 1 && p.top - b.bottom < 20, JSON.stringify({ b, p }))
  ok("position: fixed", (await d.eval(`getComputedStyle(document.querySelector(${JSON.stringify(pop)})).position`)) === "fixed")
  ok("inside the viewport", p.left >= 0 && p.right <= 1200)
  await d.key("Escape")
  ok("Escape closes it (+dismissable)", (await state()).share === false)
  await d.focus(await byText("Share"))
  await d.key("Enter")
  await d.frames(2)
  ok("keyboard opens it", (await state()).share === true && !(await hidden(pop)))
  // flips above when there's no room below
  await render(`col gap:0\n  col h:[850px]\n  row\n    button "Open" toggles:#f\n  col #f =off +float :below w:[200px] h:[120px]\n    text "Floating"`)
  await d.click(await byText("Open"))
  await d.frames(3)
  const fb = await box(await byText("Open"))
  const fp = await box(await byId("f"))
  ok("flips above at the viewport's bottom edge", fp.bottom <= fb.top + 1, JSON.stringify({ fb, fp }))
})

// ------------------------------------------------------------------ +movable

await section("movable", async () => {
  await render(block("movable"))
  const note = await byId("note")
  ok("focusable with a roledescription", (await attr(note, "tabindex")) === "0" && (await attr(note, "aria-roledescription")) === "movable")
  await d.focus(note)
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  ok("arrows move it a step (4px)", JSON.stringify((await state()).note) === JSON.stringify({ x: 8, y: 0 }), JSON.stringify((await state()).note))
  await d.key("ArrowDown", { alt: true })
  ok("Alt+arrow (createMove's key) moves it", (await state()).note?.y === 4, JSON.stringify((await state()).note))
  await d.key("ArrowRight", { shift: true })
  ok("Shift moves 10 steps", (await state()).note?.x === 48, JSON.stringify((await state()).note))
  ok("!moved fires", (await events("moved")).length >= 3)
  const before = await box(note)
  await d.drag(note, { dx: 60, dy: 40 })
  const after = await state()
  ok("a pointer drag moves it", near(after.note.x, 108, 4) && near(after.note.y, 44, 4), JSON.stringify(after.note))
  ok("…and it's drawn there", near((await box(note)).left - before.left, 60, 5))
  // Escape mid-drag puts it back
  const c = await press(note)
  for (let i = 1; i <= 6; i++) await d.mouse("mouseMoved", c.x + i * 10, c.y + i * 5, 1)
  await d.key("Escape")
  await d.mouse("mouseReleased", c.x + 60, c.y + 30)
  await d.frames(2)
  ok("Escape cancels a drag", JSON.stringify((await state()).note) === JSON.stringify(after.note), JSON.stringify((await state()).note))
  await d.drag(note, { dx: 2000, dy: 2000 })
  const parent = await d.eval(`(() => { const e = document.querySelector(${JSON.stringify(note)}); const p = e.parentElement.getBoundingClientRect(), b = e.getBoundingClientRect(); return { pr: p.right, pb: p.bottom, br: b.right, bb: b.bottom } })()`)
  ok("stays inside its parent", parent.br <= parent.pr + 1 && parent.bb <= parent.pb + 1, JSON.stringify(parent))
})

// ------------------------------------------------------------------ +resizable

await section("resizable", async () => {
  await render(block("resizable"))
  const card = await byId("size")
  const w0 = (await box(card)).w
  const handles = await d.eval<string[]>(`[...document.querySelectorAll(".jot-resize-handle")].map(b => b.getAttribute("aria-label"))`)
  ok("three named handles", handles.length === 3 && handles.every((h) => h.includes("Sticky note")), JSON.stringify(handles))
  await d.focus(`${card} [data-resize-handle="e"]`)
  await d.key("ArrowRight")
  const s1 = (await state()).size
  ok("ArrowRight on the edge widens it one step", s1 && near(s1.width, w0 + 8, 1), JSON.stringify({ w0, s1 }))
  ok("…drawn at that width", near((await box(card)).w, s1.width, 1))
  const h0 = s1.height
  await d.focus(`${card} [data-resize-handle="s"]`)
  await d.key("ArrowDown", { shift: true })
  ok("Shift+ArrowDown on the bottom edge: a big step", near((await state()).size.height, h0 + 64, 1), JSON.stringify((await state()).size))
  const s2 = (await state()).size
  await d.drag(`${card} [data-resize-handle="se"]`, { dx: 40, dy: 24 })
  const s3 = (await state()).size
  ok("dragging the corner resizes both ways", near(s3.width, s2.width + 40, 8) && near(s3.height, s2.height + 24, 8), JSON.stringify({ s2, s3 }))
  ok("!resized fires", (await events("resized")).length >= 3)
  ok("the logic sees it", (await d.eval(`document.querySelector(${JSON.stringify(card)}).textContent`)).includes(`${s3.width} × ${s3.height}`))
})

// ------------------------------------------------------------------ +hold

await section("hold", async () => {
  await render(block("hold"))
  const del = await byText("Delete")
  await d.click(del)
  await d.frames(2)
  ok("a short press does nothing", (await events("delete")).length === 0)
  ok("…but says to hold", (await attr(del, "data-hint")) === "")
  const c = await press(del)
  await Bun.sleep(400)
  ok("data-holding while pressed", (await attr(del, "data-holding")) === "")
  await Bun.sleep(1000)
  await d.mouse("mouseReleased", c.x, c.y)
  await d.frames(2)
  ok("a long press fires !delete", (await events("delete")).length === 1)
  await d.focus(del)
  await keyDown(" ")
  await Bun.sleep(1400)
  await keyUp(" ")
  await d.frames(2)
  ok("holding Space fires it", (await events("delete")).length === 2)
  const c2 = await press(del)
  await Bun.sleep(400)
  await d.key("Escape")
  await Bun.sleep(1000)
  await d.mouse("mouseReleased", c2.x, c2.y)
  await d.frames(2)
  ok("Escape cancels a hold", (await events("delete")).length === 2)
})

// ------------------------------------------------------------------ +repeat

await section("repeat", async () => {
  await render(block("repeat"))
  const more = '.jot-root button[aria-label="More"]'
  const fewer = '.jot-root button[aria-label="Fewer"]'
  ok("starts at 2", (await state()).qty === 2)
  await d.click(more)
  ok("a click steps once", (await state()).qty === 3, (await state()).qty)
  const c = await press(more)
  await Bun.sleep(1000)
  await d.mouse("mouseReleased", c.x, c.y)
  await d.frames(2)
  const held = (await state()).qty
  ok("holding keeps stepping", held >= 8, held)
  await d.focus(fewer)
  await d.key(" ")
  ok("a short Space steps exactly once", (await state()).qty === held - 1, (await state()).qty)
  await keyDown("Enter")
  await Bun.sleep(900)
  await keyUp("Enter")
  await d.frames(2)
  ok("holding Enter keeps stepping", (await state()).qty <= held - 4, (await state()).qty)
  const c2 = await press(fewer)
  await Bun.sleep(1600)
  await d.mouse("mouseReleased", c2.x, c2.y)
  ok("stops at min:0", (await state()).qty === 0, (await state()).qty)
})

// ------------------------------------------------------------------ +pad

await section("pad", async () => {
  await render(block("pad"))
  const pad = await byId("mix")
  const thumb = `${pad} .jot-pad-thumb`
  ok("the thumb is a named slider", (await attr(thumb, "role")) === "slider" && (await attr(thumb, "aria-label")) === "Mix")
  ok("value text names both axes", ((await attr(thumb, "aria-valuetext")) ?? "").includes("Warmth"), await attr(thumb, "aria-valuetext"))
  await d.focus(thumb)
  await d.key("ArrowRight")
  await d.key("ArrowUp", { shift: true })
  const s = (await state()).mix
  ok("arrows step x, Shift+arrows step y by ten", s && near(s.x, 0.51, 0.001) && near(s.y, 0.6, 0.001), JSON.stringify(s))
  ok("!mixed fires as a key settles", (await events("mixed")).length >= 2)
  const b = await box(pad)
  await d.clickAt(b.left + b.w * 0.8, b.top + b.h * 0.2)
  const s2 = (await state()).mix
  ok("a press jumps to the point (y grows upward)", near(s2.x, 0.8, 0.03) && near(s2.y, 0.8, 0.03), JSON.stringify(s2))
  await d.drag(thumb, { dx: -b.w * 0.6, dy: b.h * 0.5 })
  const s3 = (await state()).mix
  ok("dragging follows the pointer", near(s3.x, 0.2, 0.04) && near(s3.y, 0.3, 0.04), JSON.stringify(s3))
  ok("the thumb has focus after a press", (await d.active())?.role === "slider")
})

// ------------------------------------------------------------------ +pan

await section("pan", async () => {
  await render(block("pan"))
  const frame = await byId("view")
  ok("a focusable, named frame", (await attr(frame, "tabindex")) === "0" && (await attr(frame, "aria-label")) === "Floor plan")
  await d.focus(frame)
  await d.key("+")
  ok("+ zooms in", near((await state()).view?.zoom ?? 0, 1.25, 0.01), JSON.stringify((await state()).view))
  await d.key("-")
  ok("- zooms out", near((await state()).view.zoom, 1, 0.01))
  await d.key("ArrowLeft")
  ok("arrows pan", (await state()).view.x === 40, JSON.stringify((await state()).view))
  await d.key("0")
  ok("0 resets the zoom", near((await state()).view.zoom, 1, 0.01))
  const s0 = (await state()).view
  await d.drag(frame, { dx: -80, dy: -40 })
  const s1 = (await state()).view
  ok("dragging pans", near(s1.x - s0.x, -80, 4) && near(s1.y - s0.y, -40, 4), JSON.stringify({ s0, s1 }))
  const tile = await d.eval(`(() => { const t = document.querySelector(${JSON.stringify(frame)} + " .jot-grid"); return getComputedStyle(t).transform })()`)
  ok("the content moves with it", String(tile).includes("matrix"), tile)
  await wheel(frame, 0, 60)
  ok("the wheel pans", (await state()).view.y < s1.y, JSON.stringify((await state()).view))
  await wheel(frame, 0, -100, 2)
  ok("Ctrl+wheel zooms", (await state()).view.zoom > 1.01, JSON.stringify((await state()).view))
})

// ------------------------------------------------------------------ +connect

await section("connect", async () => {
  await render(block("connect"))
  const port = (name: string) => `.jot-root [data-port][aria-label="${name}"]`
  await d.frames(3)
  ok("ports are focusable, named", (await attr(port("Prompt"), "tabindex")) === "0" && (await attr(port("Prompt"), "aria-roledescription")) === "port")
  await d.focus(port("Prompt"))
  await d.key("Enter")
  ok("Enter starts a connection", (await attr(port("Prompt"), "data-connect")) === "source")
  await d.key("ArrowRight")
  ok("ArrowRight points at the nearest port to the right", (await attr(port("Model"), "data-connect")) === "target")
  await d.key("Enter")
  ok("Enter connects", JSON.stringify((await state()).wires) === JSON.stringify([{ from: "Prompt", to: "Model" }]), JSON.stringify((await state()).wires))
  ok("a wire is drawn", (await d.eval(`document.querySelectorAll(".jot-wire:not(.jot-wire-draft)").length`)) === 1)
  ok("!wired fires", (await events("wired")).length === 1)
  ok("the port says what it's connected to", ((await attr(port("Prompt"), "aria-description")) ?? "").includes("Connected to Model"))
  await d.drag(port("Model"), port("Answer"))
  ok("dragging port to port connects", (await state()).wires.length === 2, JSON.stringify((await state()).wires))
  await d.focus(port("Context"))
  await d.key("Enter")
  await d.key("Escape")
  ok("Escape cancels", (await state()).wires.length === 2 && (await attr(port("Context"), "data-connect")) === null)
  await d.focus(port("Prompt"))
  await d.key("Delete")
  ok("Delete unplugs a port", JSON.stringify((await state()).wires) === JSON.stringify([{ from: "Model", to: "Answer" }]), JSON.stringify((await state()).wires))
  ok("one wire left", (await d.eval(`document.querySelectorAll(".jot-wire").length`)) === 1)
})

// ------------------------------------------------------------------ +spans

await section("spans", async () => {
  await render(block("spans"))
  const span = (title: string) => `.jot-root .jot-span[aria-label^="${title} "]`
  ok("three spans on named tracks", (await d.eval(`document.querySelectorAll(".jot-span").length`)) === 3)
  ok("each span is named with its time", (await attr(span("Standup"), "aria-label")) === "Standup 9:30–11:00, Atlas")
  await d.focus(span("Standup"))
  await d.key("ArrowRight")
  const b1 = (await state()).bookings.find((b: any) => b.id === "b1")
  ok("ArrowRight moves it a step", b1.start === 10 && b1.end === 11.5, JSON.stringify(b1))
  await d.key("ArrowRight", { shift: true })
  ok("Shift+ArrowRight moves its end", (await state()).bookings.find((b: any) => b.id === "b1").end === 12)
  await d.key("ArrowDown")
  ok("ArrowDown moves it to the next track", (await state()).bookings.find((b: any) => b.id === "b1").track === "Birch")
  ok("focus stays on it", ((await d.active())?.label ?? "").startsWith("Standup ") && ((await d.active())?.label ?? "").endsWith(", Birch"), JSON.stringify(await d.active()))
  ok("!booked fires", (await events("booked")).length === 3)
  const track = await box(".jot-root .jot-spans-track")
  const hour = track.w / 8
  await d.drag(span("Design review"), { dx: hour, dy: 0 })
  const dr = (await state()).bookings.find((b: any) => b.id === "b2")
  ok("dragging a span moves it", dr.start === 14 && dr.end === 16, JSON.stringify(dr))
  const cedar = await d.eval(`(() => { const t = [...document.querySelectorAll(".jot-spans-track")].find(t => t.getAttribute("aria-label") === "Cedar").getBoundingClientRect(); return { left: t.left, y: t.top + t.height / 2 } })()`)
  // from 14:00 to 16:00 (each point a little inside its half hour)
  const x0 = cedar.left + hour * 5 + 4
  const x1 = cedar.left + hour * 7 - 4
  await d.mouse("mouseMoved", x0, cedar.y)
  await d.mouse("mousePressed", x0, cedar.y, 1)
  for (let i = 1; i <= 8; i++) await d.mouse("mouseMoved", x0 + ((x1 - x0) * i) / 8, cedar.y, 1)
  await d.mouse("mouseReleased", x1, cedar.y)
  await d.frames(2)
  const drawn = (await state()).bookings.find((b: any) => b.track === "Cedar" && b.start === 14)
  ok("dragging on an empty track draws a span", !!drawn && drawn.end === 16 && drawn.title === "Booking", JSON.stringify((await state()).bookings))
  await d.focus(span("Standup"))
  await d.key("Delete")
  ok("Delete removes the focused span", !(await state()).bookings.some((b: any) => b.id === "b1"))
})

// ------------------------------------------------------------------ +preview

await section("preview", async () => {
  await render(block("preview"))
  const opt = (v: string) => `.jot-root .jot-preview-option[data-value="${v}"]`
  ok("a radiogroup of radios", (await attr(".jot-root .jot-preview", "role")) === "radiogroup" && (await attr(opt("accent"), "role")) === "radio")
  ok("the default is chosen", (await attr(opt("accent"), "aria-checked")) === "true")
  await d.hover(opt("warning"))
  ok("hovering previews (#tone follows)", (await state()).tone === "warning")
  ok("…without choosing", (await attr(opt("accent"), "aria-checked")) === "true" && (await events("tone")).length === 0)
  ok("the page shows the preview", (await d.eval(`document.querySelector(".jot-root .jot-badge")?.getAttribute("data-tone")`)) === "warning")
  await d.hover(".jot-card-title")
  ok("leaving puts it back", (await state()).tone === "accent")
  await d.click(opt("positive"))
  ok("a click chooses", (await state()).tone === "positive" && (await attr(opt("positive"), "aria-checked")) === "true")
  ok("!tone fires with the choice", (await events("tone")).at(-1)?.value === "positive")
  await d.focus(opt("positive"))
  await d.key("ArrowRight")
  ok("ArrowRight previews the next", (await state()).tone === "warning" && (await d.active())?.label === "warning")
  await d.key("Escape")
  ok("Escape puts it back", (await state()).tone === "positive")
  await d.key("ArrowRight")
  ok("focus stayed on warning; ArrowRight previews danger", (await state()).tone === "danger")
  await d.key("Enter")
  ok("Enter keeps the previewed one", (await state()).tone === "danger" && (await events("tone")).at(-1)?.value === "danger")
})

// ------------------------------------------------------------------ +drag

await section("drag", async () => {
  await render(block("drag"))
  const card = await byId("delta")
  await d.drag(card, { dx: 50, dy: 20 })
  const s = (await state()).delta
  ok("a drag sends {dx,dy}", s && near(s.dx, 50, 2) && near(s.dy, 20, 2), JSON.stringify(s))
  ok("!dragged fires", (await events("dragged")).length === 1)
  await Bun.sleep(300)
  ok("the card settles back", (await d.eval(`document.querySelector(${JSON.stringify(card)}).style.translate`)) === "")
  const c = await press(card)
  for (let i = 1; i <= 5; i++) await d.mouse("mouseMoved", c.x + i * 12, c.y, 1)
  await d.key("Escape")
  await d.mouse("mouseReleased", c.x + 60, c.y)
  await d.frames(2)
  ok("Escape cancels", (await events("dragged")).length === 1)
  await d.drag(card, { dx: 2, dy: 0 }, 2)
  ok("below the 3px threshold it's a click", (await events("dragged")).length === 1)
  await d.focus(card)
  await d.key("ArrowLeft", { shift: true })
  ok("Shift+ArrowLeft sends a 50px step", JSON.stringify((await state()).delta) === JSON.stringify({ dx: -50, dy: 0 }))
})

// ------------------------------------------------------------------ +fling

await section("fling", async () => {
  await render(block("fling"))
  const card = await byId("swiped")
  await d.drag(card, { dx: 50, dy: 0 }, 14)
  await Bun.sleep(900)
  ok("a short, slow throw springs back", (await events("swiped")).length === 0 && near(Number.parseFloat((await d.eval(`document.querySelector(${JSON.stringify(card)}).style.translate`)) || "0"), 0, 1))
  await d.drag(card, { dx: 260, dy: 0 }, 4)
  await Bun.sleep(700)
  ok("a quick throw flies off right", (await state()).swiped === "right" && (await events("swiped")).at(-1)?.value === "right", (await state()).swiped)
  ok("it's off to the side", (await box(card)).left > 600)
  await d.click(await byText("Bring it back"))
  await Bun.sleep(1100)
  ok("clearing #swiped brings it back", (await attr(card, "data-flung")) === null && near(Number.parseFloat((await d.eval(`document.querySelector(${JSON.stringify(card)}).style.translate`)) || "0"), 0, 1))
  await d.focus(card)
  await d.key("ArrowLeft")
  await Bun.sleep(300)
  ok("ArrowLeft flings left", (await state()).swiped === "left" && (await attr(card, "data-flung")) === "left")
  // past the edge it resists: a long slow pull moves it less than the pointer
  await d.click(await byText("Bring it back"))
  await Bun.sleep(1100)
  const c = await press(card)
  for (let i = 1; i <= 20; i++) {
    await d.mouse("mouseMoved", c.x - i * 25, c.y, 1)
    await Bun.sleep(30)
  }
  const shown = Number.parseFloat(await d.eval(`document.querySelector(${JSON.stringify(card)}).style.translate`))
  await Bun.sleep(120)
  await d.mouse("mouseReleased", c.x - 500, c.y)
  ok("rubber-bands past its limit", shown < 0 && Math.abs(shown) < 480, shown)
})

// ------------------------------------------------------------------ +shortcut

await section("shortcut", async () => {
  await render(block("shortcut"))
  const send = await byText("Send")
  ok("the button shows its keys", (await d.eval(`document.querySelector(${JSON.stringify(send)}).querySelector(".jot-shortcut-hint")?.textContent`))?.includes("⌘"), await d.eval(`document.querySelector(${JSON.stringify(send)}).textContent`))
  ok("aria-keyshortcuts", ["Meta+Enter", "Control+Enter"].includes((await attr(send, "aria-keyshortcuts")) ?? ""), await attr(send, "aria-keyshortcuts"))
  await d.focus(".jot-card-title")
  await d.key("k", { meta: true })
  ok("⌘K jumps to the search field", (await d.active())?.tag === "input")
  ok("…whose placeholder shows the keys", ((await d.eval(`document.activeElement.placeholder`)) as string).includes("⌘K"))
  await d.key("Enter", { meta: true })
  ok("⌘↵ presses Send (from inside the field)", (await events("send")).length === 1)
  await d.click(send)
  ok("a click still sends", (await events("send")).length === 2)
})

// ------------------------------------------------------------------ +history

await section("history", async () => {
  await render(block("history"))
  const input = ".jot-root input"
  await d.click(input)
  await d.type("ls")
  await d.key("Enter")
  ok("Enter runs it (!run with the value)", (await events("run")).at(-1)?.value === "ls")
  ok("…and clears the field", (await d.eval(`document.querySelector(${JSON.stringify(input)}).value`)) === "")
  await d.type("pwd")
  await d.key("Enter")
  await d.type("dr")
  await d.key("ArrowUp")
  const v = () => d.eval<string>(`document.querySelector(${JSON.stringify(input)}).value`)
  ok("ArrowUp brings back the last", (await v()) === "pwd")
  await d.key("ArrowUp")
  ok("…and the one before", (await v()) === "ls")
  await d.key("ArrowDown")
  ok("ArrowDown goes forward", (await v()) === "pwd")
  await d.key("ArrowDown")
  ok("…back to the draft", (await v()) === "dr")
  ok("#cmd follows", (await state()).cmd === "dr")
})

// ------------------------------------------------------------------ +undo

await section("undo", async () => {
  await render(block("undo"))
  const card = ".jot-root .jot-card"
  await d.click(".jot-root ui-switch")
  ok("a pointer change", (await state()).bold === true)
  await d.focus(".jot-root [role=slider]")
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  ok("a keyboard change", (await state()).fontSize === 19, (await state()).fontSize)
  await d.key("z", { meta: true })
  ok("⌘Z undoes the slider run as one step", (await state()).fontSize === 16 && (await state()).bold === true, JSON.stringify(await state()))
  await d.key("z", { meta: true })
  ok("⌘Z again undoes the switch", (await state()).bold === false)
  await d.key("z", { meta: true, shift: true })
  ok("⇧⌘Z redoes", (await state()).bold === true)
  ok("!undo fires undo/redo", (await events("undo")).map((e) => e.value).join(",") === "undo,undo,redo")
  ok("aria-keyshortcuts on the region", ((await attr(card, "aria-keyshortcuts")) ?? "").includes("Meta+Z"))
})

// ------------------------------------------------------------------ +persist

await section("persist", async () => {
  await d.eval(`localStorage.removeItem("jot:gallery:notify"); localStorage.removeItem("jot:gallery:density")`)
  await render(block("persist"))
  ok("default", (await state()).notify === true)
  await d.click(".jot-root ui-switch")
  await d.focus(".jot-root ui-segmented-control-item[value='compact'], .jot-root [role=radio]")
  await d.click(".jot-root [data-value='compact'], .jot-root ui-segmented-control-item")
  ok("saved to localStorage", (await d.eval(`localStorage.getItem("jot:gallery:notify")`)) === "false")
  const density = (await state()).density
  await d.eval("window.__old = 1")
  await d.cdp.send("Page.reload")
  await d.cdp.waitFor("!window.__old && !!window.jot", 20000)
  await d.eval("window.__epoch = 1")
  await render(block("persist"))
  ok("comes back after a reload", (await state()).notify === false && (await state()).density === density, JSON.stringify(await state()))
  ok("the switch shows it", (await d.eval(`document.querySelector(".jot-root ui-switch").checked`)) === false)
  await d.eval(`localStorage.removeItem("jot:gallery:notify"); localStorage.removeItem("jot:gallery:density")`)
})

// ------------------------------------------------------------------ +announce

await section("announce", async () => {
  await render(block("announce"))
  await d.eval(`(() => { window.__ann = []; new MutationObserver(() => document.querySelectorAll("[data-ui-sdk-announcer]").forEach(r => r.textContent && window.__ann.push(r.textContent))).observe(document.body, { subtree: true, childList: true, characterData: true }) })()`)
  await Bun.sleep(300)
  ok("nothing said on first render", (await d.eval(`window.__ann.length`)) === 0)
  await d.click(await byText("Add"))
  await Bun.sleep(600)
  ok("a change is announced (pointer)", ((await d.eval(`window.__ann`)) as string[]).includes("1 items in your cart"), JSON.stringify(await d.eval(`window.__ann`)))
  await d.focus(await byText("Add"))
  await d.key("Enter")
  await Bun.sleep(600)
  ok("a change is announced (keyboard)", ((await d.eval(`window.__ann`)) as string[]).includes("2 items in your cart"))
  ok("politely (role=status region)", (await d.eval(`document.querySelector('[data-ui-sdk-announcer=""]')?.getAttribute("aria-live")`)) === "polite")
})

// ------------------------------------------------------------------ +findable

await section("findable", async () => {
  await render(block("findable"))
  const faq = await byId("faq")
  ok("closed content is hidden=until-found", (await attr(faq, "hidden")) === "until-found")
  ok("…and not shown", (await box(faq)).h === 0)
  await d.eval(`document.querySelector(${JSON.stringify(faq)} + " .jot-text").id = "madeira"; location.hash = "#madeira"`)
  await d.frames(3)
  ok("a fragment link into it reveals it (beforematch)", (await state()).faq === true && (await attr(faq, "hidden")) === null, JSON.stringify(await state()))
  ok("!found fires", (await events("found")).at(-1)?.value === "found")
  await d.eval(`history.replaceState(null, "", location.pathname)`)
  await d.click(await byText("Answer"))
  ok("its toggle closes it back to until-found", (await state()).faq === false && (await attr(faq, "hidden")) === "until-found")
  await d.focus(await byText("Answer"))
  await d.key("Enter")
  ok("keyboard opens it", (await state()).faq === true && (await box(faq)).h > 0)
})

// ------------------------------------------------------------------ +collapse

await section("collapse", async () => {
  await render(block("collapse"))
  const panel = await byId("details")
  ok("closed: hidden", (await attr(panel, "hidden")) !== null && (await box(panel)).h === 0)
  await d.eval(`(() => { window.__h = []; const e = document.querySelector(${JSON.stringify(panel)}); const t = performance.now(); const f = () => { window.__h.push(e.getBoundingClientRect().height); if (performance.now() - t < 400) requestAnimationFrame(f) }; requestAnimationFrame(f) })()`)
  await d.click(await byText("Details"))
  await Bun.sleep(450)
  const hs = (await d.eval(`window.__h`)) as number[]
  const full = (await box(panel)).h
  ok("opens", (await state()).details === true && full > 20)
  ok("with an animated height", hs.some((h) => h > 1 && h < full - 1), JSON.stringify(hs.map(Math.round)))
  ok("height back to auto once open", (await d.eval(`document.querySelector(${JSON.stringify(panel)}).style.getPropertyValue("--jot-collapse-h")`)) === "auto")
  await d.focus(await byText("Details"))
  // sample every frame while closing: it must pass through in-between heights while still shown
  await d.eval(`(() => { window.__c = []; const e = document.querySelector(${JSON.stringify(panel)}); const t = performance.now(); const f = () => { window.__c.push([e.getBoundingClientRect().height, e.hidden]); if (performance.now() - t < 500) requestAnimationFrame(f) }; requestAnimationFrame(f) })()`)
  await d.key("Enter")
  await Bun.sleep(550)
  const cs = (await d.eval(`window.__c`)) as [number, boolean][]
  ok("closing animates out before hiding", cs.some(([h, hidden]) => !hidden && h > 1 && h < full - 1), JSON.stringify(cs.map(([h, x]) => (x ? "h" : Math.round(h)))))
  ok("then hides", (await attr(panel, "hidden")) !== null && (await state()).details === false)
})

// ------------------------------------------------------------------ +avoidkeyboard (simulated keyboard)

await section("avoidkeyboard", async () => {
  await d.close()
  d = await Driver.open({ width: 390, height: 800 })
  await d.cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 })
  await d.cdp.send("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" })
  await d.eval("window.__old = 1")
  await d.cdp.send("Page.reload")
  await d.cdp.waitFor("!window.__old && !!window.jot", 20000)
  await d.eval("window.__epoch = 1")
  ok("a coarse pointer (touch emulation)", await d.eval(`matchMedia("(any-pointer: coarse)").matches`))
  await render(`col h:[690px]\n${block("avoidkeyboard")}`)
  const bar = ".jot-root .jot-avoid-keyboard"
  ok("bound (the helper's viewport origin is on the page)", await d.eval(`!!document.querySelector("[data-viewport-origin]")`))
  const before = await box(bar)
  ok("the bar starts below the would-be keyboard", before.bottom > 800 - 320, JSON.stringify(before))
  await d.focus(`${bar} input`)
  await d.frames(2)
  const rest = await box(bar) // focusing the field may scroll the page
  // an on-screen keyboard: the visual viewport shrinks by 320px while the field has focus
  await d.eval(`(() => { const vv = visualViewport; const h = innerHeight - 320; Object.defineProperty(vv, "height", { get: () => h, configurable: true }); vv.dispatchEvent(new Event("resize")) })()`)
  await d.frames(4)
  const after = await box(bar)
  ok("data-keyboard while the keyboard shows", (await attr(bar, "data-keyboard")) === "", await attr(bar, "data-keyboard"))
  ok("lifted above the keyboard", after.bottom <= 800 - 320 + 1 && after.bottom < rest.bottom, JSON.stringify({ rest: rest.bottom, after: after.bottom }))
  await d.eval(`(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event("resize")) })()`)
  await d.frames(4)
  ok("drops back when it closes", near((await box(bar)).bottom, rest.bottom, 1), JSON.stringify({ before: before.bottom, now: (await box(bar)).bottom, translate: await d.eval(`document.querySelector(${JSON.stringify(bar)}).style.translate`) }))
})

// ------------------------------------------------------------------ roles + no stray errors

await section("errors", async () => {
  const errs = d.logs().filter((l) => /exception|console\.error/.test(l) && !/favicon|WebGPU|ResizeObserver/.test(l))
  ok("no exceptions or console errors", errs.length === 0, errs.slice(0, 3).join(" | "))
})

} finally {
  await d.close()
}
done()
