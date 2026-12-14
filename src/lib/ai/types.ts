import type { Customer, Order, OrderStatus, Product, Profile } from '../types'

export const IMPORT_FIELDS = [
  'external_ref',
  'customer',
  'sku',
  'product_name',
  'qty',
  'price',
  'due_date',
  'status',
  'assignee',
  'notes',
] as const
export type ImportField = (typeof IMPORT_FIELDS)[number]

export const IMPORT_FIELD_LABEL: Record<ImportField, string> = {
  external_ref: 'Old order number',
  customer: 'Customer',
  sku: 'Product SKU',
  product_name: 'Product name',
  qty: 'Quantity',
  price: 'Unit price',
  due_date: 'Due date',
  status: 'Status',
  assignee: 'Responsible person',
  notes: 'Notes',
}

export interface ColumnMapping {
  header: string
  field: ImportField | null
  confidence: number // 0..1
  reason: string
}

export interface EmailDraft {
  customer_id: string | null
  customer_reason: string
  due_date: string | null
  due_reason: string
  items: { product_id: string; qty: number; matched_text: string; confidence: number }[]
  notes: string
  warnings: string[]
}

export interface SummaryInput {
  today: string
  orders: (Pick<Order, 'number' | 'status' | 'due_date' | 'total'> & {
    customer: string
    assignee: string
    days_in_stage: number
    last_note: string
  })[]
}

export interface AiApi {
  /** true when answers come from Claude; false in demo mode (rule-based stand-in). */
  live: boolean
  mapColumns(headers: string[], sample: string[][]): Promise<ColumnMapping[]>
  parseEmail(text: string, ctx: { customers: Customer[]; products: Product[]; today: string }): Promise<EmailDraft>
  weeklySummary(input: SummaryInput): Promise<string[]>
}

export type { OrderStatus, Profile }
