import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
const t0 = Date.now()
const c = new Client({ name: "npx-smoke", version: "0" })
await c.connect(new StdioClientTransport({ command: "npx", args: ["-y", "-p", "github:zachsents/jot", "jot-mcp"], env: { ...process.env, JOT_OPEN: "0", JOT_PORT: "4840" } as any }))
console.log("connected in", Date.now() - t0, "ms")
console.log((await c.listTools()).tools.map((t) => t.name).join(" "))
const r: any = await c.callTool({ name: "render", arguments: { source: 'card "Hi"\n  button "Go" !go' } })
console.log(r.content[0].text)
await c.close()
