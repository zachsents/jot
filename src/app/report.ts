// The compiler report: constructs and escapes per top-level subtree, and where it degrades on gpui and SwiftUI.
import type { Compiled } from "../lang/compile"
import type { PlatformNote } from "../lang/ir"
import { esc } from "./ui"

const PLATFORMS = ["web", "gpui", "swiftui"] as const
const LABEL: Record<string, string> = { web: "Web", gpui: "gpui · Mac", swiftui: "SwiftUI · iPhone" }

export function reportHTML(compiled: Compiled | null): string {
  if (!compiled) return `<p class="empty">Nothing yet.</p>`
  const r = compiled.report
  const subs = r.subtrees
    .map((s) => {
      const cons = s.constructs.filter((c) => c !== "element")
      return `<div class="sub"><div class="sub-head"><span class="sub-line">L${s.line}</span><code class="sub-type">${esc(s.type)}</code>${s.escapes
        .map((e) => `<span class="pill pill-esc">${esc(e)}</span>`)
        .join("")}</div>${cons.length ? `<div class="sub-cons">${cons.map((c) => `<span class="pill">${esc(c)}</span>`).join("")}</div>` : ""}</div>`
    })
    .join("")

  // one row per construct that isn't native everywhere
  const rows = new Map<string, Partial<Record<string, PlatformNote>>>()
  for (const p of r.platforms) {
    const row = rows.get(p.type) ?? {}
    if (!row[p.platform] || row[p.platform]!.support === "native") row[p.platform] = p
    rows.set(p.type, row)
  }
  const degrading = [...rows.entries()].filter(([, row]) => PLATFORMS.some((pl) => row[pl] && row[pl]!.support !== "native"))
  const matrix = degrading
    .map(([type, row]) => {
      const badges = PLATFORMS.map((pl) => {
        const sup = row[pl]?.support ?? "native"
        return `<span class="deg-p"><span class="deg-l">${LABEL[pl]}</span><span class="sup sup-${sup}">${sup}</span></span>`
      }).join("")
      const notes = PLATFORMS.filter((pl) => row[pl] && row[pl]!.support !== "native" && row[pl]!.note)
        .map((pl) => `<p class="note"><b>${LABEL[pl]}:</b> ${esc(row[pl]!.note)}</p>`)
        .join("")
      return `<div class="deg"><div class="deg-head"><code>${esc(type)}</code><span class="deg-ps">${badges}</span></div>${notes}</div>`
    })
    .join("")
  const diags = r.diagnostics.length
    ? `<div class="diags">${r.diagnostics
        .slice(0, 12)
        .map((d) => `<div class="diag diag-${d.level}"><span class="sub-line">L${d.line}</span>${esc(d.message)}</div>`)
        .join("")}</div>`
    : ""
  return `<div class="rep-grid">
    <div class="rep-col">
      <h4>Where it degrades</h4>
      ${
        matrix
          ? `<div class="degs">${matrix}</div>`
          : `<p class="empty">${r.subtrees.length ? "Nothing here degrades: every construct is native on the web, gpui and SwiftUI." : "Nothing yet."}</p>`
      }
      ${diags}
    </div>
    <div class="rep-col">
      <h4>Constructs by subtree</h4>
      ${subs || '<p class="empty">Nothing yet.</p>'}
    </div>
  </div>`
}
