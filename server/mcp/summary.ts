// A short plain-text account of a compiled widget, for a terminal or a chat transcript.
import type { Compiled } from "../../src/lang/compile"
import type { IRNode } from "../../src/lang/ir"

const LAYOUT = new Set(["row", "col", "grid", "stack", "wrap", "section", "spacer", "divider", "item", "text", "data", "def", "slot"])

export function summarize(c: Compiled, title?: string): string {
  const types = new Map<string, number>()
  const actions: string[] = []
  const blocks: string[] = []
  const behaviors = new Set<string>()
  const walk = (ns: IRNode[]) => {
    for (const n of ns) {
      if (n.escape) blocks.push(`${n.escape.lang} (line ${n.line})`)
      else if (!LAYOUT.has(n.type)) types.set(n.type, (types.get(n.type) ?? 0) + 1)
      for (const e of n.events) actions.push(`${e.kind === "before" ? "?" : "!"}${e.action}`)
      for (const t of n.traits) behaviors.add(t.split(":")[0])
      walk(n.children)
    }
  }
  walk(c.ir.nodes)
  const name = title ?? firstText(c.ir.nodes)
  const plural = (t: string) => (/(s|x|ch|sh)$/.test(t) ? `${t}es` : `${t}s`)
  const parts = [...types].map(([t, k]) => (k > 1 ? `${k} ${plural(t)}` : t))
  const lines = [`${name ? `"${name}": ` : ""}${parts.join(", ") || "empty"}`]
  if (behaviors.size) lines.push(`behaviors: ${[...behaviors].map((b) => `+${b}`).join(" ")}`)
  const state = Object.keys(c.ir.state)
  if (state.length) lines.push(`state: ${state.map((s) => `#${s}`).join(" ")}`)
  if (actions.length) lines.push(`actions: ${[...new Set(actions)].join(" ")}${actions.some((a) => a.startsWith("?")) ? " (? waits for your approve)" : ""}`)
  if (blocks.length) lines.push(`blocks: ${blocks.join(", ")}`)
  const warns = c.report.diagnostics.filter((d) => d.level === "warn")
  if (warns.length) lines.push(`warnings: ${warns.slice(0, 6).map((d) => `line ${d.line}: ${d.message}`).join("; ")}${warns.length > 6 ? ` (+${warns.length - 6} more)` : ""}`)
  const native = c.report.platforms.filter((p) => p.support !== "native")
  if (native.length) {
    const by = (pf: string) => native.filter((p) => p.platform === pf).length
    const say = [by("gpui") && `${by("gpui")} on Mac (gpui)`, by("swiftui") && `${by("swiftui")} on iPhone (SwiftUI)`].filter(Boolean)
    if (say.length) lines.push(`native: parts that degrade: ${say.join(", ")}`)
  }
  return lines.join("\n")
}

function firstText(ns: IRNode[]): string | undefined {
  for (const n of ns) {
    if (n.text?.k === "str") return n.text.v
    const t = firstText(n.children)
    if (t) return t
  }
  return undefined
}
