/**
 * Kommt eine neue Version auch bei jemandem an, der die App nie schließt?
 *
 * Liefert dist/ über einen eigenen kleinen Server aus und tut mittendrin so, als sei neu
 * veröffentlicht worden. Aufruf: npm run test:updateui (vorher `npm run build`)
 */
import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { chromium, devices, webkit } from 'playwright'

const BASE = '/meraq-auto-ai/'
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
let version = 1
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(BASE, '') || 'index.html'
  const file = join('dist', path)
  if (path.includes('..') || !existsSync(file)) return void res.writeHead(404).end()
  let body = readFileSync(file)
  if (path === 'index.html') body = body.toString().replace('<head>', `<head><meta name="stand" content="${version}">`)
  if (path === 'sw.js') body = body.toString().replace(/(url:"index\.html",revision:")[^"]+/, `$1stand-${version}`)
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/plain' }).end(body)
})
await new Promise((ok) => server.listen(0, ok))
const url = `http://localhost:${server.address().port}${BASE}`

const problems = []
const check = (name, ok, detail = '') => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}${ok ? '' : ` ${detail}`}`)
  if (!ok) problems.push(name)
}
const wanted = process.env.BROWSER
const browser = wanted === 'webkit' ? await webkit.launch() : await chromium.launch(wanted ? { channel: wanted } : {})
try {
  const context = await browser.newContext({ ...devices['iPhone 14'], viewport: { width: 390, height: 664 }, locale: 'de-DE' })
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  const stand = () => page.evaluate(() => document.querySelector('meta[name=stand]')?.content)
  const waitStand = (n) => page.waitForFunction((v) => document.querySelector('meta[name=stand]')?.content === v, String(n), { timeout: 25_000 })

  await page.goto(url)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  let loads = 0
  page.on('load', () => loads++)
  await page.waitForTimeout(1500)
  check('Erster Besuch lädt nicht doppelt', loads === 0 && (await stand()) === '1')
  await page.getByRole('button', { name: 'Überspringen' }).click()

  version = 2
  await page.reload()
  await waitStand(2)
  check('Frisch geöffnet: die neue Version kommt ohne Zutun', true)

  await page.evaluate(() => (location.hash = '#/settings'))
  await page.getByText('Dein Name').click()
  await page.keyboard.type('Test')
  version = 3
  // Eine Minute später kommt jemand aus einer anderen App zurück
  await page.evaluate(() => {
    const now = Date.now
    Date.now = () => now() + 120_000
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const button = page.getByRole('button', { name: 'Jetzt laden' })
  await button.waitFor()
  check('Mitten im Tippen: nur ein Hinweis, nichts lädt neu', (await stand()) === '2')
  await page.screenshot({ path: 'screenshots/update.png', timeout: 40_000 })
  await button.click()
  await waitStand(3)
  check('Auf Tippen kommt die neue Version', true)
  await page.waitForTimeout(1500)
  check('Danach ist der Hinweis weg', (await button.count()) === 0)
  await page.getByText(/Stand \d.* Uhr/).waitFor()
  check('Einstellungen nennen den Stand', true)
} catch (err) {
  problems.push(`Abbruch: ${err.message.split('\n')[0]}`)
} finally {
  await browser.close()
  server.close()
}

if (problems.length) {
  console.log('\nPROBLEME:')
  for (const p of problems) console.log(` - ${p}`)
  process.exit(1)
}
console.log('\nOK – Neue Versionen kommen an.')
