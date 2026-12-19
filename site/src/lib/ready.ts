// html[data-ready="1"] once a page is drawn (its widgets too): checks and screenshots wait for it. The
// router clears it when a navigation starts.
import { useEffect } from "react"

export function setReady(on: boolean) {
  if (typeof document !== "undefined") document.documentElement.dataset.ready = on ? "1" : "0"
}

/** Mark the page drawn once `drawn` is true. */
export function useReady(drawn = true) {
  useEffect(() => {
    if (drawn) setReady(true)
  }, [drawn])
}
