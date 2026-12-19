// /model/api: jot-2b as a hosted API. Pricing, signing up (a card on file through Stripe Checkout), the account's
// keys, usage and monthly limit, and how to call it. Everything here goes through the API's own account endpoints
// (lib/jot-api.ts); its MCP server has a tool for each of the same things.
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { AlertDialog, AlertDialogBackdrop, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from "@ui-sdk/react/alert-dialog"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input"
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react"
import { CopyButton } from "../components/copy-button"
import { Btn, ExtLink, Icon } from "../components/ui"
import { API_LIVE, ApiError, apiBase, day, jotApi, onTestApi, savedKey, usd, type Account, type Pricing, type UsageDay } from "../lib/jot-api"
import { HF } from "../lib/model"
import { useReady } from "../lib/ready"
import { seo } from "../lib/seo"

export const Route = createFileRoute("/model_/api")({
  validateSearch: (s: Record<string, unknown>): { session_id?: string } => (typeof s.session_id === "string" && s.session_id ? { session_id: s.session_id } : {}),
  head: () =>
    seo({
      title: "API · Jot",
      path: "/model/api",
      description: "jot-2b as a hosted API: an OpenAI-compatible endpoint and a Jot endpoint, streamed, billed per token each month. Nothing up front, and an MCP server for everything on the page.",
    }),
  component: ApiPage,
})

/** A typical request (median of the speed bench's prompts): the brief with some data in, one widget out. */
const TYPICAL = { input: 330, output: 650 }

const TOC = [
  ["a-pricing", "Pricing"],
  ["a-account", "Account"],
  ["a-use", "Use it"],
  ["a-mcp", "MCP"],
  ["a-terms", "Terms"],
] as const

function Section({ id, title, lede, children }: { id: string; title: string; lede?: ReactNode; children: ReactNode }) {
  return (
    <section className="bench-sec" id={id} aria-labelledby={`${id}-h`}>
      <div className="sec-head">
        <h2 id={`${id}-h`}>{title}</h2>
        {lede ? <p>{lede}</p> : null}
      </div>
      {children}
    </section>
  )
}

function Code({ lang, text }: { lang: string; text: string }) {
  return (
    <div className="md-code">
      <div className="md-code-head">
        <span className="md-lang">{lang}</span>
        <CopyButton text={text} />
      </div>
      <pre className="code-block">{text}</pre>
    </div>
  )
}

const message = (e: unknown) => (e instanceof ApiError ? e.message : e instanceof Error ? e.message : String(e))
const tokens = (n: number) => Math.round(n).toLocaleString("en-US")

// ---- pricing ----

function PricingTable({ pricing }: { pricing: Pricing | null }) {
  const p = pricing?.usd_per_million_tokens
  const typical = p ? (TYPICAL.input / 1e6) * p.input + (TYPICAL.output / 1e6) * p.output : null
  return (
    <div className="table-box api-pricing">
      <table className="data">
        <tbody>
          <tr>
            <th scope="row">Input tokens</th>
            <td className="n">{p ? `${usd(p.input)} per million` : "…"}</td>
            <td className="wide dim">The brief, the data and the prompt around them.</td>
          </tr>
          <tr>
            <th scope="row">Output tokens</th>
            <td className="n">{p ? `${usd(p.output)} per million` : "…"}</td>
            <td className="wide dim">The Jot it writes.</td>
          </tr>
          <tr>
            <th scope="row">A typical widget</th>
            <td className="n">{typical !== null ? `about ${usd(typical, true)}` : "…"}</td>
            <td className="wide dim">
              About {TYPICAL.input} tokens in and {TYPICAL.output} out, so a dollar buys about {typical ? Math.round(1 / typical).toLocaleString("en-US") : "…"} widgets.
            </td>
          </tr>
          <tr>
            <th scope="row">Monthly limit</th>
            <td className="n">{pricing ? `${usd(pricing.monthly_limit_usd.default)} to start` : "…"}</td>
            <td className="wide dim">Requests stop once a month's usage reaches it. Set it anywhere up to {pricing ? usd(pricing.monthly_limit_usd.max) : "…"}.</td>
          </tr>
          <tr>
            <th scope="row">Limits</th>
            <td className="n">{pricing ? `${tokens(pricing.context_tokens)} tokens` : "…"}</td>
            <td className="wide dim">Of context per request, prompt and answer together, with up to {pricing ? tokens(pricing.max_output_tokens) : "…"} written.</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

// ---- signed out: sign up, or open an account with a key ----

function SignUp() {
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const go = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError("")
    try {
      location.assign((await jotApi.signup(email)).url)
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }
  return (
    <form className="api-card" onSubmit={go}>
      <h3>Get a key</h3>
      <p className="api-card-p">Put a card on file with Stripe. Nothing is charged today: each month you pay for the tokens you used, and nothing if you used none.</p>
      <Field className="api-field">
        <FieldLabel className="api-label">Email</FieldLabel>
        <Input className="jot-input" type="email" autoComplete="email" placeholder="you@example.com" value={email} onValueChange={(v) => setEmail(String(v))} disabled={busy} />
        <FieldDescription className="api-hint">For receipts. Optional here: Stripe asks if you leave it out.</FieldDescription>
      </Field>
      <div className="api-row">
        <Btn type="submit" tone="accent" variant="solid" disabled={busy}>
          {busy ? "Opening Stripe…" : "Continue to Stripe"}
        </Btn>
      </div>
      {error ? <p className="api-error" role="alert">{error}</p> : null}
    </form>
  )
}

function SignIn({ onKey }: { onKey: (key: string, remember: boolean) => Promise<void> }) {
  const [key, setKey] = useState("")
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const go = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError("")
    try {
      await onKey(key.trim(), remember)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="api-card" onSubmit={go}>
      <h3>Have a key?</h3>
      <p className="api-card-p">Open its account: usage, the next invoice, keys and the monthly limit.</p>
      <Field className="api-field">
        <FieldLabel className="api-label">API key</FieldLabel>
        <PasswordInput className="jot-input-wrap api-secret" value={key} onValueChange={(v) => setKey(v)} disabled={busy} autoComplete="off">
          <PasswordInputControl className="jot-input" placeholder="jot_live_…" />
          <PasswordInputToggle className="jot-btn jot-btn-icon api-eye" data-variant="ghost" data-size="sm" aria-label="Show the key">
            {(state) => <Icon name={state.visible ? "eye-off" : "eye"} size={14} />}
          </PasswordInputToggle>
        </PasswordInput>
      </Field>
      <label className="api-check">
        <Checkbox className="api-checkbox" checked={remember} onCheckedChange={(c) => setRemember(c === true)}>
          <CheckboxIndicator className="api-checkbox-mark">
            <Icon name="check" size={12} />
          </CheckboxIndicator>
        </Checkbox>
        Keep me signed in on this browser
      </label>
      <div className="api-row">
        <Btn type="submit" disabled={busy || !key.trim()}>
          {busy ? "Opening…" : "Open the account"}
        </Btn>
      </div>
      {error ? <p className="api-error" role="alert">{error}</p> : null}
    </form>
  )
}

/** A key shown the one time it can be: copy it now. */
function NewKey({ value, title, children }: { value: string; title: string; children?: ReactNode }) {
  return (
    <div className="api-card api-newkey" role="status">
      <h3>{title}</h3>
      <p className="api-card-p">
        Copy it now and keep it somewhere safe: <b>it isn't shown again</b>. Anyone with it can spend on this account, up to the monthly limit.
      </p>
      <div className="api-keybox">
        <code>{value}</code>
        <CopyButton text={value} />
      </div>
      {children}
    </div>
  )
}

// ---- signed in ----

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="jot-stat">
      <span className="jot-stat-label">{label}</span>
      <span className="jot-stat-value">{value}</span>
      {sub ? <span className="api-stat-sub">{sub}</span> : null}
    </div>
  )
}

function LimitForm({ apiKey, account, max, onSaved }: { apiKey: string; account: Account; max: number; onSaved: () => void }) {
  const [value, setValue] = useState(String(account.monthly_limit_usd))
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const n = Number(value)
    if (!Number.isFinite(n) || n < 1 || n > max) {
      setNote({ ok: false, text: `Pick a limit from $1 to ${usd(max)}.` })
      return
    }
    setBusy(true)
    setNote(null)
    try {
      await jotApi.setLimit(apiKey, n)
      setNote({ ok: true, text: `The monthly limit is ${usd(n)}.` })
      onSaved()
    } catch (err) {
      setNote({ ok: false, text: message(err) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="api-limit" onSubmit={save}>
      <Field className="api-field api-field-inline">
        <FieldLabel className="api-label">Monthly limit, USD</FieldLabel>
        <Input className="jot-input api-limit-input" inputMode="decimal" value={value} onValueChange={(v) => setValue(String(v))} disabled={busy} />
      </Field>
      <Btn type="submit" disabled={busy || value === String(account.monthly_limit_usd)}>
        {busy ? "Saving…" : "Save"}
      </Btn>
      {note ? (
        <span className={note.ok ? "api-ok" : "api-error"} role={note.ok ? "status" : "alert"}>
          {note.text}
        </span>
      ) : null}
    </form>
  )
}

function Keys({ apiKey, account, onChange, onRevokedSelf }: { apiKey: string; account: Account; onChange: () => void; onRevokedSelf: () => void }) {
  const [label, setLabel] = useState("")
  const [busy, setBusy] = useState(false)
  const [made, setMade] = useState<string | null>(null)
  const [error, setError] = useState("")
  const create = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError("")
    try {
      const k = await jotApi.createKey(apiKey, label.trim())
      setMade(k.key)
      setLabel("")
      onChange()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="api-keys">
      <div className="table-box">
        <table className="data">
          <thead>
            <tr>
              <th scope="col">Label</th>
              <th scope="col">Key id</th>
              <th scope="col">Made</th>
              <th scope="col" className="n">
                <span className="api-sr">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {account.keys.map((k) => (
              <tr key={k.id}>
                <th scope="row">
                  {k.label || "key"} {k.this_key ? <span className="jot-badge jot-badge-sm">this browser</span> : null}
                </th>
                <td>
                  <code>{k.id}</code>
                </td>
                <td>{day(k.created)}</td>
                <td className="n">
                  <AlertDialog>
                    <AlertDialogTrigger render={<Btn size="sm" variant="ghost" tone="danger" />}>Revoke</AlertDialogTrigger>
                    <AlertDialogBackdrop className="api-backdrop" />
                    <AlertDialogContent className="jot-popup api-dialog">
                      <AlertDialogTitle className="api-dialog-title">Revoke “{k.label || k.id}”?</AlertDialogTitle>
                      <AlertDialogDescription className="api-dialog-p">
                        {k.this_key
                          ? "It's the key this page is signed in with: the page signs out, and anything else using it stops working within a minute."
                          : "Anything using it stops working within a minute. This can't be undone; make another key if you need one."}
                      </AlertDialogDescription>
                      <div className="api-row api-dialog-row">
                        <AlertDialogClose render={<Btn />}>Cancel</AlertDialogClose>
                        <AlertDialogClose
                          render={<Btn variant="solid" tone="danger" />}
                          value="confirm"
                          action={async () => {
                            await jotApi.revokeKey(apiKey, k.id)
                            if (k.this_key) onRevokedSelf()
                            else onChange()
                          }}
                        >
                          Revoke
                        </AlertDialogClose>
                      </div>
                    </AlertDialogContent>
                  </AlertDialog>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form className="api-row" onSubmit={create}>
        <Field className="api-field api-field-inline">
          <FieldLabel className="api-label">New key's label</FieldLabel>
          <Input className="jot-input" maxLength={40} placeholder="my app" value={label} onValueChange={(v) => setLabel(String(v))} disabled={busy} />
        </Field>
        <Btn type="submit" disabled={busy}>
          {busy ? "Making…" : "Make a key"}
        </Btn>
        {error ? <span className="api-error" role="alert">{error}</span> : null}
      </form>
      {made ? (
        <NewKey value={made} title="Your new key">
          <div className="api-row">
            <Btn onClick={() => setMade(null)}>I saved it</Btn>
          </div>
        </NewKey>
      ) : null}
    </div>
  )
}

function UsageTable({ days }: { days: UsageDay[] | null }) {
  if (!days) return <p className="fine">Loading usage…</p>
  if (!days.length) return <p className="fine">No usage in the last 30 days.</p>
  const rows = [...days].reverse()
  return (
    <div className="table-box">
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Day (UTC)</th>
            <th scope="col" className="n">Input tokens</th>
            <th scope="col" className="n">Output tokens</th>
            <th scope="col" className="n">Cost</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.date}>
              <th scope="row">{d.date}</th>
              <td className="n">{tokens(d.input_tokens)}</td>
              <td className="n">{tokens(d.output_tokens)}</td>
              <td className="n">{usd(d.cost_usd, true)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Dashboard({ apiKey, pricing, onSignOut }: { apiKey: string; pricing: Pricing | null; onSignOut: () => void }) {
  const [account, setAccount] = useState<Account | null>(null)
  const [days, setDays] = useState<UsageDay[] | null>(null)
  const [error, setError] = useState("")
  const [portalBusy, setPortalBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [a, u] = await Promise.all([jotApi.account(apiKey), jotApi.usage(apiKey, 30)])
      setAccount(a)
      setDays(u.days)
      setError("")
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onSignOut()
      else setError(message(err))
    }
  }, [apiKey, onSignOut])

  useEffect(() => {
    void load()
  }, [load])

  const portal = async () => {
    setPortalBusy(true)
    try {
      location.assign((await jotApi.portal(apiKey)).url)
    } catch (err) {
      setError(message(err))
      setPortalBusy(false)
    }
  }

  if (!account) return error ? <p className="api-error" role="alert">{error}</p> : <p className="fine">Opening the account…</p>
  const status = account.subscription.status
  const inv = account.upcoming_invoice
  const used = account.usage.cost_usd
  const share = account.monthly_limit_usd > 0 ? Math.min(1, used / account.monthly_limit_usd) : 0
  return (
    <div className="api-dash">
      <div className="api-dash-head">
        <div>
          <span className="api-who">{account.email ?? account.customer}</span>{" "}
          <span className={`jot-badge jot-badge-sm ${status === "active" || status === "trialing" ? "api-badge-ok" : "api-badge-bad"}`}>{status ?? "no subscription"}</span>
          {account.mode === "test" ? <span className="jot-badge jot-badge-sm api-badge-test">test mode</span> : null}
        </div>
        <div className="api-row">
          <Btn onClick={() => void portal()} disabled={portalBusy}>
            {portalBusy ? "Opening Stripe…" : "Invoices, card and cancelling"}
          </Btn>
          <Btn variant="ghost" onClick={onSignOut}>
            Sign out
          </Btn>
        </div>
      </div>
      {status !== "active" && status !== "trialing" ? (
        <p className="api-error" role="alert">
          Requests are refused while the subscription is {status ?? "missing"}. Fix the card in the billing portal, or sign up again.
        </p>
      ) : null}
      {error ? <p className="api-error" role="alert">{error}</p> : null}
      <div className="api-stats">
        <Stat label="This period" value={usd(used, true)} sub={`${tokens(account.usage.input_tokens)} in · ${tokens(account.usage.output_tokens)} out`} />
        <Stat label="Next invoice" value={inv ? usd(inv.amount_due_usd) : "–"} sub={inv?.period_end ? `on ${day(inv.period_end)}` : account.subscription.period_end ? `on ${day(account.subscription.period_end)}` : undefined} />
        <Stat label="Monthly limit" value={usd(account.monthly_limit_usd)} sub={`${Math.round(share * 100)}% used`} />
      </div>
      <LimitForm apiKey={apiKey} account={account} max={pricing?.monthly_limit_usd.max ?? 500} onSaved={() => void load()} />
      <h3 className="md-h3">Keys</h3>
      <Keys apiKey={apiKey} account={account} onChange={() => void load()} onRevokedSelf={onSignOut} />
      <h3 className="md-h3">Usage by day</h3>
      <UsageTable days={days} />
    </div>
  )
}

// ---- the account section: which of the above ----

type Phase = { kind: "starting" } | { kind: "out" } | { kind: "claiming" } | { kind: "claimed"; key: string; error?: undefined } | { kind: "claim-failed"; error: string } | { kind: "in"; key: string }

function AccountPanel({ pricing }: { pricing: Pricing | null }) {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: "/model/api" })
  const [phase, setPhase] = useState<Phase>({ kind: "starting" })

  const signOut = useCallback(() => {
    savedKey.clear()
    setPhase({ kind: "out" })
  }, [])

  useEffect(() => {
    const session = search.session_id
    if (session) {
      setPhase({ kind: "claiming" })
      jotApi
        .claim(session)
        .then((r) => {
          savedKey.set(r.key, false)
          setPhase({ kind: "claimed", key: r.key })
        })
        .catch((err) => setPhase({ kind: "claim-failed", error: message(err) }))
        .finally(() => void navigate({ search: {}, replace: true, hash: "a-account" }))
      return
    }
    const k = savedKey.get()
    setPhase(k ? { kind: "in", key: k } : { kind: "out" })
    // the session id is read once, on arrival from Checkout
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openWith = async (key: string, remember: boolean) => {
    await jotApi.account(key) // refuses a wrong key before it's kept
    savedKey.set(key, remember)
    setPhase({ kind: "in", key })
  }

  switch (phase.kind) {
    case "starting":
      return <p className="fine">Loading…</p>
    case "claiming":
      return <p className="fine">Setting up your account…</p>
    case "claimed":
      return (
        <NewKey value={phase.key} title="You're in. Here's your key">
          <div className="api-row">
            <Btn tone="accent" variant="solid" onClick={() => setPhase({ kind: "in", key: phase.key })}>
              I saved it: open the account
            </Btn>
          </div>
        </NewKey>
      )
    case "claim-failed":
      return (
        <div className="api-grid">
          <p className="api-error api-grid-full" role="alert">
            {phase.error}
          </p>
          <SignUp />
          <SignIn onKey={openWith} />
        </div>
      )
    case "out":
      return (
        <div className="api-grid">
          <SignUp />
          <SignIn onKey={openWith} />
        </div>
      )
    case "in":
      return <Dashboard apiKey={phase.key} pricing={pricing} onSignOut={signOut} />
  }
}

// ---- the page ----

function samples(base: string, test: boolean) {
  const curl = `curl -N ${base}/v1/jot \\
  -H "Authorization: Bearer $JOT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "brief": "my todo list for this week, let me check things off",
    "data": { "tasks": [{ "title": "Renew passport", "due": "2026-12-16", "done": false }] },
    "stream": true
  }'`
  const js = `import OpenAI from "openai"

const jot = new OpenAI({ baseURL: "${base}/v1", apiKey: process.env.JOT_API_KEY })

const stream = await jot.chat.completions.create({
  model: "jot-2b",
  messages: [{ role: "user", content: "a pomodoro timer with start, pause and reset" }],
  stream: true,
})
for await (const chunk of stream) process.stdout.write(chunk.choices[0]?.delta?.content ?? "")`
  const py = `import os
from openai import OpenAI

jot = OpenAI(base_url="${base}/v1", api_key=os.environ["JOT_API_KEY"])
r = jot.chat.completions.create(
    model="jot-2b",
    messages=[{"role": "user", "content": "a weather card with a 5-day forecast"}],
)
print(r.choices[0].message.content)`
  const mcp = `{
  "mcpServers": {
    "jot-api": {
      "type": "http",
      "url": "${base}/mcp",
      "headers": { "Authorization": "Bearer jot_${test ? "test" : "live"}_…" }
    }
  }
}`
  return { curl, js, py, mcp }
}

const MCP_TOOLS: [string, string][] = [
  ["generate_jot", "a widget from a brief and optional data (billed like /v1/jot)"],
  ["get_pricing", "the prices and limits"],
  ["start_signup", "a Stripe Checkout link for a new account"],
  ["claim_key", "the first key, after Checkout"],
  ["get_account", "usage this period, the next invoice, the limit and the keys"],
  ["get_usage", "tokens and cost by day"],
  ["create_key / revoke_key", "make or revoke keys"],
  ["set_monthly_limit", "the most the account can spend in a month"],
  ["billing_portal_link", "Stripe's portal: invoices, the card, cancelling"],
]

function ApiPage() {
  const [pricing, setPricing] = useState<Pricing | null>(null)
  // the prerendered page names the live API; the browser switches to the one it's really talking to
  const [base, setBase] = useState(API_LIVE)
  const [test, setTest] = useState(false)
  useReady()
  useEffect(() => {
    setBase(apiBase())
    setTest(onTestApi())
    jotApi
      .pricing()
      .then(setPricing)
      .catch(() => {})
  }, [])
  const s = samples(base, test)
  return (
    <div className="page page-bench page-model page-api">
      <header className="page-head">
        <div>
          <h1>API</h1>
          <p className="lede">
            <ExtLink href={HF.big}>jot-2b</ExtLink>, hosted: send a short request, get Jot back as it's written. Pay each month for the tokens you used; nothing up front, and nothing in a month you don't use it.
          </p>
        </div>
        <nav className="toc" aria-label="Sections">
          {TOC.map(([id, t]) => (
            <a key={id} href={`#${id}`}>
              {t}
            </a>
          ))}
        </nav>
      </header>
      {test ? (
        <p className="api-testnote" role="note">
          This copy of the page uses the test API: Stripe's sandbox, where a card like 4242 4242 4242 4242 signs up and nothing is charged.
        </p>
      ) : null}

      <Section id="a-pricing" title="Pricing" lede="Per token, like the big model APIs, at a fraction of their price.">
        <PricingTable pricing={pricing} />
        <p className="fine">
          Billed monthly in arrears through Stripe for the tokens counted that month. The GPUs start when a request comes in and stop when it's quiet, so the first request after a quiet spell waits a few seconds for
          one to start.
        </p>
      </Section>

      <Section id="a-account" title="Account">
        <AccountPanel pricing={pricing} />
      </Section>

      <Section id="a-use" title="Use it" lede="Two ways in: the Jot endpoint, with the data and the prompt handled for you, or the OpenAI-compatible endpoints any OpenAI client can call.">
        <div className="md-run-grid">
          <div>
            <p className="md-p">
              <code>POST /v1/jot</code> takes a <code>brief</code> and optional <code>data</code> (collections of rows: the model sees each one's name, size and first three rows, and binds the rest). With{" "}
              <code>"stream": true</code> it answers in server-sent events: <code>delta</code> events with text, then <code>done</code> with the token counts. Decoding is held to Jot's grammar unless you send{" "}
              <code>"grammar": false</code>.
            </p>
            <Code lang="sh" text={s.curl} />
          </div>
          <div>
            <p className="md-p">
              <code>/v1/chat/completions</code> and <code>/v1/completions</code> work with OpenAI's SDKs and anything built on them: streaming, <code>stream_options.include_usage</code>, <code>stop</code>,{" "}
              <code>temperature</code>. A chat without a system message gets the one the model was trained with.
            </p>
            <Code lang="ts" text={s.js} />
            <Code lang="py" text={s.py} />
          </div>
        </div>
      </Section>

      <Section id="a-mcp" title="MCP" lede="The same things this page does, as tools for an agent: a streamable HTTP MCP server, signed in by the key in its header.">
        <div className="md-run-grid">
          <Code lang="json" text={s.mcp} />
          <div className="table-box">
            <table className="data">
              <tbody>
                {MCP_TOOLS.map(([name, what]) => (
                  <tr key={name}>
                    <th scope="row">
                      <code>{name}</code>
                    </th>
                    <td className="wide">{what}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Section>

      <Section id="a-terms" title="Terms">
        <ul className="api-terms">
          <li>You pay monthly for the tokens your keys used, at the prices above, charged to the card on file. Prices can change with 30 days' notice by email; usage before then is billed at the old ones.</li>
          <li>Cancel any time in the billing portal: keys keep working to the end of the period, which is then billed and closed.</li>
          <li>Prompts and outputs aren't stored. What's kept is what billing needs: token counts per request and the account's keys (as hashes).</li>
          <li>The service comes as is, with no uptime promise. Keys used for abuse, or on an account whose payments fail, can be stopped.</li>
          <li>The weights are open (Apache-2.0) if you'd rather run it yourself: see the <a href="/model#m-run">Model</a> page.</li>
        </ul>
      </Section>
    </div>
  )
}
