// Takes the case-study screenshots into docs/screenshots/.
// One-time setup: npx playwright install chromium
// Then: npm run screenshots
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const PORT = 5199
const BASE = `http://localhost:${PORT}`
const OUT = 'docs/screenshots'

const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'pipe', shell: true })
await new Promise((resolve, reject) => {
  server.stdout.on('data', (d) => String(d).includes('Local') && resolve())
  server.on('exit', () => reject(new Error('Vite did not start')))
  setTimeout(() => reject(new Error('Vite did not start in 30s')), 30_000)
})

await mkdir(OUT, { recursive: true })
const browser = await chromium.launch()

async function shoot({ who, path, file, width = 1440, height = 900, action }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 })
  await page.goto(`${BASE}/login`)
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.getByRole('button', { name: new RegExp(who) }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'))
  await page.goto(`${BASE}${path}`)
  await page.waitForLoadState('networkidle')
  if (action) await action(page)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${OUT}/${file}.png` })
  console.log('saved', `${OUT}/${file}.png`)
  await page.close()
}

const openFirstOrder = async (page) => {
  await page.locator('a[href^="/orders/"]:not([href="/orders/new"])').first().click()
  await page.waitForLoadState('networkidle')
}

try {
  // Login screen without signing in
  const login = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
  await login.goto(`${BASE}/login`)
  await login.waitForTimeout(600)
  await login.screenshot({ path: `${OUT}/01-login.png` })
  await login.close()

  await shoot({ who: 'Olivia', path: '/dashboard', file: '02-dashboard-owner' })
  await shoot({ who: 'Olivia', path: '/orders', file: '03-orders' })
  await shoot({ who: 'Olivia', path: '/orders', file: '04-order-details', action: openFirstOrder })
  await shoot({ who: 'Olivia', path: '/board', file: '05-board' })
  await shoot({ who: 'Daniel', path: '/orders/new', file: '06-new-order-sales' })
  await shoot({
    who: 'Olivia',
    path: '/import',
    file: '07-import',
    action: async (page) => {
      await page.getByRole('button', { name: /Use sample file/ }).click()
      await page.waitForTimeout(800)
    },
  })
  await shoot({ who: 'Tom', path: '/board', file: '08-board-warehouse' })
  await shoot({ who: 'Olivia', path: '/dashboard', file: '09-dashboard-mobile', width: 390, height: 844 })
} finally {
  await browser.close()
  server.kill()
}
process.exit(0)
