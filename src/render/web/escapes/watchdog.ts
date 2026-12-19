// A sandboxed script that never yields (a `while (true)`) would spin its worker forever. The watchdog pings
// the worker; when it misses pongs for `limit` ms, the worker is terminated and the block fails with a clear
// error, which goes back to the agent like any other.
export function watchdog(worker: Worker, onStuck: (message: string) => void, limit = 3000) {
  let last = performance.now()
  let stopped = false
  const onMsg = (e: MessageEvent) => {
    if (e.data?.t === "pong") last = performance.now()
  }
  worker.addEventListener("message", onMsg)
  const timer = setInterval(() => {
    if (stopped) return
    if (document.hidden) {
      last = performance.now()
      return
    }
    if (performance.now() - last > limit) {
      stopped = true
      clearInterval(timer)
      worker.terminate()
      onStuck(`the script ran for over ${Math.round(limit / 1000)}s without yielding (an endless loop?), so it was stopped`)
      return
    }
    worker.postMessage({ t: "ping" })
  }, 500)
  return () => {
    stopped = true
    clearInterval(timer)
    worker.removeEventListener("message", onMsg)
  }
}
