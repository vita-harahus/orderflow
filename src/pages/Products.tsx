import { useState } from 'react'
import { Search } from 'lucide-react'
import { useAppData, useMe } from '@/auth/AppData'
import { can } from '@/lib/permissions'
import { cn, formatMoney } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/field'
import { PageHeader } from '@/components/layout/AppShell'

export default function Products() {
  const me = useMe()
  const { products } = useAppData()
  const [q, setQ] = useState('')
  const showMoney = can.seeMoney(me.role)
  // Stock is shown as entered. Stock movements per order are a next step (see README).
  const list = products.filter((p) => !q || `${p.sku} ${p.name}`.toLowerCase().includes(q.toLowerCase()))

  return (
    <>
      <PageHeader title="Products" description="The catalogue every order line picks from." />
      <div className="relative mb-3 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search SKU or name" className="pl-9" />
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-[13.5px]">
          <thead>
            <tr className="border-b border-line bg-canvas/60 text-left text-[12px] text-muted">
              <th className="py-2.5 pl-5 pr-3 font-medium">SKU</th>
              <th className="py-2.5 pr-3 font-medium">Product</th>
              <th className="py-2.5 pr-3 font-medium">Unit</th>
              {showMoney && <th className="py-2.5 pr-3 text-right font-medium">Price</th>}
              <th className="py-2.5 pr-5 text-right font-medium">In stock</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className="border-b border-line-2 last:border-0 hover:bg-canvas">
                <td className="py-2.5 pl-5 pr-3 font-mono text-[12.5px] text-ink-2">{p.sku}</td>
                <td className="py-2.5 pr-3 font-medium">{p.name}</td>
                <td className="py-2.5 pr-3 text-muted">{p.unit}</td>
                {showMoney && <td className="num py-2.5 pr-3 text-right">{formatMoney(p.price, true)}</td>}
                <td className="num py-2.5 pr-5 text-right">
                  <span
                    className={cn(
                      p.stock < 800 && 'rounded-md bg-st-picking-bg px-1.5 py-0.5 font-medium text-st-picking',
                    )}
                  >
                    {p.stock.toLocaleString('en-US')}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  )
}
