// Live mode: a prompt, a model, and the widget it writes streaming into the split view. Escaped blocks
// that fail go back to the model (block-only self-repair, src/live/session.ts); while it fixes them the
// broken block shows a quiet "fixing" state. With no model on the server, recorded runs replay instead.
import { LiveSession, MAX_REPAIRS, serverGenerator, type Attempt, type Generator, type LiveStatus, type LiveTarget, type RepairError } from "../../live/session"
import { SplitView, splitTokens } from "../split"
import { $, esc, ic, ms } from "../ui"

// the ids in server/generate.ts MODELS
export const MODELS = [
  { id: "anthropic/claude-sonnet-5.5", label: "Claude Sonnet 5.5" },
  { id: "anthropic/claude-opus-5.5", label: "Claude Opus 5.5" },
  { id: "anthropic/claude-haiku-5.5", label: "Claude Haiku 5.5" },
]

const SUGGESTIONS = [
  "the most complex widget you can make: a WGSL shader, a Vega-Lite chart, a canvas I can draw on, and logic that ties them together",
  "a pomodoro timer with start and stop, and a task list I can reorder",
  "a smart-home panel: lights, a thermostat slider, and scenes that ask before they run",
  "a habit tracker with a weekly bar chart",
  "a slow sunset over water as a shader, with a time-of-day slider",
  "a flight picker that sorts by price or time and asks before it books",
]

export interface Replay {
  prompt: string
  model?: string
  turns: { text: string; errors?: RepairError[]; ms?: number }[]
}

const replayFiles = import.meta.glob<any>("../replays/*.json", { eager: true, import: "default" })
export const REPLAYS: (Replay & { id: string })[] = Object.entries(replayFiles)
  .map(([path, raw]): (Replay & { id: string }) | null => {
    const id = path.split("/").pop()!.replace(/\.json$/, "")
    // {prompt, model, turns:[{text, errors, ms}]}, or what scripts/record-live.ts writes: {prompt, model, attempts:[{text, errors, ms}]}
    const turns = Array.isArray(raw?.turns) ? raw.turns : Array.isArray(raw?.attempts) ? raw.attempts : null
    if (!raw || typeof raw.prompt !== "string" || !turns?.length) return null
    return { id, prompt: raw.prompt, model: raw.model, turns: turns.filter((t: any) => typeof t?.text === "string") }
  })
  .filter((r): r is Replay & { id: string } => !!r && r.turns.length > 0)

/** What the old prototype's scripts read (window.__shorthand.liveRun). */
export interface RunInfo {
  prompt: string
  model: string
  attempts: Attempt[]
  outcome: "running" | "clean" | "repaired" | "failed" | "error"
  status?: LiveStatus
}
export const liveState: { lastRun?: Replay; run: RunInfo | null; generator: Generator | null; view: SplitView | null; health: { live: boolean; locked?: boolean; reason?: string } | null; runLive?: (p: string, m?: string) => Promise<RunInfo | null> } = {
  run: null,
  generator: null,
  view: null,
  health: null,
}

export function mount(el: HTMLElement) {
  el.innerHTML = `<div class="page page-live">
    <header class="page-head">
      <div>
        <h1>Live</h1>
        <p class="lede">Describe a widget. A model writes it in Jot and it renders while it streams. Any shader, script or chart that fails goes back to the model, which sends only the fixed block.</p>
      </div>
    </header>
    <form class="prompt-box" id="live-form">
      <textarea id="prompt" rows="3" placeholder="Describe a widget, e.g. a pomodoro timer with a ring, start and stop, and a task list" aria-label="Describe a widget"></textarea>
      <div class="prompt-row">
        <label class="sel-wrap"><span class="visually-hidden">Model</span><select id="model" class="ab sel">${MODELS.map((m) => `<option value="${m.id}">${m.label}</option>`).join("")}</select>${ic("chevron", 14)}</label>
        <span class="prompt-note" id="live-note"></span>
        <button class="ab primary go" id="go" type="submit">${ic("send", 15)}<span>Write it</span></button>
      </div>
      <div class="chips" id="chips" aria-label="Suggestions">${SUGGESTIONS.map((s) => `<button type="button" class="chip-btn">${esc(s)}</button>`).join("")}</div>
    </form>
    <section class="replays" id="replays" hidden></section>
    <div class="live-split"></div>
  </div>`

  const sv = new SplitView($(".live-split", el), {
    mode: "live",
    asideTitle: "Attempts",
    asideDot: "dot-att",
    outboxEmpty: "Events from the widget, and any block that fails, show up here: it's what the model would hear.",
  })
  liveState.view = sv
  $(".sv-outbox", sv.el).id = "outbox"
  $(".sv-stage", sv.el).id = "stage"
  const prompt = $<HTMLTextAreaElement>("#prompt", el)
  const model = $<HTMLSelectElement>("#model", el)
  const go = $<HTMLButtonElement>("#go", el)
  const note = $("#live-note", el)
  let session: LiveSession | null = null
  let busy = false
  let alive = true

  paintAttempts(sv.aside, null)

  const setBusy = (b: boolean) => {
    busy = b
    go.innerHTML = b ? `${ic("pause", 15)}<span>Stop</span>` : `${ic("send", 15)}<span>Write it</span>`
    go.classList.toggle("primary", !b)
    go.disabled = !b && (!liveState.health?.live || (!!liveState.health.locked && !livePass()))
    go.type = b ? "button" : "submit"
  }

  const paintHealth = () => {
    const h = liveState.health
    const locked = !!h?.live && !!h.locked && !livePass()
    if (!h) note.textContent = "checking the model server…"
    else if (locked) {
      note.innerHTML = `<span>Live mode here takes a passcode (it spends real model credits). The recorded runs below play for anyone.</span> <input id="live-pass" type="password" placeholder="passcode" autocomplete="off" aria-label="Passcode" />`
      $("#live-pass", note).addEventListener("keydown", (e) => {
        if ((e as KeyboardEvent).key !== "Enter") return
        e.preventDefault()
        const v = ($("#live-pass", note) as HTMLInputElement).value.trim()
        if (!v) return
        fetch("/api/health", { headers: { "x-jot-pass": v } })
          .then((r) => r.json())
          .then((j) => {
            if (j.locked) {
              note.querySelector("span")!.textContent = "That passcode didn't work."
              return
            }
            localStorage.setItem("jot.pass", v)
            paintHealth()
          })
          .catch(() => {})
      })
    } else if (h.live) note.textContent = "⌘ Enter writes it"
    else note.textContent = `Live mode is off here: ${h.reason ?? "the server has no model key"}.`
    note.dataset.kind = h && (!h.live || locked) ? "warn" : ""
    go.disabled = busy ? false : !h?.live || locked
    paintReplays()
  }

  const paintReplays = () => {
    const box = $("#replays", el)
    const off = liveState.health && !liveState.health.live
    if (!REPLAYS.length && !off) {
      box.hidden = true
      return
    }
    box.hidden = false
    box.innerHTML = `<h2>Recorded runs</h2>${
      REPLAYS.length
        ? `<div class="replay-list">${REPLAYS.map(
            (r) =>
              `<button type="button" class="replay" data-id="${esc(r.id)}">${ic("play", 14)}<span class="replay-p">${esc(r.prompt)}</span><span class="replay-m">${esc(modelLabel(r.model))} · ${r.turns.length} ${r.turns.length === 1 ? "turn" : "turns"}</span></button>`,
          ).join("")}</div>`
        : `<p class="empty">No recorded runs exist yet, so there's nothing to replay. Runs recorded from a server with a model key land in <code>src/app/replays/</code> and play back here.</p>`
    }`
  }
  $("#replays", el).addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>(".replay")
    const r = b && REPLAYS.find((x) => x.id === b.dataset.id)
    if (!r || busy) return
    prompt.value = r.prompt
    if (r.model && MODELS.some((m) => m.id === r.model)) model.value = r.model
    run(r.prompt, r.model ?? MODELS[0].id, r)
  })

  $("#chips", el).addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest(".chip-btn")
    if (!b) return
    prompt.value = b.textContent ?? ""
    prompt.focus()
  })
  prompt.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      $<HTMLFormElement>("#live-form", el).requestSubmit()
    }
  })
  $("#live-form", el).addEventListener("submit", (e) => {
    e.preventDefault()
    const p = prompt.value.trim()
    if (!p || busy || !liveState.health?.live) return
    run(p, model.value)
  })
  go.addEventListener("click", () => {
    if (busy) session?.cancel()
  })

  async function run(p: string, m: string, replay?: Replay): Promise<RunInfo | null> {
    if (busy) return null
    setBusy(true)
    const info: RunInfo = { prompt: p, model: m, attempts: [], outcome: "running" }
    liveState.run = info
    sv.liveStart()
    let writing = true
    const target: LiveTarget = {
      update(source) {
        sv.live(source)
      },
      async check() {
        await sv.renderer?.settled()
        const r = sv.renderer
        if (!r) return []
        if (replay) {
          // a replay reports what the model was told at the time
          const rec = replay.turns[info.attempts.length]?.errors
          if (rec) return rec
        }
        const states = r.escapeStates()
        return r.escapeErrors().map((e) => ({ ...e, source: states.find((s) => s.nodeId === e.nodeId)?.source }))
      },
      quiet(on) {
        sv.quiet(on)
      },
    }
    const gen = replay ? replayGenerator(replay) : liveState.generator ?? serverGenerator()
    session = new LiveSession(gen, target, (s, ss) => {
      if (!alive) return
      info.status = s
      info.attempts = [...ss.attempts]
      if (s.kind !== "writing" && writing) {
        writing = false
        sv.liveEnd(ss.source)
      }
      sv.setLiveStatus(statusChip(s))
      paintAttempts(sv.aside, { status: s, attempts: ss.attempts, max: MAX_REPAIRS, replay: !!replay })
    })
    const end = await session.run(p, m)
    if (!alive) return info
    if (writing) sv.liveEnd(session.source)
    info.attempts = [...session.attempts]
    if (!replay)
      liveState.lastRun = {
        prompt: p,
        model: m,
        turns: session.attempts.map((a) => ({ text: a.text, ms: a.ms, errors: a.errors.map(({ at: _at, ...e }) => e as RepairError) })),
      }
    info.outcome = end.kind === "clean" || end.kind === "repaired" || end.kind === "failed" || end.kind === "error" ? end.kind : "error"
    sv.setLiveStatus(statusChip(end))
    paintAttempts(sv.aside, { status: end, attempts: session.attempts, max: MAX_REPAIRS, replay: !!replay })
    setBusy(false)
    session = null
    return info
  }
  liveState.runLive = (p, m = MODELS[0].id) => run(p, m)

  setBusy(false)
  paintHealth()
  if (!liveState.health)
    fetch("/api/health", { headers: livePass() ? { "x-jot-pass": livePass()! } : {} })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`))))
      .then((j) => {
        if (j.locked && livePass()) localStorage.removeItem("jot.pass")
        liveState.health = { live: !!j.live, locked: !!j.locked, reason: j.reason }
      })
      .catch(() => (liveState.health = { live: false, reason: "this copy of the site has no model server behind it" }))
      .finally(() => alive && paintHealth())

  return () => {
    alive = false
    session?.cancel()
    sv.destroy()
    if (liveState.view === sv) liveState.view = null
    liveState.runLive = undefined
  }
}

/** The live-mode passcode this browser was given, if the server asks for one. */
function livePass() {
  try {
    return localStorage.getItem("jot.pass") ?? undefined
  } catch {
    return undefined
  }
}

function modelLabel(id?: string) {
  return MODELS.find((m) => m.id === id)?.label ?? id ?? "a model"
}

function replayGenerator(r: Replay): Generator {
  let turn = 0
  return async function* (_req, signal) {
    const t = r.turns[Math.min(turn++, r.turns.length - 1)]
    const toks = splitTokens(t.text)
    for (let i = 0; i < toks.length; i += 3) {
      if (signal?.aborted) return
      await new Promise((res) => setTimeout(res, 40))
      yield toks.slice(i, i + 3).join("")
    }
  }
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

function statusChip(s: LiveStatus): { state: string; text: string } {
  switch (s.kind) {
    case "writing":
      return { state: "streaming", text: "writing" }
    case "checking":
      return { state: "working", text: "running its blocks" }
    case "fixing":
      return { state: "working", text: `fixing ${s.attempt} of ${s.of}` }
    case "clean":
      return { state: "done", text: "clean" }
    case "repaired":
      return { state: "done", text: `repaired after ${s.retries}` }
    case "failed":
      return { state: "failed", text: `failed after ${s.retries}` }
    case "error":
      return { state: "failed", text: "call failed" }
  }
}

function describe(errs: RepairError[]) {
  return errs.map((e) => `<li><span class="pill pill-error">${esc(e.block)}</span><span class="att-err">L${e.nodeLine}${e.line ? `:${e.line}` : ""} · ${esc(e.message.slice(0, 220))}</span></li>`).join("")
}

function paintAttempts(host: HTMLElement, st: { status: LiveStatus; attempts: Attempt[]; max: number; replay: boolean } | null) {
  if (!st) {
    host.innerHTML = `<div class="outcome" data-kind="idle"><span class="outcome-icon">${ic("clock", 16)}</span><div><strong>Nothing written yet</strong><span>Each model turn shows up here: what failed, and how long it took. It repairs up to ${MAX_REPAIRS} times.</span></div></div>`
    return
  }
  const { status: s, attempts } = st
  let kind = "running"
  let title = ""
  let sub = ""
  let iconName = "clock"
  switch (s.kind) {
    case "writing":
      title = "Writing"
      sub = "the widget renders as it streams"
      break
    case "checking":
      title = "Running its blocks"
      sub = "every shader, script and chart runs for real"
      break
    case "fixing":
      title = `Fixing, ${s.attempt} of ${s.of}`
      sub = `${plural(s.errors.length, "block")} went back to the model`
      iconName = "wrench"
      break
    case "clean":
      kind = "clean"
      title = "Clean on the first try"
      sub = "every block ran"
      iconName = "check"
      break
    case "repaired":
      kind = "repaired"
      title = `Repaired after ${plural(s.retries, "retry", "retries")}`
      sub = "the model fixed only the broken blocks"
      iconName = "check"
      break
    case "failed":
      kind = "failed"
      title = `Failed after ${plural(s.retries, "repair")}`
      sub = `it stopped at the cap; ${plural(s.errors.length, "block")} still ${s.errors.length === 1 ? "fails" : "fail"}`
      iconName = "alert"
      break
    case "error":
      kind = "failed"
      title = "The model call failed"
      sub = s.message.slice(0, 200)
      iconName = "alert"
  }
  const rows = attempts
    .map(
      (a) => `<li class="att" data-ok="${a.errors.length ? "0" : "1"}">
        <div class="att-row"><span class="att-n">${a.attempt === 0 ? "draft" : `fix ${a.attempt}`}</span><span class="att-res">${a.errors.length ? plural(a.errors.length, "error") : "no errors"}</span><span class="att-ms">${ms(a.ms)}</span></div>
        ${a.errors.length ? `<ul class="att-errs">${describe(a.errors)}</ul>` : ""}
      </li>`,
    )
    .join("")
  const running = s.kind === "writing" || s.kind === "checking" || s.kind === "fixing"
  const pendingRow = running
    ? `<li class="att att-now"><div class="att-row"><span class="att-n">${attempts.length === 0 ? "draft" : `fix ${attempts.length}`}</span><span class="att-res">${s.kind === "fixing" ? "model is fixing" : s.kind === "checking" ? "checking" : "writing"}</span><span class="att-ms"></span></div></li>`
    : ""
  host.innerHTML = `<div class="outcome" data-kind="${kind}"><span class="outcome-icon">${ic(iconName, 16)}</span><div><strong>${esc(title)}</strong><span>${esc(sub)}${st.replay ? " · a recorded run" : ""}</span></div></div>
    <ol class="attempts">${rows}${pendingRow}</ol>`
}
