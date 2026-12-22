// `chart`: a Vega-Lite spec. vega-embed loads on first use.

export interface ChartHandle {
  /** new rows for the bound collection (logic added some, a person reordered): redraw in place */
  update(values: unknown[] | undefined): void
  destroy(): void
}

/** How long a bound chart may sit empty before that counts as its error (logic may still be filling it). */
const EMPTY_GRACE = 2500

/** Mark items vega drew (bars, points, line segments), not counting axes, legends or the frame. */
function markCount(scene: any): number {
  let n = 0
  const walk = (node: any) => {
    if (!node) return
    if (node.marktype && node.role === "mark") n += (node.items ?? []).filter((i: any) => !i.items).length
    for (const it of node.items ?? []) walk(it)
  }
  walk(scene?.root ?? scene)
  return n
}

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

export function mountChart(
  host: HTMLElement,
  specSource: string,
  values: unknown[] | undefined,
  height: number,
  onStatus: (s: { ok: boolean; message?: string; line?: number }) => void,
): ChartHandle {
  let destroyed = false
  let view: { finalize(): void; view: any } | null = null
  let latest = values
  let redraw: ((vals: unknown[]) => Promise<void>) | undefined
  let pending: unknown[] | undefined
  let reported = false
  let emptyTimer: ReturnType<typeof setTimeout> | undefined
  const report = (st: { ok: boolean; message?: string; line?: number }) => {
    if (destroyed) return
    reported = true
    onStatus(st)
  }
  /** after a draw: no rows, or rows but nothing drawn, is this block's error (once a grace has passed) */
  const judge = (fields: string[]) => {
    clearTimeout(emptyTimer)
    const rows = latest
    const drawn = view ? markCount(view.view.scenegraph()) : 0
    if (drawn > 0) return report({ ok: true })
    const empty = Array.isArray(rows) && rows.length === 0
    emptyTimer = setTimeout(
      () => {
        if (!view || destroyed) return
        if (markCount(view.view.scenegraph()) > 0) return report({ ok: true })
        report({
          ok: false,
          message: empty
            ? "the chart drew nothing: its collection has no rows (fill it in a data fence, or push rows from logic)"
            : `the chart drew no marks: check the encoding's fields and types${fields.length ? ` (the data's fields are: ${fields.join(", ")})` : ""}`,
        })
      },
      reported ? 0 : EMPTY_GRACE,
    )
  }
  ;(async () => {
    let spec: any
    try {
      spec = JSON.parse(specSource)
    } catch (e) {
      const msg = (e as Error).message
      // V8 says "... (line 3 column 5)" or "at position 41": either way, a line in the fence
      const lc = /line (\d+)/.exec(msg)
      const p = /position (\d+)/.exec(msg)
      const line = lc ? Number(lc[1]) : p ? specSource.slice(0, Number(p[1])).split("\n").length : undefined
      report({ ok: false, line, message: `not valid JSON: ${msg}` })
      return
    }
    if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
      report({ ok: false, message: "the fence must be one Vega-Lite spec object" })
      return
    }
    const rows = values ?? spec.data?.values
    if (!values && !spec.data) {
      report({ ok: false, message: "the chart has no data: bind a collection (`chart @rows` after a `data @rows` fence) or put \"data\": {\"values\": [...]} in the spec" })
      return
    }
    const { default: embed } = await import("vega-embed")
    if (destroyed) return
    const fg = cssVar("--fg-2") || "#666"
    const line = cssVar("--line") || "#ddd"
    // the widget's own type (the page around it may be anything, even a serif default)
    const font = cssVar("--sans") || getComputedStyle(host).fontFamily
    const palette = ["--c-accent", "--c-warning", "--c-positive", "--c-info", "--c-danger"].map(cssVar)
    const full = {
      $schema: "https://vega.github.io/schema/vega-lite/v6.json",
      width: "container",
      // Fit already counts the axes, legend and padding inside this height.
      height,
      autosize: { type: "fit", contains: "padding" },
      background: "transparent",
      ...spec,
      data: values ? { name: "rows", values } : spec.data,
      config: {
        font,
        view: { stroke: null },
        axis: { labelColor: fg, titleColor: fg, gridColor: line, domainColor: line, tickColor: line, labelFontSize: 10, titleFontSize: 10, titleFontWeight: 500 },
        legend: { labelColor: fg, titleColor: fg, orient: "top", labelFontSize: 10, symbolSize: 60 },
        range: { category: palette },
        line: { strokeWidth: 2 },
        ...(spec.config ?? {}),
      },
    }
    // vega's own log: errors fail the block, and an infinite extent means a field the data doesn't have
    const errors: string[] = []
    const warnings: string[] = []
    let level = 2
    const logger: any = {
      level(l?: number) {
        if (l === undefined) return level
        level = l
        return logger
      },
      error: (...a: unknown[]) => (errors.push(a.map(String).join(" ")), logger),
      warn: (...a: unknown[]) => (warnings.push(a.map(String).join(" ")), logger),
      info: () => logger,
      debug: () => logger,
    }
    try {
      const res = await embed(host, full, { actions: false, renderer: "svg", logger })
      if (destroyed) {
        res.finalize()
        return
      }
      view = res
      await res.view.runAsync()
      const fieldsOf = (rs: unknown) => (Array.isArray(rs) && rs[0] && typeof rs[0] === "object" ? Object.keys(rs[0] as object) : [])
      const fields = fieldsOf(rows)
      const empty = warnings.filter((w) => /infinite extent|invalid field|cannot find/i.test(w))
      // an infinite extent on an empty collection only means no rows yet: judge() decides
      const noRows = Array.isArray(latest) && latest.length === 0
      if (errors.length) report({ ok: false, message: errors.slice(0, 3).join("; ") })
      else if (empty.length && !noRows)
        report({
          ok: false,
          message: `${empty.slice(0, 2).join("; ")}${fields.length ? ` (the data's fields are: ${fields.join(", ")})` : ""}`,
        })
      else judge(fields)
      redraw = async (vals: unknown[]) => {
        if (!view || destroyed) return
        warnings.length = 0
        errors.length = 0
        try {
          await view.view.data("rows", vals).runAsync()
        } catch (e) {
          return report({ ok: false, message: (e as Error).message })
        }
        if (errors.length) report({ ok: false, message: errors.slice(0, 3).join("; ") })
        else judge(fieldsOf(vals))
      }
      if (pending) {
        const p = pending
        pending = undefined
        void redraw(p)
      }
    } catch (e) {
      report({ ok: false, message: (e as Error).message })
    }
  })()
  return {
    update(vals) {
      if (!vals || vals === latest) return
      latest = vals
      if (redraw) void redraw(vals)
      else pending = vals
    },
    destroy() {
      destroyed = true
      clearTimeout(emptyTimer)
      view?.finalize()
    },
  }
}
