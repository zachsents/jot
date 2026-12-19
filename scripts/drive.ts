// Drive the Jot harness in headless Chrome (WebGPU on): render Jot, press real keys, click and drag
// with real pointer events, read state/events/errors, take screenshots. Shared by every check and the bench.
//
//   const d = await Driver.open()               // the harness on the dev server (JOT_URL overrides)
//   await d.render(`list @rows +sortable ...`, { data: { rows } })
//   await d.focus("jot-item"); await d.key("ArrowDown"); await d.key(" ")
//   await d.drag("jot-item:nth-child(1)", "jot-item:nth-child(3)")
//   const s = await d.state(); await d.shot("out.png"); await d.close()

import { writeFileSync } from "node:fs"
import { launchChrome, type CDP } from "./chrome"

export const BASE = process.env.JOT_URL ?? "http://127.0.0.1:5179"

/** Punctuation's own key codes (Windows virtual keys): "." by its char code would be 46, which is Delete. */
const PUNCT: Record<string, [string, number]> = { ".": ["Period", 190], ",": ["Comma", 188], "-": ["Minus", 189], "/": ["Slash", 191], ";": ["Semicolon", 186], "=": ["Equal", 187], "[": ["BracketLeft", 219], "]": ["BracketRight", 221], "\\": ["Backslash", 220], "'": ["Quote", 222], "`": ["Backquote", 192] }

/** A key named by its character: a letter or digit by its code, punctuation by its key, anything else as text only. */
function charKey(key: string): { code: string; keyCode: number; text?: string } {
  if (key.length !== 1) return { code: key, keyCode: 0 }
  if (/[a-z]/i.test(key)) return { code: `Key${key.toUpperCase()}`, keyCode: key.toUpperCase().charCodeAt(0), text: key }
  if (/[0-9]/.test(key)) return { code: `Digit${key}`, keyCode: key.charCodeAt(0), text: key }
  const p = PUNCT[key]
  return p ? { code: p[0], keyCode: p[1], text: key } : { code: "", keyCode: 0, text: key }
}

const KEYS: Record<string, { code: string; keyCode: number; text?: string }> = {
  Enter: { code: "Enter", keyCode: 13, text: "\r" },
  " ": { code: "Space", keyCode: 32, text: " " },
  Escape: { code: "Escape", keyCode: 27 },
  Tab: { code: "Tab", keyCode: 9 },
  Backspace: { code: "Backspace", keyCode: 8 },
  Delete: { code: "Delete", keyCode: 46 },
  ArrowUp: { code: "ArrowUp", keyCode: 38 },
  ArrowDown: { code: "ArrowDown", keyCode: 40 },
  ArrowLeft: { code: "ArrowLeft", keyCode: 37 },
  ArrowRight: { code: "ArrowRight", keyCode: 39 },
  Home: { code: "Home", keyCode: 36 },
  End: { code: "End", keyCode: 35 },
  PageUp: { code: "PageUp", keyCode: 33 },
  PageDown: { code: "PageDown", keyCode: 34 },
}

export class Driver {
  private constructor(
    readonly cdp: CDP,
    private closeFn: () => Promise<void>,
  ) {}

  static async open(opts: { path?: string; base?: string; width?: number; height?: number; dark?: boolean } = {}) {
    const { cdp, close } = await launchChrome({ width: opts.width ?? 1200, height: opts.height ?? 900 })
    const d = new Driver(cdp, close)
    await cdp.send("Page.enable")
    await cdp.send("Runtime.enable")
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: opts.dark ? "dark" : "light" }] })
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: opts.width ?? 1200, height: opts.height ?? 900, deviceScaleFactor: 2, mobile: (opts.width ?? 1200) < 600 })
    // an unfocused headless window drops Escape and pauses frames: pretend it has focus
    await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {})
    // on the dev server, edits elsewhere would hot-reload the page mid-check: hand Vite's HMR a dead socket
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `(() => { const W = window.WebSocket; window.WebSocket = function (url, proto) { if (String(proto).includes("vite-hmr")) return { readyState: 0, addEventListener() {}, removeEventListener() {}, send() {}, close() {} }; return new W(url, proto) }; window.WebSocket.prototype = W.prototype; Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }) })()`,
    })
    // JOT_URL read when a driver opens (not only at import), so a script may set it after importing this
    await cdp.send("Page.navigate", { url: `${opts.base ?? process.env.JOT_URL ?? BASE}${opts.path ?? "/harness.html"}` })
    if (!(await cdp.waitFor("!!window.jot || document.documentElement.dataset.ready === '1'", 30000))) throw new Error("the page didn't load")
    return d
  }

  eval<T = any>(expr: string): Promise<T> {
    return this.cdp.eval<T>(expr)
  }

  /** Resolve once an expression in the page is truthy (false after `ms`). */
  waitFor(expr: string, ms = 15000) {
    return this.cdp.waitFor(expr, ms)
  }

  /** Render a Jot document in the harness; resolves with the compiler report. */
  async render(source: string, opts: { data?: Record<string, unknown[]>; keep?: boolean; final?: boolean } = {}) {
    const r = await this.eval(`(() => { const x = jot.render(${JSON.stringify(source)}, ${JSON.stringify(opts)}); return { report: x.report } })()`)
    await this.frames(2)
    return r as { report: any }
  }

  async frames(n = 1) {
    for (let i = 0; i < n; i++) await this.eval("new Promise(r => requestAnimationFrame(() => r(1)))")
    await Bun.sleep(30)
  }

  state(): Promise<Record<string, any>> {
    return this.eval("jot.state()")
  }
  events(): Promise<any[]> {
    return this.eval("JSON.parse(JSON.stringify(jot.events))")
  }
  errors(): Promise<any[]> {
    return this.eval("jot.errors()")
  }
  /** Wait for escaped blocks to compile/run, then return their errors. */
  async settledErrors(timeout = 8000, grace = 1200) {
    await this.eval(`jot.settled(${timeout}, ${grace})`)
    return this.errors()
  }

  /** The center of the first element matching a selector (in the widget, then the whole page). */
  async center(selector: string) {
    const r = await this.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height } })()`)
    if (!r) throw new Error(`no element ${selector}`)
    return r as { x: number; y: number; w: number; h: number }
  }

  async exists(selector: string) {
    return this.eval<boolean>(`!!document.querySelector(${JSON.stringify(selector)})`)
  }

  async focus(selector: string) {
    // a custom element that isn't focusable itself (ui-slider-thumb) passes focus to its first focusable part
    await this.eval(
      `(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return; e.focus(); if (!e.contains(document.activeElement)) e.querySelector("input, button, select, textarea, [tabindex]:not([tabindex='-1']), [contenteditable='true']")?.focus() })()`,
    )
    await this.frames()
  }

  /** The focused element, described (tag, role, aria-label/text). */
  active() {
    return this.eval<{ tag: string; role: string | null; label: string; value: string | null; key: string | null }>(
      `(() => { const a = document.activeElement; return a ? { tag: a.tagName.toLowerCase(), role: a.getAttribute("role"), label: (a.getAttribute("aria-label") || a.textContent || "").trim().slice(0, 80), value: a.getAttribute("value"), key: a.closest("[data-key]")?.dataset.key ?? null } : null })()`,
    )
  }

  /** Press a key (real key events through the browser's input pipeline). */
  async key(key: string, mods: { shift?: boolean; ctrl?: boolean; alt?: boolean; meta?: boolean } = {}) {
    const k = KEYS[key] ?? charKey(key)
    const modifiers = (mods.alt ? 1 : 0) | (mods.ctrl ? 2 : 0) | (mods.meta ? 4 : 0) | (mods.shift ? 8 : 0)
    const base = { key, code: k.code, windowsVirtualKeyCode: k.keyCode, nativeVirtualKeyCode: k.keyCode, modifiers }
    await this.cdp.send("Input.dispatchKeyEvent", { type: k.text && !mods.ctrl && !mods.meta ? "keyDown" : "rawKeyDown", ...base, text: mods.ctrl || mods.meta ? undefined : k.text, unmodifiedText: k.text })
    await this.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...base })
    await this.frames()
  }

  /** Type text into whatever has focus. */
  async type(text: string) {
    for (const ch of text) await this.key(ch)
  }

  async mouse(type: "mousePressed" | "mouseReleased" | "mouseMoved", x: number, y: number, buttons = 0) {
    await this.cdp.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" && !buttons ? "none" : "left", buttons, clickCount: type === "mouseMoved" ? 0 : 1, pointerType: "mouse" })
  }

  async click(selector: string) {
    const c = await this.center(selector)
    await this.mouse("mouseMoved", c.x, c.y)
    await this.mouse("mousePressed", c.x, c.y, 1)
    await this.mouse("mouseReleased", c.x, c.y)
    await this.frames(2)
  }

  async clickAt(x: number, y: number) {
    await this.mouse("mouseMoved", x, y)
    await this.mouse("mousePressed", x, y, 1)
    await this.mouse("mouseReleased", x, y)
    await this.frames(2)
  }

  async hover(selector: string) {
    const c = await this.center(selector)
    await this.mouse("mouseMoved", c.x, c.y)
    await this.frames(2)
  }

  /** Press on one element and drag to another (or by an offset), in steps, like a hand. */
  async drag(from: string, to: string | { dx: number; dy: number }, steps = 12) {
    const a = await this.center(from)
    const b = typeof to === "string" ? await this.center(to) : { x: a.x + to.dx, y: a.y + to.dy }
    await this.mouse("mouseMoved", a.x, a.y)
    await this.mouse("mousePressed", a.x, a.y, 1)
    for (let i = 1; i <= steps; i++) {
      await this.mouse("mouseMoved", a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, 1)
      await Bun.sleep(16)
    }
    await this.mouse("mouseReleased", b.x, b.y)
    await this.frames(3)
  }

  /** ARIA roles in the widget: [{ role, name, count }] */
  roles() {
    return this.eval<{ role: string; name: string }[]>(
      `[...jot.root().querySelectorAll("[role]")].map(e => ({ role: e.getAttribute("role"), name: (e.getAttribute("aria-label") || "").slice(0, 60) }))`,
    )
  }

  async shot(path: string, selector?: string) {
    let clip: any
    if (selector) {
      const b = await this.eval(`(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height } })()`)
      clip = { ...b, x: Math.max(0, b.x - 12), y: Math.max(0, b.y - 12), width: b.width + 24, height: b.height + 24, scale: 1 }
    }
    const r = await this.cdp.send("Page.captureScreenshot", { format: "png", ...(clip ? { clip } : {}) })
    writeFileSync(path, Buffer.from(r.data, "base64"))
  }

  /** Screenshot an element and measure its pixels: distinct colors (5-bit), brightness spread, mean. */
  async pixels(selector: string) {
    const box = await this.eval(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })()`)
    const shot = await this.cdp.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } })
    const stats = await this.eval(`(async () => {
      const img = new Image(); img.src = "data:image/png;base64,${shot.data}"; await img.decode()
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height
      const g = c.getContext("2d"); g.drawImage(img, 0, 0)
      const d = g.getImageData(0, 0, c.width, c.height).data
      const colors = new Set(); let min = 765, max = 0, sum = 0, n = 0
      for (let i = 0; i < d.length; i += 4 * 7) {
        const v = d[i] + d[i + 1] + d[i + 2]; colors.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | (d[i + 2] >> 3))
        min = Math.min(min, v); max = Math.max(max, v); sum += v; n++
      }
      return { colors: colors.size, spread: max - min, mean: sum / n }
    })()`)
    return { ...(stats as { colors: number; spread: number; mean: number }), png: shot.data as string }
  }

  /** A real shader frame has thousands of colors; a flat, black or error frame has few. */
  static notFlat(p: { colors: number; spread: number }) {
    return p.colors >= 300 && p.spread >= 200
  }

  /** Console errors and uncaught exceptions seen so far. */
  logs() {
    return this.cdp.logs
  }

  close() {
    return this.closeFn()
  }
}
