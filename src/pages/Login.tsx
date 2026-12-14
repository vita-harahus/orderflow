import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, ShieldCheck, Sparkles, Workflow } from 'lucide-react'
import { useAppData } from '@/auth/AppData'
import { api } from '@/lib/api'
import { DEMO_PASSWORD, DEMO_USERS } from '@/lib/seed'
import { ROLE_DESCRIPTION } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { Avatar } from '@/components/ui/misc'
import { Logo } from '@/components/layout/Logo'
import { RolePill } from '@/components/layout/AppShell'
import { StatusBadge } from '@/components/order-bits'
import type { OrderStatus } from '@/lib/types'

const DEMO_LOGINS = DEMO_USERS.filter((u) => u.email !== 'mia@orderflow.demo')

export default function Login() {
  const { user, signIn } = useAppData()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  if (user) return <Navigate to={user.role === 'owner' ? '/dashboard' : '/orders'} replace />

  const go = async (e: string, p: string, key: string) => {
    setBusy(key)
    setError('')
    try {
      await signIn(e, p)
      navigate('/')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(440px,1fr)_1.1fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-10">
          <h1 className="text-[28px] font-semibold tracking-[-0.025em]">Sign in to OrderFlow</h1>
          <p className="mt-2 text-muted">Every order, every stage, one place. No more shared Excel.</p>

          <form
            className="mt-8 space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              go(email, password, 'form')
            }}
          >
            <Field label="Work email">
              <Input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
              />
            </Field>
            <Field label="Password">
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>
            {error && <p className="rounded-lg bg-danger-bg px-3 py-2 text-[13px] text-danger">{error}</p>}
            <Button type="submit" size="lg" className="w-full" loading={busy === 'form'}>
              Sign in
            </Button>
          </form>

          {api.mode === 'demo' && (
            <div className="mt-8">
              <div className="mb-3 flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-faint">
                <span className="h-px flex-1 bg-line" /> Try a demo account <span className="h-px flex-1 bg-line" />
              </div>
              <div className="space-y-2">
                {DEMO_LOGINS.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => go(u.email, DEMO_PASSWORD, u.id)}
                    disabled={!!busy}
                    className="group flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 text-left shadow-card transition hover:border-brand/40 hover:shadow-pop disabled:opacity-60"
                  >
                    <Avatar name={u.full_name} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[13.5px] font-semibold">{u.full_name}</span>
                        <RolePill role={u.role} />
                      </div>
                      <p className="truncate text-[12.5px] text-muted">{ROLE_DESCRIPTION[u.role]}</p>
                    </div>
                    <ArrowRight className="size-4 text-faint transition group-hover:translate-x-0.5 group-hover:text-brand" />
                  </button>
                ))}
              </div>
              <p className="mt-3 text-center text-xs text-faint">
                Password for every demo account: <span className="font-mono text-muted">{DEMO_PASSWORD}</span>
              </p>
            </div>
          )}
        </div>
        <p className="text-xs text-faint">A concept project with made-up data.</p>
      </div>

      <div className="relative hidden overflow-hidden bg-[#0E1330] lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_20%,rgba(31,75,255,0.45),transparent),radial-gradient(50%_40%_at_20%_90%,rgba(124,58,237,0.35),transparent)]" />
        <div className="relative flex h-full flex-col justify-center px-14 xl:px-20">
          <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-[#9DB2FF]">Internal order app</p>
          <h2 className="mt-4 max-w-[520px] text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] text-white">
            From a shared spreadsheet to a clear order pipeline.
          </h2>
          <div className="mt-10 max-w-[480px] space-y-2.5">
            {[
              ['ORD-1068', 'Harbor Build Co.', 'picking' as const, '$1,284'],
              ['ORD-1071', 'Alpine Roofing', 'confirmed' as const, '$642'],
              ['ORD-1072', 'Cedar & Pine Furniture', 'new' as const, '$2,310'],
            ].map(([code, name, st, total], i) => (
              <div
                key={code}
                className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3 backdrop-blur"
                style={{ marginLeft: i * 24 }}
              >
                <span className="font-mono text-[12px] text-white/50">{code}</span>
                <span className="flex-1 truncate text-[14px] font-medium text-white">{name}</span>
                <StatusBadge status={st as OrderStatus} />
                <span className="num text-[13px] text-white/70">{total}</span>
              </div>
            ))}
          </div>
          <div className="mt-12 grid max-w-[520px] grid-cols-3 gap-6 text-[13px] text-white/70">
            {[
              [Workflow, 'Five clear stages'],
              [ShieldCheck, 'Access by role'],
              [Sparkles, 'AI Excel import'],
            ].map(([Icon, text]) => {
              const I = Icon as typeof Workflow
              return (
                <div key={text as string}>
                  <I className="mb-2 size-5 text-[#9DB2FF]" />
                  {text as string}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
