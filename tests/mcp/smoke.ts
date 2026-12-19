// Talks to the built jot-mcp over stdio like any MCP client: tools, the view resource, render, events.
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { readFileSync } from "node:fs"

const bin = new URL("../../mcp/dist/jot.mjs", import.meta.url).pathname
const client = new Client({ name: "smoke", version: "0" }, { capabilities: { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } } as any })
await client.connect(new StdioClientTransport({ command: "node", args: [bin, "mcp"], env: { ...process.env, JOT_OPEN: "0", JOT_PORT: process.env.JOT_PORT ?? "4810" } as any }))
const tools = await client.listTools()
console.log("tools:", tools.tools.map((t) => `${t.name}${(t._meta as any)?.ui?.resourceUri ? "[ui]" : ""}${(t._meta as any)?.ui?.visibility ? "[app]" : ""}`).join(" "))
const res = await client.readResource({ uri: "ui://jot/view.html" })
console.log("view:", res.contents[0].mimeType, Math.round(String((res.contents[0] as any).text).length / 1024), "KB")
const r = await client.callTool({ name: "render", arguments: { source: readFileSync(new URL("../../src/examples/settings.ui", import.meta.url), "utf8") } })
console.log((r.content as any)[0].text)
const sp = await client.callTool({ name: "spec", arguments: {} })
console.log("spec chars:", (sp.content as any)[0].text.length)
const st = await client.callTool({ name: "state", arguments: {} })
console.log((st.content as any)[0].text)
if (process.env.HOLD) await new Promise((r) => setTimeout(r, Number(process.env.HOLD)))
await client.close()
