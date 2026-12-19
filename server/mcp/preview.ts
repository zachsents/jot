// The local preview: a page per widget that redraws live as the agent changes it, and sends back what
// people do on it. Node's http, so `npx` runs it without Bun.
import { createServer, type IncomingMessage, type ServerResponse, type Server } from "node:http"
import { readFileSync, existsSync, watch } from "node:fs"
import { spawn } from "node:child_process"
import { assetPath } from "./assets"
import type { Store, WidgetRec, Command, JotEvent } from "./store"

export interface Preview {
  url: string
  port: number
  link(id: string): string
  close(): void
}

const json = (res: ServerResponse, code: number, body: unknown) => {
  res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" })
  res.end(JSON.stringify(body))
}

const readBody = (req: IncomingMessage) =>
  new Promise<any>((resolve) => {
    let s = ""
    req.on("data", (c) => (s += c))
    req.on("end", () => {
      try {
        resolve(s ? JSON.parse(s) : {})
      } catch {
        resolve({})
      }
    })
  })

export const snapshot = (w: WidgetRec) => ({ id: w.id, title: w.title, source: w.source, data: w.data, state: w.state, version: w.version, file: w.file, cursor: w.commands.at(-1)?.seq ?? 0 })

export async function startPreview(store: Store, opts: { port?: number; host?: string } = {}): Promise<Preview> {
  const host = opts.host ?? "127.0.0.1"
  const page = () => {
    const p = assetPath("preview.html")
    return p && existsSync(p) ? readFileSync(p, "utf8") : "<!doctype html><p>preview page not built: run npm run build:mcp</p>"
  }

  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://${host}`)
    const m = url.pathname.match(/^\/api\/w\/([\w-]+)(\/[a-z]+)?$/)
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const ws = [...store.widgets.values()]
      if (ws.length === 1) {
        res.writeHead(302, { location: `/w/${ws[0].id}` })
        return res.end()
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" })
      return res.end(
        `<!doctype html><meta name=viewport content="width=device-width"><meta name=color-scheme content="light dark"><title>Jot</title><body style="font:15px system-ui;margin:32px"><h3>Jot widgets</h3>${ws.length ? ws.map((w) => `<p><a href="/w/${w.id}">${w.id}</a> ${esc(w.title ?? "")}</p>`).join("") : "<p>nothing drawn yet</p>"}`,
      )
    }
    if (url.pathname.startsWith("/w/")) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" })
      return res.end(page())
    }
    if (!m) return json(res, 404, { error: "not found" })
    const w = store.get(m[1])
    if (!w) return json(res, 404, { error: `no widget ${m[1]}` })
    const sub = m[2] ?? ""
    if (sub === "" && req.method === "GET") return json(res, 200, snapshot(w))
    if (sub === "/sync" && req.method === "POST") return json(res, 200, { ids: store.sync(w, await readBody(req)) })
    if (sub === "/stream") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" })
      const send = (type: string, data: unknown) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)
      send("hello", snapshot(w))
      const onCmd = (cw: WidgetRec, seq: number, cmd: Command) => cw.id === w.id && send("command", { seq, cmd })
      const onDecision = (ev: JotEvent) => ev.widget === w.id && send("decision", { event: ev.id, allow: ev.allow, note: ev.note })
      const ping = setInterval(() => {
        w.seen = Date.now()
        res.write(": ping\n\n")
      }, 3000)
      w.seen = Date.now()
      store.on("command", onCmd)
      store.on("decision", onDecision)
      req.on("close", () => {
        clearInterval(ping)
        store.off("command", onCmd)
        store.off("decision", onDecision)
      })
      return
    }
    json(res, 404, { error: "not found" })
  })

  let port = opts.port ?? Number(process.env.JOT_PORT ?? 4797)
  for (let tries = 0; ; tries++) {
    const ok = await new Promise<boolean>((resolve) => {
      server.once("error", () => resolve(false))
      server.listen(port, host, () => resolve(true))
    })
    if (ok) break
    if (tries > 20) throw new Error("no free port for the preview")
    port++
  }
  const url = `http://${host === "0.0.0.0" ? "127.0.0.1" : host}:${port}`
  return { url, port, link: (id) => `${url}/w/${id}`, close: () => server.close() }
}

/** Follow a .jot file: every save redraws the widget. */
export function follow(store: Store, w: WidgetRec) {
  if (!w.file) return () => {}
  let last = w.source
  let timer: ReturnType<typeof setTimeout> | undefined
  const watcher = watch(w.file, () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      try {
        const s = readFileSync(w.file!, "utf8")
        if (s !== last) {
          last = s
          store.command(w, { t: "source", source: s })
        }
      } catch {}
    }, 60)
  })
  return () => watcher.close()
}

export function openBrowser(url: string) {
  const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open"
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url]
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true }).unref()
  } catch {}
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
