export type Role = 'owner' | 'sales' | 'warehouse'

export const STATUSES = ['new', 'confirmed', 'picking', 'shipped', 'done'] as const
export type OrderStatus = (typeof STATUSES)[number]

export interface Profile {
  id: string
  full_name: string
  email: string
  role: Role
  title?: string
  created_at: string
}

export interface Customer {
  id: string
  name: string
  contact: string
  email: string
  city?: string
  owner_id: string
  created_at: string
}

export interface Product {
  id: string
  sku: string
  name: string
  price: number
  stock: number
  unit: string
}

export interface Order {
  id: string
  number: number
  customer_id: string
  status: OrderStatus
  due_date: string // YYYY-MM-DD
  assignee_id: string | null
  total: number
  notes?: string
  source: 'manual' | 'email' | 'import'
  created_by: string
  created_at: string
  updated_at: string
}

export interface OrderItem {
  id: string
  order_id: string
  product_id: string
  qty: number
  price: number
}

export interface OrderEvent {
  id: string
  order_id: string
  user_id: string
  from_status: OrderStatus | null
  to_status: OrderStatus | null
  note: string
  created_at: string
}

export interface OrderWithRelations extends Order {
  customer?: Customer
  assignee?: Profile
  items?: (OrderItem & { product?: Product })[]
}

export interface NewOrderInput {
  customer_id: string
  due_date: string
  assignee_id: string | null
  notes?: string
  source: Order['source']
  status?: OrderStatus
  items: { product_id: string; qty: number; price: number }[]
}

export interface NewCustomerInput {
  name: string
  contact: string
  email: string
  city?: string
  owner_id?: string
}
