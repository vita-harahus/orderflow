import type { OrderStatus } from '@/lib/types'

/** Tailwind classes for each order stage (tokens live in src/index.css). */
export const STATUS_STYLE: Record<OrderStatus, { text: string; bg: string; dot: string }> = {
  new: { text: 'text-st-new', bg: 'bg-st-new-bg', dot: 'bg-st-new' },
  confirmed: { text: 'text-st-confirmed', bg: 'bg-st-confirmed-bg', dot: 'bg-st-confirmed' },
  picking: { text: 'text-st-picking', bg: 'bg-st-picking-bg', dot: 'bg-st-picking' },
  shipped: { text: 'text-st-shipped', bg: 'bg-st-shipped-bg', dot: 'bg-st-shipped' },
  done: { text: 'text-st-done', bg: 'bg-st-done-bg', dot: 'bg-st-done' },
}
