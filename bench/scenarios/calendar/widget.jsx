const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

export default function TeamCalendar({ events: initial, approve }) {
  const [events, setEvents] = useState(initial)
  const [day, setDay] = useState("2026-12-18")
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [at, setAt] = useState("09:00")
  const [pending, setPending] = useState(false)
  const add = async () => {
    setPending(true)
    const ok = await approve("add", { day, name, at })
    setPending(false)
    if (!ok) return
    setEvents([...events, { id: crypto.randomUUID(), date: day, time: at, title: name, where: "" }])
    setName("")
    setOpen(false)
  }
  return (
    <Card style={{ width: 680 }}>
      <CardHeader>
        <CardTitle>Team calendar</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-[auto_1fr] gap-4">
        <Calendar mode="single" required selected={new Date(`${day}T00:00`)} onSelect={(d) => setDay(iso(d))} defaultMonth={new Date(`${day}T00:00`)} fixedWeeks />
        <div className="flex flex-col gap-3">
          <div className="flex items-center">
            <h2 className="grow text-lg font-semibold">{day}</h2>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">Add event</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>New event</DialogTitle>
                  <DialogDescription>On {day}</DialogDescription>
                </DialogHeader>
                <Input aria-label="Title" placeholder="Title" value={name} onChange={(e) => setName(e.target.value)} />
                <Label htmlFor="at">Starts</Label>
                <Input id="at" type="time" value={at} onChange={(e) => setAt(e.target.value)} />
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <Button onClick={add} disabled={pending}>Add</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
          <ul className="divide-y rounded-lg border">
            {events
              .filter((e) => e.date === day)
              .map((e) => (
                <li key={e.id} className="flex gap-3 p-3">
                  <span className="font-mono text-muted-foreground">{e.time}</span>
                  <div className="grow">
                    <p className="font-medium">{e.title}</p>
                    <p className="text-sm text-muted-foreground">{e.where}</p>
                  </div>
                </li>
              ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  )
}
