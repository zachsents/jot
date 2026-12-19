// The local preview page (/w/<id>): draws a widget, redraws it live as the agent changes it, and
// sends back what people do, for agents without an iframe (Claude Code in a terminal, `jot serve`).
import { Widget, describe, type Command } from "./widget"
import type { AgentEvent } from "../render/web"

const id = location.pathname.split("/").filter(Boolean)[1] ?? "file"
const stage = document.getElementById("stage")!
const bar = document.getElementById("bar")!
const api = (p = "") => `/api/w/${id}${p}`
const waits = new Map<string, (allow: boolean) => void>()
let version = 0

const post = (body: unknown) => fetch(api("/sync"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version, ...(body as object) }) }).then((r) => r.json())

function status(text: string, tone = "") {
  bar.textContent = text
  bar.dataset.tone = tone
}

const widget = new Widget(stage, {
  event(ev) {
    void post({ events: [ev] })
    status(`sent ${describe(ev)}`)
  },
  async approve(ev: AgentEvent) {
    const { ids } = await post({ events: [ev] })
    status(`waiting for the agent to approve ?${ev.action}`, "wait")
    return new Promise<boolean>((resolve) =>
      waits.set(ids[0], (allow) => {
        status(allow ? `?${ev.action} allowed` : `?${ev.action} refused`, allow ? "" : "danger")
        resolve(allow)
      }),
    )
  },
  state(s) {
    void post({ state: s })
  },
  errors(errs) {
    void post({ errors: errs })
    if (errs.length) status(`${errs.length} block${errs.length > 1 ? "s" : ""} failed; the agent sees the error`, "danger")
  },
})

function run(seq: number, cmd: Command) {
  if (cmd.t === "source") version++
  const r = widget.apply(cmd)
  void post({ acks: [{ seq, ...r }] })
  if (cmd.t === "source") status(`updated (v${version})`)
}

function connect() {
  const es = new EventSource(api("/stream"))
  es.addEventListener("hello", (e) => {
    const w = JSON.parse((e as MessageEvent).data)
    version = w.version
    document.title = `${w.title ?? w.id} · Jot`
    widget.show(w.source, w.data)
    if (w.state && Object.keys(w.state).length) widget.apply({ t: "state", values: w.state })
    status(`${w.title ?? w.id} · live`)
  })
  es.addEventListener("command", (e) => {
    const { seq, cmd } = JSON.parse((e as MessageEvent).data)
    run(seq, cmd)
  })
  es.addEventListener("decision", (e) => {
    const d = JSON.parse((e as MessageEvent).data)
    const r = waits.get(d.event)
    if (r) {
      waits.delete(d.event)
      r(!!d.allow)
    }
  })
  es.onerror = () => status("disconnected; retrying", "wait")
}
connect()
document.documentElement.dataset.ready = "1"
;(window as any).jotView = { widget, id }
