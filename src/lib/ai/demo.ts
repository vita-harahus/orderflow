/**
 * Demo-mode stand-in for the AI features. It runs in the browser with simple rules, so the
 * flows can be tried without an API key. With Supabase configured, the same calls go to the
 * `ai` Edge Function, which asks Claude (see supabase/functions/ai).
 */
import { addDays, format, nextDay, parseISO, type Day } from 'date-fns'
import type { AiApi, ColumnMapping, EmailDraft, ImportField } from './types'
import { norm, parseLooseDate, parseNumber, similarity } from './text'
import type { Product } from '../types'

const SYNONYMS: Record<ImportField, string[]> = {
  external_ref: ['order', 'order no', 'order number', 'order #', 'ref', 'reference', 'po', 'id', 'number', 'nr'],
  customer: ['customer', 'client', 'company', 'buyer', 'account', 'customer name', 'klient'],
  sku: ['sku', 'item code', 'article', 'art', 'code', 'part number', 'part no', 'product code'],
  product_name: ['product', 'item', 'description', 'goods', 'product name', 'item name', 'what'],
  qty: ['qty', 'quantity', 'amount', 'pcs', 'count', 'units', 'qty pcs'],
  price: ['price', 'unit price', 'cost', 'rate', 'unit', 'price per unit', 'usd'],
  due_date: ['due', 'due date', 'deadline', 'deliver by', 'delivery date', 'ship by', 'date needed', 'eta'],
  status: ['status', 'stage', 'state', 'progress'],
  assignee: ['manager', 'responsible', 'owner', 'assignee', 'sales', 'rep', 'who'],
  notes: ['notes', 'comment', 'comments', 'remarks', 'info'],
}

function valueHint(values: string[]): Partial<Record<ImportField, number>> {
  const v = values.filter(Boolean)
  if (!v.length) return {}
  const share = (f: (s: string) => boolean) => v.filter(f).length / v.length
  return {
    due_date: share((s) => parseLooseDate(s) !== null) * 0.5,
    sku: share((s) => /^[A-Z]{2,3}-[A-Z0-9-]+$/i.test(s.trim())) * 0.6,
    qty: share((s) => /^\d{1,6}$/.test(s.trim())) * 0.25,
    price: share((s) => /^\$?\d+[.,]\d{1,2}$/.test(s.trim())) * 0.35,
    status: share((s) => /done|sent|ship|pack|progress|new|confirm|wait/i.test(s)) * 0.45,
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Product kinds, most specific first ("assorted bolt kit" is a kit, not a bolt).
const KINDS = [
  'kit',
  'cartridge',
  'anchor',
  'rivet',
  'rod',
  'bracket',
  'hanger',
  'clamp',
  'tie',
  'washer',
  'nut',
  'screw',
  'bolt',
]
const productKind = (s: string) => KINDS.find((k) => new RegExp(`\\b${k}(s|es)?\\b`, 'i').test(s)) ?? null
const sizes = (s: string) =>
  [
    ...s
      .toLowerCase()
      .replace(/×/g, 'x')
      .matchAll(/\bm?\d+(?:\.\d+)?(?:\s*x\s*\d+)?\b/g),
  ].map((m) => m[0].replace(/\s/g, ''))

/** Same kind of product first, then the same size (M10x60), then the closest wording. */
function matchProduct(chunk: string, kind: string, products: Product[]) {
  const want = sizes(chunk).filter((x) => /^m\d|x/.test(x))
  let best: { item: Product; score: number } | null = null
  for (const p of products) {
    if (productKind(p.name) !== kind) continue
    const have = sizes(p.name)
    const sizeScore = want.length
      ? want.some((w) => have.includes(w))
        ? 1
        : want.some((w) => have.some((h) => h.startsWith(w) || w.startsWith(h)))
          ? 0.5
          : 0
      : 0.5
    const score = 0.45 + 0.4 * sizeScore + 0.15 * similarity(chunk, p.name)
    if (!best || score > best.score) best = { item: p, score }
  }
  return best
}

export const demoAi: AiApi = {
  live: false,

  async mapColumns(headers, sample) {
    await wait(900)
    const scored = headers.map((header, col) => {
      const hints = valueHint(sample.map((row) => String(row[col] ?? '')))
      const scores = (Object.keys(SYNONYMS) as ImportField[]).map((field) => {
        const nameScore = Math.max(
          ...SYNONYMS[field].map((syn) => (norm(header) === norm(syn) ? 1 : similarity(header, syn))),
        )
        return { field, score: Math.min(1, nameScore * 0.8 + (hints[field] ?? 0)) }
      })
      return { header, scores: scores.sort((a, b) => b.score - a.score) }
    })
    // Greedy assignment: strongest matches first, each field used once.
    const taken = new Set<ImportField>()
    const result = new Map<string, ColumnMapping>()
    const all = scored
      .flatMap((s) => s.scores.map((x) => ({ header: s.header, ...x })))
      .sort((a, b) => b.score - a.score)
    for (const c of all) {
      if (result.has(c.header) || taken.has(c.field) || c.score < 0.42) continue
      taken.add(c.field)
      result.set(c.header, {
        header: c.header,
        field: c.field,
        confidence: Math.round(c.score * 100) / 100,
        reason: c.score > 0.8 ? 'Header name matches' : 'Header and sample values look like this field',
      })
    }
    return headers.map(
      (h) => result.get(h) ?? { header: h, field: null, confidence: 0, reason: 'No clear match, will be skipped' },
    )
  },

  async parseEmail(text, { customers, products, today }) {
    await wait(1100)
    const warnings: string[] = []
    const lower = text.toLowerCase()

    // Customer: sender domain first, then company or contact name in the text.
    let customer_id: string | null = null
    let customer_reason = 'No customer found in the email'
    const domains = [...lower.matchAll(/[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]+)/g)].map((m) => m[1]!)
    const byDomain = customers.find((c) => domains.includes(c.email.split('@')[1]!.toLowerCase()))
    if (byDomain) {
      customer_id = byDomain.id
      customer_reason = `Sender’s email domain matches ${byDomain.name}`
    } else {
      const lines = text.split(/\n+/)
      let best: { id: string; score: number; why: string } | null = null
      for (const c of customers)
        for (const line of lines) {
          const s1 = lower.includes(c.name.toLowerCase()) ? 1 : similarity(line, c.name)
          const s2 = lower.includes(c.contact.toLowerCase()) ? 0.9 : 0
          const s = Math.max(s1, s2)
          if (!best || s > best.score)
            best = { id: c.id, score: s, why: s2 > s1 ? `Signed by ${c.contact}` : `Mentions ${c.name}` }
        }
      if (best && best.score >= 0.55) {
        customer_id = best.id
        customer_reason = best.why
      } else warnings.push('I could not tell which customer this is. Please pick one.')
    }

    // Items: one line or clause per product, e.g. "1,500 hex bolts M10x60", "20 boxes of the assorted bolt kit".
    const items: EmailDraft['items'] = []
    const seen = new Set<string>()
    const chunks = text
      .replace(/×/g, 'x')
      .split(/\n|;|:|,(?!\d{3})|(?<=[a-z)])\.\s|\band\b|&(?=\s*\d)/i)
      .map((x) => x.trim())
      .filter(Boolean)
    let lastQty = 0
    for (const chunk of chunks) {
      if (/^(from|to|subject|cc)\b/i.test(chunk)) continue
      const kind = productKind(chunk)
      const skuHit = products.find((p) => chunk.toUpperCase().includes(p.sku))
      if (!kind && !skuHit) continue
      // Take the quantity from what is left once sizes like M10x60, 5x50 or 300ml are removed.
      const withoutSizes = chunk.replace(
        /\bm\d+(\s*x\s*\d+)?\b|\b\d+(\.\d+)?\s*x\s*\d+\b|\b\d+\s*(mm|ml|cm|m)\b|[A-Z]{2}-[A-Z0-9-]+/gi,
        ' ',
      )
      const q = withoutSizes.match(/(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k(?![a-z]))?/i)
      let qty = q ? parseNumber(q[1]!)! * (q[2] ? 1000 : 1) : 0
      if (!qty && /same (number|amount|quantity)|as many/i.test(chunk)) qty = lastQty
      if (!qty) continue
      const hit = skuHit ? { item: skuHit, score: 0.99 } : matchProduct(chunk, kind!, products)
      if (!hit || seen.has(hit.item.id)) continue
      seen.add(hit.item.id)
      lastQty = qty
      items.push({
        product_id: hit.item.id,
        qty,
        matched_text: chunk.slice(0, 80),
        confidence: Math.round(hit.score * 100) / 100,
      })
    }
    if (!items.length) warnings.push('No products recognised. Add lines by hand.')
    items.filter((i) => i.confidence < 0.6).forEach((i) => warnings.push(`Check the product for “${i.matched_text}”.`))

    // Due date: explicit date, weekday, or "next week".
    const base = parseISO(today)
    let due_date: string | null = null
    let due_reason = 'No date in the email, set one by hand'
    const explicit =
      text.match(/\b(\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?)\b/) ||
      text.match(/\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?)\b/i) ||
      text.match(/\b(\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\b/i)
    const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    const wd = weekdays.findIndex((d) => new RegExp(`\\b(by|before|on|until|for)\\s+(next\\s+)?${d}`, 'i').test(text))
    if (explicit) {
      let raw = explicit[1]!.replace(/(st|nd|rd|th)\b/i, '')
      if (/^\d{1,2}[./]\d{1,2}$/.test(raw)) raw += `.${base.getFullYear()}`
      due_date = parseLooseDate(raw, base)
      if (due_date) due_reason = `Email says “${explicit[1]}”`
    } else if (wd >= 0) {
      due_date = format(nextDay(base, wd as Day), 'yyyy-MM-dd')
      due_reason = `Email says “${weekdays[wd]}”`
    } else if (/next week/i.test(text)) {
      due_date = format(addDays(base, 7), 'yyyy-MM-dd')
      due_reason = 'Email says “next week”'
    } else if (/asap|urgent/i.test(text)) {
      due_date = format(addDays(base, 2), 'yyyy-MM-dd')
      due_reason = 'Marked urgent, set two days from today'
    }
    if (!due_date) warnings.push('Set a due date.')

    const notes = text
      .split(/\n+/)
      .filter((l) => /deliver|site|gate|call|pallet|invoice|address|unload/i.test(l) && !/^(from|to|subject):/i.test(l))
      .map((l) => l.trim())
      .join(' ')
      .slice(0, 240)

    return { customer_id, customer_reason, due_date, due_reason, items, notes, warnings }
  },

  async weeklySummary({ orders }) {
    await wait(1200)
    const open = orders.filter((o) => o.status !== 'done')
    const late = open.filter((o) => o.due_date < new Date().toISOString().slice(0, 10))
    const stuck = open.filter((o) => o.days_in_stage >= 4 && !late.includes(o))
    const lines: string[] = []
    if (!open.length) return ['No open orders. A quiet week.']
    lines.push(
      late.length
        ? `${late.length} of ${open.length} open orders are past their due date, worth ${Math.round(late.reduce((s, o) => s + o.total, 0)).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}.`
        : `All ${open.length} open orders are on schedule.`,
    )
    const byStage = new Map<string, number>()
    late.forEach((o) => byStage.set(o.status, (byStage.get(o.status) ?? 0) + 1))
    const worst = [...byStage.entries()].sort((a, b) => b[1] - a[1])[0]
    if (worst && late.length > 1)
      lines.push(
        `Most late orders are stuck in ${worst[0]} (${worst[1]} of ${late.length}), so that stage is the bottleneck.`,
      )
    late
      .sort((a, b) => a.due_date.localeCompare(b.due_date))
      .slice(0, 2)
      .forEach((o) =>
        lines.push(
          `ORD-${o.number} for ${o.customer} is late in ${o.status} for ${o.days_in_stage} days (${o.assignee})${o.last_note ? `: “${o.last_note}”` : ', with no note on why'}.`,
        ),
      )
    if (stuck.length) lines.push(`${stuck.length} more orders have not moved for 4+ days and may become late next.`)
    return lines.slice(0, 5)
  },
}
