// The live demo on /model: one of the Jot models runs in this browser tab (llama.cpp as wasm, on WebGPU where
// the browser has it, through wllama), writes Jot for the brief, and the page compiles and draws each prefix
// as it streams, the same way the overview's split view does. Nothing loads until the reader asks: the GGUF
// is 0.8 or 2 GB, fetched from Hugging Face once and kept in the browser's cache.
import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/react/progress"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { Textarea } from "@ui-sdk/react/textarea"
import { useEffect, useMemo, useRef, useState } from "react"
import type { Wllama } from "@wllama/wllama"
import type { WebRenderer } from "../../../src/render/web"
import { highlightShorthand } from "../lib/highlight"
import { BROWSER_MODELS, DEMO_BRIEFS, ggufUrl, modelPrompt, type BrowserModel } from "../lib/model"
import { Btn } from "./ui"
import { loadLibs, sandboxReady } from "./widget"

type Phase = "idle" | "loading" | "ready" | "writing" | "done" | "stopped" | "failed"

/** One model in memory at a time: switching models unloads the other. */
let loaded: { id: BrowserModel["id"]; w: Wllama } | null = null

async function loadModel(m: BrowserModel, onProgress: (f: number) => void): Promise<Wllama> {
  if (loaded?.id === m.id) return loaded.w
  if (loaded) {
    await loaded.w.exit().catch(() => {})
    loaded = null
  }
  const [{ Wllama, LoggerWithoutDebug }, wasm] = await Promise.all([import("@wllama/wllama"), import("@wllama/wllama/esm/wasm/wllama.wasm?url")])
  const w = new Wllama({ default: wasm.default }, { logger: LoggerWithoutDebug })
  await w.loadModelFromUrl(ggufUrl(m), { n_ctx: 4096, progressCallback: ({ loaded, total }: { loaded: number; total: number }) => total && onProgress(loaded / total) })
  loaded = { id: m.id, w }
  return w
}

const gpuNow = () => typeof navigator !== "undefined" && "gpu" in navigator

export function ModelDemo() {
  const [modelId, setModelId] = useState<BrowserModel["id"]>("small")
  const model = BROWSER_MODELS.find((m) => m.id === modelId)!
  const [brief, setBrief] = useState(DEMO_BRIEFS[0])
  const [phase, setPhase] = useState<Phase>("idle")
  const [progress, setProgress] = useState(0)
  const [source, setSource] = useState("")
  const [error, setError] = useState("")
  const [stats, setStats] = useState<{ firstMs?: number; tokens?: number; ms?: number }>({})
  const [gpu, setGpu] = useState<boolean | null>(null)
  const [have, setHave] = useState<BrowserModel["id"] | null>(null)

  const host = useRef<HTMLDivElement>(null)
  const code = useRef<HTMLPreElement>(null)
  const renderer = useRef<WebRenderer | null>(null)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    setGpu(gpuNow())
    setHave(loaded?.id ?? null)
    return () => {
      abort.current?.abort()
      try {
        renderer.current?.destroy()
      } catch {}
    }
  }, [])

  // the source pane follows the stream
  useEffect(() => {
    const el = code.current
    if (el && phase === "writing") el.scrollTop = el.scrollHeight
  }, [source, phase])

  const lines = useMemo(() => highlightShorthand(source.replace(/\s+$/, "")), [source])
  const busy = phase === "loading" || phase === "writing"

  async function run() {
    if (busy || !brief.trim()) return
    setError("")
    try {
      if (loaded?.id !== model.id) {
        setPhase("loading")
        setProgress(0)
      }
      const [w, libs] = await Promise.all([loadModel(model, setProgress), loadLibs(), sandboxReady()]).then(([w, libs]) => [w, libs] as const)
      setHave(model.id)
      const [{ WebRenderer }, { compile }] = libs
      const el = host.current
      if (!el) return
      try {
        renderer.current?.destroy()
      } catch {}
      el.replaceChildren()
      const r = new WebRenderer(el, { emit: () => {}, approve: () => Promise.resolve(true) })
      renderer.current = r

      let text = ""
      let raf = 0
      const draw = (final: boolean) => {
        try {
          r.render(compile(text, { final }).ir)
        } catch {}
      }
      setSource("")
      setStats({})
      setPhase("writing")
      const ctl = new AbortController()
      abort.current = ctl
      const t0 = performance.now()
      let first = 0
      let n = 0
      try {
        await w.createCompletion({
          prompt: modelPrompt(brief),
          max_tokens: 2048,
          temperature: 0,
          stop: ["<|im_end|>"],
          stream: true,
          abortSignal: ctl.signal,
          onData: (c) => {
            const piece = c.choices[0]?.text ?? ""
            if (!piece) return
            if (!first) first = performance.now() - t0
            n++
            text += piece
            setSource(text)
            setStats({ firstMs: first, tokens: n, ms: performance.now() - t0 })
            if (!raf) raf = requestAnimationFrame(() => ((raf = 0), draw(false)))
          },
        })
      } catch (e) {
        if (!ctl.signal.aborted) throw e
      }
      cancelAnimationFrame(raf)
      draw(true)
      setStats({ firstMs: first, tokens: n, ms: performance.now() - t0 })
      setPhase(ctl.signal.aborted ? "stopped" : "done")
    } catch (e) {
      setError(String((e as Error)?.message ?? e))
      setPhase("failed")
    }
  }

  const tokS = stats.tokens && stats.ms && stats.firstMs !== undefined && stats.ms > stats.firstMs ? stats.tokens / ((stats.ms - stats.firstMs) / 1000) : 0
  const label =
    phase === "loading"
      ? `Downloading ${model.name}…`
      : phase === "writing"
        ? "Generating Jot…"
        : have === model.id
          ? "Generate Jot"
          : `Download ${model.name} (${model.mb >= 1000 ? `${(model.mb / 1000).toFixed(1)} GB` : `${model.mb} MB`}) and generate Jot`

  return (
    <div className="md-demo">
      <div className="md-demo-controls">
        <div className="md-demo-row">
          <SegmentedControl className="seg host-seg" aria-label="Model" value={modelId} onValueChange={(v) => v && !busy && setModelId(v as BrowserModel["id"])}>
            <SegmentedControlIndicator className="seg-indicator" />
            {BROWSER_MODELS.map((m) => (
              <SegmentedControlItem key={m.id} className="seg-item" value={m.id} disabled={busy}>
                {m.name}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <span className="md-demo-note">
            {gpu === false ? "This browser lacks WebGPU. Inference runs slowly on the CPU." : modelId === "big" ? "Higher quality. The download is 2.5× as large. Use a desktop." : "This model is smaller and faster than the 2B. Its scores are slightly lower."}
          </span>
        </div>
        <Textarea className="jot-input md-demo-brief" aria-label="Widget prompt" value={brief} onValueChange={(v) => setBrief(String(v))} autoResize rows={2} onSubmit={() => void run()} disabled={busy} />
        <div className="md-demo-row md-demo-chips">
          {DEMO_BRIEFS.map((b) => (
            <button key={b} type="button" className="md-chip" disabled={busy} data-on={b === brief ? 1 : undefined} onClick={() => setBrief(b)}>
              {b.length > 44 ? `${b.slice(0, 42)}…` : b}
            </button>
          ))}
        </div>
        <div className="md-demo-row">
          {phase === "writing" ? (
            <Btn onClick={() => abort.current?.abort()}>Stop</Btn>
          ) : (
            <Btn tone="accent" variant="solid" onClick={() => void run()} disabled={busy || !brief.trim()}>
              {label}
            </Btn>
          )}
          <span className="md-demo-stats" aria-live="polite">
            {phase === "loading"
              ? `${Math.round(progress * 100)}% of ${model.mb >= 1000 ? `${(model.mb / 1000).toFixed(1)} GB` : `${model.mb} MB`}. Your browser caches the model after the first download.`
              : stats.tokens
                ? `first token ${Math.round(stats.firstMs ?? 0)} ms · ${stats.tokens} tokens · ${tokS ? `${tokS.toFixed(0)} tokens/s` : "…"}${phase === "stopped" ? " · stopped" : ""}`
                : null}
          </span>
        </div>
        {phase === "loading" ? (
          <Progress className="progress md-demo-progress" value={Math.round(progress * 100)} max={100} aria-label="Model download">
            <ProgressTrack className="progress-track">
              <ProgressIndicator className="progress-fill" />
            </ProgressTrack>
          </Progress>
        ) : null}
        {error ? <p className="md-demo-error">This browser could not run the model: {error}</p> : null}
      </div>
      <div className="split md-demo-split" data-state={phase}>
        <section className="pane pane-src" aria-label="Generated Jot">
          <div className="pane-head">
            <div className="pane-title">
              <span className="dot dot-src" />
              Jot <span className="pane-meta">{model.name}</span>
            </div>
          </div>
          <pre ref={code} className="code md-demo-code" tabIndex={0}>
            {source ? (
              lines.map((l, i) => (
                <div key={i} className="ln">
                  <span className="ln-n">{i + 1}</span>
                  <span className="ln-t" dangerouslySetInnerHTML={{ __html: l || " " }} />
                </div>
              ))
            ) : (
              <span className="md-demo-empty">{phase === "loading" ? "Loading the model…" : "The Jot stream appears here."}</span>
            )}
          </pre>
        </section>
        <section className="pane pane-view" aria-label="Live render">
          <div className="pane-head">
            <div className="pane-title">
              <span className="dot dot-view" />
              Render
            </div>
            <span className="status" data-state={phase === "writing" ? "streaming" : phase === "done" ? "done" : phase === "failed" ? "failed" : "idle"}>
              <span className="status-dot" />
              <span>{phase === "writing" ? "streaming" : phase === "done" ? "complete" : phase === "failed" ? "failed" : ""}</span>
            </span>
          </div>
          <div className="stage-wrap">
            <div className="stage">
              <div ref={host} className="stage-inner" />
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
