// One uniform icon set: 24px grid, 1.75 stroke, round caps (Lucide geometry). The strokes are data
// (src/lang/vocab/icons.json), which a native renderer reads too.
import icons from "../../lang/vocab/icons.json"

const P: Record<string, string> = icons

export function icon(name: string, size = 16): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg"
  const svg = document.createElementNS(ns, "svg")
  svg.setAttribute("viewBox", "0 0 24 24")
  svg.setAttribute("width", String(size))
  svg.setAttribute("height", String(size))
  svg.setAttribute("fill", "none")
  svg.setAttribute("stroke", "currentColor")
  svg.setAttribute("stroke-width", "1.75")
  svg.setAttribute("stroke-linecap", "round")
  svg.setAttribute("stroke-linejoin", "round")
  svg.setAttribute("aria-hidden", "true")
  svg.classList.add("jot-icon")
  const path = document.createElementNS(ns, "path")
  path.setAttribute("d", P[name] ?? P.sparkle)
  svg.append(path)
  return svg
}

/** each icon's path data, for a page that draws its own svg (the site, on the server) */
export const ICON_PATHS: Readonly<Record<string, string>> = P
export const ICON_NAMES = Object.keys(P)
