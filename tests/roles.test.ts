import { beforeEach, describe, expect, it } from 'vitest'
import { createDemoApi } from '../src/lib/api/demo'
import { DEMO_PASSWORD } from '../src/lib/seed'
import { AccessDeniedError } from '../src/lib/api/types'

const as = async (email: string) => {
  const api = createDemoApi()
  await api.resetDemo?.()
  await api.signIn(email, DEMO_PASSWORD)
  return api
}

describe('roles in demo mode', () => {
  beforeEach(() => globalThis.localStorage?.clear())

  it('owner sees every order', async () => {
    const owner = await as('owner@orderflow.demo')
    expect(await owner.listOrders()).toHaveLength(72)
  })

  it('sales sees only their own customers and orders', async () => {
    const owner = await as('owner@orderflow.demo')
    const all = await owner.listOrders()
    const sales = await as('sales@orderflow.demo')
    const me = (await sales.currentUser())!
    const mine = await sales.listOrders()
    expect(mine.length).toBeGreaterThan(0)
    expect(mine.length).toBeLessThan(all.length)
    const customers = await sales.listCustomers()
    expect(customers.every((c) => c.owner_id === me.id)).toBe(true)
    const someoneElses = all.find((o) => !mine.some((m) => m.id === o.id))!
    expect(await sales.getOrder(someoneElses.id)).toBeNull()
    await expect(sales.changeStatus(someoneElses.id, 'confirmed')).rejects.toBeInstanceOf(AccessDeniedError)
  })

  it('warehouse sees only picking and shipped orders, and only moves them forward', async () => {
    const wh = await as('warehouse@orderflow.demo')
    const orders = await wh.listOrders()
    expect(orders.every((o) => o.status === 'picking' || o.status === 'shipped')).toBe(true)
    const picking = orders.find((o) => o.status === 'picking')!
    await expect(wh.changeStatus(picking.id, 'confirmed')).rejects.toBeInstanceOf(AccessDeniedError)
    const moved = await wh.changeStatus(picking.id, 'shipped')
    expect(moved.status).toBe('shipped')
    const { events } = (await wh.getOrder(picking.id))!
    expect(events[0]!.from_status).toBe('picking')
    expect(events[0]!.to_status).toBe('shipped')
  })

  it('sales cannot skip stages, import, or manage users', async () => {
    const sales = await as('sales@orderflow.demo')
    const fresh = (await sales.listOrders()).find((o) => o.status === 'new')!
    await expect(sales.changeStatus(fresh.id, 'done')).rejects.toBeInstanceOf(AccessDeniedError)
    await expect(sales.createOrdersBulk([])).rejects.toBeInstanceOf(AccessDeniedError)
    await expect(sales.setRole(fresh.created_by, 'owner')).rejects.toBeInstanceOf(AccessDeniedError)
  })

  it('a new order from sales always starts at "new"', async () => {
    const sales = await as('sales@orderflow.demo')
    const [c] = await sales.listCustomers()
    const [p] = await sales.listProducts()
    const o = await sales.createOrder({
      customer_id: c!.id,
      due_date: '2027-01-10',
      source: 'manual',
      status: 'done',
      items: [{ product_id: p!.id, qty: 10, price: p!.price }],
    })
    expect(o.status).toBe('new')
  })
})
