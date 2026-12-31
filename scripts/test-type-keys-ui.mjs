/**
 * HSN und TSN eintippen, Marke und Modell stehen im Formular – an der echten Liste.
 *
 * Aufruf: npm run test:typekeysui (vorher `npm run build`)
 */
import { chromium, devices, webkit } from 'playwright'
import { mkdirSync } from 'node:fs'
import { ensurePreview } from './preview-server.mjs'

const OUT = 'screenshots/schluesselnummer'
mkdirSync(OUT, { recursive: true })
const problems = []
const check = (name, ok, detail = '') => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}${ok ? '' : ` ${detail}`}`)
  if (!ok) problems.push(name)
}
const preview = await ensurePreview(process.argv[2])
const wanted = process.env.BROWSER
const browser = wanted === 'webkit' ? await webkit.launch() : await chromium.launch(wanted ? { channel: wanted } : {})
try {
  // Ohne Service Worker, sonst sieht der Test die abgeklemmte Leitung nicht
  const context = await browser.newContext({ ...devices['iPhone 14'], viewport: { width: 390, height: 664 }, locale: 'de-DE', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message.slice(0, 200)}`))
  const box = page.locator('[data-type-finder]')
  const make = page.getByLabel(/^Marke/)
  const model = page.getByLabel(/^Modell/)
  const type = async (hsn, tsn) => {
    await page.getByLabel(/^HSN/).fill(hsn)
    await page.getByLabel(/^TSN/).fill(tsn)
  }
  const values = async () => `${await make.inputValue()}|${await model.inputValue()}`

  await page.goto(preview.base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Überspringen' }).click()
  await page.evaluate(() => (window.location.hash = '#/vehicle/new'))
  await box.waitFor()

  await type('0603', 'bqs000123')
  await box.getByText('Volkswagen Passat').waitFor()
  await box.getByText('Steht so im Formular').waitFor()
  check('Marke und Modell stehen im Formular', (await values()) === 'Volkswagen|Passat', await values())
  await box.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${OUT}/gefunden.png`, timeout: 40_000 })

  await type('0005', 'BZU')
  await box.getByText('BMW 118i').waitFor()
  await box.getByText('Steht so im Formular').waitFor()
  check('Andere Nummer ersetzt den eigenen Eintrag', (await values()) === 'BMW|118i', await values())

  await model.fill('Mein Einser')
  await type('0603', 'AMD')
  await box.getByText('Volkswagen Golf').waitFor()
  check('Getipptes bleibt stehen', (await values()) === 'BMW|Mein Einser', await values())
  await box.getByRole('button', { name: 'Aus der Liste übernehmen' }).click()
  check('Auf Tippen wird übernommen', (await values()) === 'Volkswagen|Golf', await values())

  await type('1889', 'ABB')
  await box.getByText('Welcher ist Deiner?').waitFor()
  await box.getByRole('button', { name: 'Rifter' }).click()
  check('Baugleiche Modelle zur Wahl, Marke nicht geraten', (await model.inputValue()) === 'Rifter' && (await box.getByText('von mehreren Marken').count()) === 1, await values())
  await box.screenshot({ path: `${OUT}/mehrere.png`, timeout: 40_000 })

  await type('0603', '999')
  await box.getByText('steht nicht in der Liste').waitFor()
  await type('0000', '000')
  await box.getByText('einzeln zugelassen').waitFor()
  check('Unbekannt und Einzelzulassung werden erklärt', true)

  await page.route('**/kba/**', (r) => r.abort())
  await type('8566', 'AOP')
  await box.getByText('nicht erreichbar').waitFor()
  await page.unroute('**/kba/**')
  await box.getByRole('button', { name: 'Nochmal versuchen' }).click()
  await box.getByText('Ford Fiesta').waitFor()
  check('Ohne Netz: Hinweis, danach klappt es', true)

  await make.fill('Ford')
  await model.fill('Fiesta')
  await page.getByRole('button', { name: 'Fahrzeug anlegen' }).click()
  await page.waitForURL(/#\/vehicle$/)
  await page.getByText('Fiesta').first().waitFor()
  check('Fahrzeug ist gespeichert', true)
  check('Nichts scrollt seitlich', await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1))
} catch (err) {
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: `${OUT}/abbruch.png`, timeout: 20_000 }).catch(() => {})
  problems.push(`Abbruch: ${err.message.split('\n').slice(0, 12).join(' / ')}`)
} finally {
  await browser.close()
  preview.stop()
}

if (problems.length) {
  console.log('\nPROBLEME:')
  for (const p of problems) console.log(` - ${p}`)
  process.exit(1)
}
console.log('\nOK – Zwei Nummern genügen für Marke und Modell.')
