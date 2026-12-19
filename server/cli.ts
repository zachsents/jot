// The `jot` command: `jot mcp` (the MCP server, also `jot-mcp`), `jot serve <file.jot>` (a live preview
// that redraws on save and prints what people do), `jot compile <file.jot>` (A2UI JSON).
import { readFileSync } from "node:fs"
import { basename, resolve } from "node:path"
import { createInterface } from "node:readline"
import { compile } from "../src/lang/compile"
import { toA2UI } from "../src/lang/a2ui"
import { runStdio, runHttp } from "./mcp/server"
import { Store } from "./mcp/store"
import { startPreview, follow, openBrowser } from "./mcp/preview"
import { summarize } from "./mcp/summary"

const HELP = `jot: you jot, it renders

  jot mcp                      the MCP server (stdio): render, update, events, approve, state, interact, compile, spec, preview
      --http <port>            serve it over Streamable HTTP at /mcp instead
  jot serve <file.jot>         live preview that redraws on every save; prints actions, answers ?actions with y/n
      --port <n>  --no-open
  jot compile <file.jot>       A2UI v1.0 messages (JSON) on stdout; --report for the compile report
`

const args = process.argv.slice(2)
const invoked = basename(process.argv[1] ?? "")
const cmd = invoked.startsWith("jot-mcp") ? "mcp" : (args.shift() ?? "help")
const flag = (n: string) => args.includes(n)
const opt = (n: string) => {
  const i = args.indexOf(n)
  return i >= 0 ? args[i + 1] : undefined
}
const positional = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && (args[i - 1] === "--port" || args[i - 1] === "--http")))

if (cmd === "mcp") {
  if (flag("--http")) await runHttp(Number(opt("--http") ?? 3001))
  else await runStdio()
} else if (cmd === "serve") {
  const file = positional[0]
  if (!file) {
    console.error("jot serve <file.jot>")
    process.exit(2)
  }
  const path = resolve(file)
  const store = new Store()
  const w = store.create(readFileSync(path, "utf8"), { file: path, id: "file", title: basename(path) })
  follow(store, w)
  const p = await startPreview(store, { port: opt("--port") ? Number(opt("--port")) : undefined })
  const link = p.link(w.id)
  console.log(`jot: ${basename(path)} live at ${link}\n${summarize(compile(w.source, { data: w.data }))}`)
  if (!flag("--no-open")) openBrowser(link)
  store.on("command", (_w, _s, c) => c.t === "source" && console.log(`jot: redrew (v${w.version})`))
  store.on("event", (e) => {
    const v = e.value !== undefined ? ` value=${JSON.stringify(e.value)}` : ""
    const it = e.item !== undefined ? ` item=${JSON.stringify(e.item)}` : ""
    console.log(JSON.stringify({ id: e.id, action: `${e.kind === "before" ? "?" : "!"}${e.action}`, type: e.type, node: e.node, value: e.value, item: e.item, state: e.state }))
    if (e.kind === "before") console.log(`jot: ?${e.action} on ${e.type}${v}${it} is waiting: y to allow, n to refuse`)
  })
  createInterface({ input: process.stdin }).on("line", (l) => {
    const m = l.trim().match(/^(y|n|yes|no)\s*(e\d+)?$/i)
    if (!m) return
    const ev = m[2] ? store.events.find((e) => e.id === m[2]) : store.pending()[0]
    if (!ev) return console.log("jot: nothing is waiting")
    store.decide(ev.id, m[1].toLowerCase().startsWith("y"))
    console.log(`jot: ${ev.allow ? "allowed" : "refused"} ?${ev.action}`)
  })
} else if (cmd === "compile") {
  const file = positional[0]
  const src = file ? readFileSync(resolve(file), "utf8") : readFileSync(0, "utf8")
  const c = compile(src)
  console.log(JSON.stringify(flag("--report") ? c.report : toA2UI(c.ir), null, 2))
} else {
  console.log(HELP)
}
