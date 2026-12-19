export default function Doodle({ onAction }) {
  const [ink, setInk] = useState("accent")
  const [brush, setBrush] = useState(6)
  const strokes = useRef([])
  const cur = useRef(null)
  const canvas = useRef(null)
  useEffect(() => {
    const ctx = canvas.current.getContext("2d")
    let raf
    const frame = () => {
      const { width: w, height: h } = canvas.current
      ctx.fillStyle = color("surface")
      ctx.fillRect(0, 0, w, h)
      drawDots(ctx, 20, color("line"))
      for (const s of strokes.current) drawPath(ctx, s.pts, color(s.c), s.w)
      if (!strokes.current.length) drawText(ctx, "draw here", w / 2, h / 2, color("muted"), 15)
      raf = requestAnimationFrame(frame)
    }
    frame()
    return () => cancelAnimationFrame(raf)
  }, [])
  const point = (e) => [e.nativeEvent.offsetX, e.nativeEvent.offsetY]
  return (
    <Card title="Doodle" style={{ width: 440 }}>
      <canvas ref={canvas} style={{ height: 280, width: "100%" }}
        onPointerDown={(e) => strokes.current.push((cur.current = { c: ink, w: brush, pts: [point(e)] }))}
        onPointerMove={(e) => cur.current?.pts.push(point(e))}
        onPointerUp={() => (cur.current = null)} />
      <Row gap={3}>
        <SegmentedControl value={ink} onValueChange={setInk} options={["accent", "danger", "positive", "warning"]} swatches />
        <Slider label="Brush" min={1} max={24} value={brush} onValueChange={setBrush} grow />
        <IconButton icon="trash" label="Clear" variant="ghost" onClick={() => { strokes.current = []; onAction("clear") }} />
      </Row>
    </Card>
  )
}
