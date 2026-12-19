// Which sandbox runs js blocks (logic and canvas). The default is wasm: QuickJS compiled to wasm in a
// Worker (workers/wasm.worker.ts), where a script gets only the host functions handed to it. The worker
// sandbox (the script as JS in a locked-down Worker: logic.worker.ts, canvas.worker.ts) is the interim
// path, kept as a fallback: `?sandbox=worker` on the page, or `setSandbox("worker")` before rendering.
import WasmWorker from "./workers/wasm.worker.ts?worker"
import LogicWorker from "./workers/logic.worker.ts?worker"
import CanvasWorker from "./workers/canvas.worker.ts?worker"

export type Sandbox = "wasm" | "worker"

let chosen: Sandbox | undefined

export function setSandbox(s: Sandbox | undefined) {
  chosen = s
}

export function sandbox(): Sandbox {
  if (chosen) return chosen
  try {
    const q = new URLSearchParams(location.search).get("sandbox")
    if (q === "worker" || q === "wasm") return q
  } catch {}
  return "wasm"
}

export function logicWorker(): Worker {
  return sandbox() === "worker" ? new LogicWorker() : new WasmWorker()
}

export function canvasWorker(): Worker {
  return sandbox() === "worker" ? new CanvasWorker() : new WasmWorker()
}

/**
 * How long the page's watchdog waits for a pong. In the wasm sandbox QuickJS stops a runaway script at 3s
 * by itself (with the line it was in), so the watchdog is only the backstop and waits longer.
 */
export function watchdogLimit(): number {
  return sandbox() === "worker" ? 3000 : 5000
}
