export default function PrintStatus({ temps, onAction, requestApproval }) {
  const [layer, setLayer] = useState(118)
  const [nozzle, setNozzle] = useState(220)
  const [bed] = useState(65)
  useEffect(() => {
    const id = setInterval(() => {
      setLayer((l) => Math.min(240, l + 1))
      setNozzle(219 + Math.round(Math.random() * 3))
    }, 1000)
    return () => clearInterval(id)
  }, [])
  const pct = Math.round(layer / 2.4)
  const eta = Math.max(0, Math.round((240 - layer) / 2.3))
  return (
    <Card title="X1 Carbon · benchy.3mf" style={{ width: 440 }}>
      <Grid cols={3} gap={2}>
        <Stat label="Progress" value={`${pct}%`} />
        <Stat label="Layer" value={`${layer} / 240`} />
        <Stat label="Left" value={`${eta} min`} />
      </Grid>
      <Progress value={pct / 100} tone="accent" />
      <VegaLite height={150} data={{ values: temps }} spec={{
        mark: { type: "line", interpolate: "monotone" },
        encoding: {
          x: { field: "min", type: "quantitative" },
          y: { field: "c", type: "quantitative", title: "°C" },
          color: { field: "sensor", type: "nominal", title: null },
        },
      }} />
      <Row gap={2}>
        <Badge tone="warning">Nozzle {nozzle}°</Badge>
        <Badge tone="info">Bed {bed}°</Badge>
        <Spacer />
        <Button variant="soft" onClick={() => onAction("pause")}>Pause</Button>
        <Button tone="danger" onClick={async () => { if (await requestApproval("cancel")) onAction("cancel") }}>Cancel</Button>
      </Row>
    </Card>
  )
}
