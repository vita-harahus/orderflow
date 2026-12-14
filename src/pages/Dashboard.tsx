import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  CircleDollarSign,
  Inbox,
  Sparkles,
} from 'lucide-react'
import {
  differenceInCalendarDays,
  format,
  isAfter,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from 'date-fns'
import { useAppData, useMe } from '@/auth/AppData'
import { api } from '@/lib/api'
import { ai } from '@/lib/ai'
import { STATUS_LABEL } from '@/lib/permissions'
import { STATUSES, type OrderEvent } from '@/lib/types'
import { cn, formatCompactMoney, formatMoney, isOverdue, orderCode, timeAgo, todayISO } from '@/lib/utils'
import { Card, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/misc'
import { PageHeader } from '@/components/layout/AppShell'
import { DueLabel, StatusBadge } from '@/components/order-bits'
import { STATUS_STYLE } from '@/lib/status-style'

function Kpi({
  label,
  value,
  icon: Icon,
  tone,
  foot,
}: {
  label: string
  value: string
  icon: typeof Inbox
  tone?: 'danger' | 'good'
  foot?: React.ReactNode
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        <span
          className={cn(
            'flex size-8 items-center justify-center rounded-lg',
            tone === 'danger'
              ? 'bg-danger-bg text-danger'
              : tone === 'good'
                ? 'bg-st-done-bg text-st-done'
                : 'bg-brand-50 text-brand',
          )}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <p
        className={cn(
          'num mt-3 text-[30px] font-semibold leading-none tracking-[-0.03em]',
          tone === 'danger' && 'text-danger',
        )}
      >
        {value}
      </p>
      {foot && <div className="mt-2.5 text-[12.5px] text-muted">{foot}</div>}
    </Card>
  )
}

function Delta({ now, before }: { now: number; before: number }) {
  if (!before) return null
  const pct = Math.round(((now - before) / before) * 100)
  const up = pct >= 0
  return (
    <span className={cn('inline-flex items-center gap-0.5 font-medium', up ? 'text-st-done' : 'text-danger')}>
      {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
      {Math.abs(pct)}%
    </span>
  )
}

export default function Dashboard() {
  const { orders, byId } = useAppData()
  const me = useMe()
  const navigate = useNavigate()
  const [now] = useState(() => new Date())
  const [events, setEvents] = useState<OrderEvent[]>([])
  const [summary, setSummary] = useState<string[] | null>(null)
  const [summarizing, setSummarizing] = useState(false)

  useEffect(() => {
    api.listRecentEvents(400).then(setEvents)
  }, [orders])

  const stats = useMemo(() => {
    const open = orders.filter((o) => o.status !== 'done')
    const late = open.filter(isOverdue)
    const weekStart = startOfWeek(now, { weekStartsOn: 1 })
    const doneEvents = events.filter((e) => e.to_status === 'done')
    const doneThisWeek = doneEvents.filter((e) => isAfter(parseISO(e.created_at), weekStart)).length
    const monthStart = startOfMonth(now)
    const prevMonthStart = startOfMonth(subMonths(now, 1))
    const dayOfMonth = differenceInCalendarDays(now, monthStart)
    const booked = orders.filter((o) => isAfter(parseISO(o.created_at), monthStart)).reduce((s, o) => s + o.total, 0)
    // Same number of days last month, for a fair comparison.
    const bookedPrev = orders
      .filter((o) => {
        const d = parseISO(o.created_at)
        return isAfter(d, prevMonthStart) && differenceInCalendarDays(d, prevMonthStart) <= dayOfMonth
      })
      .reduce((s, o) => s + o.total, 0)

    const weeks = Array.from({ length: 8 }, (_, i) => {
      const start = startOfWeek(subWeeks(now, 7 - i), { weekStartsOn: 1 })
      const end = startOfWeek(subWeeks(now, 6 - i), { weekStartsOn: 1 })
      const inWeek = (iso: string) => {
        const d = parseISO(iso)
        return d >= start && d < end
      }
      return {
        week: format(start, 'MMM d'),
        Created: orders.filter((o) => inWeek(o.created_at)).length,
        Delivered: doneEvents.filter((e) => inWeek(e.created_at)).length,
      }
    })
    const pipeline = STATUSES.filter((s) => s !== 'done').map((s) => {
      const list = orders.filter((o) => o.status === s)
      return {
        status: s,
        count: list.length,
        value: list.reduce((sum, o) => sum + o.total, 0),
        late: list.filter(isOverdue).length,
      }
    })
    return { open, late, doneThisWeek, booked, bookedPrev, weeks, pipeline }
  }, [orders, events, now])

  const maxPipe = Math.max(...stats.pipeline.map((p) => p.count), 1)

  const runSummary = async () => {
    setSummarizing(true)
    try {
      const lastNote = new Map<string, string>()
      for (const e of events) if (e.note && !e.to_status && !lastNote.has(e.order_id)) lastNote.set(e.order_id, e.note)
      const lines = await ai.weeklySummary({
        today: todayISO(),
        orders: stats.open.map((o) => ({
          number: o.number,
          status: o.status,
          due_date: o.due_date,
          total: o.total,
          customer: byId.customer.get(o.customer_id)?.name ?? 'Unknown',
          assignee: byId.profile.get(o.assignee_id ?? '')?.full_name ?? 'nobody',
          days_in_stage: differenceInCalendarDays(new Date(), parseISO(o.updated_at)),
          last_note: lastNote.get(o.id) ?? '',
        })),
      })
      setSummary(lines)
    } finally {
      setSummarizing(false)
    }
  }

  return (
    <>
      <PageHeader
        title={`Good to see you, ${me.full_name.split(' ')[0]}`}
        description={`Here’s how orders are moving today, ${format(now, 'EEEE, MMMM d')}.`}
        actions={<Button onClick={() => navigate('/orders/new')}>New order</Button>}
      />

      <div className="grid grid-cols-2 gap-3 *:min-w-0 sm:gap-4 xl:grid-cols-4">
        <Kpi
          label="Open orders"
          value={String(stats.open.length)}
          icon={Inbox}
          foot={`${formatCompactMoney(stats.open.reduce((s, o) => s + o.total, 0))} in progress`}
        />
        <Kpi
          label="Overdue"
          value={String(stats.late.length)}
          icon={AlertTriangle}
          tone={stats.late.length ? 'danger' : 'good'}
          foot={stats.late.length ? 'Need attention today' : 'Nothing late'}
        />
        <Kpi
          label="Delivered this week"
          value={String(stats.doneThisWeek)}
          icon={CheckCircle2}
          tone="good"
          foot="Since Monday"
        />
        <Kpi
          label="Booked this month"
          value={formatCompactMoney(stats.booked)}
          icon={CircleDollarSign}
          foot={
            <span className="inline-flex items-center gap-1.5">
              <Delta now={stats.booked} before={stats.bookedPrev} /> vs same days last month
            </span>
          }
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 *:min-w-0 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Orders per week" description="Created vs delivered, last 8 weeks" />
          <div className="h-[260px] px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.weeks} barGap={3} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#EFF1F6" />
                <XAxis dataKey="week" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#6B7089' }} />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: '#9AA0B5' }}
                />
                <Tooltip
                  cursor={{ fill: '#F6F7FA' }}
                  contentStyle={{ borderRadius: 10, border: '1px solid #E6E8EF', fontSize: 12 }}
                />
                <Bar dataKey="Created" fill="#1F4BFF" radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar dataKey="Delivered" fill="#A7B8FF" radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Pipeline"
            description="Open orders by stage"
            action={
              <Link to="/board" className="text-[13px] font-medium text-brand hover:underline">
                Open board
              </Link>
            }
          />
          <div className="space-y-4 px-5 pb-5 pt-1">
            {stats.pipeline.map((p) => (
              <div key={p.status}>
                <div className="mb-1.5 flex items-center justify-between text-[13px]">
                  <span className="flex items-center gap-2 font-medium">
                    <span className={cn('size-2 rounded-full', STATUS_STYLE[p.status].dot)} />
                    {STATUS_LABEL[p.status]}
                    {p.late > 0 && (
                      <span className="rounded bg-danger-bg px-1.5 text-[11px] font-semibold text-danger">
                        {p.late} late
                      </span>
                    )}
                  </span>
                  <span className="num text-muted">
                    <span className="font-semibold text-ink">{p.count}</span> · {formatCompactMoney(p.value)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-line-2">
                  <div
                    className={cn('h-full rounded-full', STATUS_STYLE[p.status].dot)}
                    style={{ width: `${(p.count / maxPipe) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 *:min-w-0 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHeader
            title="Late orders"
            description="Past their due date and not delivered"
            action={
              <Link to="/orders?view=late" className="text-[13px] font-medium text-brand hover:underline">
                See all
              </Link>
            }
          />
          {stats.late.length === 0 ? (
            <p className="px-5 pb-6 text-[13px] text-muted">Nothing is late. Nice.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <tbody>
                  {stats.late
                    .sort((a, b) => a.due_date.localeCompare(b.due_date))
                    .slice(0, 6)
                    .map((o) => (
                      <tr key={o.id} className="border-t border-line-2 hover:bg-canvas">
                        <td className="py-2.5 pl-5 pr-3">
                          <Link to={`/orders/${o.id}`} className="font-mono text-[12px] text-muted hover:text-brand">
                            {orderCode(o.number)}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-3 font-medium">{byId.customer.get(o.customer_id)?.name}</td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge status={o.status} />
                        </td>
                        <td className="py-2.5 pr-3">
                          <DueLabel date={o.due_date} status={o.status} />
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="flex items-center gap-2 text-ink-2">
                            <Avatar name={byId.profile.get(o.assignee_id ?? '')?.full_name ?? '?'} size={22} />
                            <span className="hidden sm:inline">{byId.profile.get(o.assignee_id ?? '')?.full_name}</span>
                          </span>
                        </td>
                        <td className="num py-2.5 pr-5 text-right font-medium">{formatMoney(o.total)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="relative overflow-hidden">
          <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-[radial-gradient(circle,rgba(124,58,237,0.14),transparent_70%)]" />
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                <Sparkles className="size-4 text-[#7C3AED]" /> Weekly summary
              </span>
            }
            description="What is late and why, in a few lines"
          />
          <div className="px-5 pb-5">
            {summary ? (
              <ul className="space-y-2.5 text-[13.5px] leading-relaxed text-ink-2">
                {summary.map((l, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-[#7C3AED]" />
                    {l}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13.5px] text-muted">
                Reads open orders, due dates and the last notes, then writes a short status for the team.
              </p>
            )}
            <div className="mt-4 flex items-center gap-3">
              <Button variant="ai" size="sm" onClick={runSummary} loading={summarizing}>
                <Sparkles /> {summary ? 'Write again' : 'Write summary'}
              </Button>
              {!ai.live && <span className="text-[11.5px] text-faint">Demo: rule-based stand-in for Claude</span>}
            </div>
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Recent activity" description="Every change is logged with who and when" />
        <ul className="px-5 pb-4">
          {events.slice(0, 7).map((e) => {
            const o = orders.find((x) => x.id === e.order_id)
            const who = byId.profile.get(e.user_id)?.full_name ?? 'Someone'
            return (
              <li
                key={e.id}
                className="flex items-center gap-3 border-t border-line-2 py-2.5 text-[13px] first:border-t-0"
              >
                <Avatar name={who} size={26} />
                <p className="min-w-0 flex-1 truncate text-ink-2">
                  <span className="font-medium text-ink">{who}</span>{' '}
                  {e.to_status && e.from_status ? (
                    <>
                      moved{' '}
                      <Link to={`/orders/${e.order_id}`} className="font-mono text-[12px] hover:text-brand">
                        {o ? orderCode(o.number) : 'an order'}
                      </Link>{' '}
                      to <StatusBadge status={e.to_status} className="ml-0.5" />
                    </>
                  ) : e.to_status ? (
                    <>
                      created{' '}
                      <Link to={`/orders/${e.order_id}`} className="font-mono text-[12px] hover:text-brand">
                        {o ? orderCode(o.number) : 'an order'}
                      </Link>
                    </>
                  ) : (
                    <>added a note: “{e.note}”</>
                  )}
                </p>
                <span className="shrink-0 text-[12px] text-faint">{timeAgo(e.created_at)}</span>
              </li>
            )
          })}
        </ul>
      </Card>
    </>
  )
}
