import "../render/web/styles/base.css"
import "./app.css"
import "@ui-sdk/web/tooltip"
import "@ui-sdk/web/segmented-control"

import { compile, toWire, type Compiled } from "../lang/compile"
import type { PlatformNote } from "../lang/ir"
import { WebRenderer, type AgentEvent, type EscapeError } from "../render/web"
import { icon } from "../render/web/icons"
import { EXAMPLES, type Example } from "../examples"
import measuredRaw from "../data/measured.json"
import { highlightJSON, highlightShorthand } from "./highlight"

interface Counts {
  claude?: number
  o200k: number
  chars: number
}
interface Measured {
  measuredAt: string
  tokenizers: Record<string, { label: string; model?: string }>
  examples: Record<string, { shorthand: Counts; jsx: Counts; json: Counts }>
  splits: Record<string, string[]>
}
const measured = measuredRaw as unknown as Measured

const REPO = "https://github.com/zachsents/ui-shorthand"
const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
const ic = (name: string, size = 16) => icon(name, size).outerHTML

// ------------------------------------------------------------------ layout

const app = $("#app")
app.innerHTML = `
<header class="top">
  <div class="brand">
    <span class="brand-mark">${ic("token", 15)}</span>
    <span class="brand-name">UI shorthand</span>
    <span class="brand-sub">a terse UI language for agents, on UI SDK behaviors</span>
  </div>
  <nav class="tabs" role="tablist" aria-label="Examples" id="tabs"></nav>
  <div class="top-actions">
    <ui-tooltip><ui-tooltip-trigger><button class="ab icon-btn" id="theme" aria-label="Theme: follows the system">${ic("sun")}</button></ui-tooltip-trigger><ui-tooltip-content class="tip" id="theme-tip">Theme: follows the system</ui-tooltip-content></ui-tooltip>
    <ui-tooltip><ui-tooltip-trigger><a class="ab icon-btn" href="${REPO}" target="_blank" rel="noopener noreferrer" aria-label="Source on GitHub">${ic("github")}</a></ui-tooltip-trigger><ui-tooltip-content class="tip">Source on GitHub</ui-tooltip-content></ui-tooltip>
  </div>
</header>

<main class="grid" id="grid">
  <section class="pane pane-src" aria-label="Shorthand source">
    <div class="pane-head">
      <div class="pane-title"><span class="dot dot-src"></span>Shorthand <span class="pane-meta" id="src-meta"></span></div>
      <div class="player" id="player">
        <ui-tooltip><ui-tooltip-trigger><button class="ab icon-btn sm" id="restart" aria-label="Replay from the start">${ic("restart", 15)}</button></ui-tooltip-trigger><ui-tooltip-content class="tip">Replay from the start</ui-tooltip-content></ui-tooltip>
        <ui-tooltip><ui-tooltip-trigger><button class="ab icon-btn sm" id="play" aria-label="Pause">${ic("pause", 15)}</button></ui-tooltip-trigger><ui-tooltip-content class="tip" id="play-tip">Pause</ui-tooltip-content></ui-tooltip>
        <ui-tooltip><ui-tooltip-trigger><button class="ab icon-btn sm" id="skip" aria-label="Jump to the end">${ic("skip", 15)}</button></ui-tooltip-trigger><ui-tooltip-content class="tip">Jump to the end</ui-tooltip-content></ui-tooltip>
        <ui-segmented-control class="speed" id="speed" aria-label="Stream speed" default-value="1">
          <ui-segmented-control-indicator></ui-segmented-control-indicator>
          <ui-segmented-control-item value="0.5">½×</ui-segmented-control-item>
          <ui-segmented-control-item value="1">1×</ui-segmented-control-item>
          <ui-segmented-control-item value="3">3×</ui-segmented-control-item>
        </ui-segmented-control>
      </div>
    </div>
    <div class="live-box" id="live-box" hidden>
      <form id="live-form" class="live-form">
        <textarea id="prompt" rows="3" placeholder="Describe a widget… e.g. a pomodoro timer with a ring, start/stop, and a sortable task list" aria-label="Describe a widget"></textarea>
        <div class="live-row">
          <select id="model" class="ab sel" aria-label="Model">
            <option value="anthropic/claude-sonnet-5.5">Claude Sonnet 5.5</option>
            <option value="anthropic/claude-haiku-5.5">Claude Haiku 5.5</option>
            <option value="anthropic/claude-opus-5.5">Claude Opus 5.5</option>
          </select>
          <span class="live-status" id="live-status"></span>
          <button class="ab primary" id="go" type="submit">${ic("send", 15)}<span>Write it</span></button>
        </div>
        <div class="chips" id="chips"></div>
      </form>
    </div>
    <div class="progress"><div class="progress-fill" id="progress"></div></div>
    <div class="code" id="code" tabindex="0" aria-label="Streaming source"></div>
  </section>

  <section class="pane pane-view" aria-label="Live render">
    <div class="pane-head">
      <div class="pane-title"><span class="dot dot-view"></span>Render <span class="pane-meta" id="view-meta"></span></div>
      <div class="chips-inline" id="repair" aria-live="polite"></div>
      <div class="chips-inline" id="view-chips"></div>
    </div>
    <div class="stage" id="stage"><div class="stage-inner" id="stage-inner"></div><div class="toast" id="toast" role="status" aria-live="polite"></div></div>
  </section>

  <section class="pane pane-ir" id="pane-ir" aria-label="Widget IR">
    <div class="pane-head">
      <div class="pane-title"><span class="dot dot-ir"></span>IR <span class="pane-meta" id="ir-meta"></span></div>
      <div class="ir-tools">
        <ui-segmented-control class="speed" id="ir-view" aria-label="IR view" default-value="ir">
          <ui-segmented-control-indicator></ui-segmented-control-indicator>
          <ui-segmented-control-item value="ir">Tree</ui-segmented-control-item>
          <ui-segmented-control-item value="wire">Wire JSON</ui-segmented-control-item>
          <ui-segmented-control-item value="data">Data</ui-segmented-control-item>
        </ui-segmented-control>
        <ui-tooltip><ui-tooltip-trigger><button class="ab icon-btn sm" id="ir-toggle" aria-label="Collapse the IR pane" aria-expanded="true">${ic("panel", 15)}</button></ui-tooltip-trigger><ui-tooltip-content class="tip" id="ir-tip">Collapse the IR pane</ui-tooltip-content></ui-tooltip>
      </div>
    </div>
    <pre class="json" id="ir" tabindex="0"></pre>
  </section>

  <section class="pane pane-tokens" aria-label="Token comparison">
    <div class="pane-head"><div class="pane-title"><span class="dot dot-tok"></span>Tokens <span class="pane-meta" id="tok-meta"></span></div></div>
    <div class="tokens" id="tokens"></div>
  </section>

  <section class="pane pane-report" aria-label="Compiler report">
    <div class="pane-head"><div class="pane-title"><span class="dot dot-rep"></span>Compiler report</div></div>
    <div class="report" id="report"></div>
  </section>

  <section class="pane pane-out" aria-label="Events to the agent">
    <div class="pane-head"><div class="pane-title"><span class="dot dot-out"></span>Agent outbox <span class="pane-meta" id="out-meta"></span></div></div>
    <div class="outbox" id="outbox"><p class="empty">Press a button with <code>!action</code> or <code>?action</code> in the render. The events it would send back to the agent show up here.</p></div>
  </section>
</main>

<dialog class="approve" id="approve" aria-labelledby="approve-title">
  <form method="dialog">
    <div class="approve-head"><span class="approve-icon">${ic("help", 18)}</span><div><h2 id="approve-title">Approve <code id="approve-action"></code>?</h2><p>This is a <code>?</code> before-hook: nothing happens until the agent (or you) approves it.</p></div></div>
    <pre class="json small" id="approve-body"></pre>
    <div class="approve-actions">
      <button class="ab" value="deny">Deny</button>
      <button class="ab primary" value="approve" autofocus>Approve</button>
    </div>
  </form>
</dialog>
`

// ------------------------------------------------------------------ theme

const themes = ["system", "light", "dark"] as const
let theme: (typeof themes)[number] = (localStorage.getItem("theme") as any) ?? "system"
const applyTheme = () => {
  if (theme === "system") document.documentElement.removeAttribute("data-theme")
  else document.documentElement.setAttribute("data-theme", theme)
  const label = theme === "system" ? "Theme: follows the system" : `Theme: ${theme}`
  const b = $("#theme")
  b.innerHTML = ic(theme === "dark" ? "moon" : theme === "light" ? "sun" : "eye")
  b.setAttribute("aria-label", label)
  $("#theme-tip").textContent = label
  renderer?.onTheme()
}
$("#theme").addEventListener("click", () => {
  theme = themes[(themes.indexOf(theme) + 1) % themes.length]
  localStorage.setItem("theme", theme)
  applyTheme()
})

// ------------------------------------------------------------------ tabs

type Mode = string // example id or "live"
let mode: Mode = location.hash.slice(1) || "stays"
const tabs = $("#tabs")
tabs.innerHTML =
  EXAMPLES.map((e) => `<button class="tab" role="tab" data-id="${e.id}" aria-selected="false">${esc(e.title)}</button>`).join("") +
  `<button class="tab tab-live" role="tab" data-id="live" aria-selected="false">${ic("sparkle", 13)}<span>Live</span></button>`
tabs.addEventListener("click", (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>(".tab")
  if (t) select(t.dataset.id!)
})
tabs.addEventListener("keydown", (e) => {
  const list = Array.from(tabs.querySelectorAll<HTMLElement>(".tab"))
  const i = list.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : -1
  if (next >= 0 && next < list.length) {
    list[next].focus()
    e.preventDefault()
  }
})

// ------------------------------------------------------------------ renderer + stream

let renderer: WebRenderer | null = null
let compiled: Compiled | null = null
let current: { source: string; data: Record<string, unknown[]>; title: string } = { source: "", data: {}, title: "" }
let shown = ""
let tokens: string[] = []
let pos = 0
let playing = true
let speed = 1
let timer = 0
let lastTick = 0
let budget = 0
let liveStreaming = false
/** a live run is going: writing, checking its blocks or repairing them */
let liveBusy = false
const TOKENS_PER_SEC = 42
type OutEvent = AgentEvent | (EscapeError & { kind: "error" })
const events: OutEvent[] = []

function resetRenderer() {
  renderer?.destroy()
  const host = $("#stage-inner")
  host.innerHTML = ""
  renderer = new WebRenderer(host, {
    emit: (ev) => pushEvent(ev),
    approve: (ev) => askApproval(ev),
    escapeError: (e) => {
      // the same channel as a user's actions: the outbox is what the agent is sent
      events.unshift({ ...e, kind: "error" })
      paintOutbox()
      if (mode !== "live") showToast(`${e.block}: ${esc(e.message.slice(0, 140))}`, "warn")
    },
  })
}

function update(text: string) {
  shown = text
  compiled = compile(text, { data: current.data })
  renderer!.render(compiled.ir)
  paintSource()
  paintIR()
  paintReport()
  paintMeta()
}

function splitTokens(src: string, id?: string): string[] {
  const pre = id ? measured.splits?.[id] : undefined
  if (pre && pre.join("") === src) return pre
  return src.match(/\s*[\w]+|\s*[^\w\s]|\s+/g) ?? [src]
}

function load(ex: { source: string; data: Record<string, unknown[]>; title: string; id?: string }, autoplay = true) {
  current = ex
  tokens = splitTokens(ex.source, ex.id)
  pos = 0
  budget = 0
  resetRenderer()
  update("")
  playing = autoplay
  syncPlay()
  if (autoplay) start()
}

function start() {
  cancelAnimationFrame(timer)
  lastTick = performance.now()
  const step = (now: number) => {
    const dt = Math.min(0.1, (now - lastTick) / 1000)
    lastTick = now
    if (playing && pos < tokens.length) {
      budget += dt * TOKENS_PER_SEC * speed
      const n = Math.floor(budget)
      if (n > 0) {
        budget -= n
        pos = Math.min(tokens.length, pos + n)
        update(tokens.slice(0, pos).join(""))
      }
    }
    if (pos >= tokens.length && playing) {
      playing = false
      syncPlay()
    }
    timer = requestAnimationFrame(step)
  }
  timer = requestAnimationFrame(step)
}

function syncPlay() {
  const done = pos >= tokens.length && tokens.length > 0
  const label = playing ? "Pause" : done ? "Replay" : "Play"
  $("#play").innerHTML = ic(playing ? "pause" : done ? "restart" : "play", 15)
  $("#play").setAttribute("aria-label", label)
  $("#play-tip").textContent = label
  const pct = tokens.length ? (pos / tokens.length) * 100 : 0
  $("#progress").style.width = `${pct}%`
}

$("#play").addEventListener("click", () => {
  if (mode === "live" && liveBusy) return
  if (pos >= tokens.length) return replay()
  playing = !playing
  syncPlay()
  if (playing) start()
})
$("#restart").addEventListener("click", () => replay())
$("#skip").addEventListener("click", () => {
  pos = tokens.length
  update(tokens.join(""))
  playing = false
  syncPlay()
})
$("#speed").addEventListener("valuechange", (e) => {
  speed = Number((e as CustomEvent).detail.value)
})
function replay() {
  if (mode === "live" && !liveText) return
  load(mode === "live" ? { source: liveText, data: {}, title: "Live" } : (EXAMPLES.find((x) => x.id === mode) as Example))
}

// ------------------------------------------------------------------ painting

function paintSource() {
  const lines = highlightShorthand(shown)
  const total = shown.split("\n").length
  const streaming = pos < tokens.length || liveStreaming
  const html = lines
    .map((l, i) => {
      const active = streaming && i === total - 1
      return `<div class="ln${active ? " ln-active" : ""}"><span class="ln-n">${i + 1}</span><span class="ln-t">${l || " "}${active ? '<span class="caret"></span>' : ""}</span></div>`
    })
    .join("")
  const code = $("#code")
  code.innerHTML = html
  if (streaming) code.scrollTop = code.scrollHeight
  syncPlay()
}

let irView = "ir"
$("#ir-view").addEventListener("valuechange", (e) => {
  irView = (e as CustomEvent).detail.value
  paintIR()
})
let irTimer = 0
function paintIR() {
  if (irTimer) return
  irTimer = window.setTimeout(() => {
    irTimer = 0
    if (!compiled) return
    let obj: unknown
    if (irView === "wire") obj = toWire(compiled.ir)
    else if (irView === "data") obj = Object.keys(current.data).length ? current.data : compiled.ir.data
    else obj = { version: compiled.ir.version, state: compiled.ir.state, nodes: compiled.ir.nodes }
    const text = JSON.stringify(obj, (k, v) => (k === "source" && typeof v === "string" && v.length > 160 ? v.slice(0, 160) + "…" : v), 2)
    $("#ir").innerHTML = highlightJSON(text ?? "null")
    const wire = JSON.stringify(toWire(compiled.ir))
    $("#ir-meta").textContent = `${compiled.ir.nodes.length ? countNodes(compiled.ir.nodes) : 0} nodes · ${(wire.length / 1024).toFixed(1)} KB wire`
  }, 90)
}
const countNodes = (ns: { children: any[] }[]): number => ns.reduce((a, n) => a + 1 + countNodes(n.children), 0)

const PLATFORM_LABEL: Record<string, string> = { web: "Web", gpui: "gpui (Mac)", swiftui: "SwiftUI (iPhone)" }
function paintReport() {
  if (!compiled) return
  const r = compiled.report
  const sub = r.subtrees
    .map(
      (s) => `<div class="sub"><div class="sub-head"><span class="sub-line">L${s.line}</span><code>${esc(s.type)}</code>${s.escapes
        .map((e) => `<span class="pill pill-esc">\`\`\`${esc(e)}</span>`)
        .join("")}</div><div class="sub-cons">${s.constructs
        .filter((c) => c !== "element")
        .map((c) => `<span class="pill">${esc(c)}</span>`)
        .join("")}</div></div>`,
    )
    .join("")
  // platform matrix: one row per construct that isn't plain on every backend
  const rows = new Map<string, Record<string, PlatformNote>>()
  for (const p of r.platforms) {
    const k = p.type
    const row = rows.get(k) ?? {}
    row[p.platform] = p
    rows.set(k, row)
  }
  const matrix = [...rows.entries()]
    .map(
      ([type, row]) => `<tr><th><code>${esc(type)}</code></th>${["web", "gpui", "swiftui"]
        .map((pl) => {
          const p = row[pl]
          if (!p) return `<td><span class="sup sup-native">native</span></td>`
          return `<td><span class="sup sup-${p.support}">${p.support}</span><span class="note">${esc(p.note)}</span></td>`
        })
        .join("")}</tr>`,
    )
    .join("")
  const diags = r.diagnostics.length
    ? `<div class="diags">${r.diagnostics.map((d) => `<div class="diag diag-${d.level}">L${d.line} · ${esc(d.message)}</div>`).join("")}</div>`
    : ""
  $("#report").innerHTML = `
    <div class="rep-grid">
      <div class="rep-col">
        <h4>Constructs and escapes by subtree</h4>
        ${sub || '<p class="empty">Nothing yet.</p>'}
      </div>
      <div class="rep-col">
        <h4>Where it degrades</h4>
        ${
          matrix
            ? `<table class="matrix"><thead><tr><th></th>${["web", "gpui", "swiftui"].map((p) => `<th>${PLATFORM_LABEL[p]}</th>`).join("")}</tr></thead><tbody>${matrix}</tbody></table>`
            : '<p class="empty">Everything so far is plain vocabulary: native on all three backends.</p>'
        }
        ${diags}
      </div>
    </div>`
}

function paintMeta() {
  const lines = shown ? shown.split("\n").length : 0
  const streaming = pos < tokens.length || liveStreaming
  $("#src-meta").textContent = `${pos}/${tokens.length} tokens · ${lines} lines`
  $("#view-meta").textContent = streaming ? "streaming" : shown ? "complete" : ""
  $("#view-meta").dataset.state = streaming ? "streaming" : "done"
  const partial = compiled?.ir.nodes.length ? findPartial(compiled.ir.nodes) : null
  $("#view-chips").innerHTML = streaming && partial ? `<span class="chip">line ${partial.line} still streaming → <code>${esc(partial.type)}</code> renders anyway</span>` : ""
}
function findPartial(ns: any[]): any {
  for (const n of ns) {
    if (n.partial) return n
    const r = findPartial(n.children)
    if (r) return r
  }
  return null
}

// ------------------------------------------------------------------ tokens

function bar(label: string, c: Counts, max: number, cls: string, tok: "claude" | "o200k") {
  const v = c[tok]
  if (v === undefined) return ""
  return `<div class="bar-row"><span class="bar-label">${label}</span><div class="bar-track"><div class="bar ${cls}" style="width:${(v / max) * 100}%"></div></div><span class="bar-num">${v.toLocaleString()}</span></div>`
}
const pct = (a: number, b: number) => `${Math.round((1 - a / b) * 100)}%`

let liveCounts: { shorthand: Counts; json: Counts } | null = null
function paintTokens() {
  const el = $("#tokens")
  const tok: "claude" | "o200k" = Object.values(measured.examples).every((e) => e.shorthand.claude !== undefined) ? "claude" : "o200k"
  const tokLabel = measured.tokenizers?.[tok]?.label ?? tok
  $("#tok-meta").textContent = ""
  const all = EXAMPLES.map((e) => ({ e, m: measured.examples?.[e.id] })).filter((x) => x.m)
  if (!all.length) {
    el.innerHTML = `<p class="empty">Not measured yet.</p>`
    return
  }
  let head = ""
  if (mode === "live") {
    head = liveCounts
      ? `<div class="tok-now"><div class="tok-title">This live widget</div>
        ${bar("shorthand", liveCounts.shorthand, liveCounts.json[tok] ?? liveCounts.json.o200k, "b-sh", liveCounts.shorthand[tok] !== undefined ? tok : "o200k")}
        ${bar("widget JSON", liveCounts.json, liveCounts.json[tok] ?? liveCounts.json.o200k, "b-json", liveCounts.json[tok] !== undefined ? tok : "o200k")}
        <p class="fine">No hand-written JSX exists for a live widget, so only the IR's wire JSON is compared.</p></div>`
      : `<div class="tok-now"><p class="empty">Counts show here once a live widget finishes streaming.</p></div>`
  } else {
    const m = measured.examples[mode]
    if (m) {
      const max = Math.max(m.jsx[tok] ?? 0, m.json[tok] ?? 0, m.shorthand[tok] ?? 0)
      head = `<div class="tok-now"><div class="tok-title">${esc(EXAMPLES.find((x) => x.id === mode)!.title)}: the same widget three ways</div>
        ${bar("shorthand", m.shorthand, max, "b-sh", tok)}
        ${bar("JSX / MDX", m.jsx, max, "b-jsx", tok)}
        ${bar("widget JSON", m.json, max, "b-json", tok)}
        <div class="savings"><span><b>${pct(m.shorthand[tok]!, m.jsx[tok]!)}</b> fewer than JSX</span><span><b>${pct(m.shorthand[tok]!, m.json[tok]!)}</b> fewer than JSON</span></div></div>`
    }
  }
  const sum = (k: "shorthand" | "jsx" | "json") => all.reduce((a, x) => a + (x.m![k][tok] ?? 0), 0)
  const rows = all
    .map(
      ({ e, m }) =>
        `<tr${e.id === mode ? ' class="cur"' : ""}><th>${esc(e.title)}</th><td>${m!.shorthand[tok]}</td><td>${m!.jsx[tok]}</td><td>${m!.json[tok]}</td><td class="sv">${pct(m!.shorthand[tok]!, m!.jsx[tok]!)}</td><td class="sv">${pct(m!.shorthand[tok]!, m!.json[tok]!)}</td></tr>`,
    )
    .join("")
  const o = (k: "shorthand" | "jsx" | "json") => all.reduce((a, x) => a + x.m![k].o200k, 0)
  el.innerHTML = `${head}
    <table class="tok-table"><thead><tr><th></th><th>short</th><th>JSX</th><th>JSON</th><th>vs JSX</th><th>vs JSON</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr><th>All six</th><td>${sum("shorthand")}</td><td>${sum("jsx")}</td><td>${sum("json")}</td><td class="sv">${pct(sum("shorthand"), sum("jsx"))}</td><td class="sv">${pct(sum("shorthand"), sum("json"))}</td></tr></tfoot></table>
    <p class="fine">Measured with the <b>${esc(tokLabel)}</b>${tok === "claude" ? `. Cross-check with o200k_base (tiktoken): ${o("shorthand")} vs ${o("jsx")} JSX vs ${o("json")} JSON` : ""}. JSX is hand-written MDX-style over a component library; JSON is this compiler's IR, minified, without keys or line numbers. Data collections are excluded from all three. Measured ${esc(measured.measuredAt?.slice(0, 10) ?? "")}.</p>`
}

// ------------------------------------------------------------------ events + approval

function pushEvent(ev: AgentEvent) {
  events.unshift(ev)
  paintOutbox()
  showToast(`${ev.kind === "before" ? "approved" : "sent"} <code>${ev.kind === "before" ? "?" : "!"}${esc(ev.action)}</code> to the agent`)
}
function paintOutbox() {
  const el = $("#outbox")
  $("#out-meta").textContent = events.length ? `${events.length} event${events.length > 1 ? "s" : ""}` : ""
  if (!events.length) return
  el.innerHTML = events
    .slice(0, 30)
    .map((ev, i) => {
      const t = new Date(ev.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      if (ev.kind === "error") {
        const { at, kind, ...rest } = ev
        void kind
        const t = new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
        return `<details class="ev ev-error${i === 0 ? " ev-new" : ""}" ${i === 0 ? "open" : ""}><summary><span class="pill pill-error">${esc(ev.block)} error</span><span class="ev-src">${esc(ev.block)} · L${ev.nodeLine}${ev.line ? ` · line ${ev.line} in the fence` : ""}</span><span class="ev-t">${t}</span></summary><pre class="json small">${highlightJSON(JSON.stringify({ event: "ui.escape_error", ...rest }, null, 2))}</pre></details>`
      }
      const { at, ...rest } = ev
      void at
      return `<details class="ev${i === 0 ? " ev-new" : ""}" ${i === 0 ? "open" : ""}><summary><span class="pill ${ev.kind === "before" ? "pill-before" : "pill-after"}">${ev.kind === "before" ? "?" : "!"}${esc(ev.action)}</span><span class="ev-src">${esc(ev.type)} · L${ev.line}</span><span class="ev-t">${t}</span></summary><pre class="json small">${highlightJSON(JSON.stringify({ event: "ui.event", ...rest }, null, 2))}</pre></details>`
    })
    .join("")
}

function askApproval(ev: AgentEvent): Promise<boolean> {
  const dlg = $<HTMLDialogElement>("#approve")
  $("#approve-action").textContent = `?${ev.action}`
  const { at, ...rest } = ev
  void at
  $("#approve-body").innerHTML = highlightJSON(JSON.stringify({ event: "ui.approval_request", ...rest }, null, 2))
  dlg.showModal()
  return new Promise((resolve) => {
    const done = () => {
      dlg.removeEventListener("close", done)
      const ok = dlg.returnValue === "approve"
      dlg.returnValue = ""
      if (ok) pushEvent({ ...ev, kind: "before", at: Date.now() })
      else showToast(`denied <code>?${esc(ev.action)}</code>: nothing happened`, "warn")
      resolve(ok)
    }
    dlg.addEventListener("close", done)
  })
}
// a press on the backdrop denies
$<HTMLDialogElement>("#approve").addEventListener("click", (e) => {
  const d = e.currentTarget as HTMLDialogElement
  if (e.target === d) d.close("deny")
})

let toastTimer = 0
function showToast(html: string, kind: "ok" | "warn" = "ok") {
  const t = $("#toast")
  t.innerHTML = html
  t.dataset.kind = kind
  t.dataset.show = "1"
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (t.dataset.show = ""), 2600)
}

// ------------------------------------------------------------------ IR pane collapse

const irToggle = $("#ir-toggle")
const setIR = (open: boolean) => {
  $("#grid").classList.toggle("ir-collapsed", !open)
  irToggle.setAttribute("aria-expanded", String(open))
  const l = open ? "Collapse the IR pane" : "Show the IR pane"
  irToggle.setAttribute("aria-label", l)
  $("#ir-tip").textContent = l
  localStorage.setItem("ir", open ? "1" : "0")
}
irToggle.addEventListener("click", () => setIR($("#grid").classList.contains("ir-collapsed")))
setIR(localStorage.getItem("ir") !== "0")

// ------------------------------------------------------------------ live mode

let liveText = ""
let liveInfo: { live: boolean; reason?: string } = { live: false, reason: "checking…" }
const SUGGESTIONS = [
  "a pomodoro timer with start/stop and a sortable task list",
  "a smart-home panel: lights, thermostat slider, a scene picker",
  "a shader of a slow sunset over water, with a time-of-day slider",
  "a habit tracker with a weekly bar chart",
]
$("#chips").innerHTML = SUGGESTIONS.map((s) => `<button type="button" class="chip-btn">${esc(s)}</button>`).join("")
$("#chips").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest(".chip-btn")
  if (b) {
    $<HTMLTextAreaElement>("#prompt").value = b.textContent ?? ""
    $<HTMLTextAreaElement>("#prompt").focus()
  }
})
fetch("/api/health")
  .then((r) => r.json())
  .then((j) => (liveInfo = j))
  .catch(() => (liveInfo = { live: false, reason: "The demo's server isn't reachable, so there's no model to call. The replays below still work." }))
  .finally(paintLive)

function paintLive() {
  const st = $("#live-status")
  const go = $<HTMLButtonElement>("#go")
  if (!liveInfo.live) {
    st.textContent = `Live mode is off: ${liveInfo.reason ?? "no model key"}`
    st.dataset.kind = "warn"
    go.disabled = true
  } else {
    st.textContent = liveStreaming ? "writing…" : liveBusy ? "checking its escaped blocks…" : "streams straight into the renderer"
    st.dataset.kind = ""
    go.disabled = liveBusy
  }
}

$("#prompt").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    $<HTMLFormElement>("#live-form").requestSubmit()
  }
})
$("#live-form").addEventListener("submit", (e) => {
  e.preventDefault()
  const prompt = $<HTMLTextAreaElement>("#prompt").value.trim()
  if (!prompt || liveBusy || !liveInfo.live) return
  runLive(prompt, $<HTMLSelectElement>("#model").value)
})

// ------------------------------------------------------------------ live self-repair

/** One model turn: the widget prompt, and on a repair the widget it wrote and what failed in it. */
export interface GenerateRequest {
  prompt: string
  model: string
  previous?: string
  errors?: (EscapeError & { source?: string })[]
}
type Generator = (req: GenerateRequest) => AsyncIterable<string>

async function* serverGenerate(req: GenerateRequest): AsyncIterable<string> {
  const res = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req) })
  if (!res.ok || !res.body) throw new Error(await res.text())
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return
    yield dec.decode(value, { stream: true })
  }
}
let generator: Generator = serverGenerate

/** After this many repair turns it stops and shows the error. */
const MAX_REPAIRS = 3
interface LiveAttempt {
  attempt: number
  errors: EscapeError[]
  ms: number
}
let liveRun: { prompt: string; model: string; attempts: LiveAttempt[]; outcome: "running" | "clean" | "repaired" | "failed" | "error" } | null = null

const blockWord: Record<string, string> = { shader: "the shader didn't compile", canvas: "the canvas script threw", logic: "the logic script threw", chart: "the chart failed" }
function describe(errs: EscapeError[]) {
  return errs.length === 1 ? blockWord[errs[0].block] ?? `a ${errs[0].block} block failed` : `${errs.length} blocks failed`
}
function setRepair(state: null | { kind: "checking" | "fixing" | "fixed" | "failed"; text: string; retry?: boolean }) {
  const el = $("#repair")
  if (!state) {
    el.innerHTML = ""
    return
  }
  el.innerHTML = `<span class="chip chip-repair" data-kind="${state.kind}">${state.kind === "fixing" || state.kind === "checking" ? '<span class="spin"></span>' : ""}${esc(state.text)}${
    state.retry ? ` <button type="button" class="chip-btn" id="repair-again">try again</button>` : ""
  }</span>`
}
$("#repair").addEventListener("click", (e) => {
  if ((e.target as HTMLElement).id === "repair-again" && liveRun && !liveBusy) repairLoop(liveRun.prompt, liveRun.model, 1)
})

/** Stream one model turn into a fresh render. Returns the widget text, or null when the call failed. */
async function streamTurn(req: GenerateRequest): Promise<string | null> {
  current = { source: "", data: {}, title: "Live" }
  liveText = ""
  tokens = []
  pos = 0
  playing = false
  resetRenderer()
  update("")
  liveStreaming = true
  paintLive()
  let ok = true
  try {
    for await (const chunk of generator(req)) {
      liveText += chunk
      tokens.push(chunk)
      pos = tokens.length
      update(cleanLive(liveText))
    }
  } catch (err) {
    ok = false
    showToast(`live call failed: ${esc(String((err as Error).message).slice(0, 160))}`, "warn")
  }
  liveStreaming = false
  liveText = cleanLive(liveText)
  tokens = splitTokens(liveText)
  pos = tokens.length
  update(liveText)
  paintLive()
  return ok && liveText.trim() ? liveText : null
}

async function runLive(prompt: string, model: string) {
  liveRun = { prompt, model, attempts: [], outcome: "running" }
  liveCounts = null
  paintTokens()
  events.length = 0
  paintOutbox()
  await repairLoop(prompt, model, MAX_REPAIRS, true)
}

/**
 * Write the widget, let every escaped block compile or run in the real render, and while any failed,
 * send the structured errors back as a follow-up turn and render the fixed widget. Capped: it stops
 * after `repairs` fix turns and leaves the last error showing (and in the outbox, for the agent).
 */
async function repairLoop(prompt: string, model: string, repairs: number, fresh = false) {
  const run = liveRun!
  liveBusy = true
  run.outcome = "running"
  paintLive()
  $("#stage").classList.add("repairing")
  let req: GenerateRequest = { prompt, model }
  if (!fresh) {
    req = { prompt, model, previous: liveText, errors: withSource(renderer!.escapeErrors()) }
    setRepair({ kind: "fixing", text: `${describe(req.errors!)}: sent back to the model, fixing` })
  } else setRepair(null)
  let fixes = 0
  for (;;) {
    const t0 = performance.now()
    const text = await streamTurn(req)
    if (text === null) {
      run.outcome = "error"
      setRepair(null)
      break
    }
    setRepair({ kind: "checking", text: fixes || !fresh ? "checking the fix…" : "running the escaped blocks…" })
    await renderer!.settled()
    const errs = renderer!.escapeErrors()
    run.attempts.push({ attempt: run.attempts.length, errors: errs, ms: Math.round(performance.now() - t0) })
    if (!errs.length) {
      const total = run.attempts.length - 1
      run.outcome = total ? "repaired" : "clean"
      setRepair(total ? { kind: "fixed", text: `fixed itself after ${total} ${total === 1 ? "retry" : "retries"}` } : null)
      break
    }
    if (fixes >= repairs) {
      run.outcome = "failed"
      setRepair({ kind: "failed", text: `${describe(errs)} after ${fixes} ${fixes === 1 ? "fix" : "fixes"}`, retry: true })
      break
    }
    fixes++
    setRepair({ kind: "fixing", text: `${describe(errs)}: sent back to the model, fixing (${fixes}/${repairs})` })
    req = { prompt, model, previous: text, errors: withSource(errs) }
  }
  $("#stage").classList.remove("repairing")
  liveBusy = false
  paintLive()
  if (!compiled || !liveText) return
  fetch("/api/count", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ texts: { shorthand: liveText, json: JSON.stringify(toWire(compiled!.ir)) } }),
  })
    .then((r) => r.json())
    .then((j) => {
      liveCounts = j
      paintTokens()
    })
    .catch(() => {})
}

/** Each error with its fence's source, so the repair turn can quote the failing block line by line. */
function withSource(errs: EscapeError[]) {
  const states = renderer!.escapeStates()
  return errs.map((e) => ({ ...e, source: states.find((s) => s.nodeId === e.nodeId)?.source }))
}

/** models sometimes wrap the answer in a ``` fence: unwrap it */
function cleanLive(s: string) {
  const m = /^\s*```[a-z]*\n([\s\S]*?)(\n```\s*)?$/.exec(s)
  return m && !/^\s*```(wgsl|js|json|css|vega-lite|html)/.test(s) ? m[1] : s
}

// ------------------------------------------------------------------ select

function select(id: string) {
  if (id !== "live" && !EXAMPLES.some((e) => e.id === id)) id = "stays"
  mode = id
  history.replaceState(null, "", `#${id}`)
  tabs.querySelectorAll<HTMLElement>(".tab").forEach((t) => {
    const on = t.dataset.id === id
    t.setAttribute("aria-selected", String(on))
    t.tabIndex = on ? 0 : -1
  })
  $("#live-box").hidden = id !== "live"
  $("#player").classList.toggle("is-live", id === "live")
  events.length = 0
  $("#outbox").innerHTML = `<p class="empty">Press a button with <code>!action</code> or <code>?action</code> in the render. The events it would send back to the agent show up here.</p>`
  $("#out-meta").textContent = ""
  paintTokens()
  if (id === "live") {
    cancelAnimationFrame(timer)
    liveCounts = null
    if (liveText) load({ source: liveText, data: {}, title: "Live" }, false)
    else {
      tokens = []
      pos = 0
      current = { source: "", data: {}, title: "Live" }
      resetRenderer()
      update("")
    }
    paintLive()
    $<HTMLTextAreaElement>("#prompt").focus({ preventScroll: true })
  } else load(EXAMPLES.find((e) => e.id === id)!)
}

addEventListener("hashchange", () => {
  const id = location.hash.slice(1)
  if (id && id !== mode) select(id)
})
applyTheme()
select(mode)
;(window as any).__shorthand = { compile, toWire, get renderer() { return renderer }, get compiled() { return compiled }, select, skip: () => $("#skip").click(),
  seek(n: number) {
    playing = false
    pos = Math.max(0, Math.min(tokens.length, n))
    update(tokens.slice(0, pos).join(""))
    return { pos, total: tokens.length }
  },
  get total() { return tokens.length },
  /** the escaped blocks that failed in the current render, as the agent gets them */
  escapeErrors: () => renderer?.escapeErrors() ?? [],
  /** the last live run: each attempt's errors, and how it ended */
  get liveRun() { return liveRun },
  /** tests swap the model for a scripted one */
  setGenerator(fn: Generator | null) { generator = fn ?? serverGenerate },
  live(prompt: string, model = "anthropic/claude-sonnet-5.5") { if (mode !== "live") select("live"); return runLive(prompt, model) },
}
