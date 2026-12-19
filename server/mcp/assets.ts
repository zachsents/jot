// Where the built view pages and docs are: next to the bundled bin (mcp/dist), or in the repo in dev.
import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const roots = [here, join(here, "../../mcp/dist"), join(here, "../mcp/dist"), join(here, "../../docs"), join(here, "../docs"), join(here, "../../skills/jot")]

export function assetPath(name: string): string | undefined {
  for (const r of roots) {
    const p = join(r, name)
    if (existsSync(p)) return p
  }
  return undefined
}
