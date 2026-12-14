/**
 * Edge Function "ai": the only place that holds the Anthropic API key.
 * Secrets: ANTHROPIC_API_KEY, ANTHROPIC_MODEL (a current Claude model id).
 * Deploy: supabase functions deploy ai
 */
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { mapColumns, parseEmail, RefusedError, weeklySummary } from './handlers.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// Simple per-user limit. It lives in memory, so it resets when the function restarts;
// good enough to stop a stuck button from burning credits.
const LIMIT = 30
const WINDOW_MS = 10 * 60 * 1000
const calls = new Map<string, number[]>()
function overLimit(userId: string) {
  const now = Date.now()
  const recent = (calls.get(userId) ?? []).filter((t) => now - t < WINDOW_MS)
  recent.push(now)
  calls.set(userId, recent)
  return recent.length > LIMIT
}

const WHO_CAN: Record<string, string[]> = {
  map_columns: ['owner'],
  parse_email: ['owner', 'sales'],
  weekly_summary: ['owner'],
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const model = Deno.env.get('ANTHROPIC_MODEL')
  if (!Deno.env.get('ANTHROPIC_API_KEY') || !model) return json({ error: 'AI is not set up on the server yet.' }, 500)

  // Act as the signed-in person, so Row Level Security applies to every read below.
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: auth } = await sb.auth.getUser()
  if (!auth.user) return json({ error: 'Please sign in.' }, 401)
  const { data: me } = await sb.from('profiles').select('role').eq('id', auth.user.id).single()

  let body: { action?: string; payload?: Record<string, unknown> }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  const action = body.action ?? ''
  if (!WHO_CAN[action]) return json({ error: 'Unknown action' }, 400)
  if (!me || !WHO_CAN[action].includes(me.role)) return json({ error: 'Your role cannot use this.' }, 403)
  if (overLimit(auth.user.id)) return json({ error: 'Too many AI requests. Try again in a few minutes.' }, 429)

  const ctx = { client: new Anthropic(), model }
  const p = body.payload ?? {}
  try {
    if (action === 'map_columns') {
      return json({
        result: await mapColumns(ctx, {
          headers: (p.headers as string[]) ?? [],
          sample: (p.sample as string[][]) ?? [],
        }),
      })
    }
    if (action === 'parse_email') {
      // Only the customers this person may see, straight from the database.
      const [customers, products] = await Promise.all([
        sb.from('customers').select('id, name, contact, email'),
        sb.from('products').select('id, sku, name'),
      ])
      return json({
        result: await parseEmail(ctx, {
          text: String(p.text ?? ''),
          today: String(p.today ?? new Date().toISOString().slice(0, 10)),
          customers: customers.data ?? [],
          products: products.data ?? [],
        }),
      })
    }
    return json({
      result: await weeklySummary(ctx, { today: String(p.today ?? ''), orders: (p.orders as unknown[]) ?? [] }),
    })
  } catch (e) {
    if (e instanceof RefusedError) return json({ error: e.message }, 422)
    console.error(e)
    return json({ error: 'The AI request failed. Please try again.' }, 502)
  }
})
