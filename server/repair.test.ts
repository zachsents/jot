import { expect, test } from "bun:test"
import { repairMessage } from "./repair"

test("the repair turn names each failed block, its line, and quotes the fence numbered", () => {
  const m = repairMessage([{ block: "shader", nodeId: "n2", line: 3, nodeLine: 2, message: "line 3: 'auto' is a reserved keyword", source: "fn frag(uv: vec2f) -> vec4f {\n  let p = centered(uv);\n  let auto = 0.5;\n}" }])
  expect(m).toContain('"event":"ui.escape_error"')
  expect(m).toContain('"block":"shader"')
  expect(m).toContain("  3|   let auto = 0.5;")
  expect(m).toContain("Fix only those blocks")
})
