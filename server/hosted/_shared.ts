// Shared by the hosted functions: the system prompt from the repo's own spec, read once per instance.
import { readFileSync, existsSync } from "node:fs"
import { join } from "node:path"
import { systemPrompt } from "../generate"

const read = (p: string) => {
  const f = join(process.cwd(), p)
  return existsSync(f) ? readFileSync(f, "utf8") : ""
}
let system: string | undefined
export const SYSTEM = () => (system ??= systemPrompt(read("docs/SPEC.md"), read("docs/ESCAPES.md"), [read("src/examples/todo.ui"), read("src/examples/shader.ui")]))
