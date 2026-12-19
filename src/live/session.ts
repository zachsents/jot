// Live mode, with no UI of its own: a model writes Jot, it streams into a renderer, every escaped block is
// run for real, and any that fail go back to the model, which answers with ONLY the fixed blocks. They're
// spliced into the widget in place (the rest of the render never re-streams). Capped; while it repairs, the
// broken block shows a quiet "fixing" state instead of its error, and the error only shows after the cap.
// Used by the site, the benchmark and the MCP view.

import type { EscapeError } from "../render/web/core/renderer"

export interface RepairError extends EscapeError {
  source?: string
}

export interface GenerateRequest {
  prompt: string
  model?: string
  /** a repair turn: the widget so far and the blocks that failed in it */
  previous?: string
  errors?: RepairError[]
}

export type Generator = (req: GenerateRequest, signal?: AbortSignal) => AsyncIterable<string>

/** What a session needs from whatever draws the widget. */
export interface LiveTarget {
  /** draw this source now: a prefix while it streams, or the whole of it (`final`) once the stream ends */
  update(source: string, final?: boolean): void
  /** wait for every escaped block to compile or run, then list the failures (with their fence source) */
  check(): Promise<RepairError[]>
  /** hide block errors while repairing (true), or show them (false) */
  quiet(on: boolean): void
}

export interface Attempt {
  attempt: number
  errors: RepairError[]
  ms: number
  /** what the model sent this turn (the widget, or the fixed blocks) */
  text: string
}

export type LiveStatus =
  | { kind: "writing" }
  | { kind: "checking"; attempt: number }
  | { kind: "fixing"; attempt: number; of: number; errors: RepairError[] }
  | { kind: "clean" }
  | { kind: "repaired"; retries: number }
  | { kind: "failed"; retries: number; errors: RepairError[] }
  | { kind: "error"; message: string }

export const MAX_REPAIRS = 3

/** The model sometimes wraps the whole answer in a ``` fence: unwrap it. */
export function unwrap(s: string) {
  const m = /^\s*```[a-z]*\n([\s\S]*?)(\n```\s*)?$/.exec(s)
  return m && !/^\s*```(wgsl|js|javascript|json|css|vega-lite|html)\b/.test(s) ? m[1] : s
}

/**
 * Parse a repair answer: `fix <line>` followed by a fenced block, once per broken block. Returns the
 * replacements, or null when the answer is a whole widget instead (then it replaces the widget).
 */
export function parseFixes(answer: string): { line: number; lang: string; source: string }[] | null {
  const out: { line: number; lang: string; source: string }[] = []
  const re = /^fix\s+L?(\d+)\s*\n\s*```([a-z-]*)\n([\s\S]*?)\n\s*```/gm
  let m: RegExpExecArray | null
  while ((m = re.exec(answer))) out.push({ line: Number(m[1]), lang: m[2], source: m[3] })
  return out.length ? out : null
}

/** Replace the fence owned by the element on `line` (1-based) with new code, keeping its indentation. */
export function spliceFence(source: string, line: number, code: string, lang?: string): string {
  const lines = source.split("\n")
  // the fence starts on the owner's line (a bare fence) or right under it
  let start = -1
  for (let i = line - 1; i < Math.min(lines.length, line + 2); i++) if (lines[i]?.trim().startsWith("```")) {
    start = i
    break
  }
  if (start < 0) return source
  const indent = lines[start].slice(0, lines[start].length - lines[start].trimStart().length)
  let end = start + 1
  while (end < lines.length && lines[end].trim() !== "```") end++
  const open = lang ? `${indent}\`\`\`${lang}` : lines[start]
  const body = code.split("\n").map((l) => (l ? indent + l : l))
  return [...lines.slice(0, start), open, ...body, `${indent}\`\`\``, ...lines.slice(end + 1)].join("\n")
}

export class LiveSession {
  source = ""
  attempts: Attempt[] = []
  status: LiveStatus = { kind: "writing" }
  /** repairs spent so far (the cap counts the whole session, late errors included) */
  used = 0
  private abort = new AbortController()
  private prompt = ""
  private model?: string
  private lateTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private generate: Generator,
    private target: LiveTarget,
    private onStatus: (s: LiveStatus, session: LiveSession) => void = () => {},
    private maxRepairs = MAX_REPAIRS,
  ) {}

  private set(s: LiveStatus) {
    this.status = s
    this.onStatus(s, this)
  }

  cancel() {
    this.abort.abort()
  }

  private async streamOnce(req: GenerateRequest, into: (text: string) => void): Promise<string> {
    let text = ""
    for await (const chunk of this.generate(req, this.abort.signal)) {
      text += chunk
      into(text)
    }
    return text
  }

  /** A model call that fails or comes back empty gets one more go before it counts. */
  private async stream(req: GenerateRequest, into: (text: string) => void): Promise<string> {
    let text = ""
    try {
      text = await this.streamOnce(req, into)
    } catch (e) {
      if (this.abort.signal.aborted) throw e
    }
    if (text.trim()) return text
    return this.streamOnce(req, into)
  }

  /**
   * A block that fails after the loop ended (a click handler that throws, a timer, data that arrives
   * later) starts another repair, from what's left of the cap.
   */
  lateError() {
    if (!["clean", "repaired"].includes(this.status.kind) || this.used >= this.maxRepairs) return
    clearTimeout(this.lateTimer)
    // let a burst of errors land together
    this.lateTimer = setTimeout(() => {
      if (!["clean", "repaired"].includes(this.status.kind)) return
      this.target.quiet(true)
      void this.repair(this.prompt, this.model)
    }, 400)
  }

  /** Write a widget from a prompt, then repair its escaped blocks until they all run (or the cap). */
  async run(prompt: string, model?: string): Promise<LiveStatus> {
    this.attempts = []
    this.used = 0
    this.prompt = prompt
    this.model = model
    this.set({ kind: "writing" })
    this.target.quiet(true)
    const t0 = performance.now()
    let text: string
    try {
      text = await this.stream({ prompt, model }, (t) => {
        this.source = unwrap(t)
        this.target.update(this.source)
      })
    } catch (e) {
      this.target.quiet(false)
      this.set({ kind: "error", message: String((e as Error).message ?? e) })
      return this.status
    }
    this.source = unwrap(text)
    if (!this.source.trim()) {
      this.set({ kind: "error", message: "the model sent nothing" })
      return this.status
    }
    // the stream ended: the source is complete (a last line with no newline isn't half written)
    this.target.update(this.source, true)
    return this.repair(prompt, model, t0, text)
  }

  /** Check the current widget and repair until clean or capped. */
  async repair(prompt: string, model?: string, t0 = performance.now(), firstText = this.source): Promise<LiveStatus> {
    let text = firstText
    for (;;) {
      this.set({ kind: "checking", attempt: this.attempts.length })
      const errors = await this.target.check()
      this.attempts.push({ attempt: this.attempts.length, errors, ms: Math.round(performance.now() - t0), text })
      if (!errors.length) {
        this.target.quiet(false)
        this.set(this.used ? { kind: "repaired", retries: this.used } : { kind: "clean" })
        return this.status
      }
      if (this.used >= this.maxRepairs) {
        this.target.quiet(false)
        this.set({ kind: "failed", retries: this.used, errors })
        return this.status
      }
      this.used++
      this.set({ kind: "fixing", attempt: this.used, of: this.maxRepairs, errors })
      t0 = performance.now()
      try {
        text = await this.stream({ prompt, model, previous: this.source, errors }, () => {})
      } catch (e) {
        this.target.quiet(false)
        this.set({ kind: "error", message: String((e as Error).message ?? e) })
        return this.status
      }
      const fixesIn = parseFixes(text)
      if (fixesIn) {
        // splice bottom-up so earlier line numbers stay right
        for (const f of [...fixesIn].sort((a, b) => b.line - a.line)) this.source = spliceFence(this.source, f.line, f.source, f.lang || undefined)
      } else if (unwrap(text).trim()) this.source = unwrap(text) // the model re-sent the whole widget
      this.target.update(this.source, true)
    }
  }
}

/** The server's model stream (`/api/generate`), as a Generator. */
export function serverGenerator(base = ""): Generator {
  return async function* (req, signal) {
    let pass: string | null = null
    try {
      pass = localStorage.getItem("jot.pass")
    } catch {}
    const headers: Record<string, string> = { "content-type": "application/json" }
    if (pass) headers["x-jot-pass"] = pass
    const res = await fetch(`${base}/api/generate`, { method: "POST", headers, body: JSON.stringify(req), signal })
    if (!res.ok || !res.body) throw new Error(await res.text())
    const reader = res.body.getReader()
    const dec = new TextDecoder()
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return
      yield dec.decode(value, { stream: true })
    }
  }
}
