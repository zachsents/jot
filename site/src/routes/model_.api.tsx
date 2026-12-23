// /model/api: jot-2b as a hosted API. Pricing, signing up (a card on file through Stripe Checkout), the account's
// keys, usage and monthly limit, and how to call it. Everything here goes through the API's own account endpoints
// (lib/jot-api.ts); its MCP server has a tool for each of the same things.
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { AlertDialog, AlertDialogBackdrop, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from "@ui-sdk/react/alert-dialog"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input"
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react"
import { CopyButton } from "../components/copy-button"
import { Btn, ExtLink, Icon } from "../components/ui"
import { API_LIVE, ApiError, apiBase, claimIsOver, day, jotApi, onTestApi, savedKey, usd, type Account, type Pricing, type UsageDay } from "../lib/jot-api"
import { HF } from "../lib/model"
import { useReady } from "../lib/ready"
import { seo } from "../lib/seo"

export const Route = createFileRoute("/model_/api")({
  validateSearch: (s: Record<string, unknown>): { session_id?: string } => (typeof s.session_id === "string" && s.session_id ? { session_id: s.session_id } : {}),
  head: () =>
    seo({
      title: "API · Jot",
      path: "/model/api",
      description: "The hosted jot-2b API streams Jot through Jot and OpenAI-compatible endpoints. The MCP server supports all page actions. Pay monthly per token with no upfront charge.",
    }),
  component: ApiPage,
})

/** A typical request (median of the speed bench's prompts): the brief with some data in, one widget out. */
const TYPICAL = { input: 330, output: 650 }

const TOC = [
  ["a-pricing", "Pricing"],
  ["a-account", "Account"],
  ["a-use", "Endpoints"],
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
    <div className="table-box api-pricing api-rows">
      <table className="data">
        <tbody>
          <tr>
            <th scope="row">Input tokens</th>
            <td className="n">{p ? `${usd(p.input)} per million` : "…"}</td>
            <td className="wide dim">The prompt includes your brief and data.</td>
          </tr>
          <tr>
            <th scope="row">Output tokens</th>
            <td className="n">{p ? `${usd(p.output)} per million` : "…"}</td>
            <td className="wide dim">The model returns Jot source.</td>
          </tr>
          <tr>
            <th scope="row">Typical widget</th>
            <td className="n">{typical !== null ? `about ${usd(typical, true)}` : "…"}</td>
            <td className="wide dim">
              A typical widget uses about {TYPICAL.input} input tokens and {TYPICAL.output} output tokens. That costs about one dollar per {typical ? Math.round(1 / typical).toLocaleString("en-US") : "…"} widgets.
            </td>
          </tr>
          <tr>
            <th scope="row">Monthly limit</th>
            <td className="n">{pricing ? `${usd(pricing.monthly_limit_usd.default)} by default` : "…"}</td>
            <td className="wide dim">The API blocks requests when monthly usage reaches this limit. You can set a limit up to {pricing ? usd(pricing.monthly_limit_usd.max) : "…"}.</td>
          </tr>
          <tr>
            <th scope="row">Context per request</th>
            <td className="n">{pricing ? `${tokens(pricing.context_tokens)} tokens` : "…"}</td>
            <td className="wide dim">The limit includes the prompt and response. The response can contain up to {pricing ? tokens(pricing.max_output_tokens) : "…"} tokens.</td>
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
      <h3>Get an API key</h3>
      <p className="api-card-p">Add a card through Stripe. You pay nothing today. Each month, you pay only for the tokens you use. If you use none, you pay nothing.</p>
      <Field className="api-field">
        <FieldLabel className="api-label">Email</FieldLabel>
        <Input className="jot-input" type="email" autoComplete="email" placeholder="you@example.com" value={email} onValueChange={(v) => setEmail(String(v))} disabled={busy} />
        <FieldDescription className="api-hint">Enter your email for receipts. If you skip this field, Stripe requests it at checkout.</FieldDescription>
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
      <h3>Sign in with an API key</h3>
      <p className="api-card-p">Check usage and your next invoice. Manage keys and the monthly limit.</p>
      <Field className="api-field">
        <FieldLabel className="api-label">API key</FieldLabel>
        <PasswordInput className="jot-input-wrap api-secret" value={key} onValueChange={(v) => setKey(v)} disabled={busy} autoComplete="off">
          <PasswordInputControl className="jot-input" placeholder="jot_live_…" />
          <Tooltip type="label">
            <TooltipTrigger
              render={
                <PasswordInputToggle className="jot-btn jot-btn-icon api-eye" data-variant="ghost" data-size="sm" aria-label="Show API key">
                  {(state) => <Icon name={state.visible ? "eye-off" : "eye"} size={14} />}
                </PasswordInputToggle>
              }
            />
            <TooltipContent className="jot-tooltip">Show API key</TooltipContent>
          </Tooltip>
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
          {busy ? "Signing in…" : "Sign in"}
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
        <b>This page shows the key only once.</b> Copy it now. Store it securely. Anyone with this key can charge usage to the account up to the monthly limit.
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
      setNote({ ok: false, text: `Enter a limit from $1 to ${usd(max)}.` })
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
              <th scope="col">Key ID</th>
              <th scope="col">Created</th>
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
                          ? "This session uses the key. Revocation ends this session. Other clients lose access with this key within a minute."
                          : "Clients lose access with this key within a minute. You cannot restore the key. Create a new one if necessary."}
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
          <FieldLabel className="api-label">Label for the new key</FieldLabel>
          <Input className="jot-input" maxLength={40} placeholder="my app" value={label} onValueChange={(v) => setLabel(String(v))} disabled={busy} />
        </Field>
        <Btn type="submit" disabled={busy}>
          {busy ? "Creating key…" : "Create key"}
        </Btn>
        {error ? <span className="api-error" role="alert">{error}</span> : null}
      </form>
      {made ? (
        <NewKey value={made} title="Your new key">
          <div className="api-row">
            <Btn onClick={() => setMade(null)}>I saved the key</Btn>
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

  if (!account) return error ? <p className="api-error" role="alert">{error}</p> : <p className="fine">Loading account…</p>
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
            {portalBusy ? "Opening Stripe…" : "Invoices, card and cancellation"}
          </Btn>
          <Btn variant="ghost" onClick={onSignOut}>
            Sign out
          </Btn>
        </div>
      </div>
      {status !== "active" && status !== "trialing" ? (
        <p className="api-error" role="alert">
          The API blocks requests while the subscription is {status ?? "missing"}. Update the card in the billing portal or sign up again.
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

/** `session`: the claim can still be made again (the answer got lost, or the API had trouble). */
type Phase = { kind: "starting" } | { kind: "out" } | { kind: "claiming" } | { kind: "claimed"; key: string } | { kind: "claim-failed"; error: string; session?: string } | { kind: "in"; key: string }

function AccountPanel({ pricing }: { pricing: Pricing | null }) {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: "/model/api" })
  const [phase, setPhase] = useState<Phase>({ kind: "starting" })

  const signOut = useCallback(() => {
    savedKey.clear()
    setPhase({ kind: "out" })
  }, [])

  const claim = useCallback(
    (session: string) => {
      // The session id stays in the address until the claim is settled, so a reload makes it again too.
      const settle = () => {
        jotApi.forgetClaim(session)
        void navigate({ search: {}, replace: true, hash: "a-account" })
      }
      setPhase({ kind: "claiming" })
      jotApi.claim(session).then(
        (r) => {
          savedKey.set(r.key, false)
          setPhase({ kind: "claimed", key: r.key })
          settle()
        },
        (err) => {
          const over = claimIsOver(err)
          setPhase({ kind: "claim-failed", error: message(err), ...(over ? {} : { session }) })
          if (over) settle()
        },
      )
    },
    [navigate],
  )

  useEffect(() => {
    if (search.session_id) {
      claim(search.session_id)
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
        <NewKey value={phase.key} title="Your API key">
          <div className="api-row">
            <Btn tone="accent" variant="solid" onClick={() => setPhase({ kind: "in", key: phase.key })}>
              I saved the key. Open my account.
            </Btn>
          </div>
        </NewKey>
      )
    case "claim-failed": {
      const { session } = phase
      if (session)
        return (
          <div className="api-grid">
            <div className="api-card">
              <h3>Get your API key</h3>
              <p className="api-error" role="alert">
                {phase.error}
              </p>
              <p className="api-card-p">You do not have to sign up again. This page keeps your signup until it receives the key.</p>
              <div className="api-row">
                <Btn tone="accent" variant="solid" onClick={() => claim(session)}>
                  Try again
                </Btn>
              </div>
            </div>
          </div>
        )
      return (
        <div className="api-grid">
          <p className="api-error api-grid-full" role="alert">
            {phase.error}
          </p>
          <SignUp />
          <SignIn onKey={openWith} />
        </div>
      )
    }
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
  ["generate_jot", "Generate a widget from a brief and optional data. The /v1/jot rates apply."],
  ["get_pricing", "List prices and limits."],
  ["start_signup", "Get a Stripe Checkout link for a new account."],
  ["claim_key", "Get the first key after Checkout."],
  ["get_account", "Check current usage and the next invoice. List the limit and keys."],
  ["get_usage", "Get daily token counts and costs."],
  ["create_key / revoke_key", "Create or revoke a key."],
  ["set_monthly_limit", "Set the maximum monthly cost for the account."],
  ["billing_portal_link", "Open Stripe to view invoices, update the card or cancel the subscription."],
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
          <h1>Jot API</h1>
          <p className="lede">
            The hosted <ExtLink href={HF.big}>jot-2b</ExtLink> model streams Jot in response to a short request. You pay monthly for the tokens you use. There is no upfront charge or fee for months without usage.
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
          This page uses the test API and the Stripe sandbox. Use a test card such as 4242 4242 4242 4242 to sign up. Stripe does not charge the card.
        </p>
      ) : null}

      <Section id="a-pricing" title="Pricing" lede="The API charges per token at lower rates than large model APIs.">
        <PricingTable pricing={pricing} />
        <p className="fine">
          Stripe charges your card at the end of each month for that month’s tokens. GPUs start on demand and stop when idle.
          The first request after an idle period takes about 10 seconds longer because a GPU has to start.
        </p>
      </Section>

      <Section id="a-account" title="Account">
        <AccountPanel pricing={pricing} />
      </Section>

      <Section id="a-use" title="Endpoints" lede="The Jot endpoint prepares the prompt and data for you. You can also use any OpenAI client with the compatible endpoints.">
        <div className="md-run-grid">
          <div>
            <p className="md-p">
              <code>POST /v1/jot</code> accepts a <code>brief</code> and optional <code>data</code>. For each collection, the prompt includes its name, size and first three rows. The model binds the remaining rows. With{" "}
              <code>"stream": true</code>, the API returns server-sent events. Each <code>delta</code> contains text. The final <code>done</code> event includes token counts. The decoder enforces the Jot grammar unless you send{" "}
              <code>"grammar": false</code>.
            </p>
            <Code lang="sh" text={s.curl} />
          </div>
          <div>
            <p className="md-p">
              <code>/v1/chat/completions</code> and <code>/v1/completions</code> support OpenAI SDKs and their clients. Both endpoints support streaming, <code>stream_options.include_usage</code>, <code>stop</code> and{" "}
              <code>temperature</code>. If you omit the system message in chat, the API uses the system message from training.
            </p>
            <Code lang="ts" text={s.js} />
            <Code lang="py" text={s.py} />
          </div>
        </div>
      </Section>

      <Section id="a-mcp" title="MCP" lede="The Streamable HTTP MCP server provides agent tools for all actions on this page. Send the API key in the Authorization header.">
        <div className="md-run-grid">
          <Code lang="json" text={s.mcp} />
          <div className="table-box api-rows">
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
          <li>Each month, we charge your card for the tokens your keys used at the prices above. We can change prices with 30 days’ notice by email. The old prices apply to usage before the change.</li>
          <li>You can cancel at any time in the billing portal. Your keys remain active until the end of the period. We then charge your card and close that period.</li>
          <li>We do not store prompts or outputs. For billing, we keep token counts per request and hashes of the account’s keys.</li>
          <li>We provide the service as is without an uptime guarantee. We can disable keys for abuse or if payments fail on the account.</li>
          <li>To run the model yourself, use the open weights (Apache-2.0). See <a href="/model#m-run">Jot models</a>.</li>
        </ul>
      </Section>
    </div>
  )
}
