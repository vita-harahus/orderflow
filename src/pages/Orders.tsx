import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowUpDown, Mail, Plus, Search, SearchX, Upload } from 'lucide-react'
import { useAppData, useMe } from '@/auth/AppData'
import { can, STATUS_LABEL, VISIBLE_STATUSES } from '@/lib/permissions'
import type { Order } from '@/lib/types'
import { cn, formatMoney, formatShortDate, isOverdue, orderCode } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/field'
import { Avatar, EmptyState } from '@/components/ui/misc'
import { PageHeader } from '@/components/layout/AppShell'
import { DueLabel, StatusBadge } from '@/components/order-bits'

type SortKey = 'due' | 'created' | 'total'

const SOURCE_ICON: Record<Order['source'], typeof Mail | null> = { email: Mail, import: Upload, manual: null }

export default function Orders() {
  const me = useMe()
  const { orders, byId, profiles } = useAppData()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') ?? 'open'
  const [q, setQ] = useState('')
  const [assignee, setAssignee] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'due', dir: 1 })

  const statusTabs = ['open', ...VISIBLE_STATUSES[me.role], 'late', 'all'].filter((v, i, a) => a.indexOf(v) === i)
  const showMoney = can.seeMoney(me.role)

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return orders
      .filter((o) => {
        if (view === 'open' && o.status === 'done') return false
        if (view === 'late' && !isOverdue(o)) return false
        if (!['open', 'late', 'all'].includes(view) && o.status !== view) return false
        if (assignee && o.assignee_id !== assignee) return false
        if (!term) return true
        const c = byId.customer.get(o.customer_id)
        return (
          orderCode(o.number).toLowerCase().includes(term) ||
          c?.name.toLowerCase().includes(term) ||
          c?.contact.toLowerCase().includes(term)
        )
      })
      .sort((a, b) => {
        const v =
          sort.key === 'due'
            ? a.due_date.localeCompare(b.due_date)
            : sort.key === 'created'
              ? a.created_at.localeCompare(b.created_at)
              : a.total - b.total
        return v * sort.dir
      })
  }, [orders, view, assignee, q, sort, byId])

  const count = (v: string) =>
    orders.filter((o) =>
      v === 'open' ? o.status !== 'done' : v === 'late' ? isOverdue(o) : v === 'all' ? true : o.status === v,
    ).length

  const sortBy = (k: SortKey) => setSort((s) => ({ key: k, dir: s.key === k ? (-s.dir as 1 | -1) : 1 }))

  return (
    <>
      <PageHeader
        title="Orders"
        description={
          me.role === 'warehouse'
            ? 'Orders waiting to be picked or shipped.'
            : me.role === 'sales'
              ? 'Orders for your customers.'
              : 'All orders across the team.'
        }
        actions={
          can.createOrder(me.role) && (
            <>
              <Button variant="secondary" onClick={() => navigate('/orders/new?tab=email')}>
                <Mail /> From email
              </Button>
              <Button onClick={() => navigate('/orders/new')}>
                <Plus /> New order
              </Button>
            </>
          )
        }
      />

      <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="scrollbar-thin -mx-1 flex gap-1 overflow-x-auto px-1">
          {statusTabs.map((v) => (
            <button
              key={v}
              onClick={() => setParams(v === 'open' ? {} : { view: v })}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors',
                view === v ? 'bg-ink text-white' : 'text-ink-2 hover:bg-line-2',
              )}
            >
              {v === 'open' ? 'Open' : v === 'late' ? 'Late' : v === 'all' ? 'All' : STATUS_LABEL[v as Order['status']]}
              <span
                className={cn(
                  'num text-[11px]',
                  view === v ? 'text-white/60' : v === 'late' && count(v) ? 'text-danger' : 'text-faint',
                )}
              >
                {count(v)}
              </span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1 lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search order or customer"
              className="pl-9"
            />
          </div>
          <Select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="w-40">
            <option value="">Anyone</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <Card className="overflow-x-auto">
        {rows.length === 0 ? (
          <EmptyState icon={SearchX} title="No orders here" text="Try another tab or clear the search." />
        ) : (
          <>
            {/* Desktop table */}
            <table className="hidden w-full text-[13.5px] md:table">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-left text-[12px] font-medium text-muted">
                  <th className="py-2.5 pl-5 pr-3 font-medium">Order</th>
                  <th className="py-2.5 pr-3 font-medium">Customer</th>
                  <th className="py-2.5 pr-3 font-medium">Status</th>
                  <th className="py-2.5 pr-3 font-medium">
                    <SortBtn active={sort.key === 'due'} onClick={() => sortBy('due')}>
                      Due
                    </SortBtn>
                  </th>
                  <th className="py-2.5 pr-3 font-medium">Responsible</th>
                  <th className="py-2.5 pr-3 font-medium">
                    <SortBtn active={sort.key === 'created'} onClick={() => sortBy('created')}>
                      Created
                    </SortBtn>
                  </th>
                  {showMoney && (
                    <th className="py-2.5 pr-5 text-right font-medium">
                      <SortBtn active={sort.key === 'total'} onClick={() => sortBy('total')} className="justify-end">
                        Total
                      </SortBtn>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => {
                  const c = byId.customer.get(o.customer_id)
                  const a = byId.profile.get(o.assignee_id ?? '')
                  const SrcIcon = SOURCE_ICON[o.source]
                  return (
                    <tr
                      key={o.id}
                      onClick={() => navigate(`/orders/${o.id}`)}
                      className={cn(
                        'cursor-pointer border-b border-line-2 last:border-0 hover:bg-canvas',
                        isOverdue(o) && 'bg-danger-bg/30',
                      )}
                    >
                      <td className="py-3 pl-5 pr-3">
                        <Link
                          to={`/orders/${o.id}`}
                          className="inline-flex items-center gap-1.5 font-mono text-[12.5px] font-medium text-ink-2 hover:text-brand"
                        >
                          {orderCode(o.number)}
                          {SrcIcon && <SrcIcon className="size-3.5 text-faint" />}
                        </Link>
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-medium">{c?.name ?? 'Hidden customer'}</p>
                        <p className="text-[12px] text-muted">{c?.city}</p>
                      </td>
                      <td className="py-3 pr-3">
                        <StatusBadge status={o.status} />
                      </td>
                      <td className="py-3 pr-3">
                        <DueLabel date={o.due_date} status={o.status} />
                      </td>
                      <td className="py-3 pr-3">
                        {a && (
                          <span className="flex items-center gap-2 text-ink-2">
                            <Avatar name={a.full_name} size={22} /> {a.full_name}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-muted">{formatShortDate(o.created_at)}</td>
                      {showMoney && <td className="num py-3 pr-5 text-right font-medium">{formatMoney(o.total)}</td>}
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {/* Mobile list */}
            <ul className="divide-y divide-line-2 md:hidden">
              {rows.map((o) => (
                <li key={o.id}>
                  <Link to={`/orders/${o.id}`} className="block px-4 py-3.5 active:bg-canvas">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[12px] text-muted">{orderCode(o.number)}</span>
                      <StatusBadge status={o.status} />
                    </div>
                    <p className="mt-1 font-medium">{byId.customer.get(o.customer_id)?.name}</p>
                    <div className="mt-1 flex items-center justify-between text-[13px]">
                      <DueLabel date={o.due_date} status={o.status} />
                      {showMoney && <span className="num font-medium">{formatMoney(o.total)}</span>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <p className="mt-3 text-[12px] text-faint">{rows.length} orders shown</p>
    </>
  )
}

function SortBtn(props: { active: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      className={cn('inline-flex items-center gap-1 hover:text-ink', props.active && 'text-ink', props.className)}
      onClick={props.onClick}
    >
      {props.children}
      <ArrowUpDown className="size-3" />
    </button>
  )
}
