const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`

function QueueItem({ track }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: track.id })
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} {...attributes} {...listeners} className="flex items-center gap-2 border-b p-2">
      <GripVertical className="size-4 text-muted-foreground" />
      <Avatar><AvatarImage src={track.art} alt="" /></Avatar>
      <div className="flex-1">
        <div>{track.title}</div>
        <div className="text-sm text-muted-foreground">{track.artist}</div>
      </div>
      <span className="font-mono text-sm text-muted-foreground">{track.time}</span>
    </li>
  )
}

export default function Player({ queue: tracks, onAction }) {
  const [now, setNow] = useState(tracks[0])
  const [queue, setQueue] = useState(tracks.slice(1))
  const [played, setPlayed] = useState([])
  const [pos, setPos] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [volume, setVolume] = useState(70)
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const load = (t) => { setNow(t); setPos(0) }
  const next = () => {
    if (!queue.length) return setPlaying(false)
    setPlayed((p) => [...p, now])
    load(queue[0])
    setQueue(queue.slice(1))
  }
  const prev = () => {
    if (pos > 2 || !played.length) return setPos(0)
    setQueue([now, ...queue])
    load(played.at(-1))
    setPlayed(played.slice(0, -1))
  }
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => (pos >= 100 ? next() : setPos((p) => Math.min(100, p + 100 / now.length))), 1000)
    return () => clearInterval(id)
  }, [playing, pos, now, queue])
  const reorder = ({ active, over }) => {
    if (!over || active.id === over.id) return
    const q = arrayMove(queue, queue.findIndex((t) => t.id === active.id), queue.findIndex((t) => t.id === over.id))
    setQueue(q)
    onAction("reorder", q)
  }
  return (
    <Card className="w-[380px]">
      <CardContent className="flex flex-col gap-4 pt-6">
        <div className="flex items-center gap-3">
          <img src={now.art} alt="Album art" className="size-22 rounded-md object-cover" />
          <div>
            <div className="text-xs text-muted-foreground">Now playing</div>
            <h3 className="text-lg font-semibold">{now.title}</h3>
            <div className="text-muted-foreground">{now.artist}</div>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Slider aria-label="Seek" min={0} max={100} step={0.1} value={[pos]} onValueChange={([v]) => setPos(v)} />
          <div className="flex justify-between font-mono text-xs text-muted-foreground">
            <span>{clock((pos / 100) * now.length)}</span>
            <span>-{clock(now.length - (pos / 100) * now.length)}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Previous" onClick={() => { prev(); onAction("prev") }}><SkipBack /></Button>
          <Toggle variant="outline" aria-label="Play" pressed={playing} onPressedChange={(v) => { setPlaying(v); onAction("play", v) }}>
            {playing ? <Pause /> : <Play />}
          </Toggle>
          <Button variant="outline" size="icon" aria-label="Next" onClick={() => { next(); onAction("next") }}><SkipForward /></Button>
          <Slider aria-label="Volume" className="ml-auto w-30" min={0} max={100} value={[volume]} onValueChange={([v]) => setVolume(v)} />
        </div>
        <h4 className="text-sm font-semibold">Up next</h4>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={reorder}>
          <SortableContext items={queue} strategy={verticalListSortingStrategy}>
            <ul className="rounded-md border">{queue.map((t) => <QueueItem key={t.id} track={t} />)}</ul>
          </SortableContext>
        </DndContext>
      </CardContent>
    </Card>
  )
}
