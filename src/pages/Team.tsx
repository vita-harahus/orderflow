import { useState } from 'react'
import { Check, Minus, ShieldCheck, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { useAppData, useMe } from '@/auth/AppData'
import { api } from '@/lib/api'
import { ROLE_DESCRIPTION, ROLE_LABEL } from '@/lib/permissions'
import type { Role } from '@/lib/types'
import { formatDate } from '@/lib/utils'
import { Card, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/field'
import { Avatar } from '@/components/ui/misc'
import { Dialog } from '@/components/ui/dialog'
import { PageHeader, RolePill } from '@/components/layout/AppShell'

const MATRIX: [string, Role[]][] = [
  ['See the dashboard and all orders', ['owner']],
  ['Create orders and customers', ['owner', 'sales']],
  ['See customers they look after', ['owner', 'sales']],
  ['Confirm and send to warehouse', ['owner', 'sales']],
  ['See orders in Picking and Shipped', ['owner', 'sales', 'warehouse']],
  ['Mark as shipped and delivered', ['owner', 'warehouse']],
  ['Import Excel, manage users', ['owner']],
]

export default function Team() {
  const me = useMe()
  const { profiles, orders, refresh } = useAppData()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ full_name: '', email: '', role: 'sales' as Role })

  const changeRole = async (id: string, role: Role) => {
    try {
      await api.setRole(id, role)
      await refresh()
      toast.success('Role updated')
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <>
      <PageHeader
        title="Users & roles"
        description="Who can sign in and what each person can see."
        actions={
          api.inviteUser && (
            <Button onClick={() => setOpen(true)}>
              <UserPlus /> Invite person
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 gap-4 *:min-w-0 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13.5px]">
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-left text-[12px] text-muted">
                <th className="py-2.5 pl-5 pr-3 font-medium">Person</th>
                <th className="py-2.5 pr-3 font-medium">Role</th>
                <th className="py-2.5 pr-3 text-right font-medium">Open orders</th>
                <th className="py-2.5 pr-5 font-medium">Since</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => (
                <tr key={p.id} className="border-b border-line-2 last:border-0">
                  <td className="py-3 pl-5 pr-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={p.full_name} size={32} />
                      <div>
                        <p className="font-medium">
                          {p.full_name}{' '}
                          {p.id === me.id && <span className="text-[12px] font-normal text-muted">(you)</span>}
                        </p>
                        <p className="text-[12px] text-muted">{p.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-3">
                    {p.id === me.id ? (
                      <RolePill role={p.role} />
                    ) : (
                      <Select
                        value={p.role}
                        onChange={(e) => changeRole(p.id, e.target.value as Role)}
                        className="w-36"
                      >
                        {(['owner', 'sales', 'warehouse'] as Role[]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </td>
                  <td className="num py-3 pr-3 text-right">
                    {orders.filter((o) => o.assignee_id === p.id && o.status !== 'done').length}
                  </td>
                  <td className="py-3 pr-5 text-muted">{p.created_at ? formatDate(p.created_at) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card>
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-st-done" /> What each role can do
              </span>
            }
            description="Enforced by the database (Row Level Security), not only hidden in the interface."
          />
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-y border-line bg-canvas/60 text-[12px] text-muted">
                <th className="py-2 pl-5 text-left font-medium">Action</th>
                {(['owner', 'sales', 'warehouse'] as Role[]).map((r) => (
                  <th key={r} className="px-2 py-2 font-medium">
                    {ROLE_LABEL[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MATRIX.map(([label, roles]) => (
                <tr key={label} className="border-b border-line-2 last:border-0">
                  <td className="py-2.5 pl-5 pr-2 text-ink-2">{label}</td>
                  {(['owner', 'sales', 'warehouse'] as Role[]).map((r) => (
                    <td key={r} className="px-2 py-2.5 text-center">
                      {roles.includes(r) ? (
                        <Check className="mx-auto size-4 text-st-done" />
                      ) : (
                        <Minus className="mx-auto size-4 text-line" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="space-y-1.5 px-5 py-4 text-[12.5px] text-muted">
            {(['owner', 'sales', 'warehouse'] as Role[]).map((r) => (
              <p key={r}>
                <span className="font-medium text-ink-2">{ROLE_LABEL[r]}:</span> {ROLE_DESCRIPTION[r]}
              </p>
            ))}
          </div>
        </Card>
      </div>

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Invite a person"
        description="They get a sign-in link and see only what their role allows."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!form.full_name || !form.email}
              onClick={async () => {
                try {
                  await api.inviteUser?.(form)
                  await refresh()
                  toast.success(`${form.full_name} added as ${ROLE_LABEL[form.role]}`)
                  setForm({ full_name: '', email: '', role: 'sales' })
                  setOpen(false)
                } catch (e) {
                  toast.error((e as Error).message)
                }
              }}
            >
              Send invite
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Full name">
            <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </Field>
          <Field label="Work email">
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Role" hint={ROLE_DESCRIPTION[form.role]}>
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              {(['owner', 'sales', 'warehouse'] as Role[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Dialog>
    </>
  )
}
