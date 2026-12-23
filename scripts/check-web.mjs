// node scripts/check-web.mjs [name ...]: one local harness, the browser checks named (templates, lists; all of them
// with none), some at once, each in a Chrome of its own. A check that passed on these very files isn't run again.
// They wait on real time, so one that fails beside the others runs once more by itself, and that's its answer.
//   -j N      how many at once (6)
//   --again   runs what passed too
import { execFileSync, spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { performance } from "node:perf_hooks"

const args = process.argv.slice(2)
const again = args.includes("--again")
const j = args.indexOf("-j")
const atOnce = j < 0 ? 6 : Number(args[j + 1])
if (!(atOnce >= 1)) throw new Error("-j takes how many at once, e.g. -j 6")
const names = args.filter((a, i) => a !== "--again" && (j < 0 || (i !== j && i !== j + 1)))
const checks = (names.length ? names : readdirSync("tests/web").filter((f) => f.endsWith(".check.ts")).map((f) => f.slice(0, -9))).map((name) => {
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

// What a check's answer rests on: every file here but the other checks, the bench and the documents, and Chrome's version.
const KEPT = "node_modules/.cache/check-web.json"
const passed = existsSync(KEPT) ? JSON.parse(readFileSync(KEPT, "utf8")) : {}
const chrome = (() => {
  try {
    return execFileSync("defaults", ["read", "/Applications/Google Chrome.app/Contents/Info", "CFBundleShortVersionString"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
  } catch {
    return process.env.CHROME ?? ""
  }
})()
const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8", maxBuffer: 1 << 26 }).split("\n").filter((f) => f && !/^(bench|docs)\/|\.(check|test)\.ts$|\.md$/.test(f) && existsSync(f)).sort()
const shared = createHash("sha256").update(chrome)
for (const f of files) shared.update(`${f}\0`).update(readFileSync(f)).update("\0")
const base = shared.digest("hex")
const key = (file) => createHash("sha256").update(base).update(readFileSync(file)).digest("hex").slice(0, 20)

const keys = Object.fromEntries(checks.map((f) => [f, key(f)]))
// The longest first, by how long each took last.
const due = checks.filter((f) => again || passed[f]?.key !== keys[f]).sort((a, b) => (passed[b]?.ms ?? 0) - (passed[a]?.ms ?? 0))
for (const f of checks) if (!due.includes(f)) console.error(`${f}: passed on these files ${passed[f].at} (--again runs it)`)
if (!due.length) process.exit(0)

const { createServer } = await import("vite")
time("load Vite")
const server = await createServer({ server: { host: "127.0.0.1", port: 24919, hmr: false } })
try {
  await server.listen()
  time("start harness")
  const env = { ...process.env, JOT_URL: server.resolvedUrls.local[0].replace(/\/$/, "") }
  // Alone, what it says comes as it says it; beside others, whole once it's done.
  const run = (file, alone) =>
    new Promise((resolve, reject) => {
      const t = performance.now()
      const child = spawn("bun", [file], { stdio: alone ? "inherit" : ["ignore", "pipe", "pipe"], env })
      let said = ""
      child.stdout?.on("data", (b) => (said += b))
      child.stderr?.on("data", (b) => (said += b))
      child.once("error", reject)
      child.once("close", (code) => resolve({ code: code ?? 1, said, ms: Math.round(performance.now() - t) }))
    })
  const told = (file, { code, said, ms }) => {
    process.stdout.write(said)
    console.error(`${file}: ${ms} ms`)
    if (code) process.exitCode = code
    else {
      passed[file] = { key: keys[file], ms, at: new Date().toISOString().slice(0, 16) }
      mkdirSync("node_modules/.cache", { recursive: true })
      writeFileSync(KEPT, JSON.stringify(passed, null, 1))
    }
  }
  const left = [...due]
  const twice = []
  const some = Math.min(atOnce, due.length)
  await Promise.all(
    Array.from({ length: some }, async () => {
      for (let file = left.shift(); file; file = left.shift()) {
        const got = await run(file, some === 1)
        if (!got.code || some === 1) told(file, got)
        else {
          twice.push(file)
          console.error(`${file}: failed beside the others (${got.said.match(/^FAIL .*/gm)?.join("; ") ?? "it broke off"})`)
        }
      }
    }),
  )
  for (const file of twice) {
    console.error(`${file}: once more by itself`)
    told(file, await run(file, true))
  }
  last = performance.now()
} finally {
  await server.close()
  time("close harness")
}
