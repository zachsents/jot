import { DEFAULT_MODEL, passOk } from "../generate"

export function GET(req: Request) {
  if (!process.env.AI_GATEWAY_API_KEY) return Response.json({ live: false, reason: "this deployment has no model key" })
  return Response.json({ live: true, locked: !passOk(req), model: DEFAULT_MODEL }, { headers: { "cache-control": "no-store" } })
}
