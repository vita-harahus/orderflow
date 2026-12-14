/**
 * Role rules for OrderFlow.
 *
 * This file is the single, readable description of who can do what. The same rules are
 * enforced in the database by Row Level Security policies and a status-transition trigger
 * (see supabase/migrations). The UI uses this file only to hide buttons people cannot use;
 * the database is what actually protects the data.
 */
import type { Customer, Order, OrderStatus, Profile, Role } from './types'

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  sales: 'Sales',
  warehouse: 'Warehouse',
}

export const ROLE_DESCRIPTION: Record<Role, string> = {
  owner: 'Sees everything, the dashboard and team settings.',
  sales: 'Creates orders and sees only their own customers.',
  warehouse: 'Sees orders in Picking and Shipped and moves them on.',
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: 'New',
  confirmed: 'Confirmed',
  picking: 'Picking',
  shipped: 'Shipped',
  done: 'Done',
}

/** Which statuses each role can see. */
export const VISIBLE_STATUSES: Record<Role, OrderStatus[]> = {
  owner: ['new', 'confirmed', 'picking', 'shipped', 'done'],
  sales: ['new', 'confirmed', 'picking', 'shipped', 'done'],
  warehouse: ['picking', 'shipped'],
}

/** Allowed moves between stages, and who may make each move. */
export const TRANSITIONS: { from: OrderStatus; to: OrderStatus; roles: Role[]; label: string }[] = [
  { from: 'new', to: 'confirmed', roles: ['owner', 'sales'], label: 'Confirm order' },
  { from: 'confirmed', to: 'picking', roles: ['owner', 'sales'], label: 'Send to warehouse' },
  { from: 'picking', to: 'shipped', roles: ['owner', 'warehouse'], label: 'Mark as shipped' },
  { from: 'shipped', to: 'done', roles: ['owner', 'warehouse'], label: 'Mark as delivered' },
  // Owner can step an order back one stage to fix mistakes.
  { from: 'confirmed', to: 'new', roles: ['owner'], label: 'Back to New' },
  { from: 'picking', to: 'confirmed', roles: ['owner'], label: 'Back to Confirmed' },
  { from: 'shipped', to: 'picking', roles: ['owner'], label: 'Back to Picking' },
]

export function canTransition(role: Role, from: OrderStatus, to: OrderStatus) {
  return TRANSITIONS.some((t) => t.from === from && t.to === to && t.roles.includes(role))
}

export function nextTransitions(role: Role, from: OrderStatus) {
  return TRANSITIONS.filter((t) => t.from === from && t.roles.includes(role))
}

/** Customer visibility: owner sees all, sales sees customers they own. */
export function canSeeCustomer(user: Profile, c: Customer, orders?: Order[]) {
  if (user.role === 'owner') return true
  if (user.role === 'sales') return c.owner_id === user.id
  // Warehouse needs the name and address of customers whose orders it is packing.
  return !!orders?.some((o) => o.customer_id === c.id && VISIBLE_STATUSES.warehouse.includes(o.status))
}

/** Order visibility, mirrors the `orders_select` RLS policy. */
export function canSeeOrder(user: Profile, o: Order, customer?: Customer) {
  if (user.role === 'owner') return true
  if (user.role === 'sales')
    return o.created_by === user.id || o.assignee_id === user.id || customer?.owner_id === user.id
  return VISIBLE_STATUSES.warehouse.includes(o.status)
}

export const can = {
  createOrder: (r: Role) => r === 'owner' || r === 'sales',
  editOrder: (r: Role, o: Order) =>
    (r === 'owner' || r === 'sales') && (o.status === 'new' || o.status === 'confirmed'),
  createCustomer: (r: Role) => r === 'owner' || r === 'sales',
  manageUsers: (r: Role) => r === 'owner',
  seeDashboard: (r: Role) => r === 'owner',
  importExcel: (r: Role) => r === 'owner',
  seeMoney: (r: Role) => r !== 'warehouse',
}
