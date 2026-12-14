import { describe, expect, it } from 'vitest'
import { demoAi } from '../src/lib/ai/demo'
import { buildDataset } from '../src/lib/seed'

const today = new Date(2026, 11, 13) // a Sunday
const data = buildDataset(today)
const sku = (id: string) => data.products.find((p) => p.id === id)!.sku
const ctx = { customers: data.customers, products: data.products, today: '2026-12-13' }

describe('demo stand-in for the email reader', () => {
  it('reads the Harbor Build email', async () => {
    const d = await demoAi.parseEmail(
      `From: Ethan Brooks <ethan@harborbuild.example>
Subject: Order for the Riverside site

could you send us the following for the Riverside project:
- 1,500 hex bolts M10x60
- 1500 M10 nuts and the same number of M10 washers
- 40 wedge anchors M12×120

We need it on site by Friday. Please deliver to gate B and call me 30 min before.`,
      ctx,
    )
    expect(data.customers.find((c) => c.id === d.customer_id)?.name).toBe('Harbor Build Co.')
    expect(d.due_date).toBe('2026-12-18')
    const lines = Object.fromEntries(d.items.map((i) => [sku(i.product_id), i.qty]))
    expect(lines['HB-M10-60']).toBe(1500)
    expect(lines['NT-M10']).toBe(1500)
    expect(lines['AN-M12-120']).toBe(40)
    expect(d.notes).toMatch(/gate B/)
  })

  it('reads the Cedar & Pine email signed by name', async () => {
    const d = await demoAi.parseEmail(
      `Hello,

Sofia here from Cedar & Pine Furniture. Same as last time please: 3000 wood screws 5x50 Torx, 20 boxes of the assorted bolt kit and 600 angle brackets 90x60.

Could it arrive before Dec 22? Invoice to head office as usual.

Best regards,
Sofia Martins`,
      ctx,
    )
    expect(data.customers.find((c) => c.id === d.customer_id)?.name).toBe('Cedar & Pine Furniture')
    expect(d.due_date).toBe('2026-12-22')
    const lines = Object.fromEntries(d.items.map((i) => [sku(i.product_id), i.qty]))
    expect(lines).toEqual({ 'WD-5-50': 3000, 'BX-MIX-1': 20, 'BR-90-60': 600 })
  })
})
