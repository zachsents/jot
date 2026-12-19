// The Integrate page shows examples/integrate/host.ts: keep the copy in docs/INTEGRATE.md the same file.
import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

test("docs/INTEGRATE.md shows examples/integrate/host.ts as it is", () => {
  const root = join(import.meta.dir, "../..")
  const doc = readFileSync(join(root, "docs/INTEGRATE.md"), "utf8")
  const file = readFileSync(join(root, "examples/integrate/host.ts"), "utf8")
  const block = /This is `examples\/integrate\/host.ts`[\s\S]*?```ts\n([\s\S]*?)```/.exec(doc)?.[1]
  expect(block).toBe(file)
})
