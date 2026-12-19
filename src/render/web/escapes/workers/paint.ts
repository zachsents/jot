// The canvas draw API, painted on a worker's OffscreenCanvas. Both sandboxes use it: the interim worker
// sandbox calls these functions directly, the wasm sandbox replays the draw commands a script built
// inside QuickJS (`OPS` names the opcodes the guest uses; keep the two lists in the same order).

export interface Surface {
  ctx: OffscreenCanvasRenderingContext2D | null
  w: number
  h: number
  colors: Record<string, string>
}

/** Opcode i in a draw command `[i, ...args]` is OPS[i]. */
export const OPS = ["clear", "rect", "circle", "line", "path", "text", "dots", "grid"] as const

export function painter(s: Surface) {
  const col = (c: unknown) => (typeof c === "string" ? s.colors[c] ?? c : "#888")
  return {
    clear(c: string = "surface") {
      const ctx = s.ctx
      if (!ctx) return
      ctx.fillStyle = col(c)
      ctx.fillRect(0, 0, s.w, s.h)
    },
    rect(x: number, y: number, w: number, h: number, c: string, r = 0) {
      const ctx = s.ctx
      if (!ctx) return
      ctx.fillStyle = col(c)
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, r)
      ctx.fill()
    },
    circle(x: number, y: number, r: number, c: string, stroke?: number) {
      const ctx = s.ctx
      if (!ctx) return
      ctx.beginPath()
      ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2)
      if (stroke) {
        ctx.strokeStyle = col(c)
        ctx.lineWidth = stroke
        ctx.stroke()
      } else {
        ctx.fillStyle = col(c)
        ctx.fill()
      }
    },
    line(x1: number, y1: number, x2: number, y2: number, c: string, w = 1) {
      const ctx = s.ctx
      if (!ctx) return
      ctx.strokeStyle = col(c)
      ctx.lineWidth = w
      ctx.lineCap = "round"
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    },
    path(pts: [number, number][], c: string, w = 2) {
      const ctx = s.ctx
      if (!ctx || !Array.isArray(pts) || !pts.length) return
      ctx.strokeStyle = col(c)
      ctx.fillStyle = col(c)
      ctx.lineWidth = w
      ctx.lineCap = "round"
      ctx.lineJoin = "round"
      if (pts.length === 1) {
        ctx.beginPath()
        ctx.arc(pts[0][0], pts[0][1], w / 2, 0, Math.PI * 2)
        ctx.fill()
        return
      }
      ctx.beginPath()
      ctx.moveTo(pts[0][0], pts[0][1])
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i][0] + pts[i + 1][0]) / 2
        const my = (pts[i][1] + pts[i + 1][1]) / 2
        ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my)
      }
      const last = pts[pts.length - 1]
      ctx.lineTo(last[0], last[1])
      ctx.stroke()
    },
    text(str: string, x: number, y: number, c = "fg", sizePx = 14, align: CanvasTextAlign = "center") {
      const ctx = s.ctx
      if (!ctx) return
      ctx.fillStyle = col(c)
      ctx.font = `500 ${sizePx}px ui-sans-serif, system-ui, -apple-system, sans-serif`
      ctx.textAlign = align
      ctx.textBaseline = "middle"
      ctx.fillText(String(str), x, y)
    },
    dots(gap = 20, c = "line", r = 1) {
      const ctx = s.ctx
      if (!ctx) return
      gap = Math.max(2, Number(gap) || 20) // a gap near 0 would hang the painter, which no deadline covers
      ctx.fillStyle = col(c)
      for (let x = gap / 2; x < s.w; x += gap) for (let y = gap / 2; y < s.h; y += gap) ctx.fillRect(x - r / 2, y - r / 2, r * 1.2, r * 1.2)
    },
    grid(gap = 24, c = "line") {
      const ctx = s.ctx
      if (!ctx) return
      gap = Math.max(2, Number(gap) || 24)
      ctx.strokeStyle = col(c)
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let x = gap; x < s.w; x += gap) {
        ctx.moveTo(Math.round(x) + 0.5, 0)
        ctx.lineTo(Math.round(x) + 0.5, s.h)
      }
      for (let y = gap; y < s.h; y += gap) {
        ctx.moveTo(0, Math.round(y) + 0.5)
        ctx.lineTo(s.w, Math.round(y) + 0.5)
      }
      ctx.stroke()
    },
  }
}

export type Painter = ReturnType<typeof painter>

/** Replay a frame's draw commands. JSON turned missing arguments into null: they get their defaults back. */
export function paint(p: Painter, cmds: unknown[][]) {
  for (const c of cmds) {
    const name = OPS[c[0] as number]
    if (!name) continue
    for (let i = 1; i < c.length; i++) if (c[i] === null) c[i] = undefined
    ;(p[name] as (...a: unknown[]) => void)(c[1], c[2], c[3], c[4], c[5], c[6])
  }
}
