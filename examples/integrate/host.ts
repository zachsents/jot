// A host for Jot: compile what the agent wrote, draw it, send back what people do and break.
import "../../src/render/web/styles/base.css"
import { init, compile } from "../../src/lang/compile"
import { WebRenderer } from "../../src/render/web"
import { agent } from "./agent" // your transport: send(msg), ask(msg) => Promise<boolean>

await init() // the compiler ships as wasm: load it once

const renderer = new WebRenderer(document.querySelector<HTMLElement>("#widget")!, {
  // !action, after a person acts: the value, the list item and the widget's state
  emit: ({ action, value, item, state }) => agent.send({ event: action, value, item, state }),
  // ?action: the widget waits. true lets it happen, false stops it.
  approve: ({ action, value, state }) => agent.ask({ approve: action, value, state }),
  // an escaped block failed in the real render: the agent fixes just that block
  escapeError: ({ block, nodeId, nodeLine, message }) =>
    agent.send({ block, nodeId, line: nodeLine, message }),
})

export function show(source: string, data: Record<string, unknown[]> = {}) {
  const { ir, report } = compile(source, { data, final: true })
  for (const { level, line, message } of report.diagnostics)
    if (level === "warn") agent.send({ line, message })
  renderer.render(ir)
}
