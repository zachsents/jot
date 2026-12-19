const wgsl = /* wgsl */ `
fn frag(uv: vec2f) -> vec4f {
  let g = u.growth / 15.0;
  let p = centered(uv);
  var col = palette(0.6 + 0.25 * uv.x - 0.15 * uv.y + 0.08 * u.time) * (0.08 + 0.3 * g * uv.x + 0.1 * uv.y);
  for (var i = 0.0; i < 4.0; i += 1.0) {
    let y = p.y + 0.6 - (0.3 + g) * 1.2 * uv.x - 0.1 * i + 0.05 * sin(p.x * 4.0 - u.time * (0.5 + 2.0 * g) + i * 1.7);
    col += palette(0.55 + 0.12 * i + 0.3 * g) * 0.01 / (abs(y) + 0.006) * (0.25 + g);
  }
  return vec4f(col, 1.0);
}`

const spec = {
  mark: { type: "line", point: true, interpolate: "monotone" },
  encoding: {
    x: { field: "month", type: "ordinal", title: null, axis: { labelAngle: 0, labelOverlap: true } },
    y: { field: "revenue", type: "quantitative", title: "Revenue ($)" },
    color: { field: "kind", type: "nominal", title: null, legend: { orient: "top" } },
    strokeDash: { field: "kind", type: "nominal", legend: null },
  },
  data: { name: "rows" },
}

const addMonths = (m, k) => {
  const [y, mo] = m.split("-").map(Number)
  const d = new Date(y, mo - 1 + k)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

const columns = [
  { accessorKey: "month", header: "Month", cell: ({ getValue }) => <span className="font-mono">{getValue()}</span> },
  { accessorKey: "revenue", header: "Revenue", cell: ({ getValue }) => <span className="block text-right font-mono">{getValue().toLocaleString()}</span> },
  { accessorKey: "kind", header: "Kind", cell: ({ row }) => <Badge variant={row.original.kind === "Projected" ? "default" : "secondary"}>{row.original.kind}</Badge> },
]

export default function GrowthModel({ actuals }) {
  const [growth, setGrowth] = useState(4)
  const [sorting, setSorting] = useState([])
  const forecast = useMemo(() => {
    const last = actuals[actuals.length - 1]
    const ahead = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, month: addMonths(last.month, i + 1), revenue: Math.round(last.revenue * (1 + growth / 100) ** (i + 1)), kind: "Projected" }))
    return [...actuals.map((a) => ({ ...a, kind: "Actual" })), ...ahead]
  }, [actuals, growth])
  const arr = `$${(forecast.slice(-12).reduce((t, r) => t + r.revenue, 0) / 1e6).toFixed(2)}M`
  const table = useReactTable({
    data: forecast,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getRowId: (r) => r.id,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })
  return (
    <Card style={{ width: 760 }}>
      <CardContent className="flex flex-col gap-3 pt-4">
        <ShaderCanvas wgsl={wgsl} uniforms={{ growth }} className="h-[180px] rounded-lg" />
        <div className="flex gap-4">
          <div className="grow">
            <h2 className="text-lg font-semibold">Growth model</h2>
            <p className="text-sm text-muted-foreground">Actuals for 2026, projected 12 months at the chosen rate</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Projected ARR</p>
            <p className="text-lg font-semibold">{arr}</p>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex justify-between">
            <Label htmlFor="growth">Monthly growth</Label>
            <span className="text-sm">{growth}%</span>
          </div>
          <Slider id="growth" min={0} max={15} step={0.5} value={[growth]} onValueChange={([v]) => setGrowth(v)} />
        </div>
        <VegaLite spec={spec} data={{ rows: forecast }} height={184} actions={false} style={{ width: "100%" }} />
        <div className="h-[240px] overflow-auto rounded-lg border">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((g) => (
                <TableRow key={g.id}>
                  {g.headers.map((h) => (
                    <TableHead key={h.id} aria-sort={h.column.getIsSorted() ? (h.column.getIsSorted() === "asc" ? "ascending" : "descending") : undefined}>
                      <Button variant="ghost" size="sm" onClick={h.column.getToggleSortingHandler()}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <ArrowUpDown />
                      </Button>
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((c) => (
                    <TableCell key={c.id}>{flexRender(c.column.columnDef.cell, c.getContext())}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
