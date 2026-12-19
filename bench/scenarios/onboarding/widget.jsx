const STEPS = [
  ["Profile", "About you"],
  ["Team", "Your people"],
  ["Interests", "Your topics"],
  ["Notifications", "Staying in touch"],
]
const ROLES = ["Engineer", "Designer", "Product", "Other"]
const SIZES = [
  ["solo", "Just me"],
  ["small", "2 to 10"],
  ["large", "11 or more"],
]
const TOPICS = ["Design", "Engineering", "Research", "Marketing"]

function TagInput({ id, value, onChange, ...props }) {
  const [draft, setDraft] = useState("")
  const commit = () => {
    const tag = draft.trim().replace(/,$/, "")
    if (tag && !value.includes(tag)) onChange([...value, tag])
    setDraft("")
  }
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-md border px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring">
      {value.map((tag) => (
        <Badge key={tag} variant="secondary" className="gap-1">
          {tag}
          <button type="button" aria-label={`Remove ${tag}`} onClick={() => onChange(value.filter((t) => t !== tag))}>
            <X className="size-3" />
          </button>
        </Badge>
      ))}
      <input
        id={id}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault()
            commit()
          } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1))
        }}
        onBlur={commit}
        className="min-w-24 flex-1 bg-transparent text-sm outline-none"
        {...props}
      />
    </div>
  )
}

export default function Onboarding({ onAction }) {
  const [step, setStep] = useState(0)
  const [values, setValues] = useState({ name: "", role: "Engineer", size: "solo", invites: [], topics: ["Design"], digest: true, quiet: 21 })
  const set = (key) => (value) => setValues((v) => ({ ...v, [key]: value }))
  const go = (i) => {
    setStep(i)
    onAction("onboard", STEPS[i][0])
  }
  const last = step === STEPS.length - 1

  return (
    <Card className="w-[640px]">
      <CardHeader>
        <CardTitle>Welcome aboard</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-muted-foreground">Four quick steps to set up your workspace</p>
        <ol className="flex items-center gap-3" aria-label="Steps">
          {STEPS.map(([title, description], i) => (
            <li key={title} className="flex flex-1 items-center gap-3">
              <button
                type="button"
                disabled={i > step}
                aria-current={i === step ? "step" : undefined}
                onClick={() => go(i)}
                className="flex items-center gap-2 text-left disabled:opacity-60"
              >
                <span className={cn("flex size-7 items-center justify-center rounded-full border text-sm", i === step && "bg-primary text-primary-foreground", i < step && "border-primary text-primary")}>
                  {i < step ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-muted-foreground">{description}</span>
                </span>
              </button>
              {i < STEPS.length - 1 && <Separator className={cn("flex-1", i < step && "bg-primary")} />}
            </li>
          ))}
        </ol>

        {step === 0 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Display name</Label>
              <Input id="name" placeholder="Ada Lovelace" value={values.name} onChange={(e) => set("name")(e.target.value)} />
            </div>
            <div className="flex items-center gap-3">
              <Label htmlFor="role">Role</Label>
              <Select value={values.role} onValueChange={set("role")}>
                <SelectTrigger id="role" className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label id="size-label">Team size</Label>
              <RadioGroup aria-labelledby="size-label" value={values.size} onValueChange={set("size")} className="flex gap-6">
                {SIZES.map(([value, label]) => (
                  <div key={value} className="flex items-center gap-2">
                    <RadioGroupItem id={`size-${value}`} value={value} />
                    <Label htmlFor={`size-${value}`} className="font-normal">{label}</Label>
                  </div>
                ))}
              </RadioGroup>
            </div>
            <div className="space-y-2">
              <Label htmlFor="invites">Invite by email</Label>
              <TagInput id="invites" placeholder="name@company.com" aria-describedby="invites-hint" value={values.invites} onChange={set("invites")} />
              <p id="invites-hint" className="text-sm text-muted-foreground">Enter or a comma adds one</p>
            </div>
          </div>
        )}

        {step === 2 && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Topics</legend>
            {TOPICS.map((topic) => (
              <div key={topic} className="flex items-center gap-2">
                <Checkbox
                  id={`topic-${topic}`}
                  checked={values.topics.includes(topic)}
                  onCheckedChange={(on) => set("topics")(TOPICS.filter((t) => (t === topic ? on : values.topics.includes(t))))}
                />
                <Label htmlFor={`topic-${topic}`} className="font-normal">{topic}</Label>
              </div>
            ))}
          </fieldset>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <Label htmlFor="digest" className="flex flex-col items-start gap-0.5 font-normal">
                Weekly digest
                <span className="text-sm text-muted-foreground">A summary every Monday</span>
              </Label>
              <Switch id="digest" checked={values.digest} onCheckedChange={set("digest")} />
            </div>
            <div className="space-y-3">
              <div className="flex justify-between">
                <Label htmlFor="quiet">Quiet hours start</Label>
                <span className="font-mono text-sm text-muted-foreground">{values.quiet}:00</span>
              </div>
              <Slider id="quiet" aria-label="Quiet hours start" min={18} max={23} value={[values.quiet]} onValueChange={([v]) => set("quiet")(v)} />
            </div>
          </div>
        )}

        <Separator />
        <div className="flex justify-between">
          <Button variant="outline" disabled={step === 0} onClick={() => go(step - 1)}>
            Back
          </Button>
          {last ? (
            <Button onClick={() => onAction("onboard", { step: "finish", ...values })}>Get started</Button>
          ) : (
            <Button onClick={() => go(step + 1)}>Next</Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
