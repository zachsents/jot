// Sources the stress tests sweep: every gallery block and every scenario.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const root = new URL("../..", import.meta.url).pathname

export function galleryBlocks(): { name: string; source: string }[] {
  const dir = join(root, "src/gallery")
  if (!existsSync(dir)) return []
  const out: { name: string; source: string }[] = []
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".jot"))) {
    const text = readFileSync(join(dir, f), "utf8")
    for (const b of text.split(/^\/\/ --- /m).filter((b) => b.trim())) {
      const [head, ...rest] = b.split("\n")
      if (!rest.join("\n").trim()) continue
      out.push({ name: `${f.replace(".jot", "")}/${head.split(":")[0].trim()}`, source: rest.join("\n") })
    }
  }
  return out
}

export function scenarioSources(): { name: string; source: string; data?: Record<string, unknown[]> }[] {
  const dir = join(root, "bench/scenarios")
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((d) => existsSync(join(dir, d, "widget.jot")))
    .map((d) => {
      const meta = existsSync(join(dir, d, "scenario.json")) ? JSON.parse(readFileSync(join(dir, d, "scenario.json"), "utf8")) : {}
      return { name: d, source: readFileSync(join(dir, d, "widget.jot"), "utf8"), data: meta.data }
    })
}

export function exampleSources(): { name: string; source: string }[] {
  const dir = join(root, "src/examples")
  return readdirSync(dir)
    .filter((f) => f.endsWith(".ui") || f.endsWith(".jot"))
    .map((f) => ({ name: f, source: readFileSync(join(dir, f), "utf8") }))
}
