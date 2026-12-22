// node scripts/check-web.mjs templates [lists ...]: one local harness, just the named browser checks.
import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { performance } from "node:perf_hooks"

const names = process.argv.slice(2)
if (!names.length) throw new Error("Name a check in tests/web, e.g. templates")
const checks = names.map((name) => {
  const file = name.endsWith(".ts") ? name : `tests/web/${name}.check.ts`
  if (!existsSync(file)) throw new Error(`No such check: ${file}`)
  return file
})

let last = performance.now()
function time(label) {
  const now = performance.now()
  console.error(`${label}: ${Math.round(now - last)} ms`)
  last = now
}

const { createServer } = await import("vite")
time("load Vite")
const server = await createServer({ server: { host: "127.0.0.1", port: 24919, hmr: false } })
try {
  await server.listen()
  time("start harness")
  const env = { ...process.env, JOT_URL: server.resolvedUrls.local[0].replace(/\/$/, "") }
  for (const file of checks) {
    const code = await new Promise((resolve, reject) => {
      const child = spawn("bun", [file], { stdio: "inherit", env })
      child.once("error", reject)
      child.once("exit", (code) => resolve(code ?? 1))
    })
    time(file)
    if (code) process.exitCode = code
  }
} finally {
  await server.close()
  time("close harness")
}
