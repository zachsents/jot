const frag = /* wgsl */ `
fn frag(uv: vec2f) -> vec4f {
  let p = centered(uv);
  var c = vec3f(0.0);
  for (var i = 0.0; i < 5.0; i += 1.0) {
    let q = p * (1.2 + i * 0.35) + 0.3 * vec2f(sin(u.time * u.speed + i), cos(u.time * 0.6 * u.speed + i * 1.7));
    let d = abs(sin(length(q) * 5.0 - u.time * u.speed) * 0.12) + 0.004;
    c += palette(length(q) * 0.4 + i * 0.12 + u.time * 0.05) * 0.012 / d;
  }
  c *= smoothstep(1.4, 0.1, length(p - centered(u.mouse)));
  return vec4f(c * u.glow, 1.0);
}`

export default function Aurora() {
  const [speed, setSpeed] = useState(1)
  const [glow, setGlow] = useState(1)
  return (
    <Card padding={0} style={{ width: 480 }}>
      <Shader height={260} fragment={frag} uniforms={{ speed, glow }} />
      <Row padding={4} gap={4}>
        <Col grow>
          <Title>Aurora</Title>
          <Text size="sm" tone="muted">a WGSL hero bound to time, the pointer and two sliders</Text>
        </Col>
        <Slider label="Speed" min={0} max={3} step={0.1} value={speed} onValueChange={setSpeed} style={{ width: 110 }} />
        <Slider label="Glow" min={0} max={2} step={0.1} value={glow} onValueChange={setGlow} style={{ width: 110 }} />
      </Row>
    </Card>
  )
}
