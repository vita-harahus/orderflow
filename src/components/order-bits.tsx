import { AlertTriangle, Check, Clock } from 'lucide-react'
import { STATUS_LABEL } from '@/lib/permissions'
import { STATUSES, type OrderStatus } from '@/lib/types'
import { cn, daysUntil, formatShortDate } from '@/lib/utils'

export const STATUS_STYLE: Record<OrderStatus, { text: string; bg: string; dot: string }> = {
  new: { text: 'text-st-new', bg: 'bg-st-new-bg', dot: 'bg-st-new' },
  confirmed: { text: 'text-st-confirmed', bg: 'bg-st-confirmed-bg', dot: 'bg-st-confirmed' },
  picking: { text: 'text-st-picking', bg: 'bg-st-picking-bg', dot: 'bg-st-picking' },
  shipped: { text: 'text-st-shipped', bg: 'bg-st-shipped-bg', dot: 'bg-st-shipped' },
  done: { text: 'text-st-done', bg: 'bg-st-done-bg', dot: 'bg-st-done' },
}

export function StatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const s = STATUS_STYLE[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
        s.bg,
        s.text,
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', s.dot)} />
      {STATUS_LABEL[status]}
    </span>
  )
}

export function DueLabel({ date, status, className }: { date: string; status: OrderStatus; className?: string }) {
  const d = daysUntil(date)
  if (status === 'done') return <span className={cn('text-muted', className)}>{formatShortDate(date)}</span>
  if (d < 0)
    return (
      <span className={cn('inline-flex items-center gap-1 font-medium text-danger', className)}>
        <AlertTriangle className="size-3.5" />
        {-d}d late
      </span>
    )
  return (
    <span
      className={cn('inline-flex items-center gap-1', d <= 2 ? 'text-st-picking font-medium' : 'text-ink-2', className)}
    >
      {d <= 2 && <Clock className="size-3.5" />}
      {d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : formatShortDate(date)}
    </span>
  )
}

export function StatusStepper({ status }: { status: OrderStatus }) {
  const idx = STATUSES.indexOf(status)
  return (
    <ol className="flex items-center gap-1.5">
      {STATUSES.map((s, i) => {
        const done = i < idx
        const current = i === idx
        return (
          <li key={s} className="flex flex-1 items-center gap-1.5">
            <div
              className={cn(
                'flex h-8 flex-1 items-center gap-2 rounded-lg border px-2.5 text-[13px] font-medium transition-colors',
                done && 'border-transparent bg-line-2 text-ink-2',
                current && cn('border-transparent', STATUS_STYLE[s].bg, STATUS_STYLE[s].text),
                !done && !current && 'border-dashed border-line text-faint',
              )}
            >
              {done ? (
                <Check className="size-3.5" />
              ) : (
                <span className={cn('size-1.5 rounded-full', current ? STATUS_STYLE[s].dot : 'bg-line')} />
              )}
              <span className="truncate">{STATUS_LABEL[s]}</span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
