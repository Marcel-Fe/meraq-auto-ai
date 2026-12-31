/**
 * Beleg-Scan über die Oberfläche, KI abgefangen: mehrere Fotos nacheinander, richtig
 * einsortiert, Rückgängig nimmt genau diesen Beleg zurück. Aufruf: npm run test:receiptui
 */
import * as browsers from 'playwright'
import { mkdirSync } from 'node:fs'
import { ensurePreview } from './preview-server.mjs'

const OUT = 'screenshots/scan'
mkdirSync(OUT, { recursive: true })
const problems = []
const check = (name, ok) => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}`)
  if (!ok) problems.push(name)
}
const day = (offset) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10)
const ANSWERS = [
  { kind: 'fuel', title: 'Super', vendor: 'Tankstelle', date: day(2), totalGrossEur: 71.15, amount: 40.68, unit: 'l', fuelName: 'Super E5', mileage: 90500 },
  { kind: 'workshop', title: 'Ölwechsel mit Filter', vendor: 'Werkstatt', date: day(1), totalGrossEur: 189.9, mileage: 91000, services: ['Motoröl', 'Ölfilter'], maintenanceKinds: ['oil'] },
  { kind: 'none', title: '-' },
]
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const photo = (n) => ({ name: `${n}.png`, mimeType: 'image/png', buffer: PNG })
const preview = await ensurePreview(process.argv[2])
const kind = process.env.BROWSER ?? 'chromium'
const browser = kind === 'webkit' ? await browsers.webkit.launch() : await browsers.chromium.launch(kind === 'msedge' ? { channel: 'msedge' } : {})

try {
  const { defaultBrowserType: _, ...phone } = browsers.devices['iPhone 14']
  const page = await (await browser.newContext({ ...phone, viewport: { width: 390, height: 664 }, locale: 'de-DE', serviceWorkers: 'block' })).newPage()
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message.slice(0, 200)}`))
  let asked = 0
  const scannedWith = []
  await page.route('**/generativelanguage.googleapis.com/**', (r) => {
    const headers = { 'access-control-allow-origin': '*' }
    if (!r.request().url().includes('generateContent'))
      return r.fulfill({ headers, json: { models: [{ name: 'models/gemini-flash-latest', displayName: 'Gemini Flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-flash-lite-latest', displayName: 'Gemini Flash Lite', supportedGenerationMethods: ['generateContent'] }] } })
    // Wie das echte Google: Pflichtfelder, die nicht beschrieben sind, werden abgelehnt
    const schema = r.request().postDataJSON()?.tools?.[0]?.functionDeclarations?.[0]?.parameters
    const missing = schema?.required?.find((name) => !schema.properties?.[name])
    if (missing) return r.fulfill({ status: 400, headers, json: { error: { message: `required: ${missing} is not defined` } } })
    const isScan = (r.request().postData() ?? '').includes('beleg_einsortieren')
    if (isScan) {
      scannedWith.push(r.request().url().match(/models\/([^:]+):/)?.[1])
      // Überlastetes Modell: Google antwortet gar nicht, die App muss ausweichen
      if (scannedWith.length === 1) return
    }
    const parts = isScan ? [{ functionCall: { name: 'beleg_einsortieren', args: ANSWERS[asked++ % ANSWERS.length] } }] : [{ text: 'OK' }]
    return r.fulfill({ headers, json: { candidates: [{ content: { parts } }] } })
  })
  const text = () => page.evaluate(() => document.body.innerText)
  const goto = async (hash) => {
    await page.evaluate((h) => (window.location.hash = h), hash)
    await page.waitForTimeout(600)
  }
  const button = (name) => page.getByRole('button', { name })
  const store = () => page.evaluate(() => Object.values(localStorage).map((v) => { try { return JSON.parse(v).state } catch { return null } }).find((s) => s?.vehicles))

  await page.goto(preview.base)
  await button('Überspringen').click({ timeout: 20_000 })
  await goto('#/scan')
  await button('Beleg fotografieren').waitFor()
  check('Ohne Schlüssel führt ein Weg zum Einrichten', (await text()).includes('Einmal einrichten') && (await button('Beleg fotografieren').isDisabled()))
  await page.screenshot({ path: `${OUT}/ohne-schluessel.png`, fullPage: true })

  await goto('#/settings')
  await page.locator('input[type="password"]').first().fill('AIzaTestSchluessel')
  await button('Speichern & prüfen').click()
  await page.waitForTimeout(800)
  await goto('#/vehicle/new')
  await page.getByRole('button', { name: 'Auto', exact: true }).click()
  await page.getByPlaceholder('z. B. Volkswagen').fill('Volkswagen')
  await page.getByPlaceholder('z. B. Golf').fill('Golf')
  const numbers = page.locator('input[type="number"]')
  await numbers.nth(0).fill('2018')
  await numbers.nth(1).fill('90000')
  await numbers.nth(2).fill('110')
  await button('Fahrzeug anlegen').click()
  await page.waitForTimeout(600)

  await goto('#/')
  await page.getByRole('link', { name: 'Beleg scannen' }).first().click()
  const start = await store()
  const id = start.activeVehicleId
  await page.setInputFiles('input[aria-label="Fotos wählen"]', [photo('a'), photo('b'), photo('c')])
  await page.locator('[data-draft="fuel"]').waitFor()
  check('Tankbeleg erkannt und ausgefüllt', (await page.getByLabel('Menge (l)').inputValue()) === '40,68' && (await page.getByLabel('Betrag (€)').inputValue()) === '71,15')
  check('Vor der Bestätigung ist nichts gespeichert', (await store()).fuelEntries.length === start.fuelEntries.length)
  await page.screenshot({ path: `${OUT}/tankbeleg.png`, fullPage: true })
  await button('Stimmt, einsortieren').click()

  await page.locator('[data-draft="workshop"]').waitFor()
  check('Schweigt das Modell, liest ein kleineres weiter', scannedWith.join() === 'gemini-flash-latest,gemini-flash-lite-latest,gemini-flash-lite-latest' && (await store()).settings.googleModel === 'gemini-flash-latest')
  let s = await store()
  check('Tankbeleg liegt im Tankbuch', s.fuelEntries.some((f) => f.vehicleId === id && f.amount === 40.68))
  await page.screenshot({ path: `${OUT}/rechnung.png`, fullPage: true })
  await button('Stimmt, einsortieren').click()
  await page.getByRole('alert').waitFor()
  check('Unlesbares Foto wird erklärt', (await page.getByRole('alert').innerText()).includes('kein Beleg'))
  s = await store()
  const oil = () => s.maintenance.find((m) => m.vehicleId === id && m.kind === 'oil')
  const car = () => s.vehicles.find((v) => v.id === id)
  check('Rechnung in Dokumenten und Historie', s.documents.some((d) => d.title === 'Ölwechsel mit Filter' && d.fileKey) && s.activities.some((a) => a.costEur === 189.9))
  check('Ölwechsel ist abgehakt', oil()?.lastDoneKm === 91000)
  check('Kilometerstand ist mitgewandert', car().mileage === 91000)
  await page.screenshot({ path: `${OUT}/fertig.png`, fullPage: true })

  const back = (what) => page.locator(`[data-filed="${what}"]`).getByRole('button', { name: 'Rückgängig' })
  check('Nur der letzte Beleg lässt sich zurücknehmen', (await back('fuel').count()) === 0)
  await back('workshop').click()
  await back('fuel').waitFor()
  s = await store()
  check('Rechnung ist wieder ganz weg', !s.documents.some((d) => d.title === 'Ölwechsel mit Filter') && !s.activities.some((a) => a.costEur === 189.9) && oil()?.lastDoneKm !== 91000)
  check('Der Tankbeleg bleibt samt Kilometerstand', s.fuelEntries.some((f) => f.amount === 40.68) && car().mileage === 90500)
  await back('fuel').click()
  await page.waitForTimeout(300)
  s = await store()
  check('Danach ist alles wie vorher', !s.fuelEntries.some((f) => f.amount === 40.68) && car().mileage === 90000)
  check('Kein Überlauf zur Seite', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
} catch (err) {
  problems.push(String(err).slice(0, 400))
} finally {
  await browser.close()
  preview.stop?.()
}
console.log(problems.length ? `\nFEHLER:\n${problems.join('\n')}` : '\nOK – Belege landen richtig.')
process.exit(problems.length ? 1 : 0)
