const colors = [["Crimson", "#e5484d"], ["Ocean", "#0e8fb5"], ["Moss", "#1fa25a"], ["Graphite", "#3a3a40"]]

export default function ProductCard({ onAction }) {
  const [color, setColor] = useState("Crimson")
  const [size, setSize] = useState("9")
  const [qty, setQty] = useState(1)
  const step = (n) => setQty(Math.min(10, Math.max(1, n)))
  return (
    <Card className="w-[360px]">
      <CardContent className="flex flex-col gap-4 pt-6">
        <img src="https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=720&q=70" alt="Ridgeline trail runner" className="aspect-[4/3] rounded-md object-cover" />
        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <h3 className="text-lg font-semibold">Ridgeline Trail Runner</h3>
            <div className="flex items-center gap-2">
              <div role="img" aria-label="4.6 out of 5 stars" className="flex">
                {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={i <= 4.6 ? "size-4 fill-amber-500 text-amber-500" : "size-4 text-amber-200"} />)}
              </div>
              <span className="text-sm text-muted-foreground">4.6 · 212 reviews</span>
            </div>
          </div>
          <span className="text-xl font-semibold">$128</span>
        </div>
        <div className="flex flex-col gap-2">
          <Label>Color</Label>
          <ToggleGroup type="single" variant="outline" value={color} onValueChange={(v) => v && setColor(v)} className="justify-start">
            {colors.map(([name, hex]) => (
              <ToggleGroupItem key={name} value={name} aria-label={name}>
                <span className="size-4 rounded-full" style={{ background: hex }} />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="flex gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="size">Size</Label>
            <Select value={size} onValueChange={setSize}>
              <SelectTrigger id="size" className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>
                {["7", "8", "9", "10", "11", "12"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="qty">Quantity</Label>
            <div className="flex items-center rounded-md border">
              <Button variant="ghost" size="icon" aria-label="Decrease" disabled={qty <= 1} onClick={() => step(qty - 1)}><Minus /></Button>
              <Input id="qty" type="number" min={1} max={10} value={qty} onChange={(e) => step(Number(e.target.value) || 1)} className="w-12 border-0 text-center" />
              <Button variant="ghost" size="icon" aria-label="Increase" disabled={qty >= 10} onClick={() => step(qty + 1)}><Plus /></Button>
            </div>
          </div>
        </div>
        <Button onClick={() => onAction("add_to_cart", { color, size, qty })}><Plus />Add to cart · ${qty * 128}</Button>
        <Collapsible>
          <CollapsibleTrigger className="group flex items-center gap-2 font-medium">
            <ChevronRight className="size-4 transition-transform group-data-[state=open]:rotate-90" />Details
          </CollapsibleTrigger>
          <CollapsibleContent>
            <dl className="grid grid-cols-2 gap-y-1 pt-2 text-sm">
              {[["Upper", "Recycled ripstop mesh"], ["Drop", "6 mm"], ["Weight", "268 g (size 9)"], ["Returns", "Free within 30 days"]].map(([k, v]) => (
                <Fragment key={k}><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></Fragment>
              ))}
            </dl>
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  )
}
