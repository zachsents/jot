export default function Checklist({ todos: initial, onAction }) {
  const [todos, setTodos] = useState(initial)
  const [draft, setDraft] = useState("")
  const [help, setHelp] = useState(false)
  const left = todos.filter((t) => !t.done).length
  const add = () => {
    if (!draft) return
    setTodos([...todos, { id: crypto.randomUUID(), title: draft, done: false, tag: "new", tone: "accent" }])
    setDraft("")
    onAction("add")
  }
  return (
    <Card title="Launch checklist" style={{ width: 420 }}>
      <Row gap={2}>
        <Input placeholder="Add a task…" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} grow />
        <IconButton icon="plus" label="Add task" onClick={add} />
        <IconButton icon="help" label="Keyboard help" variant="ghost" onClick={() => setHelp(!help)} />
      </Row>
      <Popover open={help} onOpenChange={setHelp} side="bottom" dismissible>
        <Text size="sm">Space picks up · ↑↓ move · Space drops · Esc cancels · type to jump</Text>
      </Popover>
      <List items={todos} onReorder={setTodos} sortable typeahead roving itemClassName="data-[checked]:tone-muted">
        {(todo) => (
          <Row gap={2}>
            <Checkbox checked={todo.done} onCheckedChange={(done) => setTodos(todos.map((t) => (t.id === todo.id ? { ...t, done } : t)))} />
            <Text grow>{todo.title}</Text>
            <Badge tone={todo.tone}>{todo.tag}</Badge>
          </Row>
        )}
      </List>
      <Text size="sm" tone="muted">{left} left · drag, or Space then arrows</Text>
    </Card>
  )
}
