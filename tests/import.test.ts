import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readSheet } from 'read-excel-file/node'
import { demoAi } from '../src/lib/ai/demo'
import { buildDrafts, splitSheet, type Cell } from '../src/lib/importer'
import { buildDataset } from '../src/lib/seed'

const today = new Date(2026, 11, 13)
const data = buildDataset(today)

describe('Excel import with the sample file', async () => {
  const sheet = (await readSheet(
    readFileSync(new URL('../src/assets/legacy-orders.xlsx', import.meta.url)),
  )) as Cell[][]
  const { headers, rows } = splitSheet(sheet)
  const mapping = await demoAi.mapColumns(
    headers,
    rows.slice(0, 8).map((r) => r.map((c) => String(c ?? ''))),
  )
  const field = (h: string) => mapping.find((m) => m.header === h)?.field

  it('skips the title row and finds the real headers', () => {
    expect(headers[0]).toBe('Order #')
    expect(rows).toHaveLength(26)
  })

  it('matches every messy column', () => {
    expect(field('Order #')).toBe('external_ref')
    expect(field('Client')).toBe('customer')
    expect(field('Item code')).toBe('sku')
    expect(field('Description')).toBe('product_name')
    expect(field('Qty (pcs)')).toBe('qty')
    expect(field('Unit $')).toBe('price')
    expect(field('Deliver by')).toBe('due_date')
    expect(field('Stage')).toBe('status')
    expect(field('Manager')).toBe('assignee')
    expect(field('Comments')).toBe('notes')
  })

  const drafts = buildDrafts(rows, mapping, { ...data, today })
  const byRef = (r: string) => drafts.find((d) => d.ref === r)!

  it('groups rows into orders', () => {
    expect(drafts).toHaveLength(13)
    expect(byRef('A-2302').lines).toHaveLength(3)
  })

  it('matches customer names written differently', () => {
    expect(byRef('A-2292').customerName).toBe('Cedar & Pine Furniture')
    expect(byRef('A-2293').customerName).toBe('Alpine Roofing')
    expect(byRef('A-2294').customerName).toBe('Ironside Steelworks')
    expect(byRef('A-2295').customerId).toBeNull() // Lakeside Joinery is new
  })

  it('matches products by code or by description', () => {
    expect(byRef('A-2292').lines.map((l) => l.label.split(' · ')[0])).toEqual(['WD-5-50', 'WD-6-80'])
    expect(byRef('A-2292').lines[1]!.qty).toBe(3000)
    expect(byRef('A-2291').lines[2]!.qty).toBe(2400)
  })

  it('cleans dates and stages', () => {
    expect(byRef('A-2292').due).toBe('2026-12-22')
    expect(byRef('A-2294').due).toBe('2027-01-12')
    expect(byRef('A-2293').status).toBe('picking')
    expect(byRef('A-2296').status).toBe('shipped')
    expect(byRef('A-2298').status).toBe('done')
  })

  it('flags what a person should check', () => {
    expect(byRef('A-2300').warnings.join(' ')).toMatch(/not recognised/)
    expect(byRef('A-2303').warnings.join(' ')).toMatch(/Unknown product/)
  })
})
