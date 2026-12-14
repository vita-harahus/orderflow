import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAppData } from '@/auth/AppData'
import { can } from '@/lib/permissions'
import type { Role } from '@/lib/types'
import { AppShell } from '@/components/layout/AppShell'
import { LogoMark } from '@/components/layout/Logo'
import Login from '@/pages/Login'

// Heavier screens load on first visit (charts, Excel reader).
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const Board = lazy(() => import('@/pages/Board'))
const OrderDetails = lazy(() => import('@/pages/OrderDetails'))
const NewOrder = lazy(() => import('@/pages/NewOrder'))
const Import = lazy(() => import('@/pages/Import'))
const Team = lazy(() => import('@/pages/Team'))
import Orders from '@/pages/Orders'
import Customers from '@/pages/Customers'
import Products from '@/pages/Products'

function Guard({ allow, children }: { allow?: (r: Role) => boolean; children: React.ReactNode }) {
  const { user } = useAppData()
  if (!user) return <Navigate to="/login" replace />
  if (allow && !allow(user.role)) return <Navigate to="/orders" replace />
  return <>{children}</>
}

export default function App() {
  const { user, booting } = useAppData()
  if (booting)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="animate-pulse">
          <LogoMark size={40} />
        </div>
      </div>
    )
  return (
    <Suspense fallback={<div className="p-8 text-[13px] text-muted">Loading…</div>}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <Guard>
              <AppShell />
            </Guard>
          }
        >
          <Route path="/" element={<Navigate to={user?.role === 'owner' ? '/dashboard' : '/orders'} replace />} />
          <Route
            path="/dashboard"
            element={
              <Guard allow={can.seeDashboard}>
                <Dashboard />
              </Guard>
            }
          />
          <Route path="/orders" element={<Orders />} />
          <Route
            path="/orders/new"
            element={
              <Guard allow={can.createOrder}>
                <NewOrder />
              </Guard>
            }
          />
          <Route path="/orders/:id" element={<OrderDetails />} />
          <Route path="/board" element={<Board />} />
          <Route
            path="/customers"
            element={
              <Guard allow={(r) => r !== 'warehouse'}>
                <Customers />
              </Guard>
            }
          />
          <Route path="/products" element={<Products />} />
          <Route
            path="/import"
            element={
              <Guard allow={can.importExcel}>
                <Import />
              </Guard>
            }
          />
          <Route
            path="/team"
            element={
              <Guard allow={can.manageUsers}>
                <Team />
              </Guard>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
