const FILTERS = { all: () => true, active: (t) => !t.done, done: (t) => t.done }

function TodoRow({ todo, onToggle }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: todo.id })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      className={cn("flex items-center gap-2 border-b px-3 py-2.5 last:border-0", isDragging && "relative z-10 bg-background shadow-lg", todo.done && "text-muted-foreground line-through")}
    >
      <GripVertical className="size-4 text-muted-foreground" />
      <Checkbox
        checked={todo.done}
        onCheckedChange={(done) => onToggle(todo.id, done)}
        aria-label={`done: ${todo.title}`}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <span className="grow">{todo.title}</span>
    </li>
  )
}

export default function Todos({ todos: initial, onAction, approve }) {
  const [todos, setTodos] = useState(initial)
  const [draft, setDraft] = useState("")
  const [filter, setFilter] = useState("all")
  const [pending, setPending] = useState(false)
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const left = todos.filter((t) => !t.done).length
  const shown = todos.filter(FILTERS[filter])

  const add = () => {
    const title = draft.trim()
    if (!title) return
    setTodos([...todos, { id: crypto.randomUUID(), title, done: false }])
    setDraft("")
    onAction("add", { title })
  }
  const toggle = (id, done) => setTodos(todos.map((t) => (t.id === id ? { ...t, done } : t)))
  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return
    const ids = todos.map((t) => t.id)
    const next = arrayMove(todos, ids.indexOf(active.id), ids.indexOf(over.id))
    setTodos(next)
    onAction("reorder", next.map((t) => t.id))
  }
  const clearDone = async () => {
    setPending(true)
    const ok = await approve("clear", { ids: todos.filter((t) => t.done).map((t) => t.id) })
    setPending(false)
    if (ok) setTodos(todos.filter((t) => !t.done))
  }

  return (
    <Card className="w-[420px]">
      <CardHeader>
        <CardTitle>Todos</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input placeholder="What needs doing?" aria-label="What needs doing?" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="icon" variant="outline" aria-label="Add todo" onClick={add}>
                <Plus />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Add todo</TooltipContent>
          </Tooltip>
        </div>
        <ToggleGroup type="single" variant="outline" aria-label="Filter" value={filter} onValueChange={(v) => v && setFilter(v)}>
          {Object.keys(FILTERS).map((f) => (
            <ToggleGroupItem key={f} value={f}>{f}</ToggleGroupItem>
          ))}
        </ToggleGroup>
        <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
          <SortableContext items={shown.map((t) => t.id)} strategy={verticalListSortingStrategy}>
            <ul className="rounded-md border" aria-label="Todos">
              {shown.map((todo) => (
                <TodoRow key={todo.id} todo={todo} onToggle={toggle} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">
            {left} left · {todos.length - left} done
          </span>
          <Button variant="ghost" disabled={pending || left === todos.length} onClick={clearDone}>
            Clear done
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
