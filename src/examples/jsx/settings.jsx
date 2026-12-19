export default function Settings({ onAction, requestApproval }) {
  const [wifi, setWifi] = useState(true)
  const [bt, setBt] = useState(false)
  const [dns, setDns] = useState("Automatic")
  const [appearance, setAppearance] = useState("system")
  const [scale, setScale] = useState(100)
  return (
    <Card title="Settings" style={{ width: 400 }}>
      <Section title="Network">
        <Switch label="Wi-Fi" description="Join known networks" checked={wifi} onCheckedChange={setWifi} checkedTone="positive" />
        <Switch label="Bluetooth" checked={bt} onCheckedChange={setBt} checkedTone="accent" />
        <Select label="DNS" value={dns} onValueChange={setDns} options={["Automatic", "Cloudflare", "Quad9"]} popupSide="bottom" />
      </Section>
      <Section title="Display">
        <SegmentedControl value={appearance} onValueChange={setAppearance} options={["system", "light", "dark"]} />
        <Slider label={`Text size ${scale}%`} min={80} max={140} step={10} value={scale} onValueChange={setScale} />
      </Section>
      <Section title="Danger zone" tone="danger">
        <Row>
          <Text grow>Erase all content</Text>
          <Button tone="danger" variant="soft" onClick={async () => { if (await requestApproval("erase")) onAction("erase") }}>Erase</Button>
        </Row>
      </Section>
      <Row align="end">
        <Button variant="ghost" onClick={() => onAction("reset")}>Reset</Button>
        <Button tone="accent" onClick={() => onAction("save")}>Save</Button>
      </Row>
    </Card>
  )
}
