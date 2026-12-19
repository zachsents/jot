// The follow-up turn live mode sends when escaped blocks fail in the render.

export interface EscapeErr {
  block?: string
  nodeId?: string
  line?: number
  nodeLine?: number
  message?: string
  source?: string
}

/** The follow-up turn after a render: what failed, where, and the failing fence with its lines numbered. */
export function repairMessage(errors: EscapeErr[]): string {
  const parts = errors.slice(0, 8).map((e) => {
    const head = JSON.stringify({ event: "ui.escape_error", block: e.block, nodeId: e.nodeId, line: e.line, nodeLine: e.nodeLine, message: String(e.message ?? "").slice(0, 600) })
    const src = typeof e.source === "string" && e.source ? `\n${e.source.slice(0, 6000).split("\n").map((l, i) => `${String(i + 1).padStart(3)}| ${l}`).join("\n")}` : ""
    return head + src
  })
  return `The widget rendered, but these escaped blocks failed in the browser:

${parts.join("\n\n")}

Fix only those blocks (keep every other line the same) and re-emit the whole widget. Check the escape contracts: WGSL types and names, the canvas API's real functions, strict JSON. Shorthand only, no prose.`
}
