import { useState } from 'react'
import { Link } from 'react-router-dom'
import { GripVertical, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { useAppData, useMe } from '@/auth/AppData'
import { api } from '@/lib/api'
import { can, canTransition, STATUS_LABEL, VISIBLE_STATUSES } from '@/lib/permissions'
import type { Order, OrderStatus } from '@/lib/types'
import { cn, formatMoney, isOverdue, orderCode } from '@/lib/utils'
import { Avatar } from '@/components/ui/misc'
import { PageHeader } from '@/components/layout/AppShell'
import { DueLabel } from '@/components/order-bits'
import { STATUS_STYLE } from '@/lib/status-style'

export default function Board() {
  const me = useMe()
  const { orders, byId, refresh } = useAppData()
  const [dragging, setDragging] = useState<Order | null>(null)
  const [over, setOver] = useState<OrderStatus | null>(null)
  const columns = VISIBLE_STATUSES[me.role]
  const showMoney = can.seeMoney(me.role)

  const drop = async (to: OrderStatus) => {
    const o = dragging
    setDragging(null)
    setOver(null)
    if (!o || o.status === to) return
    if (!canTransition(me.role, o.status, to)) {
      toast.error(`You can’t move an order from ${STATUS_LABEL[o.status]} to ${STATUS_LABEL[to]}.`, {
        description: 'Orders move one stage at a time, and each role moves only its own stages.',
      })
      return
    }
    try {
      await api.changeStatus(o.id, to)
      await refresh()
      toast.success(`${orderCode(o.number)} moved to ${STATUS_LABEL[to]}`)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <>
      <PageHeader
        title="Board"
        description={
          me.role === 'warehouse'
            ? 'Drag an order to Shipped once it leaves the warehouse.'
            : 'Drag cards to move orders to the next stage.'
        }
      />
      <div className="scrollbar-thin -mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="flex gap-3">
          {columns.map((status) => {
            const list = orders
              .filter((o) => o.status === status)
              .sort((a, b) => a.due_date.localeCompare(b.due_date))
              .slice(0, status === 'done' ? 12 : 100)
            const allowed = dragging ? canTransition(me.role, dragging.status, status) : false
            const value = orders.filter((o) => o.status === status).reduce((s, o) => s + o.total, 0)
            return (
              <section
                key={status}
                onDragOver={(e) => {
                  e.preventDefault()
                  setOver(status)
                }}
                onDragLeave={() => setOver((s) => (s === status ? null : s))}
                onDrop={() => drop(status)}
                className={cn(
                  'flex min-w-[232px] flex-1 basis-0 flex-col rounded-2xl border border-transparent bg-line-2/70 transition-colors',
                  dragging && allowed && 'border-dashed border-brand/50 bg-brand-50/60',
                  dragging && !allowed && dragging.status !== status && 'opacity-60',
                  over === status && allowed && 'border-brand bg-brand-50',
                )}
              >
                <header className="flex items-center justify-between px-3.5 pb-2 pt-3">
                  <div className="flex items-center gap-2">
                    <span className={cn('size-2 rounded-full', STATUS_STYLE[status].dot)} />
                    <h2 className="text-[13.5px] font-semibold">{STATUS_LABEL[status]}</h2>
                    <span className="num rounded-md bg-surface px-1.5 text-[11.5px] font-semibold text-muted">
                      {orders.filter((o) => o.status === status).length}
                    </span>
                  </div>
                  {showMoney && <span className="num text-[12px] text-muted">{formatMoney(value)}</span>}
                  {dragging && !allowed && dragging.status !== status && <Lock className="size-3.5 text-faint" />}
                </header>
                <div className="flex max-h-[calc(100vh-230px)] min-h-[120px] flex-col gap-2 overflow-y-auto px-2 pb-2 scrollbar-thin">
                  {list.map((o) => {
                    const c = byId.customer.get(o.customer_id)
                    const a = byId.profile.get(o.assignee_id ?? '')
                    const late = isOverdue(o)
                    return (
                      <article
                        key={o.id}
                        draggable
                        onDragStart={() => setDragging(o)}
                        onDragEnd={() => {
                          setDragging(null)
                          setOver(null)
                        }}
                        className={cn(
                          'group cursor-grab rounded-xl border bg-surface p-3 shadow-card transition hover:shadow-pop active:cursor-grabbing',
                          late ? 'border-danger/30' : 'border-line',
                          dragging?.id === o.id && 'opacity-40',
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <Link to={`/orders/${o.id}`} className="font-mono text-[11.5px] text-muted hover:text-brand">
                            {orderCode(o.number)}
                          </Link>
                          <GripVertical className="size-4 text-line group-hover:text-faint" />
                        </div>
                        <Link
                          to={`/orders/${o.id}`}
                          className="mt-1 block text-[13.5px] font-semibold leading-snug hover:text-brand"
                        >
                          {c?.name ?? 'Customer'}
                        </Link>
                        <div className="mt-2.5 flex items-center justify-between text-[12.5px]">
                          <DueLabel date={o.due_date} status={o.status} />
                          <div className="flex items-center gap-2">
                            {showMoney && <span className="num font-medium text-ink-2">{formatMoney(o.total)}</span>}
                            {a && <Avatar name={a.full_name} size={22} />}
                          </div>
                        </div>
                      </article>
                    )
                  })}
                  {status === 'done' && orders.filter((o) => o.status === 'done').length > 12 && (
                    <Link
                      to="/orders?view=done"
                      className="py-2 text-center text-[12.5px] font-medium text-muted hover:text-brand"
                    >
                      See all delivered
                    </Link>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </>
  )
}
