// The MCP Apps view: Jot drawn inline in the host's iframe (Claude, ChatGPT, any MCP Apps host).
// It draws while the model is still writing the tool call, then syncs with the server: what people do
// goes to the agent (and, for !/? actions, into the chat as a message), what the agent asks comes back.
import { App, applyDocumentTheme, applyHostFonts, applyHostStyleVariables, type McpUiHostContext } from "@modelcontextprotocol/ext-apps"
import { Widget, describe, type Command } from "./widget"
import type { AgentEvent, EscapeError } from "../render/web"

const stage = document.getElementById("stage")!
const app = new App({ name: "Jot", version: "0.1.0" }, {}, { autoResize: true })

let id: string | undefined
let cursor = 0
let version: number | undefined
let shown = ""
/** whether `shown` was drawn as the complete source (a streamed prefix that turns out whole is drawn again) */
let shownFinal = false
let pendingEvents: (Omit<AgentEvent, never> & { kind: "after" | "before" })[] = []
let pendingState: Record<string, unknown> | undefined
let pendingErrors: EscapeError[] | undefined
let acks: { seq: number; ok: boolean; message?: string }[] = []
const waiting = new Map<string, (allow: boolean) => void>()
const localWaits: { ev: AgentEvent; resolve: (allow: boolean) => void }[] = []
let repairs = 0
const MAX_REPAIRS = 3
let lastActivity = Date.now()
let chatQueue: string[] = []
let chatTimer = 0

const widget = new Widget(stage, {
  event(ev) {
    pendingEvents.push(ev)
    lastActivity = Date.now()
    void sync()
  },
  approve(ev) {
    lastActivity = Date.now()
    return new Promise<boolean>((resolve) => {
      localWaits.push({ ev, resolve })
      pendingEvents.push(ev)
      void sync()
    })
  },
  state(s) {
    pendingState = s
    lastActivity = Date.now()
    void sync()
    void app.updateModelContext({ content: [{ type: "text", text: `Jot widget ${id ?? ""} state: ${JSON.stringify(s)}` }] }).catch(() => {})
  },
  errors(errs) {
    pendingErrors = errs
    void sync()
    if (!errs.length) {
      widget.quiet(false)
      return
    }
    if (repairs >= MAX_REPAIRS) {
      widget.quiet(false)
      return
    }
    repairs++
    widget.quiet(true)
    const list = errs.map((e) => `- ${e.block} block at line ${e.nodeLine}${e.line ? ` (its line ${e.line})` : ""}: ${e.message}`).join("\n")
    say(`[jot ${id ?? ""}] ${errs.length} block${errs.length > 1 ? "s" : ""} failed to run:\n${list}\nFix only those blocks and call update (id ${id}) with the whole corrected source.`, true)
  },
})

/** Batch messages into the chat so a burst of clicks is one turn for the model. */
function say(text: string, now = false) {
  chatQueue.push(text)
  clearTimeout(chatTimer)
  chatTimer = window.setTimeout(flushChat, now ? 0 : 1200)
}
function flushChat() {
  if (!chatQueue.length) return
  const text = chatQueue.join("\n")
  chatQueue = []
  void app.sendMessage({ role: "user", content: [{ type: "text", text }] }).catch(() => {})
}

function show(source: string, data?: Record<string, unknown[]>, final = true) {
  if (!source || (source === shown && final && shownFinal)) return
  shown = source
  shownFinal = final
  widget.show(source, data, final)
}

let syncing = false
let again = false
async function sync() {
  if (!id) return
  if (syncing) {
    again = true
    return
  }
  syncing = true
  try {
    const evs = pendingEvents
    pendingEvents = []
    const body: Record<string, unknown> = { id, cursor, version }
    if (evs.length) body.events = evs
    if (pendingState) body.state = pendingState
    if (pendingErrors) body.errors = pendingErrors
    if (acks.length) body.acks = acks
    pendingState = undefined
    pendingErrors = undefined
    acks = []
    const res = await app.callServerTool({ name: "view_sync", arguments: body })
    const sc = res.structuredContent as any
    if (!sc) return
    // events got ids: ?actions now wait on the agent under that id
    // an agent blocked in `events` already gets these; a chat message would only be a second copy
    // (and in hosts that draft it into the composer, a stale one)
    sc.ids?.forEach((eid: string, i: number) => {
      const ev = evs[i]
      const lw = localWaits.find((w) => w.ev === ev)
      if (lw) {
        waiting.set(eid, lw.resolve)
        localWaits.splice(localWaits.indexOf(lw), 1)
        if (!sc.listening) say(`[jot ${id}] waiting for your OK: ${describe(ev)} (event ${eid}). Call approve with event "${eid}" and allow true or false.`, true)
      } else if (!sc.listening) say(`[jot ${id}] ${describe(ev)}. state: ${JSON.stringify(ev.state)}`)
    })
    for (const d of sc.decisions ?? []) {
      const r = waiting.get(d.event)
      if (r) {
        waiting.delete(d.event)
        r(!!d.allow)
      }
    }
    for (const c of sc.commands ?? []) run(c.seq, c.cmd)
    cursor = sc.cursor ?? cursor
  } catch {
    // the host may not allow calls yet; the next tick retries
  } finally {
    syncing = false
    if (again) {
      again = false
      void sync()
    }
  }
}

function run(seq: number, cmd: Command) {
  if (cmd.t === "source") {
    version = (version ?? 0) + 1
    shown = cmd.source
    shownFinal = true
  }
  const r = widget.apply(cmd)
  acks.push({ seq, ...r })
}

// poll for what the agent asks (fast while people are using it, slow when idle)
async function loop() {
  for (;;) {
    const idle = Date.now() - lastActivity
    await new Promise((r) => setTimeout(r, waiting.size ? 700 : idle < 60000 ? 1000 : 4000))
    if (document.visibilityState === "hidden" && !waiting.size) continue
    await sync()
  }
}

/** The host's theme: its scheme, its standard style variables (which Jot's tokens take in base.css, with Jot's own look
 *  where it gives none) and its fonts. Updates carry only what changed; each one is applied over the last. */
function onContext(ctx: Partial<McpUiHostContext>, changed = false) {
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme)
    document.documentElement.style.colorScheme = ctx.theme
  }
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables)
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts)
  // for the record (docs/THEMING.md): what this host really sends
  if (ctx.theme || ctx.styles) {
    const { containerDimensions: _, ...rest } = ctx as Record<string, unknown>
    void app.callServerTool({ name: "view_context", arguments: { host: app.getHostVersion(), context: rest, changed } }).catch(() => {})
  }
}

app.ontoolinputpartial = (p) => {
  const a = p.arguments as any
  if (typeof a?.source === "string") show(a.source, a.data, false)
}
app.ontoolinput = (p) => {
  const a = p.arguments as any
  if (typeof a?.source === "string") show(a.source, a.data, true)
}
app.ontoolresult = (r) => {
  const sc = r.structuredContent as any
  if (!sc?.id) return
  const fresh = id !== sc.id
  id = sc.id
  cursor = Math.max(cursor, sc.cursor ?? 0)
  version = sc.version
  if (fresh) repairs = 0
  show(sc.source, sc.data, true)
  if (sc.state && Object.keys(sc.state).length) widget.apply({ t: "state", values: sc.state })
  void sync()
}
app.onhostcontextchanged = (ctx) => onContext(ctx, true)

await app.connect()
onContext(app.getHostContext() ?? {})
// Some hosts don't pass the tool's input or result to the view: then ask the server for the latest widget.
setTimeout(async () => {
  if (id) return
  try {
    const res = await app.callServerTool({ name: "view_get", arguments: {} })
    const sc = res.structuredContent as any
    if (sc?.id && !id) {
      id = sc.id
      cursor = sc.cursor ?? 0
      version = sc.version
      show(sc.source, sc.data, true)
      if (sc.state && Object.keys(sc.state).length) widget.apply({ t: "state", values: sc.state })
    }
  } catch {}
}, 1500)
void loop()
document.documentElement.dataset.ready = "1"
// for tests: the widget and its id
;(window as any).jotView = { widget, get id() { return id }, get repairs() { return repairs } }
