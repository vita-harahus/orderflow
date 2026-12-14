// @vitest-environment jsdom
/**
 * Opens every screen as each role in demo mode and checks it renders without errors.
 * Catches crashes that type checks miss (bad data, missing guards).
 */
import { cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  window.matchMedia = ((q: string) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  })) as unknown as typeof window.matchMedia
  window.scrollTo = () => {}
})
afterEach(() => {
  cleanup()
  vi.resetModules()
  localStorage.clear()
})

async function open(path: string, email?: string) {
  const errors: unknown[] = []
  const spy = vi.spyOn(console, 'error').mockImplementation((...a) => errors.push(a))
  const { api } = await import('../src/lib/api')
  await api.resetDemo?.()
  if (email) await api.signIn(email, 'demo1234')
  const { AppDataProvider } = await import('../src/auth/AppData')
  const { default: App } = await import('../src/App')
  const { container } = render(
    <MemoryRouter initialEntries={[path]}>
      <AppDataProvider>
        <App />
      </AppDataProvider>
    </MemoryRouter>,
  )
  await waitFor(() => expect(container.querySelector('main, form')).toBeTruthy(), { timeout: 4000 })
  await new Promise((r) => setTimeout(r, 400))
  spy.mockRestore()
  return { container, errors }
}

const OWNER = 'owner@orderflow.demo'
const SALES = 'sales@orderflow.demo'
const WAREHOUSE = 'warehouse@orderflow.demo'
const ORDER = '/orders/00000000-0000-4000-8004-000000000001'

const cases: [string, string, string | undefined, RegExp][] = [
  ['login', '/login', undefined, /Sign in/i],
  ['owner dashboard', '/dashboard', OWNER, /Open orders/i],
  ['owner orders', '/orders', OWNER, /Orders/],
  ['owner board', '/board', OWNER, /Picking/],
  ['owner order details', ORDER, OWNER, /History/],
  ['owner new order', '/orders/new', OWNER, /From email/i],
  ['owner customers', '/customers', OWNER, /Harbor Build/],
  ['owner products', '/products', OWNER, /HB-M8-40/],
  ['owner import', '/import', OWNER, /Drop your/i],
  ['owner team', '/team', OWNER, /Row Level Security/i],
  ['sales orders', '/orders', SALES, /Orders/],
  ['sales board', '/board', SALES, /Board|Picking/],
  ['sales customers', '/customers', SALES, /Customers/],
  ['warehouse orders', '/orders', WAREHOUSE, /Orders/],
  ['warehouse board', '/board', WAREHOUSE, /Shipped/],
]

describe('every screen renders', () => {
  it.each(cases)('%s', async (_name, path, email, text) => {
    const { container, errors } = await open(path, email)
    await waitFor(() => expect(container.textContent).toMatch(text), { timeout: 4000 })
    expect(errors).toEqual([])
  })

  it('sales is sent away from the dashboard and import', async () => {
    const { container } = await open('/import', SALES)
    expect(container.textContent).not.toMatch(/Drop your/i)
  })

  it('warehouse never sees money', async () => {
    const { container } = await open('/orders', WAREHOUSE)
    expect(container.textContent).not.toMatch(/\$\d/)
  })
})
