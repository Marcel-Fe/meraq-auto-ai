/**
 * Vom Teil zur fertigen Händler-Anfrage über die Oberfläche.
 *
 * Aufruf: npm run test:partrequestui (vorher `npm run build`)
 */
import { chromium, devices, webkit } from 'playwright'
import { mkdirSync } from 'node:fs'
import { ensurePreview } from './preview-server.mjs'

const OUT = 'screenshots/anfrage'
mkdirSync(OUT, { recursive: true })
const problems = []
const check = (name, ok) => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}`)
  if (!ok) problems.push(name)
}
const preview = await ensurePreview(process.argv[2])
const wanted = process.env.BROWSER
const browser = wanted === 'webkit' ? await webkit.launch() : await chromium.launch(wanted ? { channel: wanted } : {})
try {
  const context = await browser.newContext({ ...devices['iPhone 14'], viewport: { width: 390, height: 664 }, locale: 'de-DE' })
  // Teilen-Fenster und Zwischenablage abfangen: Beides gibt es im Testbrowser nicht verlässlich
  await context.addInitScript(() => {
    window.__sent = []
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => void window.__sent.push(d.text) })
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => void window.__sent.push(t) } })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message.slice(0, 200)}`))
  page.on('console', (m) => m.type() === 'error' && problems.push(`[console] ${m.text().slice(0, 200)}`))
  const card = page.locator('[data-part-request]')
  const openPart = async () => {
    await page.evaluate(() => (window.location.hash = '#/parts'))
    await page.getByText('Luftfilter', { exact: true }).first().click()
    await card.waitFor()
  }

  await page.goto(preview.base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Überspringen' }).click()
  await openPart()
  await card.getByRole('link', { name: /HSN und TSN/ }).click()
  await page.getByLabel(/HSN/).waitFor()
  await page.waitForTimeout(300)
  const spot = await page.getByLabel(/HSN/).boundingBox()
  check('Der Link führt direkt zum Feld', spot.y > 60 && spot.y < 560)
  await page.screenshot({ path: `${OUT}/hsn.png`, timeout: 40_000 })
  await page.getByLabel(/HSN/).fill('0603x')
  await page.getByLabel(/TSN/).fill('bjm000123')
  await page.getByLabel(/Fahrgestellnummer/).fill('WVWZZZ1KZ8W000001')
  check('Felder kürzen auf das Nötige', (await page.getByLabel(/HSN/).inputValue()) === '0603' && (await page.getByLabel(/TSN/).inputValue()) === 'BJM')
  await page.getByLabel(/HSN/).scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${OUT}/formular.png`, timeout: 40_000 })
  await page.getByRole('button', { name: 'Änderungen speichern' }).click()
  await page.waitForURL(/#\/vehicle$/)

  await openPart()
  check('Hinweis ist weg, wenn beide Nummern da sind', (await card.getByRole('link').count()) === 0)
  await card.getByRole('button', { name: 'Kopieren' }).click()
  await card.getByRole('button', { name: 'Kopiert' }).waitFor()
  await card.getByRole('checkbox').click()
  await card.getByRole('button', { name: 'Senden' }).click()
  const sent = await page.evaluate(() => window.__sent)
  check('Kopierter Text nennt Teil und Schlüsselnummer', sent[0].includes('Luftfilter') && sent[0].includes('0603 / BJM'))
  check('Fahrgestellnummer erst nach dem Haken', !sent[0].includes('WVWZZZ') && sent[1].includes('WVWZZZ1KZ8W000001'))
  await card.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${OUT}/anfrage.png`, timeout: 40_000 })
  check('Nichts scrollt seitlich', await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1))
} catch (err) {
  problems.push(`Abbruch: ${err.message.split('\n')[0]}`)
} finally {
  await browser.close()
  preview.stop()
}

if (problems.length) {
  console.log('\nPROBLEME:')
  for (const p of problems) console.log(` - ${p}`)
  process.exit(1)
}
console.log('\nOK – Vom Teil zur Anfrage geht es ohne Umweg.')
