// The hosted Jot API: jot-2b on GPUs that scale to zero (Modal), with keys and usage billing in Stripe. This page
// is one client of its account endpoints and its MCP server (/mcp) is another, with a tool for each thing the page
// does. The site stays static: it has no server of its own, and the API answers the browser directly (CORS).

export const API_LIVE = "https://zachsents--jot-api.us-east.modal.run"
export const API_TEST = "https://zachsents--jot-api-test.us-east.modal.run"

/** The live API on jotui.sents.dev; anywhere else (Vercel previews, local dev) the test one, on Stripe's sandbox. */
export const apiBase = () => (typeof location !== "undefined" && location.hostname !== "jotui.sents.dev" ? API_TEST : API_LIVE)
export const onTestApi = () => apiBase() === API_TEST

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

async function call<T>(method: string, path: string, opts: { key?: string; body?: unknown } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(apiBase() + path, {
      method,
      headers: { ...(opts.body !== undefined ? { "content-type": "application/json" } : {}), ...(opts.key ? { authorization: `Bearer ${opts.key}` } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    })
  } catch {
    throw new ApiError(0, "network", "The connection to the API failed. Check your connection. Try again.")
  }
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, json?.error?.code ?? "error", json?.error?.message ?? `The API returned HTTP ${res.status}.`)
  return json as T
}

export type Pricing = {
  model: string
  currency: string
  usd_per_million_tokens: { input: number; output: number }
  billing: string
  monthly_limit_usd: { default: number; max: number }
  context_tokens: number
  max_output_tokens: number
}

export type KeyRow = { id: string; label: string; created: number; this_key: boolean }

export type Account = {
  customer: string
  email: string | null
  mode: "live" | "test"
  subscription: { id: string | null; status: string | null; period_start: number | null; period_end: number | null }
  usage: { input_tokens: number; output_tokens: number; cost_usd: number }
  upcoming_invoice: { amount_due_usd: number; total_usd: number; period_end: number | null; next_payment_attempt: number | null } | null
  monthly_limit_usd: number
  keys: KeyRow[]
}

export type UsageDay = { date: string; input_tokens: number; output_tokens: number; cost_usd: number }

const here = () => `${location.origin}/model/api`

/** What makes a claim made again the same claim, so it gives the same key when the first answer got lost: random, and
 * kept (over a reload too) until the key is here. */
const claims = new Map<string, string>()
const claimSlot = (sessionId: string) => `jot-api-claim:${sessionId}`
function claimToken(sessionId: string) {
  const slot = claimSlot(sessionId)
  let token = claims.get(slot)
  try {
    token ??= localStorage.getItem(slot) ?? undefined
  } catch {}
  token ??= crypto.randomUUID() + crypto.randomUUID()
  claims.set(slot, token)
  try {
    localStorage.setItem(slot, token)
  } catch {}
  return token
}
/** The API's answers to a claim that asking again can't change. */
const CLAIM_OVER = new Set(["already_claimed", "no_such_session", "bad_session"])
export const claimIsOver = (err: unknown) => err instanceof ApiError && CLAIM_OVER.has(err.code)

export const jotApi = {
  pricing: () => call<Pricing>("GET", "/pricing"),
  /** A Stripe Checkout link: the card goes on file there; it comes back here with ?session_id=. */
  signup: (email: string) => call<{ url: string }>("POST", "/account/signup", { body: { email: email.trim() || undefined, return_url: here() } }),
  /** The new account's first key, once; asked again until it's here, it's the same one. */
  claim: (sessionId: string) => call<{ key: string; id: string; email?: string | null }>("POST", "/account/claim", { body: { session_id: sessionId, idempotency_key: claimToken(sessionId) } }),
  /** The claim is settled: nothing of it is kept. */
  forgetClaim: (sessionId: string) => {
    claims.delete(claimSlot(sessionId))
    try {
      localStorage.removeItem(claimSlot(sessionId))
    } catch {}
  },
  account: (key: string) => call<Account>("GET", "/account", { key }),
  usage: (key: string, days = 30) => call<{ days: UsageDay[] }>("GET", `/account/usage?days=${days}`, { key }),
  createKey: (key: string, label: string) => call<{ key: string; id: string; label: string }>("POST", "/account/keys", { key, body: { label } }),
  revokeKey: (key: string, id: string) => call<{ revoked: string }>("DELETE", `/account/keys/${encodeURIComponent(id)}`, { key }),
  setLimit: (key: string, usd: number) => call<{ monthly_limit_usd: number }>("POST", "/account/limit", { key, body: { monthly_limit_usd: usd } }),
  portal: (key: string) => call<{ url: string }>("POST", "/account/portal", { key, body: { return_url: here() } }),
}

/** The key the page is signed in with: this tab only, or this browser when asked to remember it. */
const SLOT = "jot-api-key"
export const savedKey = {
  get: (): string | null => {
    try {
      return sessionStorage.getItem(SLOT) ?? localStorage.getItem(SLOT)
    } catch {
      return null
    }
  },
  set(key: string, remember: boolean) {
    try {
      ;(remember ? localStorage : sessionStorage).setItem(SLOT, key)
      ;(remember ? sessionStorage : localStorage).removeItem(SLOT)
    } catch {}
  },
  remembered: () => {
    try {
      return localStorage.getItem(SLOT) !== null
    } catch {
      return false
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(SLOT)
      localStorage.removeItem(SLOT)
    } catch {}
  },
}

export const usd = (n: number, small = false) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: small && n > 0 && n < 0.995 ? 4 : 2 })
export const day = (unix: number | null | undefined) => (unix ? new Date(unix * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "–")
