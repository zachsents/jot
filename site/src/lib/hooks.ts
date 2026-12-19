// What checks and scripts read from a page (tests/site.check.ts, scripts/media.ts): window.__jotSite.
// Pages put their state here as they draw; nothing on the site reads it.
import type { AnyRouter } from "@tanstack/react-router"
import { setResults, type Results } from "./results"

export const galleryState = { blocks: 0, tiles: 0, rendered: 0, thrown: [] as { family: string; name: string; error: string }[], escapeErrors: [] as { family: string; name: string; message: string }[] }
export const benchState = { tiles: 0, rendered: 0, thrown: [] as { id: string; error: string }[], escapeErrors: [] as { id: string; message: string }[] }
/** The overview's split view, while it's on screen (the SplitView instance). */
export const live: { view: unknown } = { view: null }

export function installHooks(router: AnyRouter) {
  ;(window as any).__jotSite = {
    get route() {
      const p = router.state.location.pathname
      return p === "/" ? "" : p.slice(1)
    },
    gallery: async () => galleryState,
    bench: async () => benchState,
    view: async () => live.view,
    /** swap the bench results (null: not measured); the pages showing them redraw */
    setResults(r: Results | null) {
      setResults(r)
    },
    /** go to a page without a reload */
    go: (to: string) => router.navigate({ to }),
  }
}
