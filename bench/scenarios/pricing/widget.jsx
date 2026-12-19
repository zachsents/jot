const faq = [
  ["Can I switch plans later?", "Yes. Upgrades apply right away and downgrades at the end of the billing period."],
  ["What counts as a seat?", "Anyone who can sign in to your workspace. Guests with view-only links are free."],
  ["Do you offer refunds?", "Yearly plans are refundable within 30 days, no questions asked."],
]

export default function Pricing({ tiers, onAction }) {
  const [yearly, setYearly] = useState(false)
  return (
    <Card style={{ width: 880 }}>
      <CardHeader>
        <CardTitle>Pricing</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center">
          <p className="grow text-muted-foreground">Simple plans for teams of every size</p>
          <Label htmlFor="yearly" className="flex flex-col items-start">
            Bill yearly
            <span className="text-sm text-muted-foreground">Save 20%</span>
          </Label>
          <Switch id="yearly" checked={yearly} onCheckedChange={setYearly} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          {tiers.map((tier) => (
            <Card key={tier.id} className={tier.tone === "accent" ? "border-primary/40" : ""}>
              <CardHeader>
                <div className="flex items-center">
                  <CardTitle className="grow">{tier.name}</CardTitle>
                  <span className="text-sm font-medium text-primary">{tier.tag}</span>
                </div>
                <CardDescription>{tier.blurb}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="flex items-baseline gap-1">
                  <span className="font-mono text-2xl font-semibold">${yearly ? tier.price * 0.8 : tier.price}</span>
                  <span className="text-sm text-muted-foreground">/ seat / month</span>
                </p>
                <ul className="flex flex-col gap-2">
                  {[tier.f1, tier.f2, tier.f3, tier.f4].map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="size-4 text-emerald-600" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button variant={tier.variant === "solid" ? "default" : "outline"} onClick={() => onAction("choose", { item: tier, yearly })}>
                  Choose {tier.name}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
        <section className="border-t pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Questions</h3>
          <Accordion type="single" collapsible>
            {faq.map(([q, a]) => (
              <AccordionItem key={q} value={q}>
                <AccordionTrigger>{q}</AccordionTrigger>
                <AccordionContent>{a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      </CardContent>
    </Card>
  )
}
