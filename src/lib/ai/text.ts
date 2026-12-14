/** Small text helpers shared by the import and email features. */
import type { OrderStatus } from '../types'

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[×x](?=\d)/g, 'x')
    .replace(/[^a-z0-9x]+/g, ' ')
    .trim()

const STOP = new Set(['the', 'and', 'co', 'ltd', 'inc', 'llc', 'of', 'a', 'pcs', 'pc'])
export const tokens = (s: string) =>
  norm(s)
    .split(' ')
    .filter((t) => t && !STOP.has(t))

/** Similarity 0..1: token overlap plus character trigrams, robust to typos and word order. */
export function similarity(a: string, b: string) {
  const ta = new Set(tokens(a))
  const tb = new Set(tokens(b))
  if (!ta.size || !tb.size) return 0
  let inter = 0
  ta.forEach((t) => tb.has(t) && inter++)
  const jac = inter / (ta.size + tb.size - inter)
  const tri = (s: string) => {
    const x = `  ${norm(s)} `
    const out = new Set<string>()
    for (let i = 0; i < x.length - 2; i++) out.add(x.slice(i, i + 3))
    return out
  }
  const ga = tri(a)
  const gb = tri(b)
  let gi = 0
  ga.forEach((g) => gb.has(g) && gi++)
  const dice = (2 * gi) / (ga.size + gb.size)
  return Math.max(jac, dice * 0.95)
}

export function bestMatch<T>(needle: string, items: T[], key: (t: T) => string, min = 0.45) {
  let best: { item: T; score: number } | null = null
  for (const item of items) {
    const score = similarity(needle, key(item))
    if (!best || score > best.score) best = { item, score }
  }
  return best && best.score >= min ? best : null
}

const STATUS_WORDS: [OrderStatus, RegExp][] = [
  ['done', /\b(done|delivered|complete|completed|closed|finished)\b/],
  ['shipped', /\b(shipped|sent|dispatched|in transit|on the way|out for delivery)\b/],
  ['picking', /\b(picking|packing|packed|in progress|warehouse|preparing|assembling)\b/],
  ['confirmed', /\b(confirmed|approved|accepted|ok|paid)\b/],
  ['new', /\b(new|draft|waiting|pending|quote|open|todo|to do)\b/],
]

export function normalizeStatus(raw: string): { status: OrderStatus; exact: boolean } {
  const s = norm(raw)
  for (const [status, re] of STATUS_WORDS) if (re.test(s)) return { status, exact: s === status }
  return { status: 'new', exact: false }
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`

/** "Jan 12" typed in December means next January, not eleven months ago. */
function nearYear(monthIdx: number, day: number, today: Date) {
  let y = today.getFullYear()
  const days = (new Date(y, monthIdx, day).getTime() - today.getTime()) / 86400000
  if (days < -60) y += 1
  return ymd(y, monthIdx + 1, day)
}

/** Parses the date formats people actually type into spreadsheets. Returns YYYY-MM-DD or null. */
export function parseLooseDate(raw: unknown, today = new Date()): string | null {
  if (raw instanceof Date && !isNaN(raw.getTime())) return ymd(raw.getFullYear(), raw.getMonth() + 1, raw.getDate())
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    // Excel serial date
    const d = new Date(Date.UTC(1899, 11, 30) + raw * 86400000)
    return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
  }
  const s = String(raw ?? '')
    .trim()
    .toLowerCase()
  if (!s) return null
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return ymd(+m[1]!, +m[2]!, +m[3]!)
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/)
  if (m) {
    let a = +m[1]!
    let b = +m[2]!
    let y = +m[3]!
    if (y < 100) y += 2000
    // 20.12.2026 or 20/12/2026 → day first. 12/20/2026 → month first.
    if (s.includes('.') || a > 12) [a, b] = [b, a]
    if (a > 12) return null
    return ymd(y, a, b)
  }
  m = s.match(/^(\d{1,2})\s*([a-z]{3})[a-z]*\.?\s*(\d{4})?$/) || null
  if (m) {
    const mi = MONTHS.indexOf(m[2]!)
    if (mi >= 0) return m[3] ? ymd(+m[3], mi + 1, +m[1]!) : nearYear(mi, +m[1]!, today)
  }
  m = s.match(/^([a-z]{3})[a-z]*\.?\s*(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?$/)
  if (m) {
    const mi = MONTHS.indexOf(m[1]!)
    if (mi >= 0) return m[3] ? ymd(+m[3], mi + 1, +m[2]!) : nearYear(mi, +m[2]!, today)
  }
  return null
}

export function parseNumber(raw: unknown): number | null {
  if (typeof raw === 'number') return raw
  const s = String(raw ?? '')
    .replace(/[$€£\s]/g, '')
    .replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(',', '.')
  const m = s.match(/(-?\d+(?:\.\d+)?)(k(?![a-z]))?/i)
  if (!m) return null
  return parseFloat(m[1]!) * (m[2] ? 1000 : 1)
}
