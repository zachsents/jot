import { expect, test } from "bun:test"
import { init } from "./compile"
import { check } from "../../scripts/golden"

// The compiler writes exactly the bytes in compiler/tests/golden for every source and streamed prefix there.
// A deliberate change to the IR or the report: `bun scripts/golden.ts write`, then commit the new files.
test("golden corpus: every case and every streamed prefix match", async () => {
  await init()
  const r = check()
  if (r.fails.length) console.log(r.fails.slice(0, 20).join("\n"))
  expect(`${r.pass}/${r.total} cases, ${r.ppass}/${r.ptotal} prefixes`).toBe(`${r.total}/${r.total} cases, ${r.ptotal}/${r.ptotal} prefixes`)
}, 120_000)
