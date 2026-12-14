import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '@/lib/api'
import type { Customer, Order, Product, Profile } from '@/lib/types'

interface AppData {
  user: Profile | null
  booting: boolean
  profiles: Profile[]
  customers: Customer[]
  products: Product[]
  orders: Order[]
  byId: {
    profile: Map<string, Profile>
    customer: Map<string, Customer>
    product: Map<string, Product>
  }
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  refresh(): Promise<void>
}

const Ctx = createContext<AppData | null>(null)

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null)
  const [booting, setBooting] = useState(true)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [orders, setOrders] = useState<Order[]>([])

  const refresh = useCallback(async () => {
    const [p, c, pr, o] = await Promise.all([
      api.listProfiles(),
      api.listCustomers(),
      api.listProducts(),
      api.listOrders(),
    ])
    setProfiles(p)
    setCustomers(c)
    setProducts(pr)
    setOrders(o)
  }, [])

  useEffect(() => {
    api
      .currentUser()
      .then(async (u) => {
        setUser(u)
        if (u) await refresh()
      })
      .finally(() => setBooting(false))
  }, [refresh])

  const value = useMemo<AppData>(
    () => ({
      user,
      booting,
      profiles,
      customers,
      products,
      orders,
      byId: {
        profile: new Map(profiles.map((x) => [x.id, x])),
        customer: new Map(customers.map((x) => [x.id, x])),
        product: new Map(products.map((x) => [x.id, x])),
      },
      async signIn(email, password) {
        const u = await api.signIn(email, password)
        await refresh()
        setUser(u)
      },
      async signOut() {
        await api.signOut()
        setUser(null)
        setOrders([])
        setCustomers([])
      },
      refresh,
    }),
    [user, booting, profiles, customers, products, orders, refresh],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAppData() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAppData must be used inside AppDataProvider')
  return v
}

/** For screens that only render after sign-in. */
export function useMe() {
  const { user } = useAppData()
  if (!user) throw new Error('Not signed in')
  return user
}
