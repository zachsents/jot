// What the native crate (blocks/) takes from the web renderer, written from the web's own source so the two
// can't drift: the preludes that give a js block its API (workers/guest.ts).
//
//   bun scripts/blocks.ts           writes them
//   bun scripts/blocks.ts --check   fails when one isn't what the web's source says (CI)
import { join } from "node:path"
import { PRELUDE } from "../src/render/web/escapes/workers/guest"

const to = join(import.meta.dir, "../blocks/src")

const files: Record<string, string> = {
  "guest/logic.js": PRELUDE.logic,
  "guest/canvas.js": PRELUDE.canvas,
}

let stale = 0
for (const [name, text] of Object.entries(files)) {
  const file = Bun.file(join(to, name))
  if (process.argv.includes("--check")) {
    if (!(await file.exists()) || (await file.text()) !== text) {
      console.error(`blocks/src/${name} isn't what the web's source says: run bun scripts/blocks.ts`)
      stale++
    }
  } else await Bun.write(file, text)
}
process.exit(stale ? 1 : 0)
