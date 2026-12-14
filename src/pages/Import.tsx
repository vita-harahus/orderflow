import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { readSheet } from 'read-excel-file/browser'
import { AlertTriangle, ArrowRight, Check, FileSpreadsheet, Sparkles, UploadCloud, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { useAppData } from '@/auth/AppData'
import { api } from '@/lib/api'
import { ai, IMPORT_FIELD_LABEL, IMPORT_FIELDS, type ColumnMapping, type ImportField } from '@/lib/ai'
import { buildDrafts, cellText as asText, splitSheet, type Cell } from '@/lib/importer'
import type { NewOrderInput } from '@/lib/types'
import { cn, formatMoney } from '@/lib/utils'
import { Card, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/field'
import { PageHeader } from '@/components/layout/AppShell'
import { StatusBadge } from '@/components/order-bits'
import sampleUrl from '@/assets/legacy-orders.xlsx?inline'

type Step = 'upload' | 'map' | 'preview' | 'done'

const STEPS: { key: Step; label: string }[] = [
  { key: 'upload', label: 'Upload file' },
  { key: 'map', label: 'Match columns' },
  { key: 'preview', label: 'Check and import' },
]

export default function Import() {
  const { customers, products, profiles, refresh } = useAppData()
  const navigate = useNavigate()
  const fileInput = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<Step>('upload')
  const [fileName, setFileName] = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [rows, setRows] = useState<Cell[][]>([])
  const [mapping, setMapping] = useState<ColumnMapping[]>([])
  const [mapping_busy, setMappingBusy] = useState(false)
  const [importing, setImporting] = useState(false)
  const [imported, setImported] = useState(0)

  const loadFile = async (blob: Blob, name: string) => {
    try {
      const { headers: hdr, rows: body } = splitSheet((await readSheet(blob)) as Cell[][])
      if (!hdr.length) throw new Error('no header row found')
      setFileName(name)
      setHeaders(hdr)
      setRows(body)
      setStep('map')
      setMappingBusy(true)
      const m = await ai.mapColumns(
        hdr,
        body.slice(0, 8).map((r) => r.map(asText)),
      )
      setMapping(m)
    } catch (e) {
      toast.error(`Could not read the file: ${(e as Error).message}`)
    } finally {
      setMappingBusy(false)
    }
  }

  const col = (f: ImportField) => mapping.findIndex((m) => m.field === f)

  const drafts = useMemo(
    () => (step === 'preview' ? buildDrafts(rows, mapping, { customers, products, profiles }) : []),
    [step, rows, mapping, customers, products, profiles],
  )

  const ready = drafts.filter((d) => d.lines.length && d.customerName)
  const newCustomers = [...new Set(ready.filter((d) => !d.customerId).map((d) => d.customerName))]

  const runImport = async () => {
    setImporting(true)
    try {
      const created = new Map<string, string>()
      for (const name of newCustomers) {
        const c = await api.createCustomer({ name, contact: '', email: '', city: '' })
        created.set(name, c.id)
      }
      const inputs: NewOrderInput[] = ready.map((d) => ({
        customer_id: d.customerId ?? created.get(d.customerName)!,
        due_date: d.due,
        assignee_id: d.assigneeId,
        notes: d.notes,
        source: 'import',
        status: d.status,
        items: d.lines.map(({ product_id, qty, price }) => ({ product_id, qty, price })),
      }))
      const n = await api.createOrdersBulk(inputs)
      await refresh()
      setImported(n)
      setStep('done')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setImporting(false)
    }
  }

  const stepIdx = STEPS.findIndex((s) => s.key === step)

  return (
    <>
      <PageHeader
        title="Import from Excel"
        description="Move the old spreadsheet into OrderFlow once. AI matches the columns, you check the result."
      />

      <ol className="mb-5 flex flex-wrap items-center gap-2 text-[13px]">
        {STEPS.map((s, i) => (
          <li key={s.key} className="flex items-center gap-2">
            <span
              className={cn(
                'flex size-6 items-center justify-center rounded-full text-[12px] font-semibold',
                i < stepIdx || step === 'done'
                  ? 'bg-st-done text-white'
                  : i === stepIdx
                    ? 'bg-ink text-white'
                    : 'bg-line-2 text-muted',
              )}
            >
              {i < stepIdx || step === 'done' ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className={cn('font-medium', i === stepIdx ? 'text-ink' : 'text-muted')}>{s.label}</span>
            {i < STEPS.length - 1 && <span className="mx-1 h-px w-8 bg-line" />}
          </li>
        ))}
      </ol>

      {step === 'upload' && (
        <Card className="max-w-3xl">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const f = e.dataTransfer.files[0]
              if (f) loadFile(f, f.name)
            }}
            className="m-5 flex flex-col items-center rounded-2xl border-2 border-dashed border-line px-6 py-14 text-center"
          >
            <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand">
              <UploadCloud className="size-6" />
            </div>
            <p className="text-[15px] font-semibold">Drop your .xlsx file here</p>
            <p className="mt-1 max-w-md text-[13px] text-muted">
              Messy headers, merged notes and mixed date formats are fine. Nothing is saved until you confirm.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button variant="secondary" onClick={() => fileInput.current?.click()}>
                Choose file
              </Button>
              <Button
                variant="ghost"
                onClick={async () => {
                  const res = await fetch(sampleUrl)
                  loadFile(await res.blob(), 'legacy-orders.xlsx')
                }}
              >
                <FileSpreadsheet /> Use sample file
              </Button>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) loadFile(f, f.name)
              }}
            />
          </div>
        </Card>
      )}

      {step === 'map' && (
        <Card className="max-w-4xl overflow-hidden">
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                <Sparkles className="size-4 text-[#7C3AED]" /> AI matched {mapping.filter((m) => m.field).length} of{' '}
                {headers.length} columns
              </span>
            }
            description={`${fileName} · ${rows.length} rows. Change any match that looks wrong.`}
          />
          {mapping_busy ? (
            <div className="flex items-center gap-3 px-5 pb-8 pt-2 text-[13.5px] text-muted">
              <span className="relative flex size-3">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#7C3AED] opacity-60" />
                <span className="relative inline-flex size-3 rounded-full bg-[#7C3AED]" />
              </span>
              Reading headers and sample rows…
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-[13.5px]">
                  <thead>
                    <tr className="border-y border-line bg-canvas/60 text-left text-[12px] text-muted">
                      <th className="py-2 pl-5 pr-3 font-medium">Column in your file</th>
                      <th className="py-2 pr-3 font-medium">Example</th>
                      <th className="py-2 pr-3 font-medium">Goes to</th>
                      <th className="py-2 pr-5 font-medium">Confidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mapping.map((m, i) => (
                      <tr key={m.header + i} className="border-b border-line-2 last:border-0">
                        <td className="py-2.5 pl-5 pr-3 font-medium">
                          {m.header || <span className="text-faint">(empty)</span>}
                        </td>
                        <td className="max-w-[200px] truncate py-2.5 pr-3 font-mono text-[12px] text-muted">
                          {asText(rows[0]?.[i] ?? null)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <Select
                            value={m.field ?? ''}
                            className="w-48"
                            onChange={(e) =>
                              setMapping((ms) =>
                                ms.map((x, j) =>
                                  j === i
                                    ? {
                                        ...x,
                                        field: (e.target.value || null) as ImportField | null,
                                        confidence: 1,
                                        reason: 'Set by you',
                                      }
                                    : x.field === e.target.value
                                      ? { ...x, field: null }
                                      : x,
                                ),
                              )
                            }
                          >
                            <option value="">Skip this column</option>
                            {IMPORT_FIELDS.map((f) => (
                              <option key={f} value={f}>
                                {IMPORT_FIELD_LABEL[f]}
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td className="py-2.5 pr-5">
                          {m.field ? (
                            <span className="flex items-center gap-2">
                              <span className="h-1.5 w-14 overflow-hidden rounded-full bg-line-2">
                                <span
                                  className={cn(
                                    'block h-full rounded-full',
                                    m.confidence > 0.75
                                      ? 'bg-st-done'
                                      : m.confidence > 0.55
                                        ? 'bg-st-picking'
                                        : 'bg-danger',
                                  )}
                                  style={{ width: `${m.confidence * 100}%` }}
                                />
                              </span>
                              <span className="text-[12px] text-muted">{m.reason}</span>
                            </span>
                          ) : (
                            <span className="text-[12px] text-faint">{m.reason}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between border-t border-line px-5 py-3.5">
                <Button variant="ghost" onClick={() => setStep('upload')}>
                  Back
                </Button>
                <Button
                  onClick={() => setStep('preview')}
                  disabled={col('customer') < 0 || (col('sku') < 0 && col('product_name') < 0) || col('qty') < 0}
                >
                  Preview orders <ArrowRight />
                </Button>
              </div>
            </>
          )}
        </Card>
      )}

      {step === 'preview' && (
        <div className="max-w-5xl space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-[12.5px] text-muted">Orders to import</p>
              <p className="num mt-1 text-2xl font-semibold">{ready.length}</p>
            </Card>
            <Card className="p-4">
              <p className="text-[12.5px] text-muted">New customers</p>
              <p className="num mt-1 text-2xl font-semibold">{newCustomers.length}</p>
            </Card>
            <Card className="p-4">
              <p className="text-[12.5px] text-muted">Rows that need a look</p>
              <p className="num mt-1 text-2xl font-semibold text-st-picking">
                {drafts.filter((d) => d.warnings.length).length}
              </p>
            </Card>
          </div>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[13px]">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-left text-[12px] text-muted">
                  <th className="py-2.5 pl-5 pr-3 font-medium">Old ref</th>
                  <th className="py-2.5 pr-3 font-medium">Customer</th>
                  <th className="py-2.5 pr-3 font-medium">Lines</th>
                  <th className="py-2.5 pr-3 font-medium">Due</th>
                  <th className="py-2.5 pr-3 font-medium">Status</th>
                  <th className="py-2.5 pr-5 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {drafts.map((d) => (
                  <tr
                    key={d.ref}
                    className={cn('border-b border-line-2 align-top last:border-0', !d.lines.length && 'opacity-50')}
                  >
                    <td className="py-3 pl-5 pr-3 font-mono text-[12px] text-muted">
                      {d.ref.startsWith('row-') ? '—' : d.ref}
                    </td>
                    <td className="py-3 pr-3">
                      <p className="flex items-center gap-1.5 font-medium">
                        {d.customerName}
                        {!d.customerId && d.customerName && <UserPlus className="size-3.5 text-brand" />}
                      </p>
                      {d.warnings.map((w) => (
                        <p key={w} className="mt-1 flex items-start gap-1 text-[12px] text-st-picking">
                          <AlertTriangle className="mt-[1px] size-3.5 shrink-0" /> {w}
                        </p>
                      ))}
                    </td>
                    <td className="py-3 pr-3 text-ink-2">
                      {d.lines.map((l) => (
                        <p key={l.product_id}>
                          <span className="num">{l.qty.toLocaleString('en-US')}</span> × {l.label}
                        </p>
                      ))}
                    </td>
                    <td className="num py-3 pr-3">{d.due}</td>
                    <td className="py-3 pr-3">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="num py-3 pr-5 text-right font-medium">
                      {formatMoney(d.lines.reduce((s, l) => s + l.qty * l.price, 0))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <div className="flex items-center justify-between">
            <Button variant="ghost" onClick={() => setStep('map')}>
              Back to columns
            </Button>
            <Button size="lg" onClick={runImport} loading={importing} disabled={!ready.length}>
              Import {ready.length} orders
            </Button>
          </div>
        </div>
      )}

      {step === 'done' && (
        <Card className="max-w-xl p-8 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-st-done-bg text-st-done">
            <Check className="size-6" />
          </div>
          <p className="text-lg font-semibold">{imported} orders imported</p>
          <p className="mt-1 text-[13.5px] text-muted">Each one has a history entry that says it came from Excel.</p>
          <Button className="mt-5" onClick={() => navigate('/orders?view=all')}>
            See orders
          </Button>
        </Card>
      )}
    </>
  )
}
