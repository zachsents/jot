const DEFAULTS = { digest: true, mentions: true, news: false, lang: "English", theme: "system", scale: 100 }
const LANGUAGES = ["English", "Français", "Deutsch", "Español"]
const SWITCHES = [
  ["digest", "Weekly digest", "A summary every Monday"],
  ["mentions", "Mentions", "When someone mentions you"],
  ["news", "Product news"],
]

function Heading({ children, className = "" }) {
  return <h3 className={`text-xs font-medium uppercase tracking-wide text-muted-foreground ${className}`}>{children}</h3>
}

function DangerRow({ title, description, children }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="font-medium text-destructive">{title}</p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  )
}

export default function Settings({ onAction, approve }) {
  const [form, setForm] = useState(DEFAULTS)
  const [saved, setSaved] = useState(DEFAULTS)
  const [pending, setPending] = useState(null)
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))

  const confirm = async (name, then) => {
    setPending(name)
    const ok = await approve(name, form)
    setPending(null)
    if (ok) then?.()
  }

  return (
    <Card className="w-[460px]">
      <CardHeader>
        <CardTitle>Settings</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <section className="space-y-3">
          <Heading>Notifications</Heading>
          {SWITCHES.map(([key, label, description]) => (
            <div key={key} className="flex items-center justify-between gap-4">
              <Label htmlFor={key} className="flex flex-col items-start gap-0.5 font-normal">
                {label}
                {description && <span className="text-sm text-muted-foreground">{description}</span>}
              </Label>
              <Switch id={key} checked={form[key]} onCheckedChange={set(key)} />
            </div>
          ))}
        </section>
        <Separator />
        <section className="space-y-4">
          <Heading>Preferences</Heading>
          <div className="flex items-center justify-between">
            <Label htmlFor="lang">Language</Label>
            <Select value={form.lang} onValueChange={set("lang")}>
              <SelectTrigger id="lang" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l} value={l}>{l}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <Label id="theme-label">Theme</Label>
            <ToggleGroup type="single" variant="outline" aria-labelledby="theme-label" value={form.theme} onValueChange={(v) => v && set("theme")(v)}>
              {["system", "light", "dark"].map((t) => (
                <ToggleGroupItem key={t} value={t}>{t}</ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="space-y-3">
            <div className="flex justify-between">
              <Label htmlFor="scale">Text size</Label>
              <span className="font-mono text-sm text-muted-foreground">{form.scale}%</span>
            </div>
            <Slider id="scale" aria-label="Text size" min={80} max={140} step={10} value={[form.scale]} onValueChange={([v]) => set("scale")(v)} />
          </div>
        </section>
        <Separator />
        <section className="space-y-3">
          <Heading className="text-destructive">Danger zone</Heading>
          <DangerRow title="Restore defaults" description="Every setting goes back to how it shipped">
            <Button variant="outline" className="text-destructive" disabled={!!pending} onClick={() => confirm("restore", () => setForm(DEFAULTS))}>
              Restore
            </Button>
          </DangerRow>
          <DangerRow title="Delete account" description="Your data is removed for good">
            <Button variant="destructive" disabled={!!pending} onClick={() => confirm("delete_account")}>
              Delete
            </Button>
          </DangerRow>
        </section>
      </CardContent>
      <CardFooter className="justify-end gap-2">
        <Button variant="ghost" onClick={() => { setForm(saved); onAction("reset", saved) }}>Reset</Button>
        <Button onClick={() => { setSaved(form); onAction("save", form) }}>Save</Button>
      </CardFooter>
    </Card>
  )
}
