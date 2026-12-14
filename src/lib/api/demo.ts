/**
 * Demo backend: keeps data in localStorage so the app runs with no accounts or servers.
 * Every read and write goes through the same role rules the database enforces with RLS,
 * so signing in as Sales or Warehouse shows exactly what those people would see.
 */
import { buildDataset, DEMO_PASSWORD, type Dataset } from '../seed'
import { canSeeCustomer, canSeeOrder, canTransition, can } from '../permissions'
import type { Customer, NewOrderInput, Order, OrderEvent, Profile } from '../types'
import { AccessDeniedError, type DataApi } from './types'

const STORE_KEY = 'orderflow.demo.v1'
const SESSION_KEY = 'orderflow.demo.session'

const nowISO = () => new Date().toISOString()
const newId = () => crypto.randomUUID()
const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms))

// Storage can be missing or blocked (private mode, sandboxed frames, tests).
// Fall back to memory so the demo still works for that visit.
const memory = new Map<string, string>()
const store = {
  get(k: string): string | null {
    try {
      return globalThis.localStorage?.getItem(k) ?? memory.get(k) ?? null
    } catch {
      return memory.get(k) ?? null
    }
  },
  set(k: string, v: string) {
    memory.set(k, v)
    try {
      globalThis.localStorage?.setItem(k, v)
    } catch {
      /* memory only */
    }
  },
  remove(k: string) {
    memory.delete(k)
    try {
      globalThis.localStorage?.removeItem(k)
    } catch {
      /* memory only */
    }
  },
}

function load(): Dataset {
  const raw = store.get(STORE_KEY)
  if (raw) {
    try {
      return JSON.parse(raw) as Dataset
    } catch {
      /* fall through and rebuild */
    }
  }
  const data = buildDataset()
  store.set(STORE_KEY, JSON.stringify(data))
  return data
}

export function createDemoApi(): DataApi {
  let db = load()
  const save = () => store.set(STORE_KEY, JSON.stringify(db))

  const me = (): Profile => {
    const uid = store.get(SESSION_KEY)
    const user = db.profiles.find((p) => p.id === uid)
    if (!user) throw new AccessDeniedError('Please sign in.')
    return user
  }
  const customerOf = (o: Order) => db.customers.find((c) => c.id === o.customer_id)
  const visibleOrders = (u: Profile) => db.orders.filter((o) => canSeeOrder(u, o, customerOf(o)))
  const findVisibleOrder = (u: Profile, id: string) => {
    const o = db.orders.find((x) => x.id === id)
    if (!o || !canSeeOrder(u, o, customerOf(o))) throw new AccessDeniedError('Order not found or not visible to you.')
    return o
  }
  const log = (e: Omit<OrderEvent, 'id' | 'created_at'>) =>
    db.order_events.push({ ...e, id: newId(), created_at: nowISO() })

  const insertOrder = (u: Profile, input: NewOrderInput): Order => {
    if (!can.createOrder(u.role)) throw new AccessDeniedError()
    const customer = db.customers.find((c) => c.id === input.customer_id)
    if (!customer || !canSeeCustomer(u, customer)) throw new AccessDeniedError('Unknown customer.')
    const total = Math.round(input.items.reduce((s, i) => s + i.qty * i.price, 0) * 100) / 100
    const order: Order = {
      id: newId(),
      number: Math.max(1000, ...db.orders.map((o) => o.number)) + 1,
      customer_id: input.customer_id,
      // Only the owner may create an order at a later stage (Excel import). Everyone else starts at "new".
      status: u.role === 'owner' ? (input.status ?? 'new') : 'new',
      due_date: input.due_date,
      assignee_id: input.assignee_id ?? u.id,
      total,
      notes: input.notes ?? '',
      source: input.source,
      created_by: u.id,
      created_at: nowISO(),
      updated_at: nowISO(),
    }
    db.orders.push(order)
    for (const it of input.items)
      db.order_items.push({ id: newId(), order_id: order.id, product_id: it.product_id, qty: it.qty, price: it.price })
    const how =
      input.source === 'email'
        ? 'from a customer email (AI draft)'
        : input.source === 'import'
          ? 'by Excel import'
          : 'manually'
    log({ order_id: order.id, user_id: u.id, from_status: null, to_status: order.status, note: `Order created ${how}` })
    return order
  }

  return {
    mode: 'demo',

    async signIn(email, password) {
      await delay(350)
      const user = db.profiles.find((p) => p.email.toLowerCase() === email.trim().toLowerCase())
      if (!user || password !== DEMO_PASSWORD) throw new Error('Wrong email or password.')
      store.set(SESSION_KEY, user.id)
      return user
    },
    async signOut() {
      store.remove(SESSION_KEY)
    },
    async currentUser() {
      const uid = store.get(SESSION_KEY)
      return db.profiles.find((p) => p.id === uid) ?? null
    },

    async listProfiles() {
      me()
      return [...db.profiles]
    },
    async listCustomers() {
      const u = me()
      return db.customers.filter((c) => canSeeCustomer(u, c, db.orders))
    },
    async listProducts() {
      me()
      return [...db.products]
    },
    async listOrders() {
      await delay(60)
      return visibleOrders(me())
    },
    async getOrder(id) {
      const u = me()
      const o = db.orders.find((x) => x.id === id)
      if (!o || !canSeeOrder(u, o, customerOf(o))) return null
      return {
        order: o,
        items: db.order_items.filter((i) => i.order_id === id),
        events: db.order_events
          .filter((e) => e.order_id === id)
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      }
    },
    async listRecentEvents(limit) {
      const u = me()
      const ids = new Set(visibleOrders(u).map((o) => o.id))
      return db.order_events
        .filter((e) => ids.has(e.order_id))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, limit)
    },

    async createOrder(input) {
      await delay()
      const o = insertOrder(me(), input)
      save()
      return o
    },
    async createOrdersBulk(inputs) {
      await delay(400)
      const u = me()
      if (!can.importExcel(u.role)) throw new AccessDeniedError('Only the owner can import.')
      inputs.forEach((i) => insertOrder(u, i))
      save()
      return inputs.length
    },
    async updateOrder(id, patch) {
      const u = me()
      const o = findVisibleOrder(u, id)
      if (!can.editOrder(u.role, o)) throw new AccessDeniedError('This order can no longer be edited.')
      const changes: string[] = []
      if (patch.due_date && patch.due_date !== o.due_date) changes.push(`due date ${o.due_date} → ${patch.due_date}`)
      if (patch.assignee_id !== undefined && patch.assignee_id !== o.assignee_id) {
        const name = db.profiles.find((p) => p.id === patch.assignee_id)?.full_name ?? 'nobody'
        changes.push(`assignee → ${name}`)
      }
      Object.assign(o, patch, { updated_at: nowISO() })
      if (changes.length)
        log({ order_id: id, user_id: u.id, from_status: null, to_status: null, note: `Changed ${changes.join(', ')}` })
      save()
      return o
    },
    async changeStatus(id, to, note) {
      await delay()
      const u = me()
      const o = findVisibleOrder(u, id)
      if (!canTransition(u.role, o.status, to))
        throw new AccessDeniedError(`${u.full_name} can't move this order to ${to}.`)
      log({ order_id: id, user_id: u.id, from_status: o.status, to_status: to, note: note ?? '' })
      o.status = to
      o.updated_at = nowISO()
      if (to === 'picking') o.assignee_id = db.profiles.find((p) => p.role === 'warehouse')?.id ?? o.assignee_id
      save()
      return o
    },
    async addNote(id, note) {
      const u = me()
      findVisibleOrder(u, id)
      log({ order_id: id, user_id: u.id, from_status: null, to_status: null, note })
      save()
    },
    async createCustomer(input) {
      const u = me()
      if (!can.createCustomer(u.role)) throw new AccessDeniedError()
      const c: Customer = {
        id: newId(),
        name: input.name,
        contact: input.contact,
        email: input.email,
        city: input.city,
        owner_id: u.role === 'sales' ? u.id : (input.owner_id ?? u.id),
        created_at: nowISO(),
      }
      db.customers.push(c)
      save()
      return c
    },
    async setRole(userId, role) {
      const u = me()
      if (!can.manageUsers(u.role)) throw new AccessDeniedError()
      if (userId === u.id) throw new Error('You can’t change your own role.')
      const p = db.profiles.find((x) => x.id === userId)
      if (p) p.role = role
      save()
    },
    async inviteUser(input) {
      const u = me()
      if (!can.manageUsers(u.role)) throw new AccessDeniedError()
      if (db.profiles.some((p) => p.email.toLowerCase() === input.email.toLowerCase()))
        throw new Error('This email is already on the team.')
      const p: Profile = { id: newId(), ...input, created_at: nowISO() }
      db.profiles.push(p)
      save()
      return p
    },
    async resetDemo() {
      db = buildDataset()
      save()
    },
  }
}
