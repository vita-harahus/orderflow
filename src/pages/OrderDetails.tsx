import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  FileText,
  History,
  Lock,
  Mail,
  MessageSquare,
  Undo2,
  Upload,
  UserRound,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAppData, useMe } from '@/auth/AppData'
import { api } from '@/lib/api'
import { can, nextTransitions, STATUS_LABEL } from '@/lib/permissions'
import { STATUSES, type Order, type OrderEvent, type OrderItem } from '@/lib/types'
import { cn, formatDate, formatDateTime, formatMoney, isOverdue, orderCode } from '@/lib/utils'
import { Card, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/field'
import { Avatar, EmptyState, Skeleton } from '@/components/ui/misc'
import { DueLabel, StatusBadge, StatusStepper } from '@/components/order-bits'

const SOURCE_LABEL = { manual: 'Entered by hand', email: 'Drafted from email (AI)', import: 'Imported from Excel' }
const SOURCE_ICON = { manual: FileText, email: Mail, import: Upload }

export default function OrderDetails() {
  const { id = '' } = useParams()
  const me = useMe()
  const { byId, profiles, refresh } = useAppData()
  const [data, setData] = useState<{ order: Order; items: OrderItem[]; events: OrderEvent[] } | null | undefined>(
    undefined,
  )
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState('')

  const load = useCallback(() => api.getOrder(id).then(setData), [id])
  useEffect(() => {
    load()
  }, [load])

  if (data === undefined)
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  if (data === null)
    return (
      <Card>
        <EmptyState
          icon={Lock}
          title="You can’t see this order"
          text="It doesn’t exist, or your role doesn’t give access to it. Access is checked by the database, not only the screen."
          action={
            <Link to="/orders">
              <Button variant="secondary">Back to orders</Button>
            </Link>
          }
        />
      </Card>
    )

  const { order, items, events } = data
  const customer = byId.customer.get(order.customer_id)
  const transitions = nextTransitions(me.role, order.status)
  const forward = transitions.filter((t) => STATUSES.indexOf(t.to) > STATUSES.indexOf(t.from))
  const editable = can.editOrder(me.role, order)
  const showMoney = can.seeMoney(me.role)
  const SrcIcon = SOURCE_ICON[order.source]

  const move = async (to: Order['status']) => {
    setBusy(to)
    try {
      await api.changeStatus(order.id, to)
      await Promise.all([load(), refresh()])
      toast.success(`Moved to ${STATUS_LABEL[to]}`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(null)
    }
  }
  const patch = async (p: Partial<Pick<Order, 'due_date' | 'assignee_id'>>) => {
    try {
      await api.updateOrder(order.id, p)
      await Promise.all([load(), refresh()])
      toast.success('Saved')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <>
      <Link
        to="/orders"
        className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Orders
      </Link>
      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-[22px] font-semibold tracking-[-0.02em]">{orderCode(order.number)}</h1>
            <StatusBadge status={order.status} />
            {isOverdue(order) && (
              <span className="rounded-full bg-danger-bg px-2 py-0.5 text-xs font-semibold text-danger">Late</span>
            )}
          </div>
          <p className="mt-1 text-[15px] text-ink-2">
            {customer?.name} · due <DueLabel date={order.due_date} status={order.status} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {transitions
            .filter((t) => !forward.includes(t))
            .map((t) => (
              <Button key={t.to} variant="secondary" onClick={() => move(t.to)} loading={busy === t.to}>
                <Undo2 /> {t.label}
              </Button>
            ))}
          {forward.map((t) => (
            <Button key={t.to} onClick={() => move(t.to)} loading={busy === t.to}>
              {t.label} <ArrowRight />
            </Button>
          ))}
          {transitions.length === 0 && order.status !== 'done' && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-line-2 px-3 py-2 text-[13px] text-muted">
              <Lock className="size-3.5" /> The next step is for{' '}
              {order.status === 'picking' || order.status === 'shipped' ? 'the warehouse' : 'sales'}
            </span>
          )}
        </div>
      </div>

      <div className="mb-5 overflow-x-auto">
        <div className="min-w-[560px]">
          <StatusStepper status={order.status} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 *:min-w-0 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader title="Items" description={`${items.length} lines`} />
            <table className="w-full text-[13.5px]">
              <thead>
                <tr className="border-y border-line bg-canvas/60 text-left text-[12px] text-muted">
                  <th className="py-2 pl-5 pr-3 font-medium">Product</th>
                  <th className="py-2 pr-3 text-right font-medium">Qty</th>
                  {showMoney && <th className="py-2 pr-3 text-right font-medium">Price</th>}
                  {showMoney && <th className="py-2 pr-5 text-right font-medium">Sum</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((it) => {
                  const p = byId.product.get(it.product_id)
                  return (
                    <tr key={it.id} className="border-b border-line-2 last:border-0">
                      <td className="py-2.5 pl-5 pr-3">
                        <p className="font-medium">{p?.name}</p>
                        <p className="font-mono text-[11.5px] text-muted">{p?.sku}</p>
                      </td>
                      <td className="num py-2.5 pr-3 text-right">
                        {it.qty.toLocaleString('en-US')} <span className="text-muted">{p?.unit}</span>
                      </td>
                      {showMoney && (
                        <td className="num py-2.5 pr-3 text-right text-muted">{formatMoney(it.price, true)}</td>
                      )}
                      {showMoney && (
                        <td className="num py-2.5 pr-5 text-right font-medium">
                          {formatMoney(it.qty * it.price, true)}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
              {showMoney && (
                <tfoot>
                  <tr className="border-t border-line bg-canvas/60">
                    <td colSpan={3} className="py-3 pl-5 text-right text-[13px] font-medium text-muted">
                      Total
                    </td>
                    <td className="num py-3 pr-5 text-right text-[15px] font-semibold">
                      {formatMoney(order.total, true)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </Card>

          {order.notes && (
            <Card className="p-5">
              <p className="mb-1 text-[12px] font-medium uppercase tracking-wide text-muted">Order notes</p>
              <p className="text-[14px] text-ink-2">{order.notes}</p>
            </Card>
          )}

          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  <History className="size-4 text-muted" /> History
                </span>
              }
              description="Written automatically on every change"
            />
            <form
              className="flex gap-2 px-5 pb-4"
              onSubmit={async (e) => {
                e.preventDefault()
                if (!note.trim()) return
                await api.addNote(order.id, note.trim())
                setNote('')
                load()
              }}
            >
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note for the team…" />
              <Button type="submit" variant="secondary" disabled={!note.trim()}>
                <MessageSquare /> Add
              </Button>
            </form>
            <ol className="relative px-5 pb-5">
              <span className="absolute bottom-6 left-[33px] top-2 w-px bg-line" />
              {events.map((e) => {
                const who = byId.profile.get(e.user_id)?.full_name ?? 'Someone'
                return (
                  <li key={e.id} className="relative flex gap-3 pb-4 last:pb-0">
                    <Avatar name={who} size={28} className="ring-4 ring-surface" />
                    <div className="min-w-0 flex-1 pt-0.5 text-[13.5px]">
                      <p className="text-ink-2">
                        <span className="font-semibold text-ink">{who}</span>{' '}
                        {e.from_status && e.to_status ? (
                          <>
                            moved it from <StatusBadge status={e.from_status} /> to <StatusBadge status={e.to_status} />
                          </>
                        ) : e.to_status ? (
                          e.note.toLowerCase()
                        ) : null}
                      </p>
                      {e.note && !(e.to_status && !e.from_status) && (
                        <p className={cn('mt-1 text-ink-2', !e.to_status && 'rounded-lg bg-canvas px-3 py-2')}>
                          {e.note}
                        </p>
                      )}
                      <p className="mt-0.5 text-[12px] text-faint">{formatDateTime(e.created_at)}</p>
                    </div>
                  </li>
                )
              })}
            </ol>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <p className="mb-3 text-[12px] font-medium uppercase tracking-wide text-muted">Customer</p>
            {customer ? (
              <>
                <p className="text-[15px] font-semibold">{customer.name}</p>
                <p className="mt-0.5 text-[13px] text-muted">{customer.city}</p>
                <div className="mt-3 space-y-1.5 text-[13px] text-ink-2">
                  <p className="flex items-center gap-2">
                    <UserRound className="size-4 text-faint" /> {customer.contact}
                  </p>
                  <p className="flex items-center gap-2">
                    <Mail className="size-4 text-faint" /> {customer.email}
                  </p>
                </div>
              </>
            ) : (
              <p className="text-[13px] text-muted">Not visible to your role.</p>
            )}
          </Card>

          <Card className="p-5">
            <p className="mb-3 text-[12px] font-medium uppercase tracking-wide text-muted">Details</p>
            <dl className="space-y-3.5 text-[13.5px]">
              <div>
                <dt className="mb-1 flex items-center gap-1.5 text-[12.5px] text-muted">
                  <Calendar className="size-3.5" /> Due date
                </dt>
                <dd>
                  {editable ? (
                    <Input
                      type="date"
                      defaultValue={order.due_date}
                      onBlur={(e) => e.target.value !== order.due_date && patch({ due_date: e.target.value })}
                    />
                  ) : (
                    <span className="font-medium">{formatDate(order.due_date)}</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="mb-1 flex items-center gap-1.5 text-[12.5px] text-muted">
                  <UserRound className="size-3.5" /> Responsible
                </dt>
                <dd>
                  {editable ? (
                    <Select
                      value={order.assignee_id ?? ''}
                      onChange={(e) => patch({ assignee_id: e.target.value || null })}
                    >
                      {profiles
                        .filter((p) => p.role !== 'warehouse')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.full_name}
                          </option>
                        ))}
                    </Select>
                  ) : (
                    <span className="flex items-center gap-2 font-medium">
                      <Avatar name={byId.profile.get(order.assignee_id ?? '')?.full_name ?? '?'} size={22} />
                      {byId.profile.get(order.assignee_id ?? '')?.full_name ?? 'Nobody'}
                    </span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between border-t border-line-2 pt-3.5">
                <dt className="text-muted">Created by</dt>
                <dd className="font-medium">{byId.profile.get(order.created_by)?.full_name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Created</dt>
                <dd>{formatDateTime(order.created_at)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Source</dt>
                <dd className="flex items-center gap-1.5">
                  <SrcIcon className="size-3.5 text-faint" /> {SOURCE_LABEL[order.source]}
                </dd>
              </div>
            </dl>
            {!editable && order.status !== 'done' && me.role !== 'warehouse' && (
              <p className="mt-4 rounded-lg bg-canvas px-3 py-2 text-[12.5px] text-muted">
                Due date and owner are locked once the order reaches the warehouse.
              </p>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
