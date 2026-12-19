// Syntax highlighting for the shorthand and for JSON. Line-based, like the parser.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

export function highlightShorthand(src: string): string[] {
  const out: string[] = []
  let fence: string | null = null
  for (const line of src.split("\n")) {
    const trimmed = line.trim()
    if (fence !== null) {
      if (trimmed === "```") {
        out.push(`<span class="hl-fence">${esc(line)}</span>`)
        fence = null
      } else out.push(`<span class="hl-code">${esc(line)}</span>`)
      continue
    }
    if (trimmed.startsWith("```")) {
      fence = trimmed.slice(3)
      const i = line.indexOf("```")
      out.push(`${esc(line.slice(0, i))}<span class="hl-fence">\`\`\`</span><span class="hl-lang">${esc(line.slice(i + 3))}</span>`)
      continue
    }
    out.push(highlightLine(line))
  }
  return out
}

function highlightLine(line: string): string {
  let html = ""
  let i = 0
  let first = true
  const n = line.length
  while (i < n) {
    const c = line[i]
    if (c === " " || c === "\t") {
      html += c
      i++
      continue
    }
    if (c === "/" && line[i + 1] === "/") {
      html += `<span class="hl-comment">${esc(line.slice(i))}</span>`
      break
    }
    if (c === '"') {
      let j = i + 1
      while (j < n && line[j] !== '"') j += line[j] === "\\" ? 2 : 1
      const s = line.slice(i, Math.min(n, j + 1))
      html += `<span class="hl-str">${esc(s).replace(/\{([^}]*)\}/g, '<span class="hl-interp">{$1}</span>')}</span>`
      i = Math.min(n, j + 1)
      first = false
      continue
    }
    let j = i
    while (j < n && !/\s/.test(line[j]) && !(line[j] === '"' && j > i)) j++
    const tok = line.slice(i, j)
    let cls = ""
    if (first && /^[a-z]/.test(tok)) cls = "hl-comp"
    else if (tok.startsWith("#")) cls = "hl-id"
    else if (tok.startsWith("@")) cls = "hl-bind"
    else if (tok.startsWith("^")) cls = "hl-field"
    else if (/^\+[a-z]/.test(tok)) cls = "hl-trait"
    else if (tok.startsWith("!")) cls = "hl-after"
    else if (tok.startsWith("?")) cls = "hl-before"
    else if (tok.startsWith(":")) cls = "hl-state"
    else if (tok.startsWith("=")) cls = "hl-default"
    else if (/^[a-z]+:/.test(tok)) {
      const k = tok.indexOf(":")
      html += `<span class="hl-key">${esc(tok.slice(0, k + 1))}</span><span class="hl-val">${esc(tok.slice(k + 1))}</span>`
      i = j
      first = false
      continue
    } else if (/^-?\d/.test(tok)) cls = "hl-num"
    else if (tok === "|" || tok === ">") cls = "hl-punct"
    else if (["+", "-", "*", "/"].includes(tok)) cls = "hl-op"
    html += cls ? `<span class="${cls}">${esc(tok)}</span>` : esc(tok)
    i = j
    first = false
  }
  return html
}

export function highlightJSON(json: string): string {
  return esc(json).replace(
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/g,
    (m, str, colon, kw, num) => {
      if (str) return colon ? `<span class="hj-key">${str}</span>${colon}` : `<span class="hj-str">${str}</span>`
      if (kw) return `<span class="hj-kw">${kw}</span>`
      if (num) return `<span class="hj-num">${num}</span>`
      return m
    },
  )
}
