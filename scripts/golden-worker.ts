// A worker thread for scripts/golden.ts: its own wasm instance, answering one job at a time.
import { init } from "../src/lang/compile"
import { outputs, prefixHashes, type Case } from "./golden-core"

export type Job = { kind: "cases"; cases: Case[] } | { kind: "prefixes"; c: Case; from: number; to: number; known?: string }

declare const self: {
  postMessage(m: unknown): void
  onmessage: ((e: { data: { id: number; job: Job } }) => void) | null
}

await init()
self.onmessage = (e) => {
  const { id, job } = e.data
  try {
    const result = job.kind === "cases" ? job.cases.map(outputs) : prefixHashes(job.c, job.from, job.to, job.known)
    self.postMessage({ id, result })
  } catch (err) {
    self.postMessage({ id, error: String((err as Error)?.stack ?? err) })
  }
}
self.postMessage({ ready: true })
