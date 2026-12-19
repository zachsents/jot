const fmtDay = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" })

export default function Sales({ kpis, revenue, signups, activity }) {
  const [range, setRange] = useState("30d")
  const inRange = (rows) => rows.filter((r) => r.range === range)
  return (
    <Card style={{ width: 1000 }}>
      <CardHeader>
        <CardTitle>Sales</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground">Store performance</p>
          <ToggleGroup type="single" value={range} onValueChange={(v) => v && setRange(v)}>
            {["7d", "30d", "90d"].map((r) => (
              <ToggleGroupItem key={r} value={r}>{r}</ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="grid grid-cols-4 gap-3">
          {inRange(kpis).map((k) => (
            <div key={k.id} className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">{k.label}</p>
              <p className="text-lg font-semibold tabular-nums">{k.value}</p>
              <p className={k.delta.startsWith("-") ? "text-destructive" : "text-emerald-600"}>{k.delta}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-[5fr_4fr_4fr] gap-3">
          <Card>
            <CardHeader>
              <CardTitle>Revenue</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer height={220}>
                <AreaChart data={inRange(revenue)} accessibilityLayer>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="day" tickFormatter={fmtDay} minTickGap={24} />
                  <YAxis label={{ value: "Revenue", angle: -90, position: "insideLeft" }} />
                  <Tooltip labelFormatter={fmtDay} />
                  <Area type="monotone" dataKey="revenue" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.18} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Signups by channel</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer height={220}>
                <BarChart data={inRange(signups)} accessibilityLayer>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="channel" />
                  <YAxis label={{ value: "Signups", angle: -90, position: "insideLeft" }} />
                  <Tooltip />
                  <Bar dataKey="signups" fill="var(--chart-1)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="flex flex-col gap-4">
                {activity.map((a) => (
                  <li key={a.id} className="flex gap-3">
                    <span className={cn("mt-1 grid size-5 place-items-center rounded-full", a.tone === "danger" ? "bg-destructive/15 text-destructive" : a.status === "current" ? "border-2 border-primary" : "bg-emerald-600 text-white")}>
                      {a.icon === "x" ? <X className="size-3" /> : a.status === "complete" ? <Check className="size-3" /> : null}
                    </span>
                    <div className="grow">
                      <p className="font-semibold">{a.title}</p>
                      <p className="text-sm text-muted-foreground">{a.detail}</p>
                    </div>
                    <time className="font-mono text-xs text-muted-foreground">{a.time}</time>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </CardContent>
    </Card>
  )
}
