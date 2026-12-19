import { expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { compile, toWire } from "./compile"
import { fromA2UI, toA2UI } from "./a2ui"

// every example, and every block of every gallery file (blocks start at `// --- name: caption`)
const sources: [string, string][] = []
for (const d of ["../examples/", "../gallery/"]) {
  const dir = new URL(d, import.meta.url).pathname
  let files: string[] = []
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".ui") || f.endsWith(".jot"))
  } catch {}
  for (const f of files) {
    const text = readFileSync(dir + f, "utf8")
    const blocks = text.split(/^\/\/ --- /m).filter((b) => b.trim())
    if (blocks.length > 1) blocks.forEach((b) => sources.push([`${f} ${b.split("\n")[0].slice(0, 40)}`, b.split("\n").slice(1).join("\n")]))
    else sources.push([f, text])
  }
}

for (const [name, src] of sources) {
  test(`A2UI round trip: ${name}`, () => {
    const ir = compile(src).ir
    const msgs = toA2UI(ir)
    const back = fromA2UI(msgs)
    // a node's =default lives in the data model on the wire (checked below)
    // and a data fence's rows live in the data model (checked below), wherever the fence sat
    const norm = (x: unknown) =>
      JSON.stringify(x, (k, v) => (k === "default" ? undefined : k === "children" && Array.isArray(v) ? v.filter((c: any) => c?.type !== "data") : v))
    expect(norm(toWire(back))).toBe(norm(toWire(ir)))
    expect(back.data).toEqual(ir.data)
    // a second trip changes nothing
    expect(JSON.stringify(toA2UI(back))).toBe(JSON.stringify(msgs))
    // state defaults survive
    for (const [id, st] of Object.entries(ir.state)) if (st.default !== null) expect(back.state[id]?.default).toEqual(st.default)
  })
}

test("basic components keep A2UI basic props", () => {
  const ir = compile(`card "Hi"\n  text "Hello {#name}"\n  slider #n 1..10 =3 "Count"\n  button "Go" tone:accent !go\n`).ir
  const s = (toA2UI(ir)[0] as any).createSurface
  const byType = (t: string) => s.components.find((c: any) => c.component === t)
  expect(byType("Card").child).toBeDefined()
  expect(byType("Slider")).toMatchObject({ label: "Count", min: 1, max: 10, value: { "@path": "/n" } })
  expect(byType("Button").action).toEqual({ event: { name: "go" } })
  expect(s.components.find((c: any) => c.id === byType("Button").child).text).toBe("Go")
  expect(byType("Text").text).toEqual({ "@call": "formatString", args: { value: "Hello ${/name}" } })
  expect(s.dataModel.n).toBe(3)
})
