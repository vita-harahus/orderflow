import type {
  Customer,
  NewCustomerInput,
  NewOrderInput,
  Order,
  OrderEvent,
  OrderItem,
  OrderStatus,
  Product,
  Profile,
  Role,
} from '../types'

export class AccessDeniedError extends Error {
  constructor(message = 'You do not have access to do this.') {
    super(message)
    this.name = 'AccessDeniedError'
  }
}

/** What the screens need from a backend. Demo mode and Supabase mode both implement it. */
export interface DataApi {
  mode: 'demo' | 'supabase'

  // auth
  signIn(email: string, password: string): Promise<Profile>
  signOut(): Promise<void>
  currentUser(): Promise<Profile | null>

  // reads (already filtered by role, like RLS would)
  listProfiles(): Promise<Profile[]>
  listCustomers(): Promise<Customer[]>
  listProducts(): Promise<Product[]>
  listOrders(): Promise<Order[]>
  getOrder(id: string): Promise<{ order: Order; items: OrderItem[]; events: OrderEvent[] } | null>
  listRecentEvents(limit: number): Promise<OrderEvent[]>

  // writes
  createOrder(input: NewOrderInput): Promise<Order>
  createOrdersBulk(inputs: NewOrderInput[]): Promise<number>
  updateOrder(id: string, patch: Partial<Pick<Order, 'due_date' | 'assignee_id' | 'notes'>>): Promise<Order>
  changeStatus(id: string, to: OrderStatus, note?: string): Promise<Order>
  addNote(id: string, note: string): Promise<void>
  createCustomer(input: NewCustomerInput): Promise<Customer>
  setRole(userId: string, role: Role): Promise<void>
  inviteUser?(input: { full_name: string; email: string; role: Role }): Promise<Profile>

  resetDemo?(): Promise<void>
}
