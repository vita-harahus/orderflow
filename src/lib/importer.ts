/**
 * Turns rows from an old spreadsheet into order drafts.
 * Pure functions: no API calls, so the logic is easy to test.
 */
import { addDays, format } from 'date-fns'
import type { ColumnMapping, ImportField } from './ai/types'
import { bestMatch, normalizeStatus, parseLooseDate, parseNumber } from './ai/text'
import type { Customer, OrderStatus, Product, Profile } from './types'

export type Cell = string | number | boolean | Date | null

export interface DraftLine {
  product_id: string
  qty: number
  price: number
  label: string
}

export interface DraftOrder {
  ref: string
  customerName: string
  customerId: string | null
  due: string
  status: OrderStatus
  assigneeId: string | null
  notes: string
  lines: DraftLine[]
  warnings: string[]
}

export const cellText = (v: Cell | undefined) =>
  v instanceof Date ? format(v, 'yyyy-MM-dd') : v === null || v === undefined ? '' : String(v)

/** Finds the header row (first row with 3+ filled cells) and the data rows under it. */
export function splitSheet(data: Cell[][]): { headers: string[]; rows: Cell[][] } {
  const headerIdx = data.findIndex((r) => r.filter((c) => c !== null && c !== '').length >= 3)
  if (headerIdx < 0) return { headers: [], rows: [] }
  const headers = data[headerIdx]!.map((h) => cellText(h).trim())
  const rows = data.slice(headerIdx + 1).filter((r) => r.some((c) => c !== null && String(c).trim() !== ''))
  return { headers, rows }
}

export function buildDrafts(
  rows: Cell[][],
  mapping: ColumnMapping[],
  ref: { customers: Customer[]; products: Product[]; profiles: Profile[]; today?: Date },
): DraftOrder[] {
  const today = ref.today ?? new Date()
  const colOf = (f: ImportField) => mapping.findIndex((m) => m.field === f)
  const get = (r: Cell[], f: ImportField): Cell => {
    const i = colOf(f)
    return i >= 0 ? (r[i] ?? null) : null
  }

  // Rows that share an order number become one order with several lines.
  const groups = new Map<string, Cell[][]>()
  rows.forEach((r, i) => {
    const key = cellText(get(r, 'external_ref')).trim() || `row-${i + 1}`
    groups.set(key, [...(groups.get(key) ?? []), r])
  })

  return [...groups.entries()].map(([key, rs]) => {
    const warnings: string[] = []

    const customerName = rs.map((r) => cellText(get(r, 'customer')).trim()).find(Boolean) ?? ''
    const cm = customerName ? bestMatch(customerName, ref.customers, (c) => c.name, 0.5) : null
    if (!customerName) warnings.push('No customer in this order')
    else if (!cm) warnings.push(`New customer “${customerName}” will be created`)

    const rawDue = rs.map((r) => get(r, 'due_date')).find((v) => v !== null && v !== '') ?? null
    const parsedDue = parseLooseDate(rawDue, today)
    if (!parsedDue)
      warnings.push(
        rawDue
          ? `Date “${cellText(rawDue)}” not recognised, set to a week from today`
          : 'No due date, set to a week from today',
      )
    const due = parsedDue ?? format(addDays(today, 7), 'yyyy-MM-dd')

    const rawStatus = rs.map((r) => cellText(get(r, 'status'))).find(Boolean) ?? ''
    const status = rawStatus ? normalizeStatus(rawStatus).status : 'new'

    const who = rs.map((r) => cellText(get(r, 'assignee'))).find(Boolean) ?? ''
    const assigneeId = who ? (bestMatch(who, ref.profiles, (p) => p.full_name, 0.3)?.item.id ?? null) : null
    if (who && !assigneeId) warnings.push(`Nobody called “${who}” in the team, left unassigned`)

    const lines: DraftLine[] = []
    for (const r of rs) {
      const sku = cellText(get(r, 'sku')).trim().toUpperCase()
      const name = cellText(get(r, 'product_name')).trim()
      const p =
        ref.products.find((x) => x.sku === sku) ??
        (name ? bestMatch(name, ref.products, (x) => x.name, 0.4)?.item : undefined)
      const qty = parseNumber(get(r, 'qty')) ?? 0
      if (!p) {
        warnings.push(`Unknown product “${sku || name}”, line skipped`)
        continue
      }
      if (qty <= 0) {
        warnings.push(`No quantity for ${p.sku}, line skipped`)
        continue
      }
      lines.push({
        product_id: p.id,
        qty,
        price: parseNumber(get(r, 'price')) ?? p.price,
        label: `${p.sku} · ${p.name}`,
      })
    }

    const notes = [
      rs.map((r) => cellText(get(r, 'notes')).trim()).find(Boolean) ?? '',
      key.startsWith('row-') ? '' : `Old ref: ${key}`,
    ]
      .filter(Boolean)
      .join(' · ')

    return {
      ref: key,
      customerName: cm?.item.name ?? customerName,
      customerId: cm?.item.id ?? null,
      due,
      status,
      assigneeId,
      notes,
      lines,
      warnings,
    }
  })
}
