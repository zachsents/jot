export default function FileBrowser({ files, onAction, approve }) {
  const [data, setData] = useState(files)
  const [picked, setPicked] = useState([])
  const tree = useRef(null)
  const typed = useRef({ q: "", timer: 0 })
  const map = (xs, f) => xs.flatMap((x) => f(x.children ? { ...x, children: map(x.children, f) } : x))
  const newFolder = () => {
    const id = "f" + Date.now()
    setData((d) => [...d, { id, name: "Untitled folder", kind: "Folder", size: "0 KB", modified: "Now", children: [] }])
    onAction("new_folder")
    setTimeout(() => tree.current.select(id))
  }
  const rename = ({ id, name }) => {
    setData((d) => map(d, (x) => (x.id === id ? [{ ...x, name }] : [x])))
    onAction("rename", name)
  }
  const remove = async () => {
    const ids = picked.map((p) => p.id)
    if (!(await approve("delete", ids))) return
    setData((d) => map(d, (x) => (ids.includes(x.id) ? [] : [x])))
    setPicked([])
  }
  const typeahead = (e) => {
    if (e.key.length !== 1 || e.metaKey || e.ctrlKey || e.target.tagName === "INPUT") return
    const t = typed.current
    clearTimeout(t.timer)
    t.q += e.key.toLowerCase()
    t.timer = setTimeout(() => (t.q = ""), 700)
    const nodes = tree.current.visibleNodes
    const at = tree.current.focusedNode?.rowIndex ?? -1
    const hit = [...nodes.slice(at + 1), ...nodes.slice(0, at + 1)].find((n) => n.data.name.toLowerCase().startsWith(t.q))
    if (hit) { e.preventDefault(); hit.focus() }
  }
  return (
    <Card className="w-[620px]">
      <CardHeader><CardTitle>Project</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Toolbar aria-label="File actions" className="flex gap-1 rounded-md border p-1">
          <ToolbarButton asChild><Button variant="ghost" onClick={newFolder}><Plus />New folder</Button></ToolbarButton>
          <ToolbarButton asChild><Button variant="ghost" disabled={picked.length !== 1} onClick={() => tree.current.get(picked[0].id).edit()}><Pencil />Rename</Button></ToolbarButton>
          <ToolbarButton asChild><Button variant="ghost" disabled={!picked.length} onClick={remove}><Trash2 />Delete</Button></ToolbarButton>
        </Toolbar>
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-md border p-1" onKeyDownCapture={typeahead}>
            <Tree ref={tree} data={data} idAccessor="id" childrenAccessor="children" openByDefault={false} initialOpenState={{ src: true }}
              width="100%" height={300} rowHeight={30} aria-label="Files" onRename={rename} onSelect={(nodes) => setPicked(nodes.map((n) => n.data))}>
              {({ node, style, dragHandle }) => (
                <div ref={dragHandle} style={style} className={cn("flex items-center gap-2 rounded px-2", node.isSelected && "bg-accent text-accent-foreground")} onClick={() => node.isInternal && node.toggle()}>
                  {node.isInternal ? <ChevronRight className={cn("size-4 transition-transform", node.isOpen && "rotate-90")} /> : <FileIcon className="size-4 text-muted-foreground" />}
                  {node.isEditing ? (
                    <Input autoFocus defaultValue={node.data.name} className="h-6" onFocus={(e) => e.target.select()}
                      onKeyDown={(e) => { if (e.key === "Enter") node.submit(e.currentTarget.value.trim() || node.data.name); if (e.key === "Escape") node.reset() }} />
                  ) : <span>{node.data.name}</span>}
                </div>
              )}
            </Tree>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="font-semibold">Details</h3>
            <p className="text-sm text-muted-foreground">{picked.length ? `${picked.length} selected` : "Nothing selected"}</p>
            <ul className="divide-y rounded-md border">
              {picked.map((f) => (
                <li key={f.id} className="p-2">
                  <div className="font-medium">{f.name}</div>
                  <div className="text-xs text-muted-foreground">{f.kind} · {f.size} · {f.modified}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
