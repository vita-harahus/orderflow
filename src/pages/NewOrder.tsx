import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { addDays, format } from 'date-fns'
import { AlertCircle, ArrowLeft, CheckCircle2, Mail, PencilLine, Plus, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAppData, useMe } from '@/auth/AppData'
import { api } from '@/lib/api'
import { ai, type EmailDraft } from '@/lib/ai'
import { formatMoney, orderCode, todayISO } from '@/lib/utils'
import { Card, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/field'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader } from '@/components/layout/AppShell'

const SAMPLE_EMAILS = [
  {
    label: 'Harbor Build',
    text: `From: Ethan Brooks <ethan@harborbuild.example>
Subject: Order for the Riverside site

Hi team,

could you send us the following for the Riverside project:
- 1,500 hex bolts M10x60
- 1500 M10 nuts and the same number of M10 washers
- 40 wedge anchors M12×120

We need it on site by Friday. Please deliver to gate B and call me 30 min before.

Thanks,
Ethan`,
  },
  {
    label: 'Cedar & Pine',
    text: `Hello,

Sofia here from Cedar & Pine Furniture. Same as last time please: 3000 wood screws 5x50 Torx, 20 boxes of the assorted bolt kit and 600 angle brackets 90x60.

Could it arrive before Dec 22? Invoice to head office as usual.

Best regards,
Sofia Martins`,
  },
]

interface Line {
  key: string
  product_id: string
  qty: number
  price: number
  ai?: { text: string; confidence: number }
}

export default function NewOrder() {
  const me = useMe()
  const { customers, products, profiles, byId, refresh } = useAppData()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [tab, setTab] = useState(params.get('tab') === 'email' ? 'email' : 'manual')

  const [customerId, setCustomerId] = useState('')
  const [due, setDue] = useState(() => format(addDays(new Date(), 7), 'yyyy-MM-dd'))
  const [assignee, setAssignee] = useState(me.id)
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<Line[]>([{ key: crypto.randomUUID(), product_id: '', qty: 100, price: 0 }])
  const [source, setSource] = useState<'manual' | 'email'>('manual')
  const [saving, setSaving] = useState(false)

  const [email, setEmail] = useState('')
  const [reading, setReading] = useState(false)
  const [draft, setDraft] = useState<EmailDraft | null>(null)

  const total = useMemo(() => lines.reduce((s, l) => s + l.qty * l.price, 0), [lines])
  const valid = customerId && due && lines.length > 0 && lines.every((l) => l.product_id && l.qty > 0)

  const setLine = (key: string, patch: Partial<Line>) =>
    setLines((ls) =>
      ls.map((l) => {
        if (l.key !== key) return l
        const next = { ...l, ...patch }
        if (patch.product_id) next.price = byId.product.get(patch.product_id)?.price ?? 0
        return next
      }),
    )

  const readEmail = async () => {
    setReading(true)
    try {
      const d = await ai.parseEmail(email, { customers, products, today: todayISO() })
      setDraft(d)
      if (d.customer_id) setCustomerId(d.customer_id)
      if (d.due_date) setDue(d.due_date)
      if (d.notes) setNotes(d.notes)
      if (d.items.length)
        setLines(
          d.items.map((i) => ({
            key: crypto.randomUUID(),
            product_id: i.product_id,
            qty: i.qty,
            price: byId.product.get(i.product_id)?.price ?? 0,
            ai: { text: i.matched_text, confidence: i.confidence },
          })),
        )
      setSource('email')
      setTab('manual')
      toast.success('Draft ready. Check it and create the order.')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setReading(false)
    }
  }

  const save = async () => {
    setSaving(true)
    try {
      const o = await api.createOrder({
        customer_id: customerId,
        due_date: due,
        assignee_id: assignee,
        notes,
        source,
        items: lines.map(({ product_id, qty, price }) => ({ product_id, qty, price })),
      })
      await refresh()
      toast.success(`${orderCode(o.number)} created`)
      navigate(`/orders/${o.id}`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <button
        onClick={() => navigate(-1)}
        className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Back
      </button>
      <PageHeader
        title="New order"
        description="Enter it by hand, or paste a customer email and let AI fill the form for you to check."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="manual">
            <PencilLine /> Order form
          </TabsTrigger>
          <TabsTrigger value="email">
            <Sparkles /> From email
          </TabsTrigger>
        </TabsList>

        <TabsContent value="email">
          <Card className="max-w-3xl">
            <CardHeader
              title="Paste the customer’s email"
              description="AI finds the customer, products, quantities and date. Nothing is saved until you check the draft and press Create."
            />
            <div className="space-y-3 px-5 pb-5">
              <Textarea
                rows={12}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="From: … Subject: … Hi, please send us…"
                className="font-mono text-[13px]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                  Try a sample:
                  {SAMPLE_EMAILS.map((s) => (
                    <button
                      key={s.label}
                      onClick={() => setEmail(s.text)}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 font-medium text-ink-2 hover:border-brand/40"
                    >
                      <Mail className="size-3.5" /> {s.label}
                    </button>
                  ))}
                </div>
                <Button variant="ai" onClick={readEmail} loading={reading} disabled={email.trim().length < 20}>
                  <Sparkles /> Create draft
                </Button>
              </div>
              {!ai.live && (
                <p className="text-[11.5px] text-faint">
                  Demo mode: a rule-based stand-in reads the email. With an API key the same step calls Claude on the
                  server.
                </p>
              )}
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="manual">
          {draft && source === 'email' && (
            <div className="mb-4 max-w-5xl rounded-2xl border border-[#7C3AED]/20 bg-[linear-gradient(135deg,#F3EEFF_0%,#EEF2FF_100%)] p-4">
              <p className="flex items-center gap-2 text-[13.5px] font-semibold">
                <Sparkles className="size-4 text-[#7C3AED]" /> Draft from email. Please check before saving.
              </p>
              <ul className="mt-2 grid gap-1.5 text-[13px] text-ink-2 sm:grid-cols-2">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-st-done" /> Customer: {draft.customer_reason}
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-st-done" /> Due date: {draft.due_reason}
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-st-done" /> {draft.items.length} product lines
                  found
                </li>
                {draft.warnings.map((w) => (
                  <li key={w} className="flex items-start gap-2 text-st-picking">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" /> {w}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid max-w-5xl grid-cols-1 gap-4 *:min-w-0 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader title="Items" />
              <div className="px-5 pb-2">
                <div className="hidden grid-cols-[minmax(0,1fr)_110px_100px_100px_32px] gap-2 pb-1.5 text-[12px] font-medium text-muted sm:grid">
                  <span>Product</span>
                  <span className="text-right">Qty</span>
                  <span className="text-right">Price</span>
                  <span className="text-right">Sum</span>
                  <span />
                </div>
                {lines.map((l) => (
                  <div key={l.key} className="border-t border-line-2 py-2 first:border-0">
                    <div className="grid grid-cols-[minmax(0,1fr)_90px_32px] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_110px_100px_100px_32px]">
                      <Select value={l.product_id} onChange={(e) => setLine(l.key, { product_id: e.target.value })}>
                        <option value="">Choose product…</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} · {p.name}
                          </option>
                        ))}
                      </Select>
                      <Input
                        type="number"
                        min={1}
                        className="num text-right"
                        value={l.qty}
                        onChange={(e) => setLine(l.key, { qty: +e.target.value })}
                      />
                      <span className="num hidden text-right text-[13px] text-muted sm:block">
                        {formatMoney(l.price, true)}
                      </span>
                      <span className="num hidden text-right text-[13px] font-medium sm:block">
                        {formatMoney(l.qty * l.price, true)}
                      </span>
                      <button
                        className="rounded-md p-1.5 text-faint hover:bg-danger-bg hover:text-danger"
                        onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                        aria-label="Remove line"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    {l.ai && (
                      <p className="mt-1 flex items-center gap-1.5 text-[12px] text-muted">
                        <Sparkles className="size-3 text-[#7C3AED]" /> from “{l.ai.text}”
                        {l.ai.confidence < 0.6 && <span className="font-medium text-st-picking">· please check</span>}
                      </p>
                    )}
                  </div>
                ))}
                <button
                  className="mb-3 mt-1 inline-flex items-center gap-1.5 text-[13px] font-medium text-brand hover:underline"
                  onClick={() =>
                    setLines((ls) => [...ls, { key: crypto.randomUUID(), product_id: '', qty: 100, price: 0 }])
                  }
                >
                  <Plus className="size-4" /> Add line
                </button>
              </div>
              <div className="flex items-center justify-between border-t border-line bg-canvas/60 px-5 py-3">
                <span className="text-[13px] text-muted">Total</span>
                <span className="num text-[17px] font-semibold">{formatMoney(total, true)}</span>
              </div>
            </Card>

            <Card className="h-fit p-5">
              <div className="space-y-4">
                <Field label="Customer">
                  <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                    <option value="">Choose customer…</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Due date">
                  <Input type="date" value={due} min={todayISO()} onChange={(e) => setDue(e.target.value)} />
                </Field>
                <Field label="Responsible">
                  <Select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                    {profiles
                      .filter((p) => p.role !== 'warehouse')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name}
                        </option>
                      ))}
                  </Select>
                </Field>
                <Field label="Notes">
                  <Textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Delivery details, invoice address…"
                  />
                </Field>
                <Button size="lg" className="w-full" disabled={!valid} loading={saving} onClick={save}>
                  Create order
                </Button>
              </div>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </>
  )
}
