export default function Stays({ stays, onAction, requestApproval }) {
  const [sort, setSort] = useState("price")
  const [guests, setGuests] = useState("1 guest")
  const [nights, setNights] = useState(5)
  const [order, setOrder] = useState(stays)
  useEffect(() => setOrder([...order].sort((a, b) => (sort === "rating" ? b[sort] - a[sort] : a[sort] - b[sort]))), [sort])
  return (
    <Card title="Stays in Lisbon" style={{ width: 420 }}>
      <Row gap={2}>
        <SegmentedControl value={sort} onValueChange={setSort} options={["price", "rating", "distance"]} />
        <Spacer />
        <Select value={guests} onValueChange={setGuests} options={["1 guest", "2 guests", "4 guests"]} popupSide="top" />
      </Row>
      <Slider label="Nights" min={1} max={14} value={nights} onValueChange={setNights} />
      <List items={order} onReorder={setOrder} sortable typeahead roving
        itemClassName="data-[selected]:tone-accent data-[dragging]:shadow-lg">
        {(stay) => (
          <Row gap={3}>
            <Avatar src={stay.photo} />
            <Col grow>
              <Text weight="medium">{stay.name}</Text>
              <Text size="sm" tone="muted">{stay.area} · {stay.rating} ★ · {stay.distance} km</Text>
            </Col>
            <Meter value={stay.price / 400} style={{ width: 64 }} />
            <Text mono>${stay.price * nights}</Text>
          </Row>
        )}
      </List>
      <Row>
        <Text tone="muted">{nights} nights, from ${nights * 89}</Text>
        <Spacer />
        <Button tone="accent" onClick={async () => { if (await requestApproval("approve")) onAction("approve") }}>Book</Button>
      </Row>
    </Card>
  )
}
