const schema = z.object({
  name: z.string().min(1, "Required"),
  street: z.string().min(1, "Required"),
  city: z.string().min(1, "Required"),
  zip: z.string().min(1, "Required"),
  delivery: z.enum(["standard", "express"]),
  card: z.string().regex(/^[0-9 ]{15,19}$/, "Enter a valid card number"),
  exp: z.string().regex(/^[0-9]{2}\/[0-9]{2}$/, "Use MM/YY"),
  cvc: z.string().regex(/^[0-9]{3,4}$/, "3 or 4 digits"),
})

const DELIVERY = [
  ["standard", "Standard", "3 to 5 business days · free", 0],
  ["express", "Express", "Tomorrow · $9", 9],
]

function TextField({ form, name, label, ...props }) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="flex-1">
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input required {...props} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function SummaryRow({ label, value, strong }) {
  return (
    <div className={cn("flex justify-between", strong ? "font-semibold" : "text-muted-foreground")}>
      <span>{label}</span>
      <span className="font-mono text-foreground">${value}</span>
    </div>
  )
}

export default function Checkout({ items: initial, approve }) {
  const [items, setItems] = useState(initial)
  const form = useForm({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { name: "", street: "", city: "", zip: "", delivery: "standard", card: "", exp: "", cvc: "" },
  })
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0)
  const shipping = DELIVERY.find(([v]) => v === form.watch("delivery"))[3]
  const setQty = (id, qty) => setItems(items.map((i) => (i.id === id ? { ...i, qty: Math.min(9, Math.max(1, qty || 1)) } : i)))
  const place = (values) => approve("place_order", { ...values, items, subtotal, shipping })

  return (
    <Card className="w-[880px]">
      <CardHeader>
        <CardTitle>Checkout</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form noValidate onSubmit={form.handleSubmit(place)} className="grid grid-cols-2 gap-6">
            <div className="space-y-4">
              <fieldset className="space-y-3">
                <legend className="font-semibold">Shipping address</legend>
                <TextField form={form} name="name" label="Full name" />
                <TextField form={form} name="street" label="Street" />
                <div className="flex gap-3">
                  <TextField form={form} name="city" label="City" />
                  <TextField form={form} name="zip" label="Postal code" />
                </div>
              </fieldset>
              <FormField
                control={form.control}
                name="delivery"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel id="delivery-label">Delivery</FormLabel>
                    <RadioGroup aria-labelledby="delivery-label" value={field.value} onValueChange={field.onChange}>
                      {DELIVERY.map(([value, label, description]) => (
                        <div key={value} className="flex items-start gap-2">
                          <RadioGroupItem id={`delivery-${value}`} value={value} />
                          <Label htmlFor={`delivery-${value}`} className="flex flex-col items-start gap-0.5 font-normal">
                            {label}
                            <span className="text-sm text-muted-foreground">{description}</span>
                          </Label>
                        </div>
                      ))}
                    </RadioGroup>
                  </FormItem>
                )}
              />
              <fieldset className="space-y-3">
                <legend className="font-semibold">Payment</legend>
                <TextField form={form} name="card" label="Card number" placeholder="4242 4242 4242 4242" inputMode="numeric" autoComplete="cc-number" />
                <div className="flex gap-3">
                  <TextField form={form} name="exp" label="Expiry" placeholder="MM/YY" autoComplete="cc-exp" />
                  <TextField form={form} name="cvc" label="CVC" placeholder="123" inputMode="numeric" autoComplete="cc-csc" />
                </div>
              </fieldset>
            </div>
            <div className="space-y-3">
              <h3 className="font-semibold">Order summary</h3>
              <ul className="divide-y rounded-md border">
                {items.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 p-3">
                    <div className="grow">
                      <p className="font-medium">{item.name}</p>
                      <p className="text-sm text-muted-foreground">${item.price} each</p>
                    </div>
                    <div className="flex items-center rounded-md border">
                      <Button type="button" size="icon" variant="ghost" aria-label="Decrease" disabled={item.qty <= 1} onClick={() => setQty(item.id, item.qty - 1)}>
                        <Minus />
                      </Button>
                      <Input
                        type="number"
                        min={1}
                        max={9}
                        aria-label={item.name}
                        value={item.qty}
                        onChange={(e) => setQty(item.id, e.target.valueAsNumber)}
                        className="w-10 border-0 text-center shadow-none [appearance:textfield]"
                      />
                      <Button type="button" size="icon" variant="ghost" aria-label="Increase" disabled={item.qty >= 9} onClick={() => setQty(item.id, item.qty + 1)}>
                        <Plus />
                      </Button>
                    </div>
                    <span className="font-mono">${item.price * item.qty}</span>
                  </li>
                ))}
              </ul>
              <SummaryRow label="Subtotal" value={subtotal} />
              <SummaryRow label="Delivery" value={shipping} />
              <Separator />
              <SummaryRow label="Total" value={subtotal + shipping} strong />
              <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                Place order
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
