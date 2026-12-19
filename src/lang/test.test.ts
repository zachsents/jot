import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { compile, toWire } from "./compile"

const ex = (n: string) => readFileSync(new URL(`../examples/${n}.ui`, import.meta.url), "utf8")

test("stays compiles", () => {
  const { ir, report } = compile(ex("stays"))
  const card = ir.nodes[0]
  expect(card.type).toBe("card")
  const list = card.children.find((c) => c.type === "list")!
  expect(list.bind).toBe("stays")
  expect(list.traits).toEqual(["sortable", "typeahead", "roving"])
  expect(list.parts.item.style.states.selected.tone).toBe("accent")
  const sel = card.children[0].children.find((c) => c.type === "select")!
  expect(sel.options).toEqual(["1 guest", "2 guests", "4 guests"])
  expect(sel.parts.popup.placement).toBe("top")
  expect(ir.state.nights.default).toBe(5)
  expect(report.diagnostics.filter((d) => d.level === "warn")).toEqual([])
  console.log(JSON.stringify(list.children[0].children[2]))
})

test("every prefix compiles", () => {
  for (const n of ["stays", "settings", "todo", "print", "shader", "doodle"]) {
    const s = ex(n)
    for (let i = 0; i <= s.length; i += 1) compile(s.slice(0, i))
  }
})

test("all examples clean", () => {
  for (const n of ["stays", "settings", "todo", "print", "shader", "doodle"]) {
    const { report, ir } = compile(ex(n))
    const w = report.diagnostics.filter((d) => d.level === "warn")
    if (w.length) console.log(n, w)
    expect(w).toEqual([])
    expect(JSON.stringify(toWire(ir)).length).toBeGreaterThan(100)
  }
})

test("shader uniforms cover every u.name the WGSL reads, even before its sliders stream in", async () => {
  const { uniformFields, uniformLayout, buildWGSL } = await import("../render/web/escapes/shader")
  const src = ex("shader")
  const body = src.slice(src.indexOf("```wgsl") + 7, src.lastIndexOf("```"))
  // the shader's fence closes before `slider #speed` and `slider #glow` arrive
  const early = compile(src.slice(0, src.indexOf("row pad")))
  expect(early.ir.state.speed).toBeUndefined()
  expect(uniformFields(early.ir.state, body)).toEqual(["speed", "glow"])
  const full = compile(src)
  expect(uniformFields(full.ir.state, body)).toEqual(["speed", "glow"])
  const { code } = buildWGSL(body, ["speed", "glow"])
  expect(code).toContain("  speed: f32,\n  glow: f32,")
  expect(uniformLayout(["speed", "glow"])).toEqual({ offsets: { res: 0, mouse: 8, time: 16, speed: 20, glow: 24 }, size: 32 })
  expect(uniformFields({}, "let a = u.time + u.mouse.x + menu.x; // u.ignored")).toEqual([])
})

test("a last line with no newline is partial while streaming, whole once final", () => {
  const src = 'card "x"\n  bar @rows x:month y:sales'
  const streaming = compile(src)
  expect(streaming.ir.nodes[0].children[0].partial).toBe(true)
  const done = compile(src, { final: true })
  expect(done.ir.nodes[0].children[0].partial).toBeUndefined()
  expect(done.ir.nodes[0].partial).toBeUndefined()
  // a document that ends inside a fence: final runs the fence to the end
  const fenced = compile("chart @rows\n  ```vega-lite\n  {}\n", { final: true })
  expect(fenced.ir.nodes[0].escape?.complete).toBe(true)
  expect(fenced.ir.nodes[0].partial).toBeUndefined()
  expect(compile("chart @rows\n  ```vega-lite\n  {}\n").ir.nodes[0].escape?.complete).toBe(false)
})

test("an option that starts with a digit is one label", () => {
  const { ir } = compile("segmented #r 7d | 30d | 90d =30d\nsegmented #q a | 1000+ | b\nselect #m 2026-07 | 2026-08\n", { final: true })
  expect(ir.nodes.map((n) => n.options)).toEqual([["7d", "30d", "90d"], ["a", "1000+", "b"], ["2026-07", "2026-08"]])
  expect(ir.nodes[0].value).toBeUndefined()
  expect([ir.state.r.default, ir.state.m.default]).toEqual(["30d", "2026-07"])
})

test("a def instance keeps its collection", () => {
  const a = compile("def plist\n  list\n    text ^name\nplist @people\n", { final: true })
  expect([a.ir.nodes[0].type, a.ir.nodes[0].bind]).toEqual(["list", "people"])
  const b = compile("def plist rows:@x\n  list ^rows\n    text ^name\nplist rows:@people\nplist\n", { final: true })
  expect(b.ir.nodes.map((n) => n.bind)).toEqual(["people", "x"])
  expect(b.ir.nodes[0].options).toBeUndefined()
})

test("checks hold a list", () => {
  const { ir } = compile('checks #c a | b | c ="a,b"\nchecks #d x | y =x\nchecks #e x | y\n', { final: true })
  expect([ir.state.c.default, ir.state.d.default, ir.state.e.default]).toEqual([["a", "b"], ["x"], []])
  expect(ir.state.c.kind).toBe("list")
})

test("multiple select and toggles hold a list", () => {
  const { ir } = compile('select #s multiple a | b | c ="a,b"\nselect #m multiple a | b\ntoggles #t bold | italic multiple =bold\nselect #one a | b\n', { final: true })
  expect([ir.state.s.default, ir.state.m.default, ir.state.t.default, ir.state.one.default]).toEqual([["a", "b"], [], ["bold"], "a"])
  expect([ir.state.s.kind, ir.state.t.kind, ir.state.one.kind]).toEqual(["list", "list", "string"])
})

test("tabs with no default start on none", () => {
  const { ir } = compile('tabs #view\n  tab "One"\n  tab "Two"\ntabs #t =two\n  tab "Two"\ninput #name\n', { final: true })
  expect([ir.state.view.default, ir.state.t.default, ir.state.name.default]).toEqual([null, "two", ""])
})
