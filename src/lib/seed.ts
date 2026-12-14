/**
 * Deterministic demo data for a made-up fastener supplier, "Northbolt Supply".
 * Dates are generated relative to "now", so the dashboard always looks current.
 * The same generator writes supabase/seed.sql (see scripts/gen-seed-sql.ts).
 */
import { addDays, addHours, formatISO, format, startOfDay, subDays } from 'date-fns'
import type { Customer, Order, OrderEvent, OrderItem, OrderStatus, Product, Profile } from './types'
import { STATUSES } from './types'

export const DEMO_PASSWORD = 'demo1234'

export interface Dataset {
  profiles: Profile[]
  customers: Customer[]
  products: Product[]
  orders: Order[]
  order_items: OrderItem[]
  order_events: OrderEvent[]
}

// Small seeded PRNG (mulberry32) so every reset gives the same data.
function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Stable UUID-shaped ids, so SQL seed and demo mode share ids.
const id = (kind: number, n: number) =>
  `00000000-0000-4000-8${kind.toString(16).padStart(3, '0')}-${n.toString(16).padStart(12, '0')}`

export const DEMO_USERS: Profile[] = [
  {
    id: id(1, 1),
    full_name: 'Olivia Grant',
    email: 'owner@orderflow.demo',
    role: 'owner',
    title: 'Founder',
    created_at: '',
  },
  {
    id: id(1, 2),
    full_name: 'Daniel Reyes',
    email: 'sales@orderflow.demo',
    role: 'sales',
    title: 'Account manager',
    created_at: '',
  },
  {
    id: id(1, 3),
    full_name: 'Mia Chen',
    email: 'mia@orderflow.demo',
    role: 'sales',
    title: 'Account manager',
    created_at: '',
  },
  {
    id: id(1, 4),
    full_name: 'Tom Walsh',
    email: 'warehouse@orderflow.demo',
    role: 'warehouse',
    title: 'Warehouse lead',
    created_at: '',
  },
]

const PRODUCTS: [string, string, number, string][] = [
  ['HB-M8-40', 'Hex bolt M8×40, zinc', 0.42, 'pcs'],
  ['HB-M10-60', 'Hex bolt M10×60, zinc', 0.68, 'pcs'],
  ['HB-M12-80', 'Hex bolt M12×80, galvanized', 1.15, 'pcs'],
  ['NT-M8', 'Hex nut M8, zinc', 0.09, 'pcs'],
  ['NT-M10', 'Hex nut M10, zinc', 0.14, 'pcs'],
  ['NT-M12', 'Hex nut M12, galvanized', 0.21, 'pcs'],
  ['WS-M8', 'Flat washer M8', 0.04, 'pcs'],
  ['WS-M10', 'Flat washer M10', 0.06, 'pcs'],
  ['WD-5-50', 'Wood screw 5×50, Torx', 0.07, 'pcs'],
  ['WD-6-80', 'Wood screw 6×80, Torx', 0.12, 'pcs'],
  ['DW-4-35', 'Drywall screw 3.5×35', 0.03, 'pcs'],
  ['AN-M10-90', 'Wedge anchor M10×90', 1.35, 'pcs'],
  ['AN-M12-120', 'Wedge anchor M12×120', 2.1, 'pcs'],
  ['CA-12-100', 'Chemical anchor cartridge 300ml', 14.5, 'pcs'],
  ['RV-4-10', 'Blind rivet 4×10, aluminium', 0.05, 'pcs'],
  ['TR-M10-1M', 'Threaded rod M10, 1 m', 3.2, 'pcs'],
  ['TR-M12-1M', 'Threaded rod M12, 1 m', 4.4, 'pcs'],
  ['BR-90-60', 'Angle bracket 90×60', 0.95, 'pcs'],
  ['BR-JH-50', 'Joist hanger 50mm', 1.8, 'pcs'],
  ['SS-M8-30', 'Socket cap screw M8×30, A2 stainless', 0.55, 'pcs'],
  ['SS-M6-20', 'Socket cap screw M6×20, A2 stainless', 0.31, 'pcs'],
  ['CL-25', 'Pipe clamp 25mm', 0.78, 'pcs'],
  ['ZT-300', 'Cable tie 300mm, black (100)', 4.9, 'pack'],
  ['BX-MIX-1', 'Assorted bolt kit, 240 pcs', 29.0, 'box'],
]

const CUSTOMERS: [string, string, string, string][] = [
  ['Harbor Build Co.', 'Ethan Brooks', 'ethan@harborbuild.example', 'Portland'],
  ['Cedar & Pine Furniture', 'Sofia Martins', 'sofia@cedarpine.example', 'Austin'],
  ['Alpine Roofing', 'Lucas Meyer', 'orders@alpineroofing.example', 'Denver'],
  ['Brightline Interiors', 'Grace Kim', 'grace@brightline.example', 'Seattle'],
  ['Ironside Steelworks', 'Mason Clarke', 'purchasing@ironside.example', 'Pittsburgh'],
  ['Greenfield Homes', 'Ava Thompson', 'ava@greenfieldhomes.example', 'Columbus'],
  ['Northwind Solar', 'Noah Patel', 'noah@northwindsolar.example', 'Phoenix'],
  ['Bluewater Marine', 'Chloe Dubois', 'chloe@bluewatermarine.example', 'San Diego'],
  ['Summit Scaffolding', 'Liam O’Connor', 'liam@summitscaff.example', 'Boston'],
  ['Oakridge Cabinets', 'Emma Rossi', 'emma@oakridgecab.example', 'Nashville'],
  ['Metro Shopfitters', 'James Novak', 'james@metroshop.example', 'Chicago'],
  ['Riverside Decking', 'Isla Fraser', 'isla@riversidedeck.example', 'Sacramento'],
  ['Keystone HVAC', 'Henry Walsh', 'henry@keystonehvac.example', 'Philadelphia'],
  ['Prairie Barns', 'Zoe Larsen', 'zoe@prairiebarns.example', 'Omaha'],
  ['Coastal Fences', 'Owen Hughes', 'owen@coastalfences.example', 'Charleston'],
  ['Granite Stairs Ltd', 'Mila Novak', 'mila@granitestairs.example', 'Salt Lake City'],
]

const NOTES = [
  'Deliver to site gate B, call before arrival.',
  'Customer asked for one combined pallet.',
  'Repeat of last month’s order.',
  'Urgent: crew starts on Monday.',
  'Invoice to head office, not the site.',
  '',
  '',
  '',
]

function pickStatus(ageDays: number, r: () => number): OrderStatus {
  // Older orders are mostly finished; recent ones are spread across stages.
  if (ageDays > 30) return r() < 0.94 ? 'done' : 'shipped'
  if (ageDays > 14) {
    const x = r()
    return x < 0.6 ? 'done' : x < 0.78 ? 'shipped' : x < 0.92 ? 'picking' : 'confirmed'
  }
  const x = r()
  return x < 0.16 ? 'done' : x < 0.3 ? 'shipped' : x < 0.52 ? 'picking' : x < 0.76 ? 'confirmed' : 'new'
}

export function buildDataset(now = new Date()): Dataset {
  const r = rng(20261213)
  const iso = (d: Date) => formatISO(d)
  const day = (d: Date) => format(d, 'yyyy-MM-dd')
  const start = startOfDay(subDays(now, 70))

  const profiles = DEMO_USERS.map((u) => ({ ...u, created_at: iso(start) }))
  const owner = profiles[0]!
  const salesPeople = profiles.filter((p) => p.role === 'sales')
  const warehouse = profiles.find((p) => p.role === 'warehouse')!

  const products: Product[] = PRODUCTS.map(([sku, name, price, unit], i) => ({
    id: id(2, i + 1),
    sku,
    name,
    price,
    unit,
    stock: Math.round(200 + r() * 9000),
  }))

  const customers: Customer[] = CUSTOMERS.map(([name, contact, email, city], i) => ({
    id: id(3, i + 1),
    name,
    contact,
    email,
    city,
    owner_id: salesPeople[i % salesPeople.length]!.id,
    created_at: iso(start),
  }))

  const orders: Order[] = []
  const order_items: OrderItem[] = []
  const order_events: OrderEvent[] = []

  const ORDER_COUNT = 72
  for (let n = 0; n < ORDER_COUNT; n++) {
    // Spread creation over the last 70 days, denser recently.
    const ageDays = Math.floor(Math.pow(r(), 1.35) * 68) + 1
    const createdAt = addHours(startOfDay(subDays(now, ageDays)), 8 + Math.floor(r() * 9))
    const customer = customers[Math.floor(r() * customers.length)]!
    const sales = profiles.find((p) => p.id === customer.owner_id)!
    const status = pickStatus(ageDays, r)
    const leadDays = 5 + Math.floor(r() * 12)
    let due = addDays(startOfDay(createdAt), leadDays)

    // Make a handful of open orders late, so the dashboard has something to flag.
    const forceLate = n % 9 === 4 && status !== 'done'
    if (forceLate) due = subDays(startOfDay(now), 1 + Math.floor(r() * 6))
    // Open orders due well in the past would be unrealistic: push them forward.
    if (!forceLate && status !== 'done' && due < startOfDay(now))
      due = addDays(startOfDay(now), 1 + Math.floor(r() * 9))

    const orderId = id(4, n + 1)
    const lineCount = 1 + Math.floor(r() * 4)
    const used = new Set<number>()
    let total = 0
    for (let l = 0; l < lineCount; l++) {
      let pi = Math.floor(r() * products.length)
      while (used.has(pi)) pi = (pi + 1) % products.length
      used.add(pi)
      const p = products[pi]!
      const qty = p.price > 5 ? 2 + Math.floor(r() * 20) : (1 + Math.floor(r() * 20)) * 100
      total += qty * p.price
      order_items.push({ id: id(5, order_items.length + 1), order_id: orderId, product_id: p.id, qty, price: p.price })
    }
    total = Math.round(total * 100) / 100

    // Walk the order through its stages and record each move.
    const target = STATUSES.indexOf(status)
    let t = createdAt
    order_events.push({
      id: id(6, order_events.length + 1),
      order_id: orderId,
      user_id: sales.id,
      from_status: null,
      to_status: 'new',
      note: 'Order created',
      created_at: iso(t),
    })
    // Spread the moves between creation and now, so recent orders don't pile up at "just now".
    const hoursAvailable = Math.max(1, (now.getTime() - createdAt.getTime()) / 3_600_000 - 2)
    for (let s = 1; s <= target; s++) {
      t = addHours(t, Math.min(6 + Math.floor(r() * 30), (hoursAvailable / (target + 1)) * (0.6 + r() * 0.4)))
      const to = STATUSES[s]!
      const by = to === 'shipped' || to === 'done' ? warehouse : s === 2 && r() < 0.3 ? owner : sales
      order_events.push({
        id: id(6, order_events.length + 1),
        order_id: orderId,
        user_id: by.id,
        from_status: STATUSES[s - 1]!,
        to_status: to,
        note: '',
        created_at: iso(t),
      })
    }
    if (forceLate && status === 'picking') {
      order_events.push({
        id: id(6, order_events.length + 1),
        order_id: orderId,
        user_id: warehouse.id,
        from_status: null,
        to_status: null,
        note: 'Waiting for M12 anchors from our supplier.',
        created_at: iso(addHours(t, Math.min(3, hoursAvailable / (target + 2)))),
      })
    }

    orders.push({
      id: orderId,
      number: 1000 + n + 1,
      customer_id: customer.id,
      status,
      due_date: day(due),
      assignee_id: status === 'picking' || status === 'shipped' ? warehouse.id : sales.id,
      total,
      notes: NOTES[Math.floor(r() * NOTES.length)],
      source: r() < 0.2 ? 'email' : 'manual',
      created_by: sales.id,
      created_at: iso(createdAt),
      updated_at: iso(t),
    })
  }

  // Order numbers follow creation time, like a real system.
  orders.sort((a, b) => a.created_at.localeCompare(b.created_at))
  orders.forEach((o, i) => (o.number = 1001 + i))

  return { profiles, customers, products, orders, order_items, order_events }
}
