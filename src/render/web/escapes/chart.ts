// `chart`: a Vega-Lite spec. vega-embed loads on first use.

export interface ChartHandle {
  destroy(): void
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
  let view: { finalize(): void } | null = null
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
      onStatus({ ok: false, line, message: `not valid JSON: ${msg}` })
      return
    }
    if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
      onStatus({ ok: false, message: "the fence must be one Vega-Lite spec object" })
      return
    }
    const rows = values ?? spec.data?.values
    if (!values && !spec.data) {
      onStatus({ ok: false, message: "the chart has no data: bind a collection (`chart @rows` after a `data @rows` fence) or put \"data\": {\"values\": [...]} in the spec" })
      return
    }
    const { default: embed } = await import("vega-embed")
    if (destroyed) return
    const fg = cssVar("--fg-2") || "#666"
    const line = cssVar("--line") || "#ddd"
    const font = getComputedStyle(document.body).fontFamily
    const palette = ["--c-accent", "--c-warning", "--c-positive", "--c-info", "--c-danger"].map(cssVar)
    const full = {
      $schema: "https://vega.github.io/schema/vega-lite/v6.json",
      width: "container",
      height: Math.max(60, height - 36),
      autosize: { type: "fit", contains: "padding" },
      background: "transparent",
      ...spec,
      data: values ? { values } : spec.data,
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
      const fields = Array.isArray(rows) && rows[0] && typeof rows[0] === "object" ? Object.keys(rows[0] as object) : []
      const empty = warnings.filter((w) => /infinite extent|invalid field|cannot find/i.test(w))
      if (errors.length) onStatus({ ok: false, message: errors.slice(0, 3).join("; ") })
      else if (empty.length)
        onStatus({
          ok: false,
          message: `${empty.slice(0, 2).join("; ")}${fields.length ? ` (the data's fields are: ${fields.join(", ")})` : ""}`,
        })
      else onStatus({ ok: true })
    } catch (e) {
      onStatus({ ok: false, message: (e as Error).message })
    }
  })()
  return {
    destroy() {
      destroyed = true
      view?.finalize()
    },
  }
}
