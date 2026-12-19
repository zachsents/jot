// Widgets the agent has drawn, what people did on them, and what the agent asked them to do.
// Views (the MCP Apps iframe, a browser preview) sync against it; the MCP tools read and drive it.
import { EventEmitter } from "node:events"

export interface JotEvent {
  id: string
  widget: string
  kind: "after" | "before"
  action: string
  node: string
  type: string
  line: number
  value?: unknown
  item?: unknown
  state: Record<string, unknown>
  at: number
  /** for a ?action: the agent's answer (undefined while it waits) */
  allow?: boolean
  note?: string
}

export interface BlockError {
  block: string
  nodeId: string
  line?: number
  nodeLine: number
  message: string
}

export type Command =
  | { t: "source"; source: string; data?: Record<string, unknown[]> }
  | { t: "state"; values: Record<string, unknown> }
  | { t: "press"; target: string }
  | { t: "set"; target: string; value: unknown }

export interface Ack {
  seq: number
  ok: boolean
  message?: string
}

export interface WidgetRec {
  id: string
  title?: string
  source: string
  data?: Record<string, unknown[]>
  version: number
  state: Record<string, unknown>
  /** failed blocks from the last settled render (undefined until a view reported) */
  errors?: BlockError[]
  commands: { seq: number; cmd: Command }[]
  acks: Map<number, Ack>
  /** when a view last synced */
  seen: number
  /** the file it follows, if any (edits reload it) */
  file?: string
  created: number
}

export class Store extends EventEmitter {
  widgets = new Map<string, WidgetRec>()
  events: JotEvent[] = []
  /** agents blocked in `events` with a wait, by widget id ("*" for any widget) */
  waiters = new Map<string, number>()
  private nextWidget = 1
  private nextEvent = 1
  private nextSeq = 1

  create(source: string, opts: { title?: string; data?: Record<string, unknown[]>; file?: string; id?: string } = {}): WidgetRec {
    const id = opts.id ?? `w${this.nextWidget++}`
    const w: WidgetRec = { id, title: opts.title, source, data: opts.data, version: 1, state: {}, commands: [], acks: new Map(), seen: 0, file: opts.file, created: Date.now() }
    this.widgets.set(id, w)
    this.emit("widget", w)
    return w
  }

  get(id?: string): WidgetRec | undefined {
    if (id) return this.widgets.get(id)
    return this.latest()
  }

  latest(): WidgetRec | undefined {
    return [...this.widgets.values()].at(-1)
  }

  /** Queue a command for every open view of a widget. */
  command(w: WidgetRec, cmd: Command): number {
    const seq = this.nextSeq++
    w.commands.push({ seq, cmd })
    if (w.commands.length > 200) w.commands.splice(0, w.commands.length - 200)
    if (cmd.t === "source") {
      w.source = cmd.source
      if (cmd.data) w.data = cmd.data
      w.version++
      w.errors = undefined
    }
    if (cmd.t === "state") Object.assign(w.state, cmd.values)
    if (cmd.t === "set") w.state[cmd.target.replace(/^#/, "")] = cmd.value
    this.emit("command", w, seq, cmd)
    return seq
  }

  /** Wait for a view to run a command; undefined if none did in time. */
  async ack(w: WidgetRec, seq: number, ms = 4000): Promise<Ack | undefined> {
    const t = Date.now()
    while (Date.now() - t < ms) {
      const a = w.acks.get(seq)
      if (a) return a
      await new Promise((r) => setTimeout(r, 100))
    }
    return undefined
  }

  /** What a view sends: things that happened since its last sync. Returns ids for its events. */
  sync(w: WidgetRec, body: { events?: Omit<JotEvent, "id" | "widget">[]; state?: Record<string, unknown>; errors?: BlockError[]; acks?: Ack[]; version?: number }) {
    w.seen = Date.now()
    if (body.state) w.state = body.state
    if (body.errors && (body.version === undefined || body.version === w.version)) w.errors = body.errors
    for (const a of body.acks ?? []) w.acks.set(a.seq, a)
    const ids: string[] = []
    for (const e of body.events ?? []) {
      const ev: JotEvent = { ...e, id: `e${this.nextEvent++}`, widget: w.id }
      this.events.push(ev)
      ids.push(ev.id)
      this.emit("event", ev)
    }
    if (this.events.length > 2000) this.events.splice(0, this.events.length - 2000)
    return ids
  }

  decide(eventId: string, allow: boolean, note?: string): JotEvent | undefined {
    const ev = this.events.find((e) => e.id === eventId)
    if (!ev || ev.kind !== "before") return undefined
    ev.allow = allow
    ev.note = note
    this.emit("decision", ev)
    return ev
  }

  pending(widget?: string) {
    return this.events.filter((e) => e.kind === "before" && e.allow === undefined && (!widget || e.widget === widget))
  }

  /** Events after a cursor (an event id), optionally waiting up to `wait` ms for the first new one. */
  async after(opts: { widget?: string; since?: string; wait?: number }): Promise<JotEvent[]> {
    const from = () => {
      const i = opts.since ? this.events.findIndex((e) => e.id === opts.since) : -1
      return this.events.slice(i + 1).filter((e) => !opts.widget || e.widget === opts.widget)
    }
    let out = from()
    if (out.length || !opts.wait) return out
    const key = opts.widget ?? "*"
    this.waiters.set(key, (this.waiters.get(key) ?? 0) + 1)
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer)
        this.off("event", on)
        resolve()
      }
      const on = (ev: JotEvent) => {
        if (!opts.widget || ev.widget === opts.widget) done()
      }
      const timer = setTimeout(done, opts.wait)
      this.on("event", on)
    })
    this.waiters.set(key, (this.waiters.get(key) ?? 1) - 1)
    out = from()
    return out
  }

  /** Whether an agent is blocked in `events` with a wait that this widget's next event would answer. */
  listening(w: WidgetRec) {
    return (this.waiters.get(w.id) ?? 0) + (this.waiters.get("*") ?? 0) > 0
  }

  /** Whether a view has synced in the last few seconds. */
  open(w: WidgetRec) {
    return Date.now() - w.seen < 6000
  }
}
