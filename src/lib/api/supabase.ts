/**
 * Supabase backend. Row Level Security in the database decides what each person can read
 * and write; this file only sends queries. Status changes go through the
 * `set_order_status` function; the `orders_guard` trigger checks the move and writes history.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Customer, Order, OrderEvent, OrderItem, Product, Profile } from '../types'
import { AccessDeniedError, type DataApi } from './types'

function unwrap<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) {
    if (
      res.error.code === '42501' ||
      res.error.code === 'PGRST116' ||
      /row-level security|not allowed/i.test(res.error.message)
    )
      throw new AccessDeniedError(res.error.message)
    throw new Error(res.error.message)
  }
  return res.data as T
}

export function createSupabaseApi(url: string, anonKey: string): DataApi & { client: SupabaseClient } {
  const sb = createClient(url, anonKey)

  const currentUser = async (): Promise<Profile | null> => {
    const { data } = await sb.auth.getUser()
    if (!data.user) return null
    const res = await sb.from('profiles').select('*').eq('id', data.user.id).single()
    return res.error ? null : (res.data as Profile)
  }

  const api: DataApi & { client: SupabaseClient } = {
    mode: 'supabase',
    client: sb,

    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw new Error(error.message)
      const p = await currentUser()
      if (!p) throw new Error('Signed in, but no profile was found for this account.')
      return p
    },
    async signOut() {
      await sb.auth.signOut()
    },
    currentUser,

    async listProfiles() {
      return unwrap(await sb.from('profiles').select('*').order('full_name')) as Profile[]
    },
    async listCustomers() {
      return unwrap(await sb.from('customers').select('*').order('name')) as Customer[]
    },
    async listProducts() {
      return unwrap(await sb.from('products').select('*').order('sku')) as Product[]
    },
    async listOrders() {
      return unwrap(await sb.from('orders').select('*').order('created_at', { ascending: false })) as Order[]
    },
    async getOrder(id) {
      const order = await sb.from('orders').select('*').eq('id', id).maybeSingle()
      if (order.error || !order.data) return null
      const items = unwrap(await sb.from('order_items').select('*').eq('order_id', id)) as OrderItem[]
      const events = unwrap(
        await sb.from('order_events').select('*').eq('order_id', id).order('created_at', { ascending: false }),
      ) as OrderEvent[]
      return { order: order.data as Order, items, events }
    },
    async listRecentEvents(limit) {
      return unwrap(
        await sb.from('order_events').select('*').order('created_at', { ascending: false }).limit(limit),
      ) as OrderEvent[]
    },

    async createOrder(input) {
      // create_order() inserts the order and its lines in one transaction (see migrations).
      const id = unwrap(
        await sb.rpc('create_order', {
          p_customer_id: input.customer_id,
          p_due_date: input.due_date,
          p_assignee_id: input.assignee_id,
          p_notes: input.notes ?? '',
          p_source: input.source,
          p_items: input.items,
          p_status: input.status ?? 'new',
        }),
      ) as string
      return unwrap(await sb.from('orders').select('*').eq('id', id).single()) as Order
    },
    async createOrdersBulk(inputs) {
      for (const input of inputs) await api.createOrder(input)
      return inputs.length
    },
    async updateOrder(id, patch) {
      return unwrap(await sb.from('orders').update(patch).eq('id', id).select('*').single()) as Order
    },
    async changeStatus(id, to, note) {
      return unwrap(await sb.rpc('set_order_status', { p_order_id: id, p_to: to, p_note: note ?? '' })) as Order
    },
    async addNote(id, note) {
      const { data } = await sb.auth.getUser()
      unwrap(await sb.from('order_events').insert({ order_id: id, user_id: data.user?.id, note }))
    },
    async createCustomer(input) {
      const { data } = await sb.auth.getUser()
      return unwrap(
        await sb
          .from('customers')
          .insert({ ...input, owner_id: input.owner_id ?? data.user?.id })
          .select('*')
          .single(),
      ) as Customer
    },
    async setRole(userId, role) {
      unwrap(await sb.from('profiles').update({ role }).eq('id', userId))
    },
  }
  return api
}
