// The examples for the split view: every src/examples/*.jot or *.ui file, picked up by a glob so new ones
// show up on their own. Titles and blurbs come from src/examples/index.ts when it names the file.
import { EXAMPLES } from "../../../src/examples"
import { DATA } from "../../../src/examples/data"
import { dataFor } from "./format"

export interface SiteExample {
  id: string
  title: string
  blurb: string
  source: string
  data: Record<string, unknown[]>
}

const files = import.meta.glob<string>("../../../src/examples/*.{jot,ui}", { query: "?raw", import: "default", eager: true })
const ORDER = EXAMPLES.map((e) => e.id)

function titleOf(id: string) {
  return id.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase())
}

const byId = new Map<string, SiteExample>()
for (const [path, source] of Object.entries(files)) {
  const id = path.split("/").pop()!.replace(/\.(jot|ui)$/, "")
  // a .jot file wins over a .ui file of the same name
  if (byId.has(id) && path.endsWith(".ui")) continue
  const meta = EXAMPLES.find((e) => e.id === id)
  byId.set(id, {
    id,
    title: meta?.title ?? titleOf(id),
    blurb: meta?.blurb ?? "",
    source: source.replace(/\s+$/, "") + "\n",
    data: { ...dataFor(source, DATA as unknown as Record<string, unknown[]>), ...(meta?.data ?? {}) },
  })
}

export const SITE_EXAMPLES: SiteExample[] = [...byId.values()].sort((a, b) => {
  const ia = ORDER.indexOf(a.id)
  const ib = ORDER.indexOf(b.id)
  return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.id.localeCompare(b.id)
})
