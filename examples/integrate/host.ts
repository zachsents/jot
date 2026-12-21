// Compile and render Jot. Send events and errors to the agent.
import "../../src/render/web/styles/base.css"
import { init, compile } from "../../src/lang/compile"
import { WebRenderer } from "../../src/render/web"
import { agent } from "./agent" // your transport: send(msg), ask(msg) => Promise<boolean>

await init() // Load the wasm compiler once.

const renderer = new WebRenderer(document.querySelector<HTMLElement>("#widget")!, {
  // !action sends the value, list item and widget state after a user action.
  emit: ({ action, value, item, state }) => agent.send({ event: action, value, item, state }),
  // ?action requires approval. true permits the action. false blocks it.
  approve: ({ action, value, state }) => agent.ask({ approve: action, value, state }),
  // Ask the agent to repair only the escaped block that failed.
  escapeError: ({ block, nodeId, nodeLine, message }) =>
    agent.send({ block, nodeId, line: nodeLine, message }),
})

export function show(source: string, data: Record<string, unknown[]> = {}) {
  const { ir, report } = compile(source, { data, final: true })
  for (const { level, line, message } of report.diagnostics)
    if (level === "warn") agent.send({ line, message })
  renderer.render(ir)
}
