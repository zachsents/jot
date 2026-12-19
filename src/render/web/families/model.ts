// The model component (vocab `model`): a 3D model to turn and zoom, in Switch's studio (house/model.rs,
// model3d.rs; iPhone ModelPart.swift). This module is the light half every page loads: the box, its
// controls (drag, pinch, Ctrl/Cmd+wheel, arrows, + − 0), the spinner and the stop mark, the `live` builds
// and the error channel. The studio itself (three.js) is ./model/view.ts, imported the first time a model has
// a file to show, so a page without a model never loads three.
//
// `live` is Switch's part built from values: whenever the resolved `args:` change, the action is called with
// them 80 ms later (one call at a time, the newest values next), and the `src`, `name` and `error` it answers
// are written where those props are bound; values built before show their model at once. A draft answer is
// shown and asked for again once the values have rested 300 ms.

import "./model.css"
import type { IRNode } from "../../../lang/ir"
import { evalValue, isExpr } from "../../../lang/eval"
import { registerComponent, type Ctx } from "../core/registry"
import { setIn, truthy, type WebRenderer } from "../core/renderer"
import { componentReporter } from "../escapes/components"
import { h, partClass } from "../components/dom"
import type { CameraState, ModelView, ViewState } from "./model/view"

type ViewModule = typeof import("./model/view")

let viewModule: Promise<ViewModule> | null = null
/** The studio's module (three.js), the first time a model has something to show. */
function studioModule() {
  viewModule ??= import("./model/view").catch((e) => {
    viewModule = null
    throw e
  })
  return viewModule
}

const TAU = Math.PI * 2
const HINT = "Drag or use the arrow keys to turn it, + and − to zoom, 0 to reset."
/** A finished line whose file is still to come (a stream) waits this long before it loads. */
const SETTLE = 700
/** `live`: how long changed values rest before they're built, and a draft's before it's asked for again. */
const REST = 80
const DRAFT_REST = 300

const SPINNER = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">${Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4
  const [s, c] = [Math.sin(a), -Math.cos(a)]
  return `<path d="M${(8 + s * 3.6).toFixed(2)} ${(8 + c * 3.6).toFixed(2)}L${(8 + s * 6.6).toFixed(2)} ${(8 + c * 6.6).toFixed(2)}" opacity="${(1 - i * 0.1).toFixed(2)}"/>`
}).join("")}</svg>`

/** Switch's stop mark: a red octagon with a bar. */
const STOP = `<svg viewBox="0 0 16 16" aria-hidden="true"><path class="jot-model-stop-fill" d="M5.1 1h5.8L15 5.1v5.8L10.9 15H5.1L1 10.9V5.1z"/><rect class="jot-model-stop-bar" x="4.2" y="7" width="7.6" height="2" rx="1"/></svg>`

const str = (v: unknown) => (v === undefined || v === null || typeof v === "object" ? "" : String(v)).trim()

/** What a node's file is called: its name, else its URL's last part when that has an extension. */
function fileLabel(src: string, name: string) {
  if (name) return name
  const last = decodeURIComponent(src.split(/[?#]/)[0].split("/").pop() ?? "")
  return /\.[a-z0-9]{2,5}$/i.test(last) ? last : ""
}

/** What a re-render takes over from the build it replaces: the canvas (its last frame), the camera. */
interface Kept {
  src: string
  canvas: HTMLCanvasElement
  camera: CameraState | null
  touched: boolean
  at: number
  timer?: ReturnType<typeof setTimeout>
}

// ------------------------------------------------------------------ live builds

interface Made {
  src?: unknown
  name?: unknown
  error?: unknown
  draft?: unknown
  stale?: unknown
}

/** A tool's answer as the values it made (an MCP result's `structuredContent`, or the object itself). */
function madeOf(result: unknown): Made | null {
  if (!result || typeof result !== "object" || Array.isArray(result)) return null
  const sc = (result as { structuredContent?: unknown }).structuredContent
  return sc && typeof sc === "object" && !Array.isArray(sc) ? (sc as Made) : (result as Made)
}

/**
 * A part's builds (house/model.rs's `Building`): the newest values seen, the last sent, whether a call is out,
 * and each set's model. Kept per element across re-renders, so a rebuild neither fires nor loses a change.
 */
class Builds {
  n: IRNode | null = null
  ctx: Ctx | null = null
  seen?: string
  sent?: string
  calling = false
  timer?: ReturnType<typeof setTimeout>
  built = new Map<string, { src: unknown; name: unknown }>()

  constructor(readonly r: WebRenderer) {}

  attach(n: IRNode, ctx: Ctx) {
    this.n = n
    this.ctx = ctx
  }

  detach(n: IRNode) {
    if (this.n === n) this.n = null
  }

  /** The resolved `args:` now. The first set is what the data was built from: nothing is called for it. */
  changed(args: unknown, src: unknown, name: unknown) {
    const key = JSON.stringify(args ?? null)
    if (this.seen === undefined) {
      this.seen = this.sent = key
      this.built.set(key, { src, name })
      return
    }
    if (key === this.seen) return
    this.seen = key
    // values built before show their model now; the tool still hears them
    const hit = this.built.get(key)
    if (hit) {
      this.put("src", hit.src)
      this.put("name", hit.name)
    }
    if (this.timer === undefined)
      this.timer = setTimeout(() => {
        this.timer = undefined
        void this.next()
      }, REST)
  }

  /** Write a value where the prop is bound: a data model path (`src:@src`), or the row's field (`src:^src`). */
  private put(key: "src" | "name" | "error", v: unknown) {
    const p = this.n?.props[key]
    if (!p || !isExpr(p) || v === undefined) return
    if (p.k === "state") this.r.write(p.id, v)
    else if (p.k === "field") this.ctx?.update?.((row) => setIn(row, p.name, v) as Record<string, unknown>)
  }

  /** The newest values built, unless a call is out (its answer builds them next) or they were sent already. */
  async next() {
    const { n, ctx, r } = this
    if (!n || !ctx || this.calling || this.seen === undefined || this.sent === this.seen) return
    const key = this.seen
    this.calling = true
    this.sent = key
    let res: { fired: boolean; ok: boolean; result?: unknown; error?: string }
    try {
      res = await r.call(n, ctx)
    } catch (e) {
      res = { fired: true, ok: false, error: String((e as Error)?.message ?? e) }
    } finally {
      this.calling = false
    }
    if (!res.fired) return
    const newest = this.seen === key
    const made = res.ok ? madeOf(res.result) : null
    const src = made && typeof made.src === "string" && made.src ? made.src : undefined
    if (made) {
      if (src && !made.draft) this.built.set(key, { src, name: made.name })
      if (newest) {
        if ("src" in made) this.put("src", made.src)
        if ("name" in made) this.put("name", made.name)
        // a stale answer (values the tool has moved past) leaves the error as it is
        if (!made.stale) {
          if ("error" in made) this.put("error", made.error ?? "")
          else if (src) this.put("error", "")
        }
      }
    } else if (!res.ok && newest) this.put("error", res.error || "Build failed")
    if (made?.draft && newest && src) {
      // asked again, built exactly, once the values have rested (unless newer ones go first)
      this.sent = undefined
      this.timer ??= setTimeout(() => {
        this.timer = undefined
        void this.next()
      }, DRAFT_REST)
    } else void this.next()
  }
}

// ------------------------------------------------------------------ the component

registerComponent("model", {
  build({ n, ctx, r, cleanups }) {
    const el = h("div", "jot-model")
    const view = h("div", `jot-model-view ${partClass(n, "view")}`)
    view.tabIndex = 0
    view.setAttribute("role", "img")
    view.setAttribute("aria-roledescription", "3D model")
    const id = `model:${ctx.prefix}${n.key}`
    const kept = r.shared.get(id) as Kept | undefined
    const fresh = kept && performance.now() - kept.at < 3000 ? kept : undefined
    if (kept) {
      clearTimeout(kept.timer)
      r.shared.delete(id)
    }
    // a re-render keeps the canvas (and the frame on it) until its model is drawn again
    const canvas = fresh?.canvas ?? h("canvas", "jot-model-canvas")
    canvas.className = "jot-model-canvas"
    canvas.setAttribute("aria-hidden", "true")
    view.append(canvas)
    const spin = h("span", "jot-model-spin")
    spin.setAttribute("aria-hidden", "true")
    spin.innerHTML = SPINNER
    spin.hidden = true
    const note = h("div", `jot-model-note ${partClass(n, "error")}`)
    note.setAttribute("role", "status")
    const mark = h("span", "jot-model-stop")
    mark.innerHTML = STOP
    const noteText = h("span", "jot-model-note-text")
    const noteDetail = h("span", "jot-model-note-detail")
    note.append(mark, noteText, noteDetail)
    note.hidden = true
    el.append(view, spin, note)
    // `h:` sizes the box: the 4:3 default gives way (an `aspect:` keeps it)
    if (n.style.base.h !== undefined && n.style.base.aspect === undefined) el.dataset.sized = ""

    const read = (k: string) => evalValue(n.props[k], r.scope(ctx))
    const srcProp = n.props.src ?? n.value
    const bound = isExpr(srcProp)
    let mv: ModelView | null = null
    let disposed = false
    let viewState: ViewState = { phase: "empty", swapping: false }
    let shown = { src: "", name: "", up: "" }
    let lookKey = ""
    let look = {}
    let touched = fresh?.touched ?? false
    let starting = false
    let connected = false
    let startWanted = false
    // the file's own error goes to the agent (a stream's half-written line has none yet)
    const rep = n.partial ? null : componentReporter(r, n, ctx, cleanups)
    let reported = ""
    const report = (message: string) => {
      if (!rep || reported === message) return
      reported = message
      if (message) rep.fail(message)
      else rep.clear()
    }

    const reduced = matchMedia("(prefers-reduced-motion: reduce)")
    const spinWanted = () => truthy(read("autorotate")) && !touched && !reduced.matches
    const onReduced = () => mv?.spin(spinWanted())
    reduced.addEventListener("change", onReduced)
    cleanups.push(() => reduced.removeEventListener("change", onReduced))

    /** Someone turned or zoomed it: autorotate stops for good. */
    const interact = () => {
      if (touched) return
      touched = true
      mv?.spin(false)
    }

    // ---------------------------------------------------------------- what the box shows

    let deferredNoSrc: ReturnType<typeof setTimeout> | undefined
    cleanups.push(() => clearTimeout(deferredNoSrc))

    const ui = () => {
      if (disposed) return
      const call = r.callState(n, ctx)
      const loaded = viewState.phase === "ready"
      const loading = starting || viewState.phase === "loading"
      const dataError = str(read("error"))
      // a failed call is the error when nothing bound shows one
      const errorBound = isExpr(n.props.error)
      const callError = !errorBound && call.error ? `Build failed: ${call.error}` : ""
      const fileError = viewState.error
      el.dataset.phase = starting ? "loading" : viewState.phase
      el.toggleAttribute("data-error", !!(fileError || dataError || callError))
      // the spinner: in the middle while the first model comes, in the corner while the next one does
      const busyCorner = loaded && (viewState.swapping || call.pending)
      const busyMiddle = !loaded && !fileError && !dataError && (loading || call.pending)
      spin.hidden = !(busyCorner || busyMiddle)
      spin.toggleAttribute("data-corner", busyCorner)
      view.setAttribute("aria-busy", String(busyCorner || busyMiddle))
      // the note: why it failed (centred with no model, a corner pill over one), or that there's nothing
      let text = ""
      let detail = ""
      let stop = true
      const file = fileLabel(shown.src, shown.name)
      if (fileError && !loaded) {
        text = file ? `Can't load ${file}` : "Can't load the model"
        detail = fileError.short
      } else if (dataError) text = dataError
      else if (fileError) text = `Can't load ${file || "the new model"}: ${fileError.short.toLowerCase()}`
      else if (callError) text = callError
      else if (!shown.src && !busyMiddle && !n.partial) {
        text = "No model"
        stop = false
      }
      note.hidden = !text
      note.toggleAttribute("data-corner", !!text && loaded)
      note.toggleAttribute("data-quiet", !stop)
      mark.hidden = !stop
      noteText.textContent = text
      noteDetail.textContent = detail
      noteDetail.hidden = !detail
      note.title = detail ? `${text}: ${detail}` : text
      // the accessible name: the model on screen (a failed swap leaves the last good one), how to use it, what's wrong
      const onScreen = loaded && viewState.shown ? fileLabel(viewState.shown.src, viewState.shown.name) : file
      const name = str(read("label")) || r.label(n, ctx) || onScreen || "Model"
      const said = [`${name}.`, loaded ? HINT : loading ? "Loading." : "", text && stop ? `${detail ? `${text}: ${detail}` : text}.` : ""]
      view.setAttribute("aria-label", said.filter(Boolean).join(" "))
    }

    const onState = (s: ViewState) => {
      viewState = s
      if (s.error) report(`can't load the model: ${s.error.full}`)
      else if (s.phase === "ready" || s.phase === "empty") report("")
      ui()
    }

    // ---------------------------------------------------------------- the studio, once there's a file

    const start = () => {
      if (disposed) return
      if (mv) {
        mv.show(shown.src, { name: shown.name, up: shown.up })
        return
      }
      // a widget drawn off the page (one whose renderer has gone) never starts the studio
      if (!connected) {
        startWanted = true
        return
      }
      // the studio is on its way: it shows whatever is asked for by the time it's here
      if (starting) return
      starting = true
      ui()
      studioModule().then(
        (m) => {
          starting = false
          if (disposed) return
          mv = m.createView({ canvas, box: view, onState, keepFrame: !!fresh })
          if (fresh && fresh.src === shown.src) mv.restore(fresh.camera)
          mv.setLook(look)
          mv.spin(spinWanted())
          mv.show(shown.src, { name: shown.name, up: shown.up })
          ui()
        },
        (e) => {
          starting = false
          viewState = { phase: "failed", swapping: false, error: { short: "The 3D viewer didn't load", full: `the 3D viewer (three.js) didn't load: ${String((e as Error)?.message ?? e)}` } }
          report(`can't show the model: ${viewState.error!.full}`)
          ui()
        },
      )
    }

    // the studio starts once the box is on the page (a renderer that's gone may still draw its tree, off it)
    r.whenConnected(
      el,
      () => {
        connected = true
        if (startWanted) start()
      },
      cleanups,
    )
    let settleTimer: ReturnType<typeof setTimeout> | undefined
    cleanups.push(() => clearTimeout(settleTimer))
    const show = () => {
      clearTimeout(settleTimer)
      if (!shown.src) {
        mv?.show("")
        if (!mv) viewState = { phase: "empty", swapping: false }
        // no file: a finished line with none written is the model's error; one bound to data that's empty
        // may still fill (a build on its way), so that waits a moment, and a live part's build fills it
        clearTimeout(deferredNoSrc)
        if (!rep) return ui()
        if (!srcProp) report(`the model has no src: give it a file, src:"/media/part.stl" (STL, GLB or glTF)`)
        else if (!truthy(read("live")))
          deferredNoSrc = setTimeout(() => {
            if (!shown.src && !disposed) report(`the model's src is empty (src:${bound ? "a value from the data" : '""'}): give it an STL, GLB or glTF file`)
          }, 2500)
        else report("")
        return ui()
      }
      clearTimeout(deferredNoSrc)
      // a half-written line's file loads once the stream has rested (its URL may still be growing)
      if (n.partial && !mv) settleTimer = setTimeout(start, SETTLE)
      else start()
      ui()
    }

    r.watch(el, () => {
      const src = str(evalValue(srcProp, r.scope(ctx)))
      const name = str(read("name"))
      const up = str(read("up"))
      if (src !== shown.src || name !== shown.name || up !== shown.up) {
        shown = { src, name, up }
        show()
      }
      const layer = Number(read("layer"))
      look = { color: str(read("color")) || undefined, material: str(read("material")) || undefined, layer: str(read("layer")) && Number.isFinite(layer) ? layer : undefined }
      const lk = JSON.stringify(look)
      if (lk !== lookKey) {
        lookKey = lk
        mv?.setLook(look)
      }
      mv?.spin(spinWanted())
      ui()
    })

    // ---------------------------------------------------------------- live: build from the values

    if (n.props.live !== undefined && n.props.args !== undefined) {
      const bid = `model-builds:${ctx.prefix}${n.key}`
      let builds = r.shared.get(bid) as Builds | undefined
      if (!builds) r.shared.set(bid, (builds = new Builds(r)))
      const b = builds
      b.attach(n, ctx)
      cleanups.push(() => b.detach(n))
      r.watch(el, () => {
        if (!truthy(read("live"))) return
        b.changed(r.argsOf(n, ctx), evalValue(srcProp, r.scope(ctx)), read("name"))
      })
    }

    // ---------------------------------------------------------------- the theme

    const sink = { colors: () => mv?.theme() }
    r.sinks.add(sink)
    cleanups.push(() => r.sinks.delete(sink))

    // ---------------------------------------------------------------- turning and zooming

    const pointers = new Map<number, { x: number; y: number }>()
    const spread = () => {
      const [a, b] = [...pointers.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    view.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return
      if (pointers.size >= 2) return
      try {
        view.setPointerCapture(e.pointerId)
      } catch {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      el.toggleAttribute("data-dragging", true)
      interact()
    })
    view.addEventListener("pointermove", (e) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      if (pointers.size === 1) {
        // a drag of the box's height turns it once round, both ways (OrbitControls' measure)
        const tall = view.clientHeight || 1
        mv?.turn((-TAU * (e.clientX - prev.x)) / tall, (-TAU * (e.clientY - prev.y)) / tall)
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      } else {
        // two fingers: the pinch zooms by how far apart they've moved
        const before = spread()
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const after = spread()
        if (before > 0 && after > 0) mv?.zoom(before / after)
      }
    })
    const lift = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      if (!pointers.size) el.removeAttribute("data-dragging")
    }
    view.addEventListener("pointerup", lift)
    view.addEventListener("pointercancel", lift)
    view.addEventListener("lostpointercapture", lift)
    // the wheel scrolls the page past it; with Ctrl/Cmd (a trackpad's pinch is a Ctrl wheel) it zooms
    view.addEventListener(
      "wheel",
      (e) => {
        if (!(e.ctrlKey || e.metaKey) || !mv) return
        e.preventDefault()
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? view.clientHeight || 400 : 1
        const dy = Math.max(-60, Math.min(60, e.deltaY * unit))
        mv.zoom(Math.exp(dy * 0.01))
        interact()
      },
      { passive: false },
    )
    // Safari's trackpad pinch (touch pinches come as pointers)
    let gesture = 1
    view.addEventListener("gesturestart", (e) => {
      e.preventDefault()
      gesture = 1
    })
    view.addEventListener("gesturechange", (e) => {
      e.preventDefault()
      if (pointers.size) return
      const scale = (e as unknown as { scale: number }).scale || 1
      mv?.zoom(gesture / scale)
      gesture = scale
      interact()
    })
    view.addEventListener("keydown", (e) => {
      // the browser's own Ctrl/Cmd shortcuts (zoom the page, …) stay the browser's
      if (e.ctrlKey || e.metaKey || e.altKey || !mv) return
      const step = ((e.shiftKey ? 45 : 15) * Math.PI) / 180
      switch (e.key) {
        case "ArrowLeft":
          mv.turn(step, 0)
          break
        case "ArrowRight":
          mv.turn(-step, 0)
          break
        case "ArrowUp":
          mv.turn(0, -step)
          break
        case "ArrowDown":
          mv.turn(0, step)
          break
        case "+":
        case "=":
          mv.zoom(1 / 1.25)
          break
        case "-":
        case "_":
        case "−":
          mv.zoom(1.25)
          break
        case "0":
          mv.reset()
          break
        default:
          return
      }
      e.preventDefault()
      interact()
    })

    // a debug handle for checks and the bench: what the studio holds
    Object.defineProperty(el, "jotModel", {
      configurable: true,
      value: {
        info: () => mv?.info() ?? null,
        stats: () => viewModule?.then((m) => ({ ...m.stats, memory: m.memory() })) ?? Promise.resolve(null),
      },
    })

    cleanups.push(() => {
      disposed = true
      // a re-render takes over the canvas and the camera; anything else lets them go in a moment
      const k: Kept = { src: shown.src, canvas, camera: mv?.cameraState() ?? fresh?.camera ?? null, touched, at: performance.now() }
      k.timer = setTimeout(() => {
        if (r.shared.get(id) === k) r.shared.delete(id)
      }, 3000)
      r.shared.set(id, k)
      mv?.dispose()
      mv = null
    })
    ui()
    return { el }
  },
})
