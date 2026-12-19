export default function Chat({ messages: initial, onAction, approve }) {
  const [messages, setMessages] = useState(initial)
  const [draft, setDraft] = useState("")
  const { scrollRef, contentRef, isAtBottom, scrollToBottom } = useStickToBottom()
  const send = () => {
    onAction("send", draft)
    if (!draft.trim()) return
    setMessages((ms) => [...ms, { id: crypto.randomUUID(), name: "You", time: "now", text: draft }])
    setDraft("")
  }
  const remove = async (m) => {
    if (await approve("delete", m)) setMessages((ms) => ms.filter((x) => x.id !== m.id))
  }
  return (
    <Card className="w-[440px]">
      <CardHeader><CardTitle># design</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="relative">
          <div ref={scrollRef} role="log" className="h-[340px] overflow-y-auto rounded-md border">
            <div ref={contentRef}>
              {messages.map((m) => (
                <div key={m.id} className="flex items-start gap-3 border-b p-3">
                  <Avatar><AvatarFallback>{m.name.split(" ").map((w) => w[0]).join("")}</AvatarFallback></Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex gap-2">
                      <span className="text-sm font-semibold">{m.name}</span>
                      <span className="text-xs text-muted-foreground">{m.time}</span>
                    </div>
                    <p className="break-words">{m.text}</p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="icon" aria-label="Message actions"><MoreHorizontal /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuItem onSelect={() => onAction("copy", m)}><Copy />Copy</DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive" onSelect={() => remove(m)}><Trash2 />Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ))}
            </div>
          </div>
          {!isAtBottom && (
            <Button size="sm" variant="secondary" className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full" onClick={() => scrollToBottom()}>
              <ChevronDown />Jump to latest
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Input placeholder="Message #design" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && send()} />
          <Button onClick={send}><Send />Send</Button>
        </div>
      </CardContent>
    </Card>
  )
}
