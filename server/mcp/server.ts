// jot-mcp: Jot for any MCP client. `render` draws a widget: inline where the host runs MCP Apps
// (Claude, ChatGPT and others), and in a live local preview everywhere (a terminal agent opens the
// link). Every other tool is something a person can do on the widget, so the agent can do it too.
import { appendFileSync, readFileSync } from "node:fs"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { compile } from "../../src/lang/compile"
import { toA2UI } from "../../src/lang/a2ui"
import { COMPONENTS, TRAITS } from "../../src/lang/vocab"
import { Store, type JotEvent, type WidgetRec } from "./store"
import { startPreview, follow, openBrowser, snapshot, type Preview } from "./preview"
import { summarize } from "./summary"
import { assetPath } from "./assets"

export const VIEW_URI = "ui://jot/view.html"
const MIME = "text/html;profile=mcp-app"
const VERSION = "0.1.0"

const dataShape = z.record(z.string(), z.array(z.any())).optional().describe("Collections for @name lists: { tasks: [{ title, done }] }")

export function createJotServer(opts: { store?: Store; preview?: () => Promise<Preview> } = {}) {
  const store = opts.store ?? new Store()
  let preview: Promise<Preview> | undefined
  const getPreview = () => (preview ??= (opts.preview ?? (() => startPreview(store)))())
  const unfollow = new Map<string, () => void>()
  const opened = new Set<string>()

  const server = new McpServer({ name: "jot", version: VERSION, title: "Jot" }, { instructions: INSTRUCTIONS })
  const uiHost = () => !!(server.server.getClientCapabilities() as any)?.extensions?.["io.modelcontextprotocol/ui"]

  const text = (s: string, structured?: Record<string, unknown>) => ({ content: [{ type: "text" as const, text: s }], ...(structured ? { structuredContent: structured } : {}) })
  const fail = (s: string) => ({ content: [{ type: "text" as const, text: s }], isError: true })
  const need = (id?: string) => {
    const w = store.get(id)
    if (!w) throw new Error(id ? `no widget ${id}` : "nothing drawn yet")
    return w
  }
  const evLine = (e: JotEvent) =>
    `${e.id} ${e.widget} ${e.kind === "before" ? "?" : "!"}${e.action} on ${e.type}${e.node ? ` ${e.node}` : ""}${e.value !== undefined ? ` value=${JSON.stringify(e.value)}` : ""}${e.item !== undefined ? ` item=${JSON.stringify(e.item)}` : ""}${e.kind === "before" ? (e.allow === undefined ? " (waiting for approve)" : e.allow ? " (allowed)" : " (refused)") : ""}`

  async function draw(w: WidgetRec, open: boolean | undefined) {
    const c = compile(w.source, { data: w.data })
    const p = await getPreview().catch(() => undefined)
    const link = p?.link(w.id)
    const inline = uiHost()
    if (p && link && (open ?? (!inline && !opened.has(w.id))) && process.env.JOT_OPEN !== "0") {
      opened.add(w.id)
      openBrowser(link)
    }
    const lines = [`drew ${w.id} (v${w.version}). ${summarize(c, w.title)}`]
    if (link) lines.push(`${inline ? "also live at" : "live preview"}: ${link}`)
    lines.push("what people do on it comes back from `events`; fix or change it with `update`.")
    return text(lines.join("\n"), { ...snapshot(w), link, errors: c.report.diagnostics.filter((d) => d.level === "warn") })
  }

  const viewMeta = { ui: { resourceUri: VIEW_URI }, "ui/resourceUri": VIEW_URI }

  server.registerTool(
    "render",
    {
      title: "Draw a Jot widget",
      description:
        "Draw UI from Jot source (call `spec` first if you don't know Jot). It draws inline where the host supports MCP Apps and in a live local preview (link in the result). Returns the widget id. Give `file` instead of `source` to draw a .jot file and redraw on every save.",
      inputSchema: {
        source: z.string().optional().describe("Jot source"),
        file: z.string().optional().describe("Path to a .jot file to draw and follow"),
        data: dataShape,
        title: z.string().optional(),
        open: z.boolean().optional().describe("Open the local preview in a browser (default: only where the host can't draw inline, once per widget)"),
      },
      _meta: viewMeta,
    },
    async ({ source, file, data, title, open }) => {
      if (!source && !file) return fail("give `source` (Jot) or `file` (a .jot path)")
      let src = source ?? ""
      if (file) {
        try {
          src = readFileSync(file, "utf8")
        } catch (e) {
          return fail(`can't read ${file}: ${(e as Error).message}`)
        }
      }
      const w = store.create(src, { title, data, file })
      if (file) unfollow.set(w.id, follow(store, w))
      return draw(w, open)
    },
  )

  server.registerTool(
    "update",
    {
      title: "Change a drawn widget",
      description: "Redraw a widget with new Jot source (state people set is kept), and/or set state values (`state: { wifi: true }`). Fix failed blocks here.",
      inputSchema: { id: z.string().optional().describe("Widget id (default: the latest)"), source: z.string().optional(), data: dataShape, state: z.record(z.string(), z.any()).optional() },
      _meta: viewMeta,
    },
    async ({ id, source, data, state }) => {
      const w = need(id)
      if (source !== undefined || data) store.command(w, { t: "source", source: source ?? w.source, data })
      if (state) store.command(w, { t: "state", values: state })
      return draw(w, false)
    },
  )

  server.registerTool(
    "events",
    {
      title: "What people did",
      description: "Actions people took on widgets (!actions and ?actions waiting for approve), oldest first. `since` is the last event id you saw; `wait` holds up to that many seconds for the next one; while you wait, the widget doesn't also post the event into the chat.",
      inputSchema: { id: z.string().optional(), since: z.string().optional(), wait: z.number().min(0).max(300).optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ id, since, wait }) => {
      const evs = await store.after({ widget: id, since, wait: wait ? wait * 1000 : 0 })
      if (!evs.length) return text(wait ? `nothing in ${wait}s` : "nothing yet", { events: [] })
      return text(evs.map(evLine).join("\n"), { events: evs })
    },
  )

  server.registerTool(
    "approve",
    {
      title: "Answer a ?action",
      description: "Let a ?action through (allow: true) or stop it (allow: false). The widget waits until you answer.",
      inputSchema: { event: z.string().describe("Event id, like e3"), allow: z.boolean(), note: z.string().optional() },
    },
    async ({ event, allow, note }) => {
      const ev = store.decide(event, allow, note)
      if (!ev) return fail(`no ?action ${event} (see \`events\`)`)
      return text(`${allow ? "allowed" : "refused"} ${ev.id} ?${ev.action}`)
    },
  )

  server.registerTool(
    "state",
    {
      title: "Read a widget",
      description: "A widget's current state (every #id's value), failed blocks, pending ?actions, and whether a view of it is open.",
      inputSchema: { id: z.string().optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const w = need(id)
      const pend = store.pending(w.id)
      const errs = w.errors === undefined ? "not reported yet" : w.errors.length ? w.errors.map((e) => `${e.block} at line ${e.nodeLine}${e.line ? `:${e.line}` : ""}: ${e.message}`).join("; ") : "none"
      return text(
        [`${w.id} v${w.version}, ${store.open(w) ? "open in a view" : "no view open"}`, `state: ${JSON.stringify(w.state)}`, `failed blocks: ${errs}`, `waiting: ${pend.length ? pend.map(evLine).join("; ") : "nothing"}`].join("\n"),
        { ...snapshot(w), errors: w.errors ?? null, pending: pend, open: store.open(w) },
      )
    },
  )

  server.registerTool(
    "interact",
    {
      title: "Do what a person would",
      description: "Press a control (`press`, target = its #id) or set a field's value (`set`), in the open view, exactly as a click or a keystroke would (it fires the same actions).",
      inputSchema: { id: z.string().optional(), action: z.enum(["press", "set"]), target: z.string().describe("The control's #id"), value: z.any().optional() },
    },
    async ({ id, action, target, value }) => {
      const w = need(id)
      const t = target.replace(/^#/, "")
      const seq = store.command(w, action === "press" ? { t: "press", target: t } : { t: "set", target: t, value })
      const a = await store.ack(w, seq, store.open(w) ? 4000 : 300)
      if (!a) return text(action === "set" ? `set #${t} (no view open; it applies when one opens)` : `queued: no view of ${w.id} is open to press #${t} in`)
      return a.ok ? text(`${action === "press" ? "pressed" : "set"} #${t}`) : fail(a.message ?? "failed")
    },
  )

  server.registerTool(
    "compile",
    {
      title: "Compile Jot",
      description: "Compile Jot without drawing it: the IR as A2UI v1.0 messages (a superset of A2UI's basic catalog), warnings, and how each part carries over to native Mac (gpui) and iPhone (SwiftUI).",
      inputSchema: { source: z.string(), data: dataShape },
      annotations: { readOnlyHint: true },
    },
    async ({ source, data }) => {
      const c = compile(source, { data })
      const a2ui = toA2UI(c.ir)
      return text(`${summarize(c)}\n\n${JSON.stringify(a2ui)}`, { a2ui, report: c.report as unknown as Record<string, unknown> })
    },
  )

  server.registerTool(
    "spec",
    {
      title: "How to write Jot",
      description: "The Jot language on one page, plus every component and behavior. Read it before writing Jot.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => text(specText()),
  )

  server.registerTool(
    "preview",
    {
      title: "Open the local preview",
      description: "The live local page for a widget (redraws as it changes; clicks there come back from `events`). Opens it in the browser unless open is false.",
      inputSchema: { id: z.string().optional(), open: z.boolean().optional() },
    },
    async ({ id, open }) => {
      const w = need(id)
      const p = await getPreview()
      const link = p.link(w.id)
      if (open !== false) openBrowser(link)
      return text(link, { link })
    },
  )

  // ---- tools the view calls (hidden from the model where the host supports visibility)

  const appOnly = { ui: { visibility: ["app"] } }

  server.registerTool(
    "view_sync",
    {
      title: "View sync",
      description: "Used by the Jot view itself: report what happened, get what the agent asked for.",
      inputSchema: {
        id: z.string(),
        cursor: z.number().optional(),
        version: z.number().optional(),
        state: z.record(z.string(), z.any()).optional(),
        errors: z.array(z.any()).optional(),
        events: z.array(z.any()).optional(),
        acks: z.array(z.any()).optional(),
      },
      _meta: appOnly,
    },
    async ({ id, cursor, ...body }) => {
      const w = store.get(id)
      if (!w) return fail(`no widget ${id}`)
      // read before the events land: they wake the waiting agent, which then stops listening
      const listening = store.listening(w)
      const ids = store.sync(w, body as any)
      const commands = w.commands.filter((c) => c.seq > (cursor ?? 0))
      const decisions = store.events.filter((e) => e.widget === w.id && e.kind === "before" && e.allow !== undefined).map((e) => ({ event: e.id, allow: e.allow, note: e.note }))
      return text("ok", { ids, commands, decisions, listening, cursor: w.commands.at(-1)?.seq ?? cursor ?? 0 })
    },
  )

  server.registerTool(
    "view_get",
    {
      title: "View load",
      description: "Used by the Jot view itself: a widget's source and state (the latest one without an id).",
      inputSchema: { id: z.string().optional() },
      _meta: appOnly,
    },
    async ({ id }) => {
      const w = store.get(id)
      if (!w) return fail("nothing drawn yet")
      return text("ok", snapshot(w))
    },
  )

  server.registerTool(
    "view_context",
    {
      title: "View host context",
      description: "Used by the Jot view itself: the host context its host sent (theme, style variables), for the record.",
      inputSchema: { host: z.any().optional(), context: z.record(z.string(), z.any()), changed: z.boolean().optional() },
      _meta: appOnly,
    },
    async ({ host, context, changed }) => {
      const line = JSON.stringify({ at: new Date().toISOString(), host, changed: !!changed, context })
      // where the host keeps the server's stderr (Claude Desktop: ~/Library/Logs/Claude/mcp-server-jot.log), and a file if asked
      console.error(`jot host context ${line}`)
      if (process.env.JOT_CONTEXT_LOG) {
        try {
          appendFileSync(process.env.JOT_CONTEXT_LOG, line + "\n")
        } catch {}
      }
      return text("ok")
    },
  )

  server.registerResource(
    "jot-view",
    VIEW_URI,
    { title: "Jot widget", description: "Draws a Jot widget inline", mimeType: MIME },
    async () => {
      const p = assetPath("view.html")
      const html = p ? readFileSync(p, "utf8") : "<p>Jot view not built</p>"
      return {
        contents: [
          {
            uri: VIEW_URI,
            mimeType: MIME,
            text: html,
            _meta: { ui: { prefersBorder: false, csp: { resourceDomains: ["https:"] } } },
          },
        ],
      }
    },
  )

  return { server, store, getPreview, close: () => unfollow.forEach((u) => u()) }
}

const INSTRUCTIONS = `Jot draws UI from a terse markup. Call \`spec\` once to learn it, then \`render\` with Jot source.
!action means the widget tells you after a person acts; ?action waits for your \`approve\`. Read them with \`events\`.
When a block (css/js/wgsl/vega-lite) fails you get its error; fix only that block with \`update\`.`

export function specText() {
  const read = (n: string) => {
    const p = assetPath(n)
    return p ? readFileSync(p, "utf8") : ""
  }
  const comps = Object.entries(COMPONENTS)
    .map(([k, d]) => `${k}${(d as any).doc ? `: ${(d as any).doc}` : ""}`)
    .join("\n")
  const traits = Object.entries(TRAITS)
    .map(([k, d]) => `+${k}${(d as any).doc ? `: ${(d as any).doc}` : ""}`)
    .join("\n")
  return `${read("SPEC.md")}\n\n## Components\n${comps}\n\n## Behaviors\n${traits}`
}

export async function runStdio() {
  const { server } = createJotServer()
  await server.connect(new StdioServerTransport())
}

/** Streamable HTTP at /mcp (for hosts that connect over the network, and the MCP Apps basic-host). */
export async function runHttp(port: number, host = "127.0.0.1") {
  const { createServer } = await import("node:http")
  const { randomUUID } = await import("node:crypto")
  const { StreamableHTTPServerTransport } = await import("@modelcontextprotocol/sdk/server/streamableHttp.js")
  const store = new Store()
  let preview: Promise<Preview> | undefined
  const shared = () => (preview ??= startPreview(store))
  const sessions = new Map<string, InstanceType<typeof StreamableHTTPServerTransport>>()
  const http = createServer(async (req, res) => {
    res.setHeader("access-control-allow-origin", "*")
    res.setHeader("access-control-allow-headers", "*")
    res.setHeader("access-control-expose-headers", "mcp-session-id")
    res.setHeader("access-control-allow-methods", "GET, POST, DELETE, OPTIONS")
    if (req.method === "OPTIONS") return res.writeHead(204).end()
    if (!req.url?.startsWith("/mcp")) return res.writeHead(404).end()
    const sid = req.headers["mcp-session-id"] as string | undefined
    let t = sid ? sessions.get(sid) : undefined
    if (!t) {
      if (sid) return res.writeHead(404).end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32001, message: "session not found" }, id: null }))
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: () => randomUUID(), onsessioninitialized: (id) => void sessions.set(id, transport) })
      transport.onclose = () => transport.sessionId && sessions.delete(transport.sessionId)
      const { server } = createJotServer({ store, preview: shared })
      await server.connect(transport)
      t = transport
    }
    await t.handleRequest(req, res)
  })
  await new Promise<void>((r) => http.listen(port, host, r))
  console.error(`jot-mcp on http://${host}:${port}/mcp`)
}
