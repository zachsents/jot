// Live mode on the hosted site: Claude through the AI Gateway, streamed as plain text. The key stays here.
import { passOk, streamModel, type GenerateBody } from "../generate"
import { SYSTEM } from "./_shared"

export const config = { maxDuration: 300 }

export async function POST(req: Request) {
  const key = process.env.AI_GATEWAY_API_KEY
  if (!key) return new Response("this deployment has no model key", { status: 503 })
  if (!passOk(req)) return new Response("live mode here takes a passcode, and that one didn't match", { status: 401 })
  const body = (await req.json().catch(() => ({}))) as GenerateBody
  try {
    const stream = await streamModel(key, SYSTEM(), body, req.signal)
    return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } })
  } catch (e) {
    return new Response(String((e as Error).message), { status: 502 })
  }
}
