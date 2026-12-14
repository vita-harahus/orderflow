/** Calls the `ai` Supabase Edge Function, which talks to Claude on the server. */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { AiApi } from './types'

export function createRemoteAi(sb: SupabaseClient): AiApi {
  const call = async <T>(action: string, payload: unknown): Promise<T> => {
    const { data, error } = await sb.functions.invoke('ai', { body: { action, payload } })
    if (error) throw new Error(error.message)
    if (data?.error) throw new Error(data.error)
    return data.result as T
  }
  return {
    live: true,
    mapColumns: (headers, sample) => call('map_columns', { headers, sample }),
    // The server reads customers and products itself, as this user, so it only offers what they may see.
    parseEmail: (text, { today }) => call('parse_email', { text, today }),
    weeklySummary: (input) => call<{ lines: string[] }>('weekly_summary', input).then((r) => r.lines),
  }
}
