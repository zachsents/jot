const columns = [["todo", "To do"], ["doing", "Doing"], ["done", "Done"]]

function SortableCard({ card }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: card.id })
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} {...attributes} {...listeners}
      className={cn("flex items-center gap-2 rounded-md border bg-card p-3", isDragging && "shadow-lg")}>
      <span className="flex-1">{card.title}</span>
      <Badge variant={card.tone}>{card.tag}</Badge>
    </li>
  )
}

function Column({ id, title, cards, children }) {
  const { setNodeRef } = useDroppable({ id })
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>{title}</CardTitle>
        <Badge variant="secondary">{cards.length}</Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <SortableContext id={id} items={cards} strategy={verticalListSortingStrategy}>
          <ul ref={setNodeRef} aria-label={title} className="flex min-h-16 flex-col gap-2">
            {cards.map((c) => <SortableCard key={c.id} card={c} />)}
          </ul>
        </SortableContext>
        {children}
      </CardContent>
    </Card>
  )
}

export default function Board({ todo, doing, done, onAction }) {
  const [board, setBoard] = useState({ todo, doing, done })
  const [draft, setDraft] = useState("")
  const start = useRef(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 3 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const columnOf = (id, b = board) => (id in b ? id : Object.keys(b).find((k) => b[k].some((c) => c.id === id)))
  const onDragOver = ({ active, over }) => {
    const from = columnOf(active.id)
    const to = over && columnOf(over.id)
    if (!to || from === to) return
    setBoard((b) => {
      const card = b[from].find((c) => c.id === active.id)
      const at = b[to].findIndex((c) => c.id === over.id)
      const next = [...b[to]]
      next.splice(at < 0 ? next.length : at, 0, card)
      return { ...b, [from]: b[from].filter((c) => c.id !== active.id), [to]: next }
    })
  }
  const onDragEnd = ({ active, over }) => {
    const col = columnOf(active.id)
    let cards = board[col]
    if (over && columnOf(over.id) === col) {
      cards = arrayMove(cards, cards.findIndex((c) => c.id === active.id), Math.max(0, cards.findIndex((c) => c.id === over.id)))
      setBoard((b) => ({ ...b, [col]: cards }))
    }
    const index = cards.findIndex((c) => c.id === active.id)
    onAction("move", { item: cards[index], from: columnOf(active.id, start.current), to: col, index })
  }
  const add = () => {
    if (!draft.trim()) return
    setBoard((b) => ({ ...b, todo: [...b.todo, { id: crypto.randomUUID(), title: draft.trim(), tag: "new", tone: "neutral" }] }))
    setDraft("")
    onAction("add", draft)
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={() => (start.current = board)}
      onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => setBoard(start.current)}>
      <div className="grid w-[780px] grid-cols-3 gap-3">
        {columns.map(([id, title]) => (
          <Column key={id} id={id} title={title} cards={board[id]}>
            {id === "todo" && <Input placeholder="Add a card…" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />}
          </Column>
        ))}
      </div>
    </DndContext>
  )
}
