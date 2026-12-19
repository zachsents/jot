const columns = [
  {
    id: "select",
    header: ({ table }) => (
      <Checkbox
        checked={table.getIsAllRowsSelected() || (table.getIsSomeRowsSelected() && "indeterminate")}
        onCheckedChange={(v) => table.toggleAllRowsSelected(!!v)}
        aria-label="Select all rows"
      />
    ),
    cell: ({ row }) => <Checkbox checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(!!v)} aria-label="Select row" />,
    enableSorting: false,
  },
  { accessorKey: "id", header: "Order", cell: ({ getValue }) => <span className="font-mono">{getValue()}</span> },
  {
    accessorKey: "customer",
    header: "Customer",
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="font-medium">{row.original.customer}</span>
        <span className="text-sm text-muted-foreground">{row.original.email}</span>
      </div>
    ),
  },
  { accessorKey: "date", header: "Date" },
  { accessorKey: "total", header: "Total", meta: { align: "right" }, cell: ({ getValue }) => <span className="font-mono">${getValue().toLocaleString()}</span> },
  { accessorKey: "status", header: "Status", cell: ({ row }) => <Badge tone={row.original.tone}>{row.original.status}</Badge> },
]

export default function Orders({ orders, onAction, approve }) {
  const [sorting, setSorting] = useState([])
  const [query, setQuery] = useState("")
  const [rowSelection, setRowSelection] = useState({})
  const [pending, setPending] = useState(false)
  const table = useReactTable({
    data: orders,
    columns,
    state: { sorting, globalFilter: query, rowSelection },
    getRowId: (o) => o.id,
    onSortingChange: setSorting,
    onGlobalFilterChange: setQuery,
    onRowSelectionChange: (s) => {
      setRowSelection(s)
      onAction("select", Object.keys(typeof s === "function" ? s(rowSelection) : s))
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  })
  const picked = Object.keys(rowSelection)
  const shown = table.getRowModel().rows.length
  const refund = async () => {
    if (pending) return
    setPending(true)
    await approve("refund", { picked })
    setPending(false)
  }
  return (
    <Card style={{ width: 820 }}>
      <CardHeader>
        <CardTitle>Orders, last 7 days</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex gap-2">
          <Input placeholder="Search orders…" aria-label="Search orders…" value={query} onChange={(e) => setQuery(e.target.value)} className="grow" />
          <Button variant="destructive" onClick={refund} disabled={pending}>
            <Minus /> Refund selected
          </Button>
        </div>
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((g) => (
              <TableRow key={g.id}>
                {g.headers.map((h) => (
                  <TableHead
                    key={h.id}
                    aria-sort={h.column.getIsSorted() ? (h.column.getIsSorted() === "asc" ? "ascending" : "descending") : undefined}
                    className={h.column.columnDef.meta?.align === "right" ? "text-right" : ""}
                  >
                    {h.column.getCanSort() ? (
                      <Button variant="ghost" size="sm" onClick={h.column.getToggleSortingHandler()}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        <ArrowUpDown />
                      </Button>
                    ) : (
                      flexRender(h.column.columnDef.header, h.getContext())
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {shown ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"} aria-selected={row.getIsSelected()}>
                  {row.getVisibleCells().map((c) => (
                    <TableCell key={c.id} className={c.column.columnDef.meta?.align === "right" ? "text-right" : ""}>
                      {flexRender(c.column.columnDef.cell, c.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length}>No rows match “{query}”</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <p className="text-right text-sm text-muted-foreground" aria-live="polite">
          {query && shown !== orders.length ? `${shown} of ${orders.length} rows` : `${shown} rows`}
          {picked.length ? ` · ${picked.length} selected` : ""}
        </p>
      </CardContent>
    </Card>
  )
}
