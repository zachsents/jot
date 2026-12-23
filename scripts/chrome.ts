// Headless Chrome with WebGPU, driven over the DevTools protocol. Shared by the escape checks.
import { spawn } from "node:child_process"
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"

export class CDP {
  private id = 0
  private waiting = new Map<number, (m: any) => void>()
  logs: string[] = []
  private listeners = new Map<string, ((params: any) => void)[]>()
  /** listen for a protocol event (Page.screencastFrame, …) */
  on(method: string, fn: (params: any) => void) {
    this.listeners.set(method, [...(this.listeners.get(method) ?? []), fn])
  }
  constructor(private ws: WebSocket) {
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data))
      if (m.method) this.listeners.get(m.method)?.forEach((fn) => fn(m.params))
      if (m.id && this.waiting.has(m.id)) {
        this.waiting.get(m.id)!(m)
        this.waiting.delete(m.id)
      } else if (m.method === "Runtime.exceptionThrown") this.logs.push(`exception: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`)
      else if (m.method === "Runtime.consoleAPICalled" && (m.params.type === "error" || m.params.type === "warning"))
        this.logs.push(`console.${m.params.type}: ${m.params.args.map((a: any) => a.value ?? a.description).join(" ")}`)
    }
  }
  static async open(url: string) {
    const ws = new WebSocket(url)
    await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)))
    return new CDP(ws)
  }
  send(method: string, params: any = {}): Promise<any> {
    const id = ++this.id
    this.ws.send(JSON.stringify({ id, method, params }))
    return new Promise((r, j) =>
      this.waiting.set(id, (m) => (m.error ? j(new Error(`${method}: ${m.error.message}`)) : r(m.result))),
    )
  }
  async eval<T = any>(expr: string): Promise<T> {
    const r = await this.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  async waitFor(expr: string, ms = 15000) {
    const t = Date.now()
    while (Date.now() - t < ms) {
      // the page may be between documents (a reload): that's "not yet", not a failure
      if (await this.eval(expr).catch(() => false)) return true
      await Bun.sleep(100)
    }
    return false
  }
}

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

export async function launchChrome(opts: { headless?: boolean; width?: number; height?: number } = {}) {
  mkdirSync(join(process.env.HOME!, "scratch"), { recursive: true })
  const profile = mkdtempSync(join(process.env.HOME!, "scratch", "check-escapes-"))
  const { width = 1440, height = 1000 } = opts
  const chrome = spawn(CHROME, [
    ...(opts.headless === false ? [] : ["--headless=new"]),
    // Its own free port, which it writes in its profile: some of these run at once.
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--enable-unsafe-webgpu",
    "--enable-features=Vulkan",
    "--no-first-run",
    "--no-default-browser-check",
    `--window-size=${width},${height}`,
    "about:blank",
  ], { stdio: "ignore" })
  async function cdpTarget(): Promise<string> {
    for (let i = 0; i < 100; i++) {
      try {
        const port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]
        const list = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as any[]
        const page = list.find((t) => t.type === "page")
        if (page) return page.webSocketDebuggerUrl
      } catch {}
      await Bun.sleep(100)
    }
    throw new Error("Chrome didn't open a debugging port")
  }
  const cdp = await CDP.open(await cdpTarget())
  return {
    cdp,
    pid: chrome.pid,
    async close() {
      chrome.kill()
      await Bun.sleep(300)
      rmSync(profile, { recursive: true, force: true })
    },
  }
}
