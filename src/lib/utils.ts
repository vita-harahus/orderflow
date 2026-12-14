import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { differenceInCalendarDays, format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import type { Order } from './types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const money0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const money2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })

export const formatMoney = (n: number, cents = false) => (cents ? money2 : money0).format(n)
export const formatCompactMoney = (n: number) =>
  n >= 1000 ? `$${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : formatMoney(n)

export const todayISO = () => format(new Date(), 'yyyy-MM-dd')
export const formatDate = (iso: string) => format(parseISO(iso), 'MMM d, yyyy')
export const formatShortDate = (iso: string) => format(parseISO(iso), 'MMM d')
export const formatDateTime = (iso: string) => format(parseISO(iso), 'MMM d, HH:mm')
export const timeAgo = (iso: string) => `${formatDistanceToNowStrict(parseISO(iso))} ago`

export const orderCode = (n: number) => `ORD-${String(n).padStart(4, '0')}`

export function daysUntil(dateISO: string) {
  return differenceInCalendarDays(parseISO(dateISO), new Date())
}

export function isOverdue(o: Pick<Order, 'status' | 'due_date'>) {
  return o.status !== 'done' && daysUntil(o.due_date) < 0
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}

export function uid(prefix = '') {
  return prefix + crypto.randomUUID()
}
