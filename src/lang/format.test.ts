// `fmt:` formats and inline Markdown in text strings (src/lang/format.ts).
import { describe, expect, test } from "bun:test"
import { formatAt, formatsOf, formatValue, hasMarkdown, parseInline, parseMarkdownLine, plainOf, safeHref } from "./format"

describe("formatValue", () => {
  const cases: [unknown, string, string][] = [
    [1234.5, "usd", "$1,234.50"],
    [20, "usd", "$20"],
    [-3, "usd", "-$3"],
    [9.99, "eur", "€9.99"],
    [0.42, "pct", "42%"],
    [0.025, "pct", "2.5%"],
    [1234.567, "int", "1,235"],
    [3.14159, "2", "3.14"],
    [5, "1", "5.0"],
    [12400, "compact", "12.4K"],
    [1_200_000, "compact", "1.2M"],
    [1540, "mmss", "25:40"],
    [65, "mmss", "1:05"],
    [3700, "mmss", "1:01:40"],
    ["2026-06-21", "date", "Jun 21, 2026"],
    [172, "date", "June 21"],
    [18.5, "time", "6:30 PM"],
    [18, "time", "6 PM"],
    [34, "time", "10 AM"],
    ["09:30", "time", "9:30 AM"],
    ["1540", "mmss", "25:40"],
  ]
  for (const [v, f, want] of cases) test(`${JSON.stringify(v)} as ${f}`, () => expect(formatValue(v, f)).toBe(want))
  test("a format that doesn't fit leaves the value as text shows it", () => {
    expect(formatValue("abc", "usd")).toBe("abc")
    expect(formatValue(undefined, "usd")).toBe("–")
    expect(formatValue(12345.678, "nope")).toBe("12,346")
    expect(formatValue(true, "int")).toBe("on")
  })
  test("one format for every value, or one per value", () => {
    expect(formatsOf("usd")).toEqual(["usd"])
    expect(formatsOf("int,mmss")).toEqual(["int", "mmss"])
    expect(formatAt(["usd"], 3)).toBe("usd")
    expect(formatAt(["int", "mmss"], 1)).toBe("mmss")
    expect(formatAt(["_", "mmss"], 0)).toBeUndefined()
    expect(formatAt([], 0)).toBeUndefined()
  })
})

describe("inline Markdown", () => {
  test("the marks", () => {
    expect(parseInline("**b** *e* ~~s~~ ==h== `c` [l](https://x.dev)")).toEqual([
      { t: "strong", c: [{ t: "text", v: "b" }] },
      { t: "text", v: " " },
      { t: "em", c: [{ t: "text", v: "e" }] },
      { t: "text", v: " " },
      { t: "del", c: [{ t: "text", v: "s" }] },
      { t: "text", v: " " },
      { t: "mark", c: [{ t: "text", v: "h" }] },
      { t: "text", v: " " },
      { t: "code", v: "c" },
      { t: "text", v: " " },
      { t: "link", href: "https://x.dev", c: [{ t: "text", v: "l" }] },
    ])
  })
  test("marks nest", () => expect(plainOf(parseInline("**bold ~~gone~~ text**"))).toBe("bold gone text"))
  test("ordinary text never misfires", () => {
    for (const s of ["a == b", "3 * 4 * 5", "2*3*4", "snake_case and a_b", "5 - 3", "x ~ y", "price: $5", "a ** b", "== leading", "[not a link]", "C:\\path"]) {
      expect(hasMarkdown(s)).toBe(false)
      expect(parseInline(s)).toEqual([{ t: "text", v: s }])
    }
  })
  test("an unclosed mark stays literal", () => {
    expect(parseInline("half **bold")).toEqual([{ t: "text", v: "half **bold" }])
    expect(parseInline("a `tick")).toEqual([{ t: "text", v: "a `tick" }])
  })
  test("a code span keeps its marks literal", () => expect(parseInline("`**x**`")).toEqual([{ t: "code", v: "**x**" }]))
  test("list items", () => {
    expect(parseMarkdownLine("- **Warmer:** Portland").marker).toEqual({ kind: "bullet" })
    expect(parseMarkdownLine("2. Knead").marker).toEqual({ kind: "number", n: "2." })
    expect(parseMarkdownLine("-5 degrees").marker).toBeUndefined()
    expect(parseMarkdownLine("1. The menu", false).marker).toBeUndefined()
    expect(hasMarkdown("1. The menu", false)).toBe(false)
    expect(plainOf(parseMarkdownLine("- **Warmer:** Portland").body)).toBe("Warmer: Portland")
  })
  test("only safe links", () => {
    expect(safeHref("https://x.dev")).toBe("https://x.dev")
    expect(safeHref("/docs")).toBe("/docs")
    expect(safeHref("#top")).toBe("#top")
    expect(safeHref("mailto:a@b.c")).toBe("mailto:a@b.c")
    expect(safeHref("javascript:alert(1)")).toBeUndefined()
    expect(safeHref("data:text/html,<b>")).toBeUndefined()
    expect(safeHref(" JavaScript:alert(1)")).toBeUndefined()
  })
})
