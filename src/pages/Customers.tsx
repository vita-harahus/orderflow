import { useState } from 'react'
import { Building2, Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useAppData, useMe } from '@/auth/AppData'
import { api } from '@/lib/api'
import { can } from '@/lib/permissions'
import { formatMoney } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { Avatar, EmptyState } from '@/components/ui/misc'
import { Dialog } from '@/components/ui/dialog'
import { PageHeader } from '@/components/layout/AppShell'

export default function Customers() {
  const me = useMe()
  const { customers, orders, byId, refresh } = useAppData()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', contact: '', email: '', city: '' })
  const [saving, setSaving] = useState(false)

  const list = customers
    .filter((c) => !q || `${c.name} ${c.contact} ${c.email} ${c.city}`.toLowerCase().includes(q.toLowerCase()))
    .map((c) => {
      const mine = orders.filter((o) => o.customer_id === c.id)
      return {
        c,
        open: mine.filter((o) => o.status !== 'done').length,
        booked: mine.reduce((s, o) => s + o.total, 0),
        count: mine.length,
      }
    })
    .sort((a, b) => b.booked - a.booked)

  return (
    <>
      <PageHeader
        title="Customers"
        description={me.role === 'sales' ? 'Customers you look after.' : 'Every customer and who looks after them.'}
        actions={
          can.createCustomer(me.role) && (
            <Button onClick={() => setOpen(true)}>
              <Plus /> Add customer
            </Button>
          )
        }
      />
      <div className="relative mb-3 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customers" className="pl-9" />
      </div>
      <Card className="overflow-x-auto">
        {list.length === 0 ? (
          <EmptyState icon={Building2} title="No customers found" />
        ) : (
          <table className="w-full min-w-[720px] text-[13.5px]">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-left text-[12px] text-muted">
                <th className="py-2.5 pl-5 pr-3 font-medium">Company</th>
                <th className="py-2.5 pr-3 font-medium">Contact</th>
                <th className="py-2.5 pr-3 font-medium">Account manager</th>
                <th className="py-2.5 pr-3 text-right font-medium">Open</th>
                <th className="py-2.5 pr-3 text-right font-medium">Orders</th>
                <th className="py-2.5 pr-5 text-right font-medium">Booked</th>
              </tr>
            </thead>
            <tbody>
              {list.map(({ c, open, booked, count }) => (
                <tr key={c.id} className="border-b border-line-2 last:border-0 hover:bg-canvas">
                  <td className="py-3 pl-5 pr-3">
                    <p className="font-medium">{c.name}</p>
                    <p className="text-[12px] text-muted">{c.city}</p>
                  </td>
                  <td className="py-3 pr-3">
                    <p>{c.contact}</p>
                    <p className="text-[12px] text-muted">{c.email}</p>
                  </td>
                  <td className="py-3 pr-3">
                    <span className="flex items-center gap-2 text-ink-2">
                      <Avatar name={byId.profile.get(c.owner_id)?.full_name ?? '?'} size={22} />
                      {byId.profile.get(c.owner_id)?.full_name}
                    </span>
                  </td>
                  <td className="num py-3 pr-3 text-right">{open || <span className="text-faint">0</span>}</td>
                  <td className="num py-3 pr-3 text-right text-muted">{count}</td>
                  <td className="num py-3 pr-5 text-right font-medium">{formatMoney(booked)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Add customer"
        description={me.role === 'sales' ? 'You will be the account manager.' : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={saving}
              disabled={!form.name || !form.email}
              onClick={async () => {
                setSaving(true)
                try {
                  await api.createCustomer(form)
                  await refresh()
                  toast.success(`${form.name} added`)
                  setForm({ name: '', contact: '', email: '', city: '' })
                  setOpen(false)
                } catch (e) {
                  toast.error((e as Error).message)
                } finally {
                  setSaving(false)
                }
              }}
            >
              Add customer
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Company name">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Contact person">
              <Input value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
            </Field>
            <Field label="City">
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </Field>
          </div>
          <Field label="Email">
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
        </div>
      </Dialog>
    </>
  )
}
