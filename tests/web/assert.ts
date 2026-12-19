// Tiny assertion log for headless checks: prints each result, exits 1 on any failure.
const results: { name: string; ok: boolean; detail?: string }[] = []
export function check(name: string, ok: boolean, detail?: unknown) {
  results.push({ name, ok, detail: detail === undefined ? undefined : String(detail) })
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${!ok && detail !== undefined ? `  (${detail})` : ""}`)
}
export function results_() {
  return results
}
export function done() {
  const failed = results.filter((r) => !r.ok).length
  console.log(`${results.length - failed}/${results.length} passed`)
  if (process.env.JOT_RESULTS) require("node:fs").appendFileSync(process.env.JOT_RESULTS, JSON.stringify({ file: process.argv[1], results }) + "\n")
  process.exit(failed ? 1 : 0)
}
