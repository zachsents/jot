// A sandboxed script that never yields (a `while (true)`) would spin its worker forever. The watchdog pings
// the worker; when it misses pongs for `limit` ms, the worker is terminated and the block fails with a clear
// error, which goes back to the agent like any other.
export function watchdog(worker: Worker, onStuck: (message: string) => void, limit = 3000) {
  // Count unanswered pings, not wall time: while the page itself is stalled it can
  // neither send a ping nor hear the worker's answer.
  const beat = 500
  let missed = 0
  let stopped = false
  const onMsg = (e: MessageEvent) => {
    if (e.data?.t === "pong") missed = 0
  }
  worker.addEventListener("message", onMsg)
  const timer = setInterval(() => {
    if (stopped) return
    if (document.hidden) {
      missed = 0
      return
    }
    if (missed * beat >= limit) {
      stopped = true
      clearInterval(timer)
      worker.terminate()
      onStuck(`the script ran for over ${Math.round(limit / 1000)}s without yielding (an endless loop?), so it was stopped`)
      return
    }
    missed++
    worker.postMessage({ t: "ping" })
  }, beat)
  return () => {
    stopped = true
    clearInterval(timer)
    worker.removeEventListener("message", onMsg)
  }
}
