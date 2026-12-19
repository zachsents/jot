import { expect, test } from "bun:test"
import { LiveSession, parseFixes, spliceFence, type Generator, type RepairError } from "./session"

const widget = `card "Glow"
  shader h:[200px]
    \`\`\`wgsl
    fn frag(uv: vec2f) -> vec4f { let auto = 1.0; return vec4f(auto); }
    \`\`\`
  slider #speed 0..3 =1
`

test("a repair answer splices only the broken fence, in place", () => {
  const fixes = parseFixes("fix 2\n```wgsl\nfn frag(uv: vec2f) -> vec4f { return vec4f(uv, 0.0, 1.0); }\n```\n")!
  expect(fixes).toHaveLength(1)
  const out = spliceFence(widget, fixes[0].line, fixes[0].source, fixes[0].lang)
  expect(out).toContain("    fn frag(uv: vec2f) -> vec4f { return vec4f(uv, 0.0, 1.0); }")
  expect(out).not.toContain("auto")
  expect(out.split("\n")[0]).toBe('card "Glow"')
  expect(out).toContain("  slider #speed 0..3 =1")
})

test("the session loops until clean, and stops at the cap", async () => {
  const answers = [widget, "fix 2\n```wgsl\nstill broken auto\n```", "fix 2\n```wgsl\nfn frag(uv: vec2f) -> vec4f { return vec4f(1.0); }\n```"]
  let turn = 0
  const gen: Generator = async function* () {
    yield answers[turn++]
  }
  let src = ""
  const err: RepairError = { block: "shader", nodeId: "n2", nodeLine: 2, message: "'auto' is reserved", at: 0 }
  const target = { update: (s: string) => (src = s), check: async () => (src.includes("auto") ? [err] : []), quiet: () => {} }
  const s = new LiveSession(gen, target)
  const st = await s.run("a glow")
  expect(st).toEqual({ kind: "repaired", retries: 2 })
  expect(s.attempts.map((a) => a.errors.length)).toEqual([1, 1, 0])

  turn = 0
  answers[2] = answers[1]
  const capped = new LiveSession(gen, target, () => {}, 1)
  const st2 = await capped.run("a glow")
  expect(st2.kind).toBe("failed")
})

test("the end of the stream draws the source as final; prefixes are not", async () => {
  const gen: Generator = async function* () {
    yield 'card "x"\n  text "a'
    yield '"'
  }
  const calls: [string, boolean | undefined][] = []
  const target = { update: (s: string, final?: boolean) => void calls.push([s, final]), check: async () => [], quiet: () => {} }
  const s = new LiveSession(gen, target)
  await s.run("p")
  expect(calls.slice(0, -1).every(([, f]) => !f)).toBe(true)
  expect(calls.at(-1)).toEqual(['card "x"\n  text "a"', true])
})
