// The gallery's blocks: one per block of src/gallery/*.jot. A file is blocks separated by
// `// --- name: one-line caption` lines. New files show up on their own (a glob import).
import { loaded } from "./embeds"

export interface Block {
  family: string
  name: string
  caption: string
  source: string
  index: number
}

const files = import.meta.glob<string>("../../../src/gallery/*.jot", { query: "?raw", import: "default", eager: true })

export function parseGallery(family: string, text: string): Block[] {
  const out: Block[] = []
  let cur: Block | null = null
  const lines: string[] = []
  const flush = () => {
    if (cur) {
      // trim blank lines at both ends, keep the block's own indentation
      while (lines.length && !lines[0].trim()) lines.shift()
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
      cur.source = lines.join("\n")
      out.push(cur)
    }
    lines.length = 0
  }
  for (const line of text.split("\n")) {
    const m = /^\s*\/\/\s*---+\s*(.*?)\s*$/.exec(line)
    if (m) {
      flush()
      const head = m[1].replace(/\s*-+\s*$/, "")
      const i = head.indexOf(":")
      cur = { family, name: (i < 0 ? head : head.slice(0, i)).trim() || "untitled", caption: i < 0 ? "" : head.slice(i + 1).trim(), source: "", index: out.length }
      continue
    }
    if (cur) lines.push(line)
  }
  flush()
  return out
}

/** Every block, core first, then the families by name. */
export function allBlocks(): Block[] {
  return Object.entries(files)
    .map(([path, text]) => ({ family: path.split("/").pop()!.replace(/\.jot$/, ""), text }))
    .sort((a, b) => (a.family === "core" ? -1 : b.family === "core" ? 1 : a.family.localeCompare(b.family)))
    .flatMap(({ family, text }) => parseGallery(family, text))
}

/** A family's file name as words: element-traits → Element traits */
export const label = (f: string) => f.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase())

loaded.blocks = allBlocks
