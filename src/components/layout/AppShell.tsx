import { Suspense, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Boxes,
  Columns3,
  FileSpreadsheet,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  Plus,
  RotateCcw,
  Users,
  Building2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAppData, useMe } from '@/auth/AppData'
import { api } from '@/lib/api'
import { can, ROLE_LABEL } from '@/lib/permissions'
import type { Role } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Logo } from './Logo'

const NAV: { to: string; label: string; icon: typeof Boxes; show: (r: Role) => boolean }[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, show: can.seeDashboard },
  { to: '/orders', label: 'Orders', icon: ListOrdered, show: () => true },
  { to: '/board', label: 'Board', icon: Columns3, show: () => true },
  { to: '/customers', label: 'Customers', icon: Building2, show: (r) => r !== 'warehouse' },
  { to: '/products', label: 'Products', icon: Boxes, show: () => true },
  { to: '/import', label: 'Import Excel', icon: FileSpreadsheet, show: can.importExcel },
  { to: '/team', label: 'Users & roles', icon: Users, show: can.manageUsers },
]

const ROLE_PILL: Record<Role, string> = {
  owner: 'bg-brand-50 text-brand',
  sales: 'bg-st-done-bg text-st-done',
  warehouse: 'bg-st-picking-bg text-st-picking',
}

export function RolePill({ role, className }: { role: Role; className?: string }) {
  return (
    <span
      className={cn(
        'rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide',
        ROLE_PILL[role],
        className,
      )}
    >
      {ROLE_LABEL[role]}
    </span>
  )
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const me = useMe()
  const { signOut, refresh } = useAppData()
  const navigate = useNavigate()
  const { orders } = useAppData()
  const openCount = orders.filter((o) => o.status !== 'done').length

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <Logo />
      </div>
      <div className="mx-3 mb-3 flex items-center gap-2.5 rounded-xl border border-line bg-canvas px-3 py-2.5">
        <div className="flex size-7 items-center justify-center rounded-lg bg-ink text-[11px] font-bold text-white">
          NS
        </div>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[13px] font-semibold">Northbolt Supply</p>
          <p className="text-[11px] text-muted">Fasteners · 14 people</p>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 px-3">
        {NAV.filter((n) => n.show(me.role)).map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors',
                isActive
                  ? 'bg-surface text-ink shadow-card ring-1 ring-line'
                  : 'text-ink-2 hover:bg-line-2 hover:text-ink',
              )
            }
          >
            <n.icon className="size-[18px] text-muted" strokeWidth={1.8} />
            <span className="flex-1">{n.label}</span>
            {n.to === '/orders' && (
              <span className="num rounded-md bg-line-2 px-1.5 text-[11px] font-semibold text-muted">{openCount}</span>
            )}
          </NavLink>
        ))}
      </nav>
      {api.mode === 'demo' && (
        <div className="mx-3 mb-3 rounded-xl border border-dashed border-line p-3 text-[12px] text-muted">
          <p className="font-medium text-ink-2">Demo data</p>
          <p className="mt-0.5">Made-up company. Changes stay in this browser.</p>
          <button
            className="mt-2 inline-flex items-center gap-1 font-medium text-brand hover:underline"
            onClick={async () => {
              await api.resetDemo?.()
              await refresh()
              toast.success('Demo data restored')
            }}
          >
            <RotateCcw className="size-3" /> Reset demo
          </button>
        </div>
      )}
      <div className="flex items-center gap-2.5 border-t border-line px-4 py-3">
        <Avatar name={me.full_name} size={32} />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13px] font-semibold">{me.full_name}</p>
          <RolePill role={me.role} className="mt-0.5 inline-block" />
        </div>
        <button
          className="rounded-md p-1.5 text-faint hover:bg-line-2 hover:text-ink"
          title="Sign out"
          onClick={async () => {
            await signOut()
            navigate('/login')
          }}
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </div>
  )
}

export function AppShell() {
  const [open, setOpen] = useState(false)
  const me = useMe()
  const navigate = useNavigate()
  const loc = useLocation()

  return (
    <div className="min-h-screen lg:pl-[248px]">
      <aside className="fixed inset-y-0 left-0 hidden w-[248px] border-r border-line bg-[#FBFBFD] lg:block">
        <Sidebar />
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/90 px-4 backdrop-blur lg:hidden">
        <button className="-ml-1 rounded-md p-1.5 hover:bg-line-2" onClick={() => setOpen(true)} aria-label="Open menu">
          <Menu className="size-5" />
        </button>
        <Logo />
        {can.createOrder(me.role) && loc.pathname !== '/orders/new' ? (
          <Button size="icon" className="size-8" onClick={() => navigate('/orders/new')} aria-label="New order">
            <Plus />
          </Button>
        ) : (
          <span className="w-8" />
        )}
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] bg-[#FBFBFD] shadow-pop">
            <button
              className="absolute right-3 top-4 rounded-md p-1.5 hover:bg-line-2"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
            >
              <X className="size-5" />
            </button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <main className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <Suspense fallback={<div className="py-10 text-[13px] text-muted">Loading…</div>}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-[13.5px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
