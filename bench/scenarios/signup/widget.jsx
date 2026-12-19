const schema = z.object({
  name: z.string().min(1, "Enter your name"),
  email: z.string().email("Enter a valid email"),
  pw: z.string().min(8, "Use at least 8 characters"),
  plan: z.enum(["free", "pro", "team"]),
  terms: z.literal(true, { errorMap: () => ({ message: "Please accept the terms" }) }),
})

const PLANS = [
  ["free", "Free", "1 project"],
  ["pro", "Pro", "$12 a month"],
  ["team", "Team", "$40 a month"],
]
const HINTS = ["Too short", "Weak", "Fair", "Good", "Strong"]
const TONES = ["[&>div]:bg-destructive", "[&>div]:bg-destructive", "[&>div]:bg-amber-500", "[&>div]:bg-primary", "[&>div]:bg-emerald-500"]
const score = (pw) => [/.{8}/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length

export default function SignUp({ approve }) {
  const [show, setShow] = useState(false)
  const form = useForm({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { name: "", email: "", pw: "", plan: "free", terms: false },
  })
  const pw = form.watch("pw")
  const strength = score(pw)

  return (
    <Card className="w-[420px]">
      <CardHeader>
        <CardTitle>Create your account</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form noValidate onSubmit={form.handleSubmit((values) => approve("submit", values))} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Ada Lovelace" required {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input type="email" autoComplete="email" placeholder="you@example.com" required {...field} />
                  </FormControl>
                  <FormDescription>We send a confirmation link</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="pw"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <div className="relative">
                    <FormControl>
                      <Input type={show ? "text" : "password"} autoComplete="new-password" required className="pr-10" {...field} />
                    </FormControl>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="absolute right-0 top-0"
                          aria-label="Show password"
                          aria-pressed={show}
                          onClick={() => setShow(!show)}
                        >
                          {show ? <EyeOff /> : <Eye />}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{show ? "Hide password" : "Show password"}</TooltipContent>
                    </Tooltip>
                  </div>
                  <Progress value={strength * 25} aria-label="Password strength" className={TONES[strength]} />
                  <FormDescription>{pw ? HINTS[strength] : "At least 8 characters"}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="plan"
              render={({ field }) => (
                <FormItem>
                  <FormLabel id="plan-label">Plan</FormLabel>
                  <RadioGroup aria-labelledby="plan-label" value={field.value} onValueChange={field.onChange} className="flex gap-6">
                    {PLANS.map(([value, label, description]) => (
                      <div key={value} className="flex items-start gap-2">
                        <RadioGroupItem id={`plan-${value}`} value={value} />
                        <Label htmlFor={`plan-${value}`} className="flex flex-col items-start gap-0.5 font-normal">
                          {label}
                          <span className="text-sm text-muted-foreground">{description}</span>
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="terms"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center gap-2">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={field.onChange} required />
                    </FormControl>
                    <FormLabel className="font-normal">I agree to the terms and privacy policy</FormLabel>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
              Create account
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
