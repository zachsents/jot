// The data family on the web: table (+ column), the semantic charts (bars lines area scatter donut
// histogram sparkline heatmap → Vega-Lite, drawn by the chart escape renderer), video, audio, empty,
// avatars and kv.
//
// UI SDK has no table component, so `table` is Jot's own primitive (definePrimitive + createParts, like
// the group primitive) built on the real @ui-sdk/core behaviors: createGridFocus (+ byCell) moves one tab
// stop through the cells, createCellRange (+ byCellRange) selects blocks of cells and cellsToText copies
// them as TSV, createSelection keeps the selected rows, and createVirtualizer draws only the rows in view.

import "./data.css"
import "@ui-sdk/web/slider"
import "@ui-sdk/web/tooltip"
import {
  byCell,
  byCellRange,
  cellsToText,
  createCellRange,
  createGridFocus,
  createSelection,
  createVirtualizer,
  definePrimitive,
  selects,
} from "@ui-sdk/core"
import { createParts } from "@ui-sdk/web"
import type { IRNode } from "../../../lang/ir"
import { evalExpr, evalValue, fmt, isExpr } from "../../../lang/eval"
import { formatsOf } from "../../../lang/format"
import { shown, words as formattedWords } from "../core/words"
import { visible, rowsKey } from "../core/row-options"
import { TONES } from "../../../lang/vocab"
import { arbitrary, cssKey } from "../core/style"
import { registerComponent, type Ctx } from "../core/registry"
import type { WebRenderer } from "../core/renderer"
import { mountChart, type ChartHandle } from "../escapes/chart"
import { componentReporter, deferredReporter } from "../escapes/components"
import { btn, h, icon, partClass, withTooltip, wireItem } from "../components/dom"

// ================================================================== helpers

type Row = Record<string, unknown>
type Cell = { row: number; col: number }

/** The style token `h:` as pixels, or a fallback. */
function heightOf(n: IRNode, fallback: number) {
  const v = n.style.base.h
  if (v === undefined || isExpr(v)) return fallback
  const px = parseFloat(arbitrary(v))
  return Number.isFinite(px) && px > 0 ? px : fallback
}

const fieldName = (v: unknown): string | undefined => {
  if (isExpr(v)) return v.k === "field" ? v.name : v.k === "str" ? v.v : undefined
  return typeof v === "string" && v ? v : undefined
}

/** A prop that names a data field: `x:month` (a bare word), `x:^month` or `x:"month"`. */
function fieldProp(n: IRNode, key: string) {
  return fieldName(n.props[key])
}

/** Keep a list of rows indexed by id, rebuilt only when the collection changes. */
function rowIndex() {
  let src: unknown[] | undefined
  let map = new Map<string, Row>()
  return (list: unknown[] | undefined) => {
    if (list !== src) {
      src = list
      map = new Map((list ?? []).map((r: any, i) => [String(r?.id ?? i), r as Row]))
    }
    return map
  }
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })
function compare(a: unknown, b: unknown) {
  const ea = a === undefined || a === null || a === ""
  const eb = b === undefined || b === null || b === ""
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1 // empty cells sink
  if (typeof a === "number" && typeof b === "number") return a - b
  if (typeof a === "boolean" && typeof b === "boolean") return a === b ? 0 : a ? -1 : 1
  return collator.compare(String(a), String(b))
}

// ================================================================== table: the primitive

interface TableModel {
  rows(): number
  cols(): number
  pageSize(): number
  reveal(cell: Cell): void
  keys(): string[]
  setSelected(value: string[], apply: (v: string[]) => void): boolean
  attach(api: TableApi, store: any): () => void
  keydown(e: KeyboardEvent, el: HTMLElement, cell: Cell, api: TableApi): void
  pointerdown(e: PointerEvent, el: HTMLElement, cell: Cell, api: TableApi): void
  click(e: MouseEvent, el: HTMLElement, cell: Cell, api: TableApi): void
}
interface TableApi {
  grid: ReturnType<typeof createGridFocus>
  range: ReturnType<typeof createCellRange>
  selection: ReturnType<typeof createSelection>
}

const CELL_KEYS = [
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "mod+Home", "mod+End", "PageUp", "PageDown",
  "shift+ArrowUp", "shift+ArrowDown", "shift+ArrowLeft", "shift+ArrowRight", "shift+Home", "shift+End",
  "shift+ ", "mod+ ", "mod+a", "Escape", "Enter", " ",
]

const tablePrimitive = definePrimitive({
  name: "jot-table",
  options: { model: "value" },
  state: () => ({ active: null as Cell | null, range: null as any, selected: [] as string[] }),
  api: (context: any) => {
    const m = () => context.options().model as TableModel | undefined
    const rows = () => m()?.rows() ?? 0
    const cols = () => m()?.cols() ?? 0
    const reveal = (c: Cell) => m()?.reveal(c)
    const grid = createGridFocus(context, { key: "active", rows, cols, pageSize: () => m()?.pageSize() ?? 10, reveal })
    const range = createCellRange(context, { key: "range", grid, rows, cols, reveal })
    const selection = createSelection(context, {
      key: "selected",
      order: () => m()?.keys() ?? [],
      multiple: () => true,
      set: (value: string[]) => {
        const apply = (v: string[]) => context.store.set({ selected: v })
        const model = m()
        if (!model) {
          apply(value)
          return true
        }
        return model.setSelected(value, apply)
      },
    } as any)
    return { grid, range, selection }
  },
  slots: (slot: any) => ({
    root: slot({
      role: "grid",
      keys: { none: "Focus stays on a cell, whose keydown handles them." },
      bind: (el: HTMLElement, part: any) => ((el as any).model as TableModel | undefined)?.attach(part.api, part.store),
    }),
    cell: slot({
      props: { value: "string", row: "number", col: "number" },
      role: (_s: any, { props }: any) => (props.row === 0 ? "columnheader" : "gridcell"),
      roles: ["columnheader", "gridcell"],
      focus: "roving",
      keys: CELL_KEYS,
      selects: selects({ active: byCell, range: byCellRange } as any),
      attrs: (state: any, { props, api }: any) => {
        const cell = { row: Number(props.row ?? 0), col: Number(props.col ?? 0) }
        if (!api) return { "aria-colindex": String(cell.col + 1) }
        return {
          tabindex: api.grid.tabIndex(state, cell),
          "aria-colindex": String(cell.col + 1),
          "data-active": api.grid.isActive(state, cell) ? "" : undefined,
          ...api.range.cellAttrs(state, cell),
        }
      },
      on: {
        keydown: (e: KeyboardEvent, { el, api, props }: any) => modelOf(el)?.keydown(e, el, { row: props.row, col: props.col }, api),
        pointerdown: (e: PointerEvent, { el, api, props }: any) => modelOf(el)?.pointerdown(e, el, { row: props.row, col: props.col }, api),
        click: (e: MouseEvent, { el, api, props }: any) => modelOf(el)?.click(e, el, { row: props.row, col: props.col }, api),
      },
      bind: (el: HTMLElement, { api, props }: any) => api.range.bind(el, { row: props.row, col: props.col }),
    }),
  }),
} as any)

const modelOf = (el: HTMLElement | undefined) => ((el?.closest("jot-table-grid") as any)?.model as TableModel | undefined)

let tableDefined = false
function defineTable() {
  if (tableDefined || typeof customElements === "undefined") return
  tableDefined = true
  createParts(tablePrimitive as any, { root: { tag: "jot-table-grid" }, cell: { tag: "jot-table-cell" } } as any)
}

// ================================================================== table: columns and rows

interface Column {
  node?: IRNode
  label: string
  /** the row field it reads, when it's a plain `^field` */
  field?: string
  read: (row: Row, ctx: Ctx) => unknown
  /** the value as its cell says it: its `fmt:`, between `prefix:` and `suffix:`, or `or:` when there's none */
  say: (v: unknown, row: Row) => string
  sortKey?: string
  width?: string
  align?: string
  mono: boolean
  template: IRNode[]
  select?: boolean
}

const ROW_H = 36
const VIRTUAL_AFTER = 200
/** focusable things inside a cell template: they leave the grid's single tab stop to the cell */
const CONTROLS = "button, a[href], input, select, textarea, [contenteditable], ui-checkbox, ui-switch, ui-slider, ui-toggle, ui-select, [tabindex]"
const TEXT_ENTRY = "input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable], ui-slider"

function columnsOf(n: IRNode, r: WebRenderer, ctx: Ctx, sample: Row | undefined): Column[] {
  const cols = n.children.filter((c) => c.type === "column")
  if (!cols.length) {
    // `table @rows` alone: a column per field of the first row
    return Object.keys(sample ?? {})
      .filter((k) => k !== "id" && typeof (sample as any)[k] !== "object")
      .map((k) => ({
        label: k.charAt(0).toUpperCase() + k.slice(1),
        field: k,
        read: (row: Row) => row?.[k],
        say: display,
        sortKey: k,
        mono: typeof (sample as any)[k] === "number",
        align: typeof (sample as any)[k] === "number" ? "end" : undefined,
        template: [],
      }))
  }
  return cols.map((c, i) => {
    const label = r.label(c, ctx, "")
    let field = c.value?.k === "field" ? c.value.name : undefined
    // `column "Name"` with no value reads the field named like its header
    if (!c.value && c.props.sub === undefined && !c.children.length && label) {
      const guess = Object.keys(sample ?? {}).find((k) => k.toLowerCase() === label.toLowerCase().replace(/\s+/g, ""))
      field = guess ?? label.toLowerCase()
    }
    const expr = c.value ?? c.props.sub
    const read = expr !== undefined && !field ? (row: Row) => evalValue(expr, { state: r.store.values, item: row }) : field ? (row: Row) => row?.[field!] : () => undefined
    const say = (v: unknown, row: Row) => {
      const p = (k: string) => evalValue(c.props[k], { state: r.store.values, item: row })
      const words = (k: string) => String(p(k) ?? "")
      if (v === undefined || v === null || v === "") return words("or")
      const formats = formatsOf(p("fmt"))
      const said = isExpr(expr) && expr.k === "tpl" ? formattedWords(expr, { state: r.store.values, item: row }, formats)
        : typeof v === "boolean" ? display(v) : shown(v, formats, 0)
      return `${words("prefix")}${said}${words("suffix")}`
    }
    const w = c.style.base.w
    const sortable = (!!expr || !!field) && c.props.sort !== false
    return {
      node: c,
      label,
      field,
      read,
      say,
      sortKey: sortable ? field ?? `col${i + 1}` : undefined,
      width: w !== undefined && !isExpr(w) ? arbitrary(w) : undefined,
      align: typeof c.style.base.align === "string" ? c.style.base.align : undefined,
      mono: c.style.base.mono === true,
      template: c.children.filter((x) => x.type !== "data" && x.type !== "def"),
    }
  })
}

const display = (v: unknown) => (v === undefined || v === null || v === "" ? "" : typeof v === "boolean" ? (v ? "Yes" : "No") : fmt(v))

registerComponent("column", {
  // a column draws inside its table; on its own it's a header label
  build({ n, ctx, r }) {
    const el = h("span", "jot-text jot-column-orphan")
    r.text(el, { ...n, value: undefined }, ctx)
    return { el }
  },
})

registerComponent("table", {
  sig: (n, r) => [JSON.stringify(n.children), n.bind ? ((r.store.get(n.bind) as unknown[] | undefined)?.length ?? 0) > VIRTUAL_AFTER : false],
  build({ n: node, ctx, r, cleanups }) {
    defineTable()
    let n = node
    // `table @rows select` (or +select / +multiselect, the group behaviors' names) adds the checkbox column
    const selectable = !!n.options?.includes("select") || n.props.select === true || n.traits.some((t) => t === "select" || t === "multiselect")
    const total = () => {
      const list = n.bind ? r.store.get(n.bind) : undefined
      return Array.isArray(list) ? list.length : 0
    }
    const virtual = total() > VIRTUAL_AFTER
    const tableName = r.ariaName({ ...n, id: undefined }, ctx) === n.type ? n.bind ?? "table" : r.ariaName({ ...n, id: undefined }, ctx)

    const wrap = h("div", `jot-table${virtual ? " jot-table-virtual" : ""}`)
    if (!n.style.base.h && virtual) wrap.style.setProperty("--table-h", "420px")
    const grid = document.createElement("jot-table-grid") as HTMLElement
    grid.className = "jot-table-grid"
    grid.setAttribute("aria-label", tableName)
    if (selectable) grid.setAttribute("aria-multiselectable", "true")
    const thead = h("div", `jot-thead ${partClass(n, "header")}`)
    thead.setAttribute("role", "rowgroup")
    const headRow = h("div", "jot-tr jot-tr-head")
    headRow.setAttribute("role", "row")
    headRow.setAttribute("aria-rowindex", "1")
    thead.append(headRow)
    const tbody = h("div", "jot-tbody")
    tbody.setAttribute("role", "rowgroup")
    grid.append(thead, tbody)
    const empty = h("div", "jot-table-empty")
    empty.hidden = true
    const foot = h("div", "jot-table-foot")
    foot.setAttribute("aria-live", "polite")
    wrap.append(grid, empty, foot)

    // ---------------------------------------------------------------- the view: filtered, sorted, limited
    const index = rowIndex()
    const sortProp = n.props.sort
    const sortId = isExpr(sortProp) && sortProp.k === "state" ? sortProp.id : undefined
    let localSort: string | undefined = sortId ? undefined : (r.shared.get(`tsort:${ctx.prefix}${n.key}`) as string | undefined) ?? (typeof sortProp === "string" ? sortProp : undefined)
    const sortValue = () => (sortId ? (r.store.get(sortId) as string | undefined) : localSort) || ""
    const selKey = `tsel:${ctx.prefix}${n.key}`
    let columns: Column[] = []
    let view: Row[] = []
    let viewKeys: string[] = []
    let lastDeps: unknown[] = []
    const offset = selectable ? 1 : 0
    const colCount = () => columns.length + offset
    const colAt = (c: number) => (selectable && c === 0 ? undefined : columns[c - offset])

    const computeView = () => {
      const { sort: _s, limit: _l, ...props } = n.props
      const filtered = r.rows({ ...n, props })
      let rows = filtered as Row[]
      const s = sortValue()
      if (s) {
        const desc = s.startsWith("-")
        const k = s.replace(/^-/, "")
        const col = columns.find((c) => c.sortKey === k)
        const read = col ? (row: Row) => col.read(row, ctx) : (row: Row) => row?.[k]
        const keyed = rows.map((row, i) => ({ row, v: read(row), i }))
        keyed.sort((a, b) => {
          const c = compare(a.v, b.v)
          return c ? (desc ? -c : c) : a.i - b.i
        })
        rows = keyed.map((x) => x.row)
      }
      const limit = Number(evalValue(n.props.limit, { state: r.store.values }))
      if (Number.isFinite(limit) && limit > 0) rows = rows.slice(0, limit)
      view = rows
      viewKeys = rows.map((row: any, i) => String(row?.id ?? i))
    }

    // ---------------------------------------------------------------- selection (Jot side)
    let pstore: any = null
    let api: TableApi | null = null
    const selectedNow = (): string[] => {
      const v = n.id ? r.store.get(n.id) : r.shared.get(selKey)
      return Array.isArray(v) ? v.map(String) : []
    }
    const writeSelected = (v: string[]) => {
      if (n.id) r.setState(n.id, v)
      else r.shared.set(selKey, v)
      paintSelection()
    }
    const vetoSelect = n.events.some((e) => e.kind === "before" && e.action === "select")
    const model: TableModel = {
      rows: () => view.length + 1,
      cols: colCount,
      pageSize: () => Math.max(1, Math.floor((grid.clientHeight - ROW_H) / ROW_H) - 1),
      reveal: (cell) => {
        if (cell.row > 0 && virt) virt.scrollToIndex(cell.row - 1)
      },
      keys: () => viewKeys,
      setSelected: (value, apply) => {
        if (vetoSelect) {
          void r.fire(n, ctx, value, "select").then((ok) => {
            if (!ok) return
            apply(value)
            writeSelected(value)
          })
          return false
        }
        apply(value)
        writeSelected(value)
        void r.fire(n, ctx, value, "select")
        return true
      },
      attach: (a, store) => {
        api = a
        pstore = store
        const sel = selectedNow()
        if (sel.length) store.set({ selected: sel })
        return () => {
          if (api === a) api = null
        }
      },
      keydown: (e, el, cell, a) => onKey(e, el, cell, a),
      pointerdown: (e, el, cell, a) => onPointer(e, el, cell, a),
      click: (e, el, cell, a) => onClick(e, el, cell, a),
    }
    ;(grid as any).model = model

    // ---------------------------------------------------------------- the header
    const sortIcon = (dir: "asc" | "desc" | "") => {
      const s = h("span", "jot-th-sort")
      s.dataset.dir = dir || "none"
      s.append(icon(dir ? "chevron-up" : "sort", 13))
      return s
    }
    let headCheck: HTMLElement | null = null
    const drawHeader = () => {
      const cells: HTMLElement[] = []
      if (selectable) {
        const th = cellEl(0, 0, "head:select")
        th.classList.add("jot-td-select")
        headCheck = checkVisual()
        headCheck.setAttribute("aria-label", "Select all rows")
        th.append(headCheck)
        cells.push(th)
      }
      columns.forEach((c, i) => {
        const th = cellEl(0, i + offset, `head:${i}`)
        th.classList.add(partClass(n, "header"))
        if (c.align) th.dataset.align = c.align
        const label = h("span", "jot-th-label", c.label)
        th.append(label)
        if (c.sortKey) {
          th.dataset.sortable = ""
          th.append(sortIcon(""))
        }
        cells.push(th)
      })
      headRow.replaceChildren(...cells)
      paintSort()
    }
    const paintSort = () => {
      const s = sortValue()
      const k = s.replace(/^-/, "")
      const dir = s ? (s.startsWith("-") ? "desc" : "asc") : ""
      columns.forEach((c, i) => {
        const th = headRow.children[i + offset] as HTMLElement | undefined
        if (!th || !c.sortKey) return
        const on = c.sortKey === k && !!dir
        if (on) th.setAttribute("aria-sort", dir === "asc" ? "ascending" : "descending")
        else th.removeAttribute("aria-sort")
        const ic = th.querySelector(".jot-th-sort") as HTMLElement | null
        if (ic) {
          const want = on ? dir : "none"
          if (ic.dataset.dir !== want) ic.replaceWith(sortIcon(on ? (dir as "asc" | "desc") : ""))
        }
      })
    }
    const toggleSort = (colIndex: number) => {
      const c = colAt(colIndex)
      if (!c?.sortKey) return
      const cur = sortValue()
      const next = cur === c.sortKey ? `-${c.sortKey}` : c.sortKey
      if (sortId) r.setState(sortId, next)
      else {
        localSort = next
        r.shared.set(`tsort:${ctx.prefix}${n.key}`, next)
        refresh(true)
      }
      void r.fire(n, ctx, next, "sort")
    }

    // ---------------------------------------------------------------- cells and rows
    function cellEl(row: number, col: number, value: string) {
      const c = document.createElement("jot-table-cell") as HTMLElement
      c.className = "jot-td"
      c.setAttribute("value", value)
      c.setAttribute("row", String(row))
      c.setAttribute("col", String(col))
      return c
    }
    function checkVisual() {
      const b = h("span", "jot-table-check")
      b.setAttribute("role", "checkbox")
      b.setAttribute("aria-checked", "false")
      b.append(icon("check", 12), icon("minus", 12))
      return b
    }
    type RowRec = { el: HTMLElement; cells: HTMLElement[]; index: number; key: string; check?: HTMLElement; ctx: Ctx; label: string }
    const rendered = new Map<string, RowRec>()
    const itemCtx = (key: string, i: number): Ctx => ({
      prefix: `${ctx.prefix}${n.key}/${key}/`,
      item: () => index(r.store.get(n.bind!) as unknown[]).get(key) ?? view[viewKeys.indexOf(key)],
      itemKey: key,
      itemIndex: i,
      collection: n.bind,
    })
    const rowLabel = (row: Row) => {
      const c = columns.find((c) => typeof c.read(row, ctx) === "string") ?? columns[0]
      return c ? display(c.read(row, ctx)) : ""
    }
    const makeRow = (key: string, i: number): RowRec => {
      const el = h("div", `jot-tr ${partClass(n, "row")}`)
      el.setAttribute("role", "row")
      el.dataset.key = key
      const rctx = itemCtx(key, i)
      const rec: RowRec = { el, cells: [], index: i, key, ctx: rctx, label: "" }
      if (selectable) {
        const td = cellEl(i + 1, 0, `${key}:select`)
        td.classList.add("jot-td-select")
        rec.check = checkVisual()
        td.append(rec.check)
        rec.cells.push(td)
      }
      columns.forEach((c, ci) => {
        const td = cellEl(i + 1, ci + offset, `${key}:${ci}`)
        td.classList.add(partClass(n, "cell"))
        if (c.align) td.dataset.align = c.align
        if (c.mono) td.dataset.mono = ""
        if (c.template.length) {
          const host = h("div", "jot-td-body")
          td.append(host)
        } else td.append(h("span", "jot-td-text"))
        rec.cells.push(td)
      })
      el.append(...rec.cells)
      return rec
    }
    const fillRow = (rec: RowRec, row: Row) => {
      rec.label = rowLabel(row)
      columns.forEach((c, ci) => {
        const td = rec.cells[ci + offset]
        if (c.template.length) {
          const host = td.firstElementChild as HTMLElement
          r.reconcile(host, c.template, rec.ctx)
          // controls in a cell leave the tab stop to the grid (Enter/Space reach them through the cell)
          host.querySelectorAll<HTMLElement>(CONTROLS).forEach((x) => x.getAttribute("tabindex") !== "-1" && x.setAttribute("tabindex", "-1"))
        } else {
          const t = td.firstElementChild as HTMLElement
          const s = c.say(c.read(row, ctx), row)
          if (t.textContent !== s) t.textContent = s
          if (td.title !== s && s.length > 24) td.title = s
        }
      })
      if (rec.check) rec.check.setAttribute("aria-label", `Select ${rec.label || `row ${rec.index + 1}`}`)
    }
    const forget = (rec: RowRec) => {
      rec.el.remove()
      rendered.delete(rec.key)
      const prefix = rec.ctx.prefix
      for (const [k, e] of r.entries()) {
        if (k.startsWith(prefix)) {
          e.cleanups.forEach((c) => c())
          r.entries().delete(k)
        }
      }
    }
    const placeRow = (rec: RowRec, i: number, start?: number) => {
      if (rec.index !== i) {
        rec.index = i
        rec.ctx.itemIndex = i
        rec.cells.forEach((td) => td.setAttribute("row", String(i + 1)))
      }
      rec.el.setAttribute("aria-rowindex", String(i + 2))
      if (start !== undefined) rec.el.style.transform = `translateY(${start}px)`
    }

    let virt: ReturnType<typeof createVirtualizer> | null = null
    const drawBody = () => {
      const want: { i: number; start?: number }[] = virt
        ? virt.items().map((it: any) => ({ i: it.index, start: it.start }))
        : view.map((_, i) => ({ i }))
      const live = new Set<string>()
      const els: HTMLElement[] = []
      for (const { i, start } of want) {
        const row = view[i]
        const key = viewKeys[i]
        if (row === undefined || key === undefined) continue
        live.add(key)
        let rec = rendered.get(key)
        if (!rec) {
          rec = makeRow(key, i)
          rendered.set(key, rec)
        }
        placeRow(rec, i, start)
        fillRow(rec, row)
        els.push(rec.el)
      }
      for (const rec of [...rendered.values()]) if (!live.has(rec.key)) forget(rec)
      // DOM order follows the view (reading order), without moving the focused row needlessly
      let k = 0
      for (const el of els) {
        const at = tbody.children[k]
        if (at !== el) tbody.insertBefore(el, at ?? null)
        k++
      }
      if (virt) tbody.style.height = `${virt.size()}px`
      paintSelection()
    }

    const paintSelection = () => {
      if (!selectable) return paintFoot()
      const sel = new Set(selectedNow())
      for (const rec of rendered.values()) {
        const on = sel.has(rec.key)
        rec.el.setAttribute("aria-selected", String(on))
        rec.el.toggleAttribute("data-selected", on)
        rec.el.classList.toggle(partClass(n, "selected"), on)
        rec.check?.setAttribute("aria-checked", String(on))
      }
      const count = viewKeys.filter((k) => sel.has(k)).length
      headCheck?.setAttribute("aria-checked", count === 0 ? "false" : count === viewKeys.length ? "true" : "mixed")
      if (pstore) {
        const cur: string[] = pstore.get().selected ?? []
        const want = [...sel]
        if (cur.length !== want.length || cur.some((x, i) => x !== want[i])) pstore.set({ selected: want })
      }
      paintFoot()
    }
    const paintFoot = () => {
      const q = evalValue(n.props.filter, { state: r.store.values })
      const parts: string[] = []
      const all = total()
      if (typeof q === "string" && q.trim() && all !== view.length) parts.push(`${view.length.toLocaleString("en-US")} of ${all.toLocaleString("en-US")} rows`)
      else if (virt || selectable) parts.push(`${view.length.toLocaleString("en-US")} rows`)
      if (selectable) {
        const c = selectedNow().length
        if (c) parts.push(`${c.toLocaleString("en-US")} selected`)
      }
      const s = parts.join(" · ")
      if (foot.textContent !== s) foot.textContent = s
      foot.hidden = !s
      // the empty state: nothing to show, or nothing matches the filter
      const none = view.length === 0
      empty.hidden = !none
      if (none) empty.textContent = typeof q === "string" && q.trim() && all ? `No rows match “${q.trim()}”` : n.bind ? "No rows yet" : "Bind rows: table @rows"
      grid.setAttribute("aria-rowcount", String(view.length + 1))
      grid.setAttribute("aria-colcount", String(colCount()))
    }

    /** Recompute the view when the collection, filter, sort or limit changed (or when forced). */
    const refresh = (force = false) => {
      n = (entryNode as IRNode | undefined) ?? n
      const deps = [n.bind ? r.store.get(n.bind) : null, evalValue(n.props.filter, { state: r.store.values }), sortValue(), evalValue(n.props.limit, { state: r.store.values })]
      const changed = force || deps.some((x, i) => x !== lastDeps[i])
      if (changed) {
        const sample = (n.bind ? (r.store.get(n.bind) as Row[] | undefined)?.[0] : undefined) ?? undefined
        if (!columns.length) {
          columns = columnsOf(n, r, ctx, sample)
          wrap.style.setProperty("--table-cols", templateOf())
          wrap.style.setProperty("--table-minw", `${minWidth()}px`)
          drawHeader()
        }
        lastDeps = deps
        computeView()
        virt?.refresh()
        drawBody()
        paintSort()
      } else paintSelection()
    }
    let entryNode: IRNode | undefined
    const templateOf = () =>
      [...(selectable ? ["44px"] : []), ...columns.map((c) => c.width ?? (c.template.length ? "minmax(72px, auto)" : "minmax(96px, 1fr)"))].join(" ")
    const minWidth = () =>
      (selectable ? 44 : 0) + columns.reduce((s, c) => s + (c.width && /px$/.test(c.width) ? parseFloat(c.width) : c.template.length ? 72 : 96), 0)

    if (virtual) {
      virt = createVirtualizer({
        count: () => view.length,
        estimate: () => ROW_H,
        key: (i: number) => viewKeys[i] ?? String(i),
        overscan: 6,
        scrollMargin: ROW_H,
        keep: () => {
          const a = pstore?.get().active as Cell | null
          return a && a.row > 0 && a.row - 1 < view.length ? [a.row - 1] : []
        },
      } as any)
      cleanups.push(virt.subscribe(() => drawBody()))
      cleanups.push(virt.connect(grid))
    }

    // ---------------------------------------------------------------- keys, presses, copy
    const controlIn = (td: HTMLElement) => td.querySelector<HTMLElement>("ui-checkbox, ui-switch, button, a[href], ui-toggle, input[type=checkbox]")
    const rowAt = (cell: Cell) => (cell.row > 0 ? view[cell.row - 1] : undefined)
    const activate = (cell: Cell) => {
      const key = viewKeys[cell.row - 1]
      if (key === undefined) return
      const rctx = rendered.get(key)?.ctx ?? itemCtx(key, cell.row - 1)
      void r.fire(n, rctx, rowAt(cell), "activate")
      void r.fire(n, rctx, rowAt(cell), "open")
    }
    function onKey(e: KeyboardEvent, el: HTMLElement, cell: Cell, a: TableApi) {
      const t = e.target as HTMLElement
      // text fields in a cell keep every key; other controls keep Enter and Space
      if (t !== el && t.closest(TEXT_ENTRY)) return
      const plain = !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey
      const isSpace = e.key === " "
      if ((e.key === "Enter" || isSpace) && plain) {
        if (t !== el && t.closest(CONTROLS)) return
        if (cell.row === 0) {
          e.preventDefault()
          if (selectable && cell.col === 0) a.selection.toggleAll({ reason: "list-navigation", event: e } as any)
          else toggleSort(cell.col)
          return
        }
        const ctl = controlIn(el)
        if (ctl) {
          e.preventDefault()
          ctl.click()
          return
        }
        const key = viewKeys[cell.row - 1]
        if (isSpace && selectable && key !== undefined) {
          e.preventDefault()
          a.selection.toggle(key, { reason: "list-navigation", event: e } as any)
          return
        }
        if (e.key === "Enter") {
          e.preventDefault()
          activate(cell)
        }
        return
      }
      a.range.keydown(e)
    }
    function onPointer(e: PointerEvent, el: HTMLElement, cell: Cell, a: TableApi) {
      if (e.button !== 0) return
      const t = e.target as HTMLElement
      const onControl = t !== el && !!t.closest(CONTROLS)
      // headers, the select column and controls take a press, not a range drag
      if (cell.row === 0 || onControl || (selectable && cell.col === 0)) {
        if (!onControl) e.preventDefault()
        a.grid.focus(cell, { reason: "item-press", event: e })
        return
      }
      a.range.pointerdown(e, cell)
    }
    function onClick(e: MouseEvent, _el: HTMLElement, cell: Cell, a: TableApi) {
      if (cell.row === 0) {
        if (selectable && cell.col === 0) a.selection.toggleAll({ reason: "item-press", event: e } as any)
        else toggleSort(cell.col)
        return
      }
      if (selectable && cell.col === 0) {
        const key = viewKeys[cell.row - 1]
        if (key === undefined) return
        if (e.shiftKey) a.selection.extend(key, { reason: "item-press", event: e, from: a.selection.anchor() } as any)
        else a.selection.toggle(key, { reason: "item-press", event: e } as any)
      }
    }
    const cellText = (cell: Cell) => {
      const c = colAt(cell.col)
      if (!c) return ""
      if (cell.row === 0) return c.label
      const row = rowAt(cell)
      if (!row) return ""
      // numbers copy as numbers (no grouping), so a spreadsheet reads them back
      const v = c.read(row, ctx)
      return typeof v === "number" && Number.isFinite(v) ? String(v) : display(v)
    }
    grid.addEventListener("dblclick", (e) => {
      const td = (e.target as HTMLElement).closest("jot-table-cell") as HTMLElement | null
      const row = Number(td?.getAttribute("row"))
      if (row > 0) activate({ row, col: Number(td?.getAttribute("col")) })
    })
    grid.addEventListener("copy", (e) => {
      if (!api || !pstore) return
      const t = e.target as HTMLElement
      if (t.closest?.(TEXT_ENTRY)) return
      const b = api.range.bounds(pstore.get())
      if (!b) return
      const lines: string[][] = []
      for (let row = b.top; row <= b.bottom; row++) {
        const line: string[] = []
        for (let col = b.left; col <= b.right; col++) if (colAt(col)) line.push(cellText({ row, col }))
        if (line.length) lines.push(line)
      }
      const text = cellsToText(lines)
      e.preventDefault()
      e.clipboardData?.setData("text/plain", text)
      grid.dataset.copied = String(lines.length * (lines[0]?.length ?? 0))
      void r.fire(n, ctx, text, "copy")
      r.hooks.notify?.({ kind: "copy", text: `Copied ${lines.length * (lines[0]?.length ?? 0)} cells` })
    })

    // controls in cell templates stay out of the tab order (the SDK elements write their own tabindex on bind)
    const tabGuard = new MutationObserver((list) => {
      for (const m of list) {
        const t = m.target as HTMLElement
        if (t.getAttribute("tabindex") !== "-1" && t.closest(".jot-td-body") && t.matches(CONTROLS)) t.setAttribute("tabindex", "-1")
      }
    })
    tabGuard.observe(tbody, { subtree: true, attributes: true, attributeFilter: ["tabindex"] })
    cleanups.push(() => tabGuard.disconnect())

    // ---------------------------------------------------------------- live
    refresh(true)
    r.watch(grid, () => refresh())
    ;(wrap as any).__table = {
      setNode: (x: IRNode) => (entryNode = x),
      redraw: () => drawBody(),
    }
    return { el: wrap }
  },
  reconcile({ entry, n }) {
    // runs every render: re-draw the rows' templates so the core counts them as live
    const t = (entry.el as any).__table
    t?.setNode(n)
    t?.redraw()
  },
})

// ================================================================== charts → Vega-Lite

type ChartType = "bars" | "lines" | "area" | "scatter" | "donut" | "histogram" | "sparkline" | "heatmap"
const CHARTS: ChartType[] = ["bars", "lines", "area", "scatter", "donut", "histogram", "sparkline", "heatmap"]
const CHART_NAMES: Record<ChartType, string> = {
  bars: "Bar chart",
  lines: "Line chart",
  area: "Area chart",
  scatter: "Scatter plot",
  donut: "Donut chart",
  histogram: "Histogram",
  sparkline: "Sparkline",
  heatmap: "Calendar heatmap",
}
const DEFAULT_H: Record<ChartType, number> = { bars: 220, lines: 220, area: 220, scatter: 240, donut: 220, histogram: 200, sparkline: 36, heatmap: 150 }
const DATE_RE = /^\d{4}-\d{2}(-\d{2})?([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/

function vegaType(rows: Row[], f: string): "quantitative" | "temporal" | "nominal" {
  const v = rows.find((r) => r?.[f] !== undefined && r?.[f] !== null)?.[f]
  if (typeof v === "number") return "quantitative"
  if (typeof v === "string" && DATE_RE.test(v)) return "temporal"
  return "nominal"
}
const title = (f: string) => (f.length <= 3 ? f.toUpperCase() : f.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase()))

/**
 * `fmt:` for a chart's values as Vega-Lite takes it: a d3 format string, or (mm:ss) an expression of the value.
 * Axis labels, tooltips and point labels all use it.
 */
export function vegaFormat(spec: unknown): { format?: string; expr?: (v: string) => string } {
  const f = String(spec ?? "").trim().toLowerCase()
  if (!f) return {}
  if (/^\d$/.test(f)) return { format: `,.${f}f` }
  switch (f) {
    case "usd":
      return { format: "$,.2~f" }
    case "pct":
      return { format: ".0%" }
    case "int":
      return { format: ",.0f" }
    case "compact":
      return { format: ".3~s" }
    case "mmss":
      return { expr: (v) => `floor(round(${v}) / 60) + ':' + (round(${v}) % 60 < 10 ? '0' : '') + (round(${v}) % 60)` }
  }
  return {}
}

/** A list from a prop: a list from data, or one written out (`ticks:[0,50,100]`, `ticks:0,50,100`, `labels:[Mon,Tue]`). */
function listOf(v: unknown): unknown[] | undefined {
  if (Array.isArray(v)) return v
  if (v === undefined || v === null || v === "" || v === false || v === true) return undefined
  if (typeof v !== "string") return [v]
  const s = v.trim()
  const inner = s.startsWith("[") && s.endsWith("]") ? s.slice(1, -1) : s
  try {
    const j = JSON.parse(`[${inner}]`)
    if (Array.isArray(j)) return j
  } catch {}
  return inner.split(",").map((p) => {
    const t = p.trim().replace(/^(["'])(.*)\1$/, "$2")
    return t === "null" ? null : t !== "" && Number.isFinite(Number(t)) ? Number(t) : t
  })
}

const finite = (v: unknown): number | undefined => {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN
  return Number.isFinite(x) ? x : undefined
}

/** `series:` is wide data (from data, or a list written out); a bare word names the field that colors the series (`series:source`). */
function isWide(n: IRNode) {
  const v = n.props.series
  return isExpr(v) ? v.k !== "str" : typeof v === "string" && v.trim().startsWith("[")
}

/**
 * Wide data as long rows: `labels:` (the x of each value) and `series:` (`[{name, values}]`, a list of lists, one
 * list of numbers, or `{name: values}`), one row per label per series in their order. A missing or null value
 * stays null, so a line breaks there.
 */
function wideRows(labels: unknown[] | undefined, series: unknown, names: { x: string; y: string; color: string }): { rows: Row[]; count: number } {
  const one = (s: unknown, i: number): { name: string; values: unknown[] } | undefined => {
    if (Array.isArray(s)) return { name: `Series ${i + 1}`, values: s }
    if (!s || typeof s !== "object") return undefined
    const o = s as Row
    const values = Array.isArray(o.values) ? o.values : Array.isArray(o.data) ? o.data : (listOf(o.values) ?? [])
    return { name: String(o.name ?? o.label ?? o.title ?? `Series ${i + 1}`), values }
  }
  let list: { name: string; values: unknown[] }[] = []
  if (typeof series === "string") series = listOf(series)
  if (Array.isArray(series)) {
    if (series.every((v) => v === null || typeof v !== "object")) list = [{ name: "", values: series }]
    else list = series.map(one).filter((x): x is { name: string; values: unknown[] } => !!x)
  } else if (series && typeof series === "object") {
    const o = series as Row
    list = "values" in o ? [one(o, 0)!] : Object.entries(o).map(([name, values]) => ({ name, values: Array.isArray(values) ? values : [] }))
  }
  const len = Math.max(labels?.length ?? 0, ...list.map((s) => s.values.length))
  const rows: Row[] = []
  for (const s of list)
    for (let i = 0; i < len; i++) {
      const raw = s.values[i]
      rows.push({ [names.x]: labels?.[i] ?? i + 1, [names.y]: raw === null || raw === undefined || raw === "" ? null : (finite(raw) ?? null), [names.color]: s.name })
    }
  return { rows, count: list.length }
}

/** What a chart reads from its props as it draws (any of them may come from data: `max:@cap`, `limit:^cap`). */
export interface ChartLive {
  highlight?: unknown
  fmt?: unknown
  prefix?: string
  suffix?: string
  /** the y top */
  max?: number
  /** a red rule at this value */
  limit?: number
  /** numbers: the y values to mark; words: what to write under each x label, in order ("" for nothing) */
  ticks?: unknown[]
  bins?: number
  horizontal?: boolean
  /** wide data (`labels:` + `series:`) as long rows: the fields made for them (no color when there's one series; `named` when that one has a name, for the tooltip) */
  wide?: { x: string; y: string; color?: string; named?: boolean }
}

/** A round step for `raw`: 1, 2, 2.5, 5 or 10 times a power of ten, the first at least `raw` (Switch's round_step). */
function roundStep(raw: number): number {
  const power = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 2.5, 5, 10].find((f) => f * power >= raw * (1 - 1e-9)) ?? 10) * power
}

/** `bins:` as a count, the way Switch bins: a round step from the spread over the count, the first bin starting on a
 *  multiple of it, the step grown until that many bins reach the largest value. Exactly that many bins, empty ones too. */
function binsOf(values: number[], count: number): { step: number; extent: [number, number] } | { maxbins: number } {
  if (!values.length) return { maxbins: count }
  const min = Math.min(...values)
  const max = Math.max(...values)
  if (min === max) return { step: 1, extent: [min - 0.5, max + 0.5] }
  let step = roundStep((max - min) / count)
  let lo = Math.floor(min / step) * step
  while (lo + count * step < max) {
    step = roundStep(step * (1 + 1e-6))
    lo = Math.floor(min / step) * step
  }
  return { step, extent: [lo, lo + count * step] }
}

/** Build a Vega-Lite spec from a chart line. Returns the spec, or a message naming what's missing. */
export function chartSpec(type: ChartType, n: IRNode, rows: Row[], colors: Record<string, string>, height: number, live: ChartLive = {}): { spec?: any; values?: Row[]; missing?: string } {
  const opts = new Set(n.options ?? [])
  const toneName = typeof n.style.base.tone === "string" && TONES.includes(n.style.base.tone) ? n.style.base.tone : "accent"
  const tone = colors[toneName] || colors.accent || "#3a63f0"
  // rows that aren't objects (a list of words read as rows) have no fields: they never throw, they're just missing
  const fields = rows[0] !== null && typeof rows[0] === "object" ? Object.keys(rows[0]) : []
  const has = (f?: string) => !!f && rows.some((r) => r !== null && typeof r === "object" && f in r)
  const wide = live.wide
  let x = wide ? wide.x : fieldProp(n, "x")
  let y = wide ? wide.y : (fieldProp(n, "y") ?? fieldProp(n, "value"))
  let color = wide ? wide.color : (fieldProp(n, "color") ?? fieldProp(n, "series"))
  // `color:danger` is a tone, not a field
  let fixed = tone
  const toneWord = fieldProp(n, "color")
  if (wide && toneWord && TONES.includes(toneWord)) fixed = colors[toneWord] || tone
  if (color && !has(color) && TONES.includes(color)) {
    fixed = colors[color] || tone
    color = undefined
  }
  // `prefix:` and `suffix:` around every value shown: axis labels, value labels, tooltips
  const pre = live.prefix ?? ""
  const suf = live.suffix ?? ""
  const q = JSON.stringify
  const affix = (e: string) => `${pre ? `${q(pre)} + ` : ""}${e}${suf ? ` + ${q(suf)}` : ""}`
  const rowFields = fields.filter((k) => k !== "id")
  const need = (label: string, f?: string) => (f && !has(f) ? `${type}: no field "${f}" for ${label} (${rowFields.length ? `the rows have: ${rowFields.join(", ")}` : "the rows have no fields"})` : undefined)
  const desc = `${CHART_NAMES[type]}${y ? ` of ${y}` : ""}${x ? ` by ${x}` : ""}`
  const base: any = { description: desc, height: Math.max(40, height - 4) }
  const legend = { orient: "top", title: null, direction: "horizontal" }
  const colorEnc = color ? { field: color, type: "nominal", legend, sort: null } : undefined
  const xType = x ? vegaType(rows, x) : "nominal"

  switch (type) {
    case "bars":
    case "lines":
    case "area":
    case "scatter": {
      if (!x) x = fields.find((f) => f !== "id" && f !== y && vegaType(rows, f) !== "quantitative") ?? fields.find((f) => f !== "id" && f !== y)
      if (!y) y = fields.find((f) => f !== "id" && f !== x && vegaType(rows, f) === "quantitative")
      const miss = need("x", x) || need("y", y) || need("color", color) || (type === "scatter" ? need("size", fieldProp(n, "size")) : undefined)
      if (miss) return { missing: miss }
      if (!x || !y) return { missing: `${type}: name the fields, like \`${type} @rows x:month y:sales\`` }
      const xt = vegaType(rows, x)
      // `horizontal` is a flag every element takes, so it arrives as a prop
      const horizontal = type === "bars" && (live.horizontal ?? (opts.has("horizontal") || n.props.horizontal === true))
      const stack = opts.has("stack")
      const cat: any = { field: x, title: null, sort: null }
      if (type === "bars") cat.type = xt === "temporal" ? "ordinal" : xt === "quantitative" ? "ordinal" : "nominal"
      else cat.type = xt
      if (cat.type === "ordinal" && xt === "temporal") cat.timeUnit = rows.every((r) => /-01$|^\d{4}-\d{2}$/.test(String(r?.[x!] ?? ""))) ? "yearmonth" : "yearmonthdate"
      if (type === "bars" || cat.type !== "quantitative") cat.axis = { labelAngle: 0, labelOverlap: true, ...(cat.timeUnit ? { format: cat.timeUnit === "yearmonth" ? "%b %Y" : "%b %d" } : {}) }
      if (cat.type === "temporal") cat.axis = { labelOverlap: true, format: "%b %-d", grid: false, tickCount: 6 }
      if (cat.type === "quantitative") {
        cat.title = wide && !fieldProp(n, "x") ? null : title(x)
        cat.scale = { zero: false, nice: true }
        // whole-number x (run 1..8, a year) ticks on whole numbers only
        if (rows.every((r) => Number.isInteger(r?.[x!]))) cat.axis = { tickMinStep: 1, format: "d" }
      }
      const vf = vegaFormat(live.fmt !== undefined ? live.fmt : n.props.fmt)
      // the y values to mark (`ticks:[0,50,100]`), or the words to write under the x labels (`ticks:["","Mon",""]`)
      const ticks = live.ticks ?? []
      const yTicks = ticks.filter((t): t is number => typeof t === "number" && Number.isFinite(t))
      const xWords = ticks.length && ticks.every((t) => typeof t === "string" || t === null) ? ticks.map((t) => String(t ?? "")) : undefined
      const axis: any = { tickCount: 5, labelOverlap: true, ...(vf.format ? { format: vf.format } : {}) }
      if (vf.expr) axis.labelExpr = affix(`(${vf.expr("datum.value")})`)
      else if (pre || suf) axis.labelExpr = affix("datum.label")
      if (yTicks.length) {
        delete axis.tickCount
        axis.values = yTicks
      }
      const yTitle = wide && !fieldProp(n, "y") ? null : title(y)
      const val: any = { field: y, type: "quantitative", title: yTitle, axis }
      if (xWords && (cat.type === "nominal" || cat.type === "ordinal") && !cat.timeUnit) {
        const labels = [...new Set(rows.map((r) => r?.[x!]))]
        cat.axis = { ...(cat.axis ?? {}), values: labels.filter((_, i) => xWords[i]), labelExpr: `${q(labels.map((_, i) => xWords[i] ?? ""))}[indexof(${q(labels.map(String))}, datum.label)]` }
      }
      const enc: any = horizontal ? { y: cat, x: val } : { x: cat, y: val }
      if (colorEnc) enc.color = colorEnc
      // a value as shown (its format, prefix and suffix), for tooltips and labels
      const custom = !!(vf.expr || pre || suf)
      const shownAs = (v: string) => `isValid(${v}) ? ${affix(vf.expr ? `(${vf.expr(v)})` : `format(${v}, ${q(vf.format ?? ",")})`)} : ''`
      enc.tooltip = [{ field: x, type: cat.type, ...(cat.timeUnit ? { timeUnit: cat.timeUnit } : {}), ...(wide && !fieldProp(n, "x") ? { title: "Label" } : {}) }, custom ? { field: "__fmt", title: yTitle ?? "Value" } : { field: y, type: "quantitative", format: vf.format ?? ",", ...(yTitle ? {} : { title: "Value" }) }, ...(color ? [{ field: color, ...(wide ? { title: "Series" } : {}) }] : wide?.named ? [{ field: "series", title: "Series" }] : [])]
      let mark: any
      if (type === "bars") {
        mark = { type: "bar", cornerRadiusEnd: 3, ...(colorEnc ? {} : { color: fixed }) }
        if (colorEnc && !stack) enc[horizontal ? "yOffset" : "xOffset"] = { field: color, sort: null }
        if (colorEnc && stack) val.stack = "zero"
        cat.scale = { paddingInner: colorEnc && !stack ? 0.25 : 0.3, paddingOuter: 0.15 }
      } else if (type === "lines") {
        mark = { type: "line", interpolate: "monotone", strokeWidth: 2, point: rows.length <= 40 ? { filled: true, size: 28, ...(colorEnc ? {} : { color: fixed }) } : false, ...(colorEnc ? {} : { color: fixed }) }
        val.scale = { zero: false }
      } else if (type === "area") {
        // the line along its top takes the area's own color (Vega-Lite's overlay doesn't)
        mark = { type: "area", interpolate: "monotone", line: { strokeWidth: 2, ...(colorEnc ? {} : { color: fixed }) }, fillOpacity: stack ? 0.55 : 0.18, ...(colorEnc ? {} : { color: fixed }) }
        val.stack = stack ? "zero" : null
      } else {
        mark = { type: "point", filled: true, opacity: 0.75, size: 48, ...(colorEnc ? {} : { color: fixed }) }
        val.scale = { zero: false }
        const size = fieldProp(n, "size")
        if (size) enc.size = { field: size, type: "quantitative", legend: null, scale: { range: [16, 360] } }
      }
      // a missing value (null) breaks a line or an area there, and its label keeps its place on the axis
      if (type !== "scatter") mark.invalid = "break-paths-show-domains"
      // `max:` is the top; `ticks:` and `limit:` past the values stretch the scale to show them
      const ys = rows.map((r) => r?.[y!]).filter((v): v is number => typeof v === "number" && Number.isFinite(v))
      let top = ys.length ? Math.max(...ys) : undefined
      const bottom = ys.length ? Math.min(...ys) : undefined
      if (stack && colorEnc && type !== "lines" && type !== "scatter") {
        const sums = new Map<unknown, number>()
        for (const r of rows) {
          const v = r?.[y!]
          if (typeof v === "number" && v > 0) sums.set(r?.[x!], (sums.get(r?.[x!]) ?? 0) + v)
        }
        if (sums.size) top = Math.max(...sums.values())
      }
      const want = [...yTicks, ...(live.limit !== undefined ? [live.limit] : [])]
      const scale: any = { ...(val.scale ?? {}) }
      if (live.max !== undefined) {
        scale.domainMax = live.max
        scale.nice = false
        mark.clip = true
      } else if (want.length && top !== undefined && Math.max(...want) > top) scale.domainMax = Math.max(...want)
      if (want.length && bottom !== undefined) {
        const lo = Math.min(...want)
        if (lo < (scale.zero === false ? bottom : Math.min(0, bottom))) scale.domainMin = lo
      }
      if (Object.keys(scale).length) val.scale = scale
      // `highlight:#v` rings the point (or keeps the bar) whose x is v; `labels` writes each value by its point
      const layers: any[] = [{ mark }]
      const transform: any[] = custom ? [{ calculate: shownAs(`datum[${q(y)}]`), as: "__fmt" }] : []
      const hv = live.highlight
      const hit = hv === undefined || hv === null || hv === "" ? undefined : `toString(datum[${q(x)}]) == ${q(String(hv))}`
      if (hit && type === "bars") enc.opacity = { condition: { test: hit, value: 1 }, value: 0.35 }
      else if (hit) layers.push({ transform: [{ filter: hit }], mark: { type: "point", filled: false, size: 240, strokeWidth: 2.5, opacity: 1, ...(colorEnc ? {} : { color: fixed }) } })
      if (opts.has("labels")) {
        // sideways, each label runs past its bar's end: room for the longest one on the right
        if (horizontal) base.padding = { top: 5, bottom: 5, left: 5, right: Math.min(96, 12 + 6.5 * `${pre}${shown(top ?? 0, formatsOf(live.fmt), 0)}${suf}`.length) }
        const t: any = { field: custom ? "__fmt" : y, ...(custom ? {} : { type: "quantitative", format: vf.format ?? "," }) }
        const along = horizontal ? { align: "left", dx: 5, baseline: "middle" } : { baseline: "bottom", dy: type === "bars" ? -3 : -8 }
        layers.push({ ...(live.max !== undefined ? { transform: [{ filter: `datum[${q(y)}] <= ${live.max}` }] } : {}), mark: { type: "text", fontSize: 11, color: colors["fg-2"] || colors.fg || "#555", ...along }, encoding: { text: t } })
      }
      // what it shows, said: the series by name for wide data, and the limit
      const names = color ? [...new Set(rows.map((r) => r?.[color!]))].map(String).filter(Boolean) : []
      const limitSaid = live.limit !== undefined ? `${pre}${shown(live.limit, formatsOf(live.fmt), 0)}${suf}` : ""
      base.description = wide
        ? `${CHART_NAMES[type]} of ${names.join(", ") || yTitle || "values"}${limitSaid ? `, limit ${limitSaid}` : ""}`
        : `${desc}${limitSaid ? `, limit ${limitSaid}` : ""}`
      if (live.limit !== undefined) {
        // the limit: one red rule across the plot (its own datum, none of the data's encodings), over the marks
        // and under their value labels
        const rule = {
          data: { values: [{}] },
          // the figure's own label says the limit; the rule needs no ARIA of its own
          mark: { type: "rule", color: colors.danger || "#e5484d", strokeWidth: 1.5, strokeDash: [5, 4], aria: false },
          encoding: { [horizontal ? "x" : "y"]: { datum: live.limit, type: "quantitative" }, tooltip: { value: `Limit: ${limitSaid}` } },
        }
        const written = opts.has("labels") ? [layers.pop()] : []
        const groups: any[] = [{ encoding: enc, layer: layers }, rule, ...(written.length ? [{ encoding: enc, layer: written }] : [])]
        return { spec: { ...base, ...(transform.length ? { transform } : {}), layer: groups }, values: rows }
      }
      if (layers.length === 1 && !transform.length) return { spec: { ...base, mark, encoding: enc }, values: rows }
      return { spec: { ...base, ...(transform.length ? { transform } : {}), encoding: enc, layer: layers }, values: rows }
    }
    case "donut": {
      const theta = fieldProp(n, "theta") ?? y
      const cat = color ?? x ?? fieldProp(n, "label")
      const miss = need("theta", theta) || need("color", cat)
      if (miss) return { missing: miss }
      if (!theta || !cat) return { missing: "donut: name the value and the category, like `donut @rows theta:value color:label`" }
      const size = Math.max(60, height - 8)
      return {
        values: rows,
        spec: {
          description: `${CHART_NAMES.donut} of ${theta} by ${cat}`,
          height: size,
          mark: { type: "arc", innerRadius: Math.round(size * 0.27), outerRadius: Math.round(size * 0.46), padAngle: 0.012, cornerRadius: 3, stroke: colors.surface || "#fff", strokeWidth: 1.5 },
          ...(pre || suf ? { transform: [{ calculate: `isValid(datum[${q(theta)}]) ? ${affix(`format(datum[${q(theta)}], ${q(vegaFormat(live.fmt).format ?? ",")})`)} : ''`, as: "__fmt" }] } : {}),
          encoding: {
            theta: { field: theta, type: "quantitative", stack: true },
            color: { field: cat, type: "nominal", sort: null, legend: { orient: "right", title: null } },
            order: { field: "__i" },
            tooltip: [{ field: cat }, pre || suf ? { field: "__fmt", title: title(theta) } : { field: theta, type: "quantitative", format: "," }],
          },
          view: { stroke: null },
        },
      }
    }
    case "histogram": {
      const f = x ?? y
      const miss = need("x", f)
      if (miss) return { missing: miss }
      if (!f) return { missing: "histogram: name the field, like `histogram @rows x:total bins:20`" }
      const given = live.bins ?? finite(n.props.bins)
      const bin = given !== undefined ? binsOf(rows.map((r) => Number(r?.[f])).filter(Number.isFinite), Math.max(1, Math.round(given))) : { maxbins: 20 }
      return {
        values: rows,
        spec: {
          ...base,
          description: `Histogram of ${f}`,
          mark: { type: "bar", color: fixed, cornerRadiusEnd: 2, binSpacing: 1 },
          encoding: {
            x: { field: f, bin, type: "quantitative", title: title(f), ...("extent" in bin ? { scale: { domain: bin.extent } } : {}), axis: { labelOverlap: true, ...(pre || suf ? { labelExpr: affix("datum.label") } : {}) } },
            y: { aggregate: "count", type: "quantitative", title: "Count", axis: { tickCount: 4 } },
            tooltip: [{ field: f, bin, type: "quantitative" }, { aggregate: "count", type: "quantitative", title: "Count" }],
          },
        },
      }
    }
    case "sparkline": {
      if (!y) y = fields.find((f) => f !== "id" && vegaType(rows, f) === "quantitative")
      const miss = need("y", y) || need("x", x)
      if (miss) return { missing: miss }
      if (!y) return { missing: "sparkline: name the value, like `sparkline @rows y:v`" }
      const xf = x ?? "__i"
      const xt = x ? xType : "quantitative"
      const enc: any = {
        x: { field: xf, type: xt, axis: null, scale: xt === "quantitative" ? { nice: false, zero: false } : undefined },
        y: { field: y, type: "quantitative", axis: null, scale: { zero: false } },
      }
      const layers: any[] = []
      if (opts.has("area") || opts.has("fill"))
        layers.push({
          mark: {
            type: "area",
            interpolate: "monotone",
            opacity: 0.32,
            color: { gradient: "linear", x1: 1, y1: 1, x2: 1, y2: 0, stops: [{ offset: 0, color: colors.surface || "#fff" }, { offset: 1, color: fixed }] },
          },
          encoding: enc,
        })
      layers.push({ mark: { type: "line", interpolate: "monotone", color: fixed, strokeWidth: 1.75, strokeCap: "round" }, encoding: enc })
      layers.push({ transform: [{ window: [{ op: "row_number", as: "__n" }] }, { filter: `datum.__n == ${rows.length}` }], mark: { type: "point", filled: true, color: fixed, size: 18, opacity: 1 }, encoding: enc })
      return {
        values: rows,
        spec: {
          description: `Sparkline of ${y}`,
          height: Math.max(12, height - 6),
          padding: 3,
          autosize: { type: "fit", contains: "padding" },
          layer: layers,
          config: { view: { stroke: null } },
        },
      }
    }
    case "heatmap": {
      const date = x ?? fields.find((f) => vegaType(rows, f) === "temporal")
      if (!y) y = fields.find((f) => f !== "id" && vegaType(rows, f) === "quantitative")
      const miss = need("x", date) || need("y", y)
      if (miss) return { missing: miss }
      if (!date || !y) return { missing: "heatmap: name the date and the value, like `heatmap @days x:date y:count`" }
      const soft = colors[`${toneName}-soft`] || colors["surface-2"] || "#eee"
      return {
        values: rows,
        spec: {
          description: `Calendar heatmap of ${y} by day`,
          width: { step: 14 },
          height: { step: 14 },
          autosize: { type: "pad" },
          mark: { type: "rect", cornerRadius: 2.5, stroke: colors.surface || "#fff", strokeWidth: 2 },
          encoding: {
            x: {
              field: date,
              timeUnit: "yearweek",
              type: "ordinal",
              title: null,
              axis: { domain: false, ticks: false, labelAngle: 0, labelAlign: "left", labelExpr: "date(datum.value) <= 7 ? timeFormat(datum.value, '%b') : ''" },
            },
            y: {
              field: date,
              timeUnit: "day",
              type: "ordinal",
              title: null,
              axis: { domain: false, ticks: false, labelExpr: "['', 'Mon', '', 'Wed', '', 'Fri', ''][day(datum.value)]" },
            },
            color: { field: y, aggregate: "sum", type: "quantitative", legend: null, scale: { range: [soft, tone] } },
            tooltip: [{ field: date, type: "temporal", timeUnit: "yearmonthdate", title: "Day" }, { field: y, aggregate: "sum", type: "quantitative", title: title(y) }],
          },
          config: { axisX: { grid: false }, axisY: { grid: false } },
        },
      }
    }
  }
}

/** How long a chart's collection may be missing before that's its error (logic may still be starting). */
const ABSENT_GRACE = 2500

registerComponent(CHARTS, {
  // a chart reads colors when it draws: it redraws when the theme flips
  reconcile({ entry }) {
    entry.data!.themed = true
  },
  build({ n, ctx, r, cleanups }) {
    const type = n.type as ChartType
    const height = heightOf(n, DEFAULT_H[type])
    const el = h("figure", `jot-dchart jot-dchart-${type}`)
    el.setAttribute("role", "img")
    const head = n.text && type !== "sparkline" ? h("figcaption", "jot-dchart-head") : null
    if (head) {
      const t = h("span", "jot-dchart-title")
      r.text(t, { ...n, value: undefined }, ctx)
      head.append(t)
      if (n.props.sub) {
        const s = h("span", "jot-dchart-sub")
        r.bindSub(s, n, ctx)
        head.append(s)
      }
      el.append(head)
    }
    const host = h("div", "jot-dchart-host")
    host.style.height = type === "heatmap" ? "auto" : `${height}px`
    if (type === "sparkline") el.style.setProperty("--spark-h", `${height}px`)
    el.append(host)
    const say = (msg?: string) => {
      el.querySelector(":scope > .jot-dchart-msg")?.remove()
      if (!msg) return
      const m = h("div", "jot-dchart-msg", msg)
      el.append(m)
    }
    const rep = n.partial ? null : r.trackEscape(n, "chart", cleanups)
    // a collection nothing fills (no data fence, no logic, no rows from the host) is the chart's error
    const absent = n.partial || !n.bind ? null : componentReporter(r, n, ctx, cleanups, (m) => (m ? say(m) : undefined))
    let absentTimer: ReturnType<typeof setTimeout> | undefined
    cleanups.push(() => clearTimeout(absentTimer))
    const checkAbsent = () => {
      if (!absent) return
      clearTimeout(absentTimer)
      if (r.store.get(n.bind!) !== undefined) return absent.clear()
      // logic may still be starting up to fill it
      absentTimer = setTimeout(() => {
        if (r.store.get(n.bind!) === undefined) absent.fail(`@${n.bind} doesn't exist: fill it with a \`data @${n.bind}\` fence, or set it from logic`)
      }, ABSENT_GRACE)
    }
    let handle: ChartHandle | null = null
    let shownSpec = ""
    cleanups.push(() => handle?.destroy())
    let last: unknown[] = []
    let raf = 0
    cleanups.push(() => cancelAnimationFrame(raf))
    // the props it draws from, read now: any may come from data (`max:@cap`, `limit:^cap`, `labels:@days`)
    const opts = new Set(n.options ?? [])
    const wideOn = isWide(n)
    const liveProps = (): ChartLive => {
      const p = (k: string) => r.prop(n, ctx, k)
      const str = (v: unknown) => (v === undefined || v === null || v === false || v === true ? undefined : String(v))
      return {
        highlight: p("highlight"),
        fmt: p("fmt"),
        prefix: str(p("prefix")),
        suffix: str(p("suffix")),
        max: finite(p("max")),
        limit: finite(p("limit")),
        ticks: listOf(p("ticks")),
        bins: finite(p("bins")),
        horizontal: opts.has("horizontal") || !!p("horizontal"),
      }
    }
    /** Its rows: wide data reshaped (`labels:` + `series:`), or the bound collection (`limit:` here is a rule, not a cut). */
    const chartRows = (): { rows: Row[]; wide?: ChartLive["wide"] } => {
      if (!wideOn) {
        const { limit: _rule, ...props } = n.props
        return { rows: (n.bind ? r.rows({ ...n, props }) : []) as Row[] }
      }
      const names = { x: fieldProp(n, "x") ?? "label", y: fieldProp(n, "y") ?? "value", color: "series" }
      const w = wideRows(listOf(r.prop(n, ctx, "labels")), r.prop(n, ctx, "series"), names)
      // a lone series keeps its name for the tooltip (Switch's hover tip names it), though it takes no color
      const lone = w.count === 1 ? String(w.rows[0]?.[names.color] ?? "") : ""
      return { rows: w.rows, wide: { x: names.x, y: names.y, color: w.count > 1 ? names.color : undefined, ...(lone && !/^Series \d+$/.test(lone) ? { named: true } : {}) } }
    }
    const draw = () => {
      const { rows, wide } = chartRows()
      const values = rows.map((row, i) => ({ ...row, __i: i }))
      const label = r.label(n, ctx, "")
      if (!rows.length) {
        handle?.destroy()
        handle = null
        host.replaceChildren()
        el.dataset.state = "empty"
        el.setAttribute("aria-label", `${label || CHART_NAMES[type]}: no data`)
        say(type === "sparkline" ? undefined : n.bind || wideOn ? "No data yet" : `Bind rows: ${type} @rows`)
        rep?.ok()
        return
      }
      const built = chartSpec(type, n, rows, r.colors(), height, { ...liveProps(), wide })
      if (!built.spec) {
        handle?.destroy()
        handle = null
        host.replaceChildren()
        el.dataset.state = "error"
        say(built.missing)
        // a half-written line isn't an error yet
        if (!n.partial && built.missing) rep?.fail(built.missing)
        return
      }
      say()
      const points = wide ? new Set(rows.map((row) => row[wide.x])).size : rows.length
      el.setAttribute("aria-label", `${label ? `${label}: ` : ""}${built.spec.description}, ${points} ${points === 1 ? "point" : "points"}`)
      // the house sans for axes and legends (the page's body font may be anything)
      const font = getComputedStyle(r.el).fontFamily
      built.spec.config = { font, ...(built.spec.config ?? {}) }
      const specText = JSON.stringify(built.spec)
      // only the rows changed: the view takes the new data in place (a remount per change, under logic
      // that sets rows often, would never finish drawing)
      if (handle && specText === shownSpec) return handle.update(values)
      el.dataset.state = "pending"
      handle?.destroy()
      shownSpec = specText
      const target = h("div", "jot-dchart-canvas")
      host.replaceChildren(target)
      handle = mountChart(target, specText, values, type === "heatmap" ? 140 : height, (s) => {
        el.dataset.state = s.ok ? "ok" : "error"
        if (s.ok) rep?.ok()
        else {
          say(s.message)
          rep?.fail(s.message ?? "the chart failed")
        }
      })
    }
    r.watch(el, () => {
      const deps = [
        n.bind ? r.store.get(n.bind) : null,
        evalValue(n.props.filter, { state: r.store.values }),
        wideOn ? r.prop(n, ctx, "labels") : null,
        wideOn ? r.prop(n, ctx, "series") : null,
        JSON.stringify(liveProps()),
      ]
      if (deps.every((d, i) => d === last[i]) && last.length) return
      last = deps
      checkAbsent()
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(draw)
    })
    return { el }
  },
})

// ================================================================== media

const clock = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  const hr = Math.floor(m / 60)
  return hr ? `${hr}:${String(m % 60).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`
}
const safeUrl = (u: string) => (/^\s*javascript:/i.test(u) ? "" : u)

/** A url on a line that's still streaming may be half written: load it once the line has settled. */
function settle(n: IRNode, cleanups: (() => void)[], load: () => void) {
  if (!n.partial) return load()
  const t = setTimeout(load, 700)
  cleanups.push(() => clearTimeout(t))
}

registerComponent("video", {
  build({ n, ctx, r, cleanups }) {
    const el = h("figure", "jot-video")
    const v = h("video", "jot-video-el")
    v.controls = true
    v.playsInline = true
    v.preload = "metadata"
    const opts = new Set(n.options ?? [])
    if (opts.has("muted") || n.props.muted === true) v.muted = true
    if (opts.has("loop") || n.props.loop === true) v.loop = true
    if (opts.has("autoplay") || n.props.autoplay === true) {
      v.autoplay = true
      v.muted = true
    }
    v.setAttribute("aria-label", r.ariaName({ ...n, id: undefined }, ctx) === "video" ? "Video" : r.ariaName({ ...n, id: undefined }, ctx))
    const fail = h("div", "jot-media-fail")
    fail.hidden = true
    const failText = h("span", undefined, "This video can't be played")
    fail.append(icon("film", 20), failText)
    el.append(v, fail)
    // a finished line with no src is the video's error (the agent hears it like a failed block)
    const noSrc = deferredReporter(
      n.partial
        ? null
        : componentReporter(r, n, ctx, cleanups, (m) => {
            failText.textContent = m ? "No video source" : "This video can't be played"
            fail.hidden = !m
          }),
      cleanups,
    )
    r.watch(v, () => {
      const src = safeUrl(String(evalValue(n.props.src ?? n.value, r.scope(ctx)) ?? ""))
      const poster = safeUrl(String(evalValue(n.props.poster, r.scope(ctx)) ?? ""))
      if (poster && v.getAttribute("poster") !== poster) settle(n, cleanups, () => (v.poster = poster))
      const bound = isExpr(n.props.src ?? n.value)
      if (!src) noSrc.fail(`the video has no src: give it src:"https://.../clip.mp4"${bound ? " (its value is empty)" : ""}`, !bound)
      else noSrc.clear()
      if (src && v.getAttribute("src") !== src)
        settle(n, cleanups, () => {
          fail.hidden = true
          v.src = src
        })
      const cc = evalValue(n.props.captions, r.scope(ctx))
      if (cc && !v.querySelector("track")) {
        const tr = h("track")
        tr.kind = "captions"
        tr.label = "Captions"
        tr.srclang = String(n.props.lang ?? "en")
        tr.src = safeUrl(String(cc))
        tr.default = true
        v.append(tr)
      }
    })
    v.addEventListener("error", () => (fail.hidden = false))
    for (const ev of ["play", "pause", "ended"] as const) v.addEventListener(ev, () => void r.fire(n, ctx, Math.round(v.currentTime * 10) / 10, ev))
    if (n.text) {
      const cap = h("figcaption", "jot-media-caption")
      const t = h("span", "jot-media-title")
      r.text(t, { ...n, value: undefined }, ctx)
      cap.append(t)
      if (n.props.sub) {
        const s = h("span", "jot-media-sub")
        r.bindSub(s, n, ctx)
        cap.append(s)
      }
      el.append(cap)
    }
    return { el }
  },
})

registerComponent("audio", {
  build({ n, ctx, r, cleanups }) {
    const el = h("div", "jot-audio")
    el.setAttribute("role", "group")
    const name = r.label(n, ctx, "Audio")
    el.setAttribute("aria-label", name)
    const a = h("audio")
    a.preload = "metadata"
    if (n.options?.includes("loop")) a.loop = true
    const play = btn(undefined, { icon: "play", cls: "jot-audio-play", aria: "Play" })
    play.setAttribute("aria-label", "Play")
    const mute = btn(undefined, { cls: "jot-audio-mute jot-btn-icon", aria: "Mute" })
    mute.setAttribute("aria-label", "Mute")
    mute.setAttribute("aria-pressed", "false")
    mute.append(icon("volume", 16))
    const main = h("div", "jot-audio-main")
    const head = h("div", "jot-audio-head")
    const t = h("span", "jot-audio-title")
    if (n.text) r.text(t, { ...n, value: undefined }, ctx)
    head.append(t)
    if (n.props.sub) {
      const s = h("span", "jot-audio-sub")
      r.bindSub(s, n, ctx)
      head.append(s)
    }
    const time = h("span", "jot-audio-time", "0:00")
    head.append(time)
    const seek = h("ui-slider", "jot-audio-seek")
    seek.setAttribute("min", "0")
    seek.setAttribute("max", "1")
    seek.setAttribute("step", "0.1")
    seek.setAttribute("default-value", "0")
    seek.innerHTML = `<ui-slider-control><ui-slider-track><ui-slider-indicator></ui-slider-indicator><ui-slider-thumb aria-label="Seek"></ui-slider-thumb></ui-slider-track></ui-slider-control>`
    ;(seek as any).format = (s: number) => `${clock(s)} of ${clock(a.duration)}`
    main.append(head, seek)
    el.append(withTooltip(play, "Play"), main, withTooltip(mute, "Mute"), a)
    const fail = h("span", "jot-media-fail-inline", "Can't play this file")
    fail.hidden = true
    head.append(fail)

    let scrubbing = false
    const setIcon = () => {
      const playing = !a.paused
      play.replaceChildren(icon(playing ? "pause" : "play", 16))
      play.setAttribute("aria-label", playing ? "Pause" : "Play")
      const tip = play.closest("ui-tooltip")?.querySelector("ui-tooltip-content")
      if (tip) tip.textContent = playing ? "Pause" : "Play"
      el.toggleAttribute("data-playing", playing)
    }
    let writing = false
    const paintTime = () => {
      const s = Number.isFinite(a.duration) ? `${clock(a.currentTime)} / ${clock(a.duration)}` : clock(a.currentTime)
      if (time.textContent !== s) time.textContent = s
      if (scrubbing || Math.abs(Number((seek as any).value) - a.currentTime) < 0.05) return
      writing = true
      try {
        ;(seek as any).value = a.currentTime
      } finally {
        writing = false
      }
    }
    play.addEventListener("click", () => {
      if (a.paused) void a.play().catch(() => (fail.hidden = false))
      else a.pause()
    })
    mute.addEventListener("click", () => {
      a.muted = !a.muted
      mute.setAttribute("aria-pressed", String(a.muted))
      mute.setAttribute("aria-label", a.muted ? "Unmute" : "Mute")
      mute.replaceChildren(icon(a.muted ? "muted" : "volume", 16))
      const tip = mute.closest("ui-tooltip")?.querySelector("ui-tooltip-content")
      if (tip) tip.textContent = a.muted ? "Unmute" : "Mute"
    })
    seek.addEventListener("pointerdown", () => (scrubbing = true))
    const endScrub = () => (scrubbing = false)
    window.addEventListener("pointerup", endScrub)
    cleanups.push(() => window.removeEventListener("pointerup", endScrub))
    seek.addEventListener("valuechange", (e) => {
      if (writing) return
      const v = Number((e as CustomEvent).detail?.value)
      if (Number.isFinite(v) && Math.abs(a.currentTime - v) > 0.05) {
        a.currentTime = v
        void r.fire(n, ctx, v, "seek")
      }
      paintTime()
    })
    a.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(a.duration)) seek.setAttribute("max", String(a.duration))
      paintTime()
    })
    a.addEventListener("timeupdate", paintTime)
    a.addEventListener("error", () => (fail.hidden = false))
    for (const ev of ["play", "pause", "ended"] as const)
      a.addEventListener(ev, () => {
        setIcon()
        void r.fire(n, ctx, Math.round(a.currentTime * 10) / 10, ev)
      })
    r.watch(a, () => {
      const src = safeUrl(String(evalValue(n.props.src ?? n.value, r.scope(ctx)) ?? ""))
      if (src && a.getAttribute("src") !== src)
        settle(n, cleanups, () => {
          fail.hidden = true
          a.src = src
        })
    })
    cleanups.push(() => a.pause())
    return { el }
  },
})

// ================================================================== empty, avatars, kv

registerComponent("empty", {
  build({ n, ctx, r }) {
    const el = h("div", "jot-empty")
    el.setAttribute("role", "status")
    const ic = h("div", "jot-empty-icon")
    const name = n.props.icon !== undefined ? String(evalValue(n.props.icon, r.scope(ctx)) ?? "") : ""
    ic.append(name ? icon(name, 22) : icon("inbox", 22))
    const t = h("div", "jot-empty-title")
    r.text(t, { ...n, value: undefined }, ctx, "Nothing here yet")
    el.append(ic, t)
    if (n.props.sub) {
      const s = h("p", "jot-empty-sub")
      r.bindSub(s, n, ctx)
      el.append(s)
    }
    const host = h("div", "jot-empty-actions")
    el.append(host)
    return { el, host }
  },
})

const PHOTO_FIELDS = ["avatar", "photo", "image", "img", "src", "picture"]
const NAME_FIELDS = ["name", "title", "label", "initials", "email"]
registerComponent("avatars", {
  build({ n, ctx, r }) {
    const el = h("div", "jot-avatars")
    el.setAttribute("role", "group")
    let last: unknown
    r.watch(el, () => {
      const rows = (n.bind ? r.rows(n) : []) as Row[]
      const max = Math.max(1, Number(evalValue(n.props.max, r.scope(ctx)) ?? 5) || 5)
      const deps = [rows, max]
      if (JSON.stringify(deps.map((d) => (Array.isArray(d) ? d.length + JSON.stringify(d).length : d))) === last && el.childElementCount) return
      last = JSON.stringify(deps.map((d) => (Array.isArray(d) ? d.length + JSON.stringify(d).length : d)))
      const people = rows.map((row) => {
        const scope = { state: r.store.values, item: row }
        const photo = String(evalValue(n.props.src, scope) ?? PHOTO_FIELDS.map((f) => row?.[f]).find((v) => typeof v === "string" && v) ?? "")
        const nm = String(evalValue(n.props.name ?? n.value, scope) ?? NAME_FIELDS.map((f) => row?.[f]).find((v) => typeof v === "string" && v) ?? "")
        return { photo, name: nm }
      })
      const shown = people.length > max ? people.slice(0, max - 1) : people
      const extra = people.length - shown.length
      const kids: HTMLElement[] = shown.map((p, i) => {
        const a = h("span", "jot-avatar jot-avatars-item")
        a.setAttribute("aria-hidden", "true")
        // the first sits on top, so each avatar's initials stay clear of the next
        a.style.zIndex = String(shown.length + 1 - i)
        if (p.name) a.title = p.name
        if (/^(https?:|data:|\/)/.test(p.photo)) {
          const img = h("img")
          img.src = p.photo
          img.alt = ""
          img.onerror = () => {
            img.remove()
            a.textContent = initials(p.name)
          }
          a.append(img)
        } else a.textContent = p.photo && [...p.photo].length <= 2 ? p.photo : initials(p.name)
        return a
      })
      if (extra > 0) {
        const more = h("span", "jot-avatar jot-avatars-item jot-avatars-more", `+${extra}`)
        more.setAttribute("aria-hidden", "true")
        more.title = people.slice(shown.length).map((p) => p.name).join(", ")
        kids.push(more)
      }
      el.replaceChildren(...kids)
      const names = shown.map((p) => p.name).filter(Boolean)
      const lead = r.label(n, ctx, "")
      el.setAttribute(
        "aria-label",
        people.length
          ? `${lead ? `${lead}: ` : ""}${names.join(", ")}${extra ? ` and ${extra} more` : ""}`
          : `${lead || "People"}: nobody yet`,
      )
    })
    return { el }
  },
})
const initials = (s: string) =>
  s
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "?"

/** Over rows, a label the item doesn't write itself comes from the row (`item ^label ^value` keeps only its last `^field`). */
const KV_LABELS = ["label", "name", "key", "title", "field"]
type KvRec = { sig: string; el: HTMLElement; host: HTMLElement; stop: (() => void)[] }

/** One `item` of a kv as a row: its label, its value (formatted, live), its children after the value, `alert:` marked. */
function kvRow(r: WebRenderer, c: IRNode, ctx: Ctx, sig: string, overRows: boolean): KvRec {
  const stop: (() => void)[] = []
  const watch = (el: Element, fn: () => void) => r.watch(el, fn, stop)
  const scope = () => r.scope(ctx)
  const say = (v: unknown) => (v === undefined || v === null ? "" : typeof v === "string" ? v : fmt(v))
  const put = (el: HTMLElement, text: string) => {
    if (el.textContent !== text) el.textContent = text
  }
  const row = h("div", `jot-kv-row k-${cssKey(c.key)}`)
  const dt = h("dt", "jot-kv-key")
  const label = h("span", "jot-kv-label")
  if (c.text) watch(label, () => put(label, say(evalExpr(c.text!, scope()))))
  else if (overRows)
    watch(label, () => {
      const item = ctx.item?.()
      put(label, say(KV_LABELS.map((f) => item?.[f]).find((v) => v !== undefined && v !== null && v !== "")))
    })
  else label.textContent = c.type === "item" ? "" : c.type
  dt.append(label)
  if (c.props.icon !== undefined) {
    let name: unknown
    watch(dt, () => {
      const next = r.prop(c, ctx, "icon")
      if (name === next) return
      name = next
      dt.replaceChildren(...(name ? [icon(String(name), 14), label] : [label]))
    })
  }
  wireItem(r, row, c, ctx, label)
  const dd = h("dd", "jot-kv-value")
  const val = h("span", "jot-kv-text")
  // `fmt:` (and `prefix:`/`suffix:`) on an item formats its value: `item "Tax" #tax fmt:usd`; any of them may come from data
  const shownBy = c.props.sub ?? c.value ?? (c.id ? ({ k: "state", id: c.id } as const) : undefined)
  const formatted = c.props.fmt !== undefined || c.props.prefix !== undefined || c.props.suffix !== undefined
  if (shownBy !== undefined)
    watch(val, () => {
      const sc = scope()
      const v = evalValue(shownBy, sc)
      put(val, formatted ? `${say(evalValue(c.props.prefix, sc))}${formattedWords(shownBy, sc, formatsOf(evalValue(c.props.fmt, sc)))}${say(evalValue(c.props.suffix, sc))}` : say(v))
    })
  else if (c.options?.length) val.textContent = c.options.join(" ")
  const host = h("span", "jot-kv-host")
  dd.append(val, host)
  // `alert:^late`: the value inked red, a warning mark before it that says "alert" (only there while it's true)
  if (c.props.alert !== undefined) {
    const mark = h("span", "jot-kv-alert")
    mark.append(icon("warning", 14), h("span", "jot-kv-sr", "alert: "))
    watch(row, () => {
      const v = evalValue(c.props.alert, scope())
      const on = Array.isArray(v) ? v.length > 0 : !!v
      row.toggleAttribute("data-alert", on)
      dd.toggleAttribute("data-alert", on)
      if (on && mark.parentNode !== dd) dd.prepend(mark)
      else if (!on) mark.remove()
    })
  }
  r.applyBaseStyle(dd, c, ctx)
  row.append(dt, dd)
  return { sig, el: row, host, stop }
}

registerComponent("kv", {
  build({ n, ctx, r }) {
    const el = h("dl", "jot-kv")
    if (n.text) el.setAttribute("aria-label", r.label(n, ctx))
    return { el }
  },
  reconcile({ entry, n, ctx, r }) {
    const d = entry.data!
    let cache = d.rows as Map<string, KvRec> | undefined
    if (!cache) {
      const made = (cache = new Map<string, KvRec>())
      d.rows = made
      entry.cleanups.push(() => {
        for (const rec of made.values()) rec.stop.forEach((f) => f())
        made.clear()
      })
    }
    const rows = cache
    const draw = () => {
      const node = entry.node
      const items = node.children.filter((c) => c.type !== "data" && c.type !== "def")
      // over `@rows` each row repeats the items (an object is one row); else they're drawn once
      const groups = node.bind ? r.itemsOf(node, ctx).map((g) => ({ key: `${g.key}/`, ctx: g.ctx })) : [{ key: "", ctx }]
      const els: HTMLElement[] = []
      const live = new Set<string>()
      for (const g of groups)
        for (const c of items) {
          if (!visible(r, c, g.ctx)) continue
          const key = g.key + c.key
          live.add(key)
          const sig = JSON.stringify({ ...c, children: c.children.map((x) => x.key) })
          let rec = rows.get(key)
          if (!rec || rec.sig !== sig) {
            rec?.stop.forEach((f) => f())
            rec = kvRow(r, c, g.ctx, sig, !!node.bind)
            rows.set(key, rec)
          }
          r.reconcile(rec.host, c.children, g.ctx)
          els.push(rec.el)
        }
      r.place(entry.el, els)
      for (const [k, rec] of rows)
        if (!live.has(k)) {
          rec.stop.forEach((f) => f())
          rows.delete(k)
        }
    }
    draw()
    // rows that come, go or move redraw it (a row's own fields update in place)
    if (!d.watching && rowsKey(n, r) !== null) {
      d.watching = true
      let last = rowsKey(n, r)
      r.watch(entry.el, () => {
        const now = rowsKey(entry.node, r)
        if (now === last) return
        last = now
        draw()
      })
    }
  },
})
