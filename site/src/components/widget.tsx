// A live Jot widget: the source compiled in the browser and drawn by the renderer, the same as the gallery.
// The renderer needs the DOM, so it loads in the browser only; the server leaves the host empty.
import { useEffect, useRef, type ReactNode } from "react"
import type { AgentEvent, EscapeError, WebRenderer } from "../../../src/render/web"
import { timedCompile } from "../lib/compile-time"
import { Icon } from "./ui"

export type WidgetHooks = {
  onEvent?: (ev: AgentEvent) => void
  onApprove?: (ev: AgentEvent) => Promise<boolean>
  onEscapeError?: (e: EscapeError) => void
  /** drawn (or failed to): `error` when the renderer threw */
  onDrawn?: (error?: string) => void
  /** how long the source took to compile, in ms */
  onCompiled?: (ms: number) => void
}

// Draws are spread over frames, about 24 ms of work each, so a page of a hundred widgets stays responsive.
const queue: (() => void)[] = []
let raf = 0
function schedule(draw: () => void) {
  queue.push(draw)
  if (!raf)
    raf = requestAnimationFrame(function batch() {
      const t0 = performance.now()
      while (queue.length && performance.now() - t0 < 24) queue.shift()!()
      raf = queue.length ? requestAnimationFrame(batch) : 0
    })
  return () => {
    const i = queue.indexOf(draw)
    if (i >= 0) queue.splice(i, 1)
  }
}

let libs: Promise<[typeof import("../../../src/render/web"), typeof import("../../../src/lang/compile")]> | null = null
/** The renderer and the compiler (wasm: initialized once). */
export function loadLibs() {
  libs ??= Promise.all([import("../../../src/render/web"), import("../../../src/lang/compile")]).then(async (m) => {
    await m[1].init()
    return m
  })
  return libs
}

let warm: Promise<void> | null = null
/**
 * The js-block sandbox's script, loaded once before any widget draws. The renderer's watchdog starts its
 * clock when it creates a block's worker, so a worker still downloading its script (700 KB of QuickJS on a
 * slow connection, or a cold dev server) reads as an endless loop. One worker loads it first; every later
 * one comes from the cache. Resolves on the worker's first pong, or after 30s regardless.
 */
export function sandboxReady() {
  warm ??= import("../../../src/render/web/escapes/sandbox").then(
    (s) =>
      new Promise<void>((done) => {
        const workers = s.sandbox() === "worker" ? [s.logicWorker(), s.canvasWorker()] : [s.logicWorker()]
        let left = workers.length
        const finish = () => {
          clearTimeout(cap)
          for (const w of workers) w.terminate()
          done()
        }
        const cap = setTimeout(finish, 30000)
        for (const w of workers) {
          w.addEventListener("message", (e) => e.data?.t === "pong" && --left === 0 && finish())
          w.addEventListener("error", finish)
          w.postMessage({ t: "ping" })
        }
      }),
    () => {},
  )
  return warm
}

export function Widget({ source, data, final, className = "tile-widget", ...hooks }: WidgetHooks & { source: string; data?: Record<string, unknown[]>; final?: boolean; className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const latest = useRef(hooks)
  latest.current = hooks
  useEffect(() => {
    let renderer: WebRenderer | null = null
    let unschedule = () => {}
    let gone = false
    const theme = () => renderer?.onTheme()
    addEventListener("jot-theme", theme)
    void Promise.all([loadLibs(), sandboxReady()]).then(([[{ WebRenderer }, { compile }]]) => {
      if (gone) return
      unschedule = schedule(() => {
        const el = host.current
        if (!el || gone) return
        try {
          const { compiled: c, ms } = timedCompile(compile, source, { data, final })
          latest.current.onCompiled?.(ms)
          renderer = new WebRenderer(el, {
            emit: (ev) => latest.current.onEvent?.(ev),
            approve: (ev) => latest.current.onApprove?.(ev) ?? Promise.resolve(true),
            escapeError: (e) => latest.current.onEscapeError?.(e),
          })
          renderer.render(c.ir)
          latest.current.onDrawn?.()
        } catch (e) {
          const error = String((e as Error)?.message ?? e)
          try {
            renderer?.destroy()
          } catch {}
          renderer = null
          el.replaceChildren()
          latest.current.onDrawn?.(error)
        }
      })
    })
    return () => {
      gone = true
      unschedule()
      removeEventListener("jot-theme", theme)
      try {
        renderer?.destroy()
      } catch {}
    }
    // a widget is drawn once per source and data
  }, [source, data, final])
  return <div ref={host} className={className} />
}

/** What a widget shows in its place when the renderer threw. */
export function WidgetError({ what, error }: { what: string; error: string }): ReactNode {
  return (
    <div className="err-card" role="alert">
      <span className="err-icon">
        <Icon name="alert" size={16} />
      </span>
      <div>
        <strong>This {what} threw while rendering</strong>
        <code>{error.slice(0, 300)}</code>
      </div>
    </div>
  )
}
