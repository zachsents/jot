// Token counts for the split view's comparison: o200k always, Claude's own count when the key is here.
import { counts } from "../../scripts/measure"
import { passOk } from "../generate"

export async function POST(req: Request) {
  const { texts } = ((await req.json().catch(() => ({}))) ?? {}) as { texts?: Record<string, string> }
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(texts ?? {}).slice(0, 4)) out[k] = await counts(String(v).slice(0, 20000), { claude: passOk(req) }).catch(() => null)
  return Response.json(out)
}
