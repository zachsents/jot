// The escape components: shader (WGSL on WebGPU), canvas (a sandboxed draw script), chart (Vega-Lite),
// html (sanitized), json (raw widget IR), style (scoped CSS) and logic (sandboxed JS; run by the core).
// Each complete block reports how it stands (compiled, running, failed at a line) to the core, which
// sends failures to the agent as `ui.escape_error`.

import type { IRNode } from "../../../lang/ir"
import { evalValue } from "../../../lang/eval"
import { fillRefs, readsRefs } from "../components/rich"
import { arbitrary, sanitizeHTML } from "../core/style"
import { registerComponent, componentImpl, type Ctx } from "../core/registry"
import { htmlProblems, jsonProblem } from "./validate"
import type { WebRenderer } from "../core/renderer"
import { mountChart } from "./chart"
import { mountShader, uniformFields } from "./shader"
import { canvasWorker, watchdogLimit } from "./sandbox"
import { watchdog } from "./watchdog"

function frame(n: IRNode, fallback = 200) {
  const el = document.createElement("div")
  el.className = `jot-escape jot-${n.type}`
  const h = n.style.base.h
  const height = h !== undefined ? parseFloat(arbitrary(h)) || fallback : fallback
  el.style.height = `${height}px`
  return { el, height }
}

function streamingCode(n: IRNode) {
  const pre = document.createElement("pre")
  pre.className = "jot-streaming-code"
  pre.textContent = n.escape?.source ?? ""
  return pre
}

/**
 * While live mode repairs a widget, a failed block shows a quiet "fixing" state instead of its error
 * (the agent already has the error). After the repair cap, the errors show.
 */
export function setQuietErrors(r: WebRenderer, on: boolean) {
  r.shared.set("quietErrors", on)
  if (on) return
  const pending = (r.shared.get("heldErrors") as Map<object, () => void> | undefined) ?? new Map()
  for (const [el, show] of pending) if (!(el instanceof Element) || el.isConnected) show()
  pending.clear()
}

/** Show a block's error in its own box (the agent hears it too). */
function showError(el: HTMLElement, message: string | undefined, line?: number, unsupported = false, r?: WebRenderer) {
  el.querySelector(":scope > .jot-escape-error")?.remove()
  el.removeAttribute("data-repairing")
  if (!message) return
  if (r && r.shared.get("quietErrors") && !unsupported) {
    el.setAttribute("data-repairing", "")
    const held = (r.shared.get("heldErrors") as Map<HTMLElement, () => void> | undefined) ?? new Map()
    r.shared.set("heldErrors", held)
    held.set(el, () => showError(el, message, line, unsupported))
    return
  }
  const m = document.createElement("div")
  m.className = "jot-escape-error"
  m.dataset.kind = unsupported ? "unsupported" : "error"
  m.textContent = line && !/^line \d/.test(message) ? `line ${line}: ${message}` : message
  el.append(m)
}

function reporter(r: WebRenderer, n: IRNode, el: HTMLElement, cleanups: (() => void)[]) {
  const t = r.trackEscape(n, n.type as any, cleanups)
  let failed = false
  return {
    ok() {
      if (failed) return
      t.ok()
      showError(el, undefined)
    },
    fail(message: string, line?: number) {
      failed = true
      t.fail(message, line)
      showError(el, message, line, false, r)
    },
    unsupported(message: string) {
      t.unsupported(message)
      showError(el, message, undefined, true)
    },
  }
}

/**
 * A component's own error channel (not a fenced block): a chart bound to a collection that doesn't exist,
 * a video or image with no src. `fail` reports through the core (`r.reportFor`), so the agent hears it on
 * the same path as a block that failed; `show` draws it in the component (held as "fixing" while live mode
 * repairs, like a block's error). `clear` takes it back once the problem is gone.
 */
export function componentReporter(r: WebRenderer, n: IRNode, ctx: Ctx, cleanups: (() => void)[], show: (message: string | undefined) => void = () => {}) {
  const ch = r.reportFor(n, ctx, cleanups)
  let shown: string | undefined
  const draw = (message: string | undefined) => {
    shown = message
    show(message)
  }
  return {
    fail(message: string, line?: number) {
      ch.fail(message, line)
      if (r.shared.get("quietErrors")) {
        const held = (r.shared.get("heldErrors") as Map<object, () => void> | undefined) ?? new Map()
        r.shared.set("heldErrors", held)
        held.set(ch, () => draw(message))
        return
      }
      if (shown !== message) draw(message)
    },
    clear() {
      ch.clear()
      ;(r.shared.get("heldErrors") as Map<object, () => void> | undefined)?.delete(ch)
      if (shown !== undefined) draw(undefined)
    },
  }
}

/**
 * A component error about a value that may still arrive (an image's `src:#art` that the logic sets once it
 * starts): `fail` waits `ms` and goes out only if nothing cleared it meanwhile; `now` reports at once (a value
 * the source spells out, which nothing will fill). A pending failure isn't restarted by a later `fail`; `skip`
 * holds one back while the element isn't drawn.
 */
export function deferredReporter(rep: ReturnType<typeof componentReporter> | null, cleanups: (() => void)[], ms = 2500, skip?: () => boolean) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const stop = () => {
    clearTimeout(timer)
    timer = undefined
  }
  cleanups.push(stop)
  return {
    fail(message: string, now = false) {
      if (!rep) return
      if (now) {
        stop()
        return rep.fail(message)
      }
      if (timer) return
      timer = setTimeout(() => {
        timer = undefined
        // nothing to say about what isn't drawn (`when:` has it off): the next change asks again
        if (!skip?.()) rep.fail(message)
      }, ms)
    },
    clear() {
      stop()
      rep?.clear()
    },
  }
}

registerComponent("shader", {
  sig: (n, r) => (n.escape ? uniformFields(r.ir?.state ?? {}, n.escape.source) : null),
  build({ n, r, cleanups }) {
    const { el } = frame(n, 220)
    if (!n.escape?.complete) {
      el.append(n.escape ? streamingCode(n) : document.createElement("div"))
      return { el }
    }
    const rep = reporter(r, n, el, cleanups)
    const handle = mountShader(el, n.escape.source, r.ir?.state ?? {}, () => r.store.values, (s) => {
      el.dataset.backend = s.backend
      if (s.backend === "none") rep.unsupported(s.message ?? "WebGPU isn't available here")
      else if (s.ok) rep.ok()
      else rep.fail(s.message ?? "shader failed", s.line)
    })
    const sink = { state: (s: Record<string, unknown>) => handle.setState(s) }
    r.sinks.add(sink)
    cleanups.push(() => {
      handle.destroy()
      r.sinks.delete(sink)
    })
    el.setAttribute("role", "img")
    el.setAttribute("aria-label", String(n.props.label ?? "shader"))
    return { el }
  },
})

/** A width-to-height ratio: `1`, `1.5`, `16/9`, `[4/3]`, `"4:3"`. */
function ratioOf(v: unknown): number | undefined {
  if (typeof v === "number") return v > 0 && Number.isFinite(v) ? v : undefined
  if (typeof v !== "string") return undefined
  const m = /^\[?\s*([\d.]+)\s*(?:[/:]\s*([\d.]+))?\s*\]?$/.exec(v)
  const x = m ? Number(m[1]) / (m[2] ? Number(m[2]) : 1) : NaN
  return Number.isFinite(x) && x > 0 ? x : undefined
}

registerComponent("canvas", {
  build({ n, ctx, r, cleanups }) {
    const { el } = frame(n, 240)
    // `ratio:1` (or `aspect:1`): the height follows the width, so it fills a square cell; with `h:` too, that
    // height is the most it takes (narrower then, centered)
    const ratio = ratioOf(evalValue(n.props.ratio, r.scope(ctx))) ?? ratioOf(n.style.base.aspect)
    if (ratio) {
      cleanups.push(r.claimStyle(el, ["height"])) // the height is the ratio's, not the `h:` token's
      el.style.height = "auto"
      el.style.aspectRatio = String(ratio)
      const h = n.style.base.h
      if (h !== undefined) {
        el.style.maxWidth = `calc(${arbitrary(h)} * ${ratio})`
        el.style.marginInline = "auto"
      }
    }
    if (!n.escape?.complete) {
      el.append(n.escape ? streamingCode(n) : document.createElement("div"))
      return { el }
    }
    // a running canvas has no plate of its own: what the script doesn't paint shows what's behind it
    el.style.background = "transparent"
    el.style.boxShadow = "none"
    const rep = reporter(r, n, el, cleanups)
    const c = document.createElement("canvas")
    c.className = "jot-canvas-el"
    el.append(c)
    if (!("transferControlToOffscreen" in c)) {
      rep.unsupported("This browser can't hand a canvas to a sandboxed worker (OffscreenCanvas), so the script doesn't run.")
      return { el }
    }
    const worker = canvasWorker()
    const sink = {
      state: (s: Record<string, unknown>) => worker.postMessage({ t: "state", state: r.plain(s) }),
      event: (action: string, event: unknown) => worker.postMessage({ t: "event", action, event }),
      colors: (colors: Record<string, string>) => worker.postMessage({ t: "colors", colors }),
    }
    r.sinks.add(sink)
    worker.onmessage = (e) => {
      const m = e.data
      if (m.t === "set") r.setState(m.id, m.v)
      else if (m.t === "error") rep.fail(m.message, m.line)
      else if (m.t === "ready") rep.ok()
    }
    worker.onerror = (e) => {
      e.preventDefault()
      rep.fail(e.message || "the canvas script crashed")
    }
    cleanups.push(watchdog(worker, (m) => rep.fail(m), watchdogLimit()))
    let started = false
    const dpr = () => Math.min(2, devicePixelRatio || 1)
    // the size the script has: a new one wipes what it drew, so it's told only of one that is new
    let size = ""
    const measured = () => {
      const { width: w, height: h } = c.getBoundingClientRect()
      const now = `${w}x${h}x${dpr()}`
      const news = w > 0 && h > 0 && now !== size
      if (news) size = now
      return { w, h, news }
    }
    const start = () => {
      if (started || !el.isConnected) return
      const { w, h, news } = measured()
      if (!news) return
      started = true
      const off = c.transferControlToOffscreen()
      worker.postMessage({ t: "init", canvas: off, w, h, dpr: dpr(), colors: r.colors(), state: r.plainState(), source: n.escape!.source }, [off])
    }
    const ro = new ResizeObserver(() => {
      if (!started) return start()
      const { w, h, news } = measured()
      if (news) worker.postMessage({ t: "resize", w, h, dpr: dpr() })
    })
    ro.observe(c)
    requestAnimationFrame(start)
    const pt = (type: string) => (e: PointerEvent) => {
      const b = c.getBoundingClientRect()
      if (type === "down") c.setPointerCapture(e.pointerId)
      worker.postMessage({ t: "pointer", p: { type, x: e.clientX - b.left, y: e.clientY - b.top, pressure: e.pressure, buttons: e.buttons } })
    }
    c.addEventListener("pointerdown", pt("down"))
    c.addEventListener("pointermove", pt("move"))
    c.addEventListener("pointerup", pt("up"))
    c.addEventListener("pointercancel", pt("up"))
    c.addEventListener("pointerleave", pt("leave"))
    c.setAttribute("role", "img")
    c.setAttribute("aria-label", String(evalValue(n.props.label, r.scope(ctx)) ?? "drawing canvas"))
    cleanups.push(() => {
      ro.disconnect()
      worker.terminate()
      r.sinks.delete(sink)
    })
    return { el }
  },
})

registerComponent("chart", {
  build({ n, r, cleanups }) {
    const { el, height } = frame(n, 180)
    if (!n.escape?.complete) {
      el.append(n.escape ? streamingCode(n) : document.createElement("div"))
      return { el }
    }
    const rep = reporter(r, n, el, cleanups)
    const host = document.createElement("div")
    host.className = "jot-chart-host"
    el.append(host)
    const values = n.bind ? (r.store.get(n.bind) as unknown[] | undefined) : undefined
    const handle = mountChart(host, n.escape.source, values, height, (s) => (s.ok ? rep.ok() : rep.fail(s.message ?? "chart failed", s.line)))
    cleanups.push(() => handle.destroy())
    // rows added later (logic, a person, the agent) redraw the chart in place
    if (n.bind) {
      let last = values
      r.watch(el, () => {
        const v = r.store.get(n.bind!) as unknown[] | undefined
        if (v !== last) {
          last = v
          handle.update(v ? r.plain(v) : v)
        }
      })
    }
    return { el }
  },
})

registerComponent("html", {
  build({ n, ctx, r, cleanups }) {
    const el = document.createElement("div")
    el.className = "jot-html"
    if (!n.escape?.complete) {
      el.append(streamingCode(n))
      return { el }
    }
    const rep = reporter(r, n, el, cleanups)
    try {
      // `{#id}` (and `{^field}` in a collection's item) reads state, live: escaped, then sanitized like the rest
      const src = n.escape.source
      if (readsRefs(src)) {
        let last: string | undefined
        r.watch(el, () => {
          const filled = fillRefs(src, r.scope(ctx), true)
          if (filled === last) return
          last = filled
          el.replaceChildren(sanitizeHTML(filled))
        })
      } else el.append(sanitizeHTML(src))
      const problems = htmlProblems(n.escape.source)
      if (problems.length) rep.fail(problems.map((p) => (p.line ? `line ${p.line}: ${p.message}` : p.message)).join("; "), problems[0].line)
      else rep.ok()
    } catch (e) {
      rep.fail((e as Error).message)
    }
    return { el }
  },
})

registerComponent("json", {
  build({ n, r, cleanups }) {
    const el = document.createElement("div")
    el.className = "jot-col"
    if (n.escape?.complete) {
      const rep = reporter(r, n, el, cleanups)
      const bad = jsonProblem(n.escape.source)
      const unknown = bad ? [] : unknownTypes(n.children)
      if (bad) rep.fail(bad.message, bad.line)
      else if (unknown.length) rep.fail(`unknown component${unknown.length > 1 ? "s" : ""} ${unknown.map((t) => `"${t}"`).join(", ")} (each node's "type" must be a Jot component)`)
      else rep.ok()
    }
    return { el, host: el }
  },
})

function unknownTypes(ns: IRNode[], out = new Set<string>()): string[] {
  for (const c of ns) {
    if (!componentImpl(c.type)) out.add(c.type)
    unknownTypes(c.children, out)
  }
  return [...out]
}

registerComponent(["style", "logic"], {
  build() {
    const el = document.createElement("div")
    el.hidden = true
    return { el }
  },
  ownsChildren: true,
})
