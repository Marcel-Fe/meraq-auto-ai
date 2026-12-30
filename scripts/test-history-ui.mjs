/**
 * Historie und Verkaufsmappe über die Oberfläche: eintragen, ändern, löschen und
 * zurückholen, Beleg anhängen, Neustart, Fotos, Vorschau und das fertige PDF.
 *
 * Aufruf: npm run test:historyui (vorher `npm run build`)
 */
import { chromium, devices, webkit } from 'playwright'
import { mkdirSync, readFileSync } from 'node:fs'
import sharp from 'sharp'
import { ensurePreview } from './preview-server.mjs'

const OUT = 'screenshots/verkaufsmappe'
mkdirSync(OUT, { recursive: true })
const problems = []
const check = (name, ok) => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}`)
  if (!ok) problems.push(name)
}

// Foto mit Aufnahmeort in den Metadaten, wie es ein Handy liefert
const photo = (background) =>
  sharp({ create: { width: 1200, height: 800, channels: 3, background } })
    .withExif({ IFD0: { Copyright: 'GEHEIMER-ORT' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '52/1 31/1 0/1' } })
    .jpeg()
    .toBuffer()

const preview = await ensurePreview(process.argv[2])
// BROWSER=msedge oder BROWSER=webkit prüft dasselbe in Edge bzw. der Safari-Technik
const wanted = process.env.BROWSER
const browser = wanted === 'webkit' ? await webkit.launch() : await chromium.launch(wanted ? { channel: wanted } : {})
try {
  const context = await browser.newContext({
    ...devices['iPhone 14'],
    viewport: { width: 390, height: 664 },
    locale: 'de-DE',
    acceptDownloads: true,
  })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message.slice(0, 200)}`))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`[console] ${m.text().slice(0, 200)}`)
  })
  const goto = async (hash) => {
    await page.evaluate((h) => (window.location.hash = h), hash)
    await page.waitForTimeout(500)
  }
  const text = () => page.evaluate(() => document.body.innerText)
  const button = (name, exact = false) => page.getByRole('button', { name, exact })
  const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png`, timeout: 30_000 })

  page.on('request', (r) => {
    if (/fonts\.(googleapis|gstatic)\.com/.test(r.url())) problems.push('Schrift wird von Google geladen')
  })
  await page.goto(preview.base, { waitUntil: 'networkidle' })
  await button('Überspringen').click({ timeout: 15000 })
  await page.waitForTimeout(600)
  check('Startseite kennzeichnet das Beispielfahrzeug', (await text()).includes('Beispielfahrzeug'))
  await shot('start')

  console.log('Eintragen')
  await page.getByRole('link', { name: 'Historie' }).first().click()
  await button('Eintragen', true).click()
  await button('Speichern', true).click()
  check('Leerer Eintrag wird abgelehnt', (await page.getByRole('alert').innerText()).includes('was gemacht wurde'))
  await page.getByLabel('Was wurde gemacht?').fill('Zahnriemen gewechselt')
  await page.getByRole('combobox', { name: /^Art/ }).selectOption('timing-belt')
  await page.getByLabel('Datum').fill('2023-03-12')
  await page.getByLabel('Kilometerstand').fill('99.000')
  check('Zu hoher km-Stand wird bemerkt', (await text()).includes('mehr als der aktuelle Stand'))
  await page.getByLabel('Kilometerstand').fill('41.500')
  await page.getByLabel('Kosten (€)').fill('1.012,40')
  await page.getByLabel('Werkstatt').fill('Autohaus Test')
  await page.getByLabel('Belegfoto wählen').setInputFiles({ name: 'b.jpg', mimeType: 'image/jpeg', buffer: await photo('#ddd') })
  await page.getByAltText('Beleg zu diesem Eintrag').waitFor()
  await button('Speichern', true).click()
  await page.waitForTimeout(500)
  let t = await text()
  check('Eintrag steht unter seinem Jahr', /2023[\s\S]*Zahnriemen gewechselt/.test(t) && t.includes('41.500 km'))
  await shot('historie')
  await button('Übersicht', true).click()
  check('Übersicht nennt den letzten Stand', /zuletzt/.test(await text()))
  await shot('uebersicht')
  await button('Dokumente', true).click()
  check('Dokumente zeigen den Beleg', (await text()).includes('Alle Dokumente öffnen'))

  console.log('Überlebt den Neustart')
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  await button(/Zahnriemen gewechselt/).click()
  await page.getByAltText('Beleg zu diesem Eintrag').waitFor()
  check('Beleg ist noch verknüpft', true)
  check('Herkunft wird genannt', (await text()).includes('Von Dir eingetragen'))
  await page.getByLabel('Was wurde gemacht?').fill('Zahnriemen und Wasserpumpe')
  await button('Speichern', true).click()
  await page.waitForTimeout(300)
  check('Änderung ist da', (await text()).includes('Zahnriemen und Wasserpumpe'))

  console.log('Löschen und zurückholen')
  await button(/Zahnriemen und Wasserpumpe/).click()
  await button('Eintrag löschen').click()
  await page.waitForTimeout(300)
  check('Eintrag ist weg', (await button(/Zahnriemen und Wasserpumpe/).count()) === 0)
  await shot('rueckgaengig')
  await button('Rückgängig').click()
  await page.waitForTimeout(300)
  check('Rückgängig bringt ihn zurück', (await button(/Zahnriemen und Wasserpumpe/).count()) === 1)

  console.log('Suchen')
  await button('Suchen und filtern').click()
  await page.getByLabel('Historie durchsuchen').fill('wasserpumpe 2023')
  check('Treffer', (await button(/Zahnriemen und Wasserpumpe/).count()) === 1)
  await page.getByLabel('Historie durchsuchen').fill('gibtsnicht')
  check('Kein Treffer wird gesagt', (await text()).includes('Dazu gibt es keinen Eintrag'))

  console.log('Verkaufsmappe')
  await goto('#/documents')
  await button(/Zahnriemen/).first().click()
  await button('Dokument löschen').click()
  await button('Rückgängig').waitFor()
  check('Dokument ist weg', (await button(/Zahnriemen/).count()) === 0)
  await button('Rückgängig').click()
  await button(/Zahnriemen/).first().waitFor()
  await goto('#/history')
  await button(/Zahnriemen und Wasserpumpe/).click()
  await page.getByAltText('Beleg zu diesem Eintrag').waitFor()
  check('Dokument kommt samt Verknüpfung zurück', true)
  await page.keyboard.press('Escape')

  await goto('#/sale')
  await page.getByLabel('Fotos wählen').setInputFiles([
    { name: '1.jpg', mimeType: 'image/jpeg', buffer: await photo('#27548a') },
    { name: '2.jpg', mimeType: 'image/jpeg', buffer: await photo('#8a4a27') },
  ])
  await page.getByAltText('Foto 2').waitFor()
  await button('Foto 1 entfernen').click()
  await button('Rückgängig').click()
  await page.getByAltText('Foto 2').waitFor()
  check('Entferntes Foto kommt zurück', true)
  await page.getByLabel('Preis (€)').fill('12.500')
  await shot('mappe')
  check('Fehlendes wird genannt', (await text()).includes('Beschreibung, Angabe zu Mängeln'))
  await button('Vorschau ansehen').click()
  await button('PDF speichern').waitFor()
  t = await text()
  check('Vorschau zeigt Preis und Arbeit', /12\.500/.test(t) && t.includes('Zahnriemen und Wasserpumpe'))
  const sheet = await page.locator('.anim-sheet').innerText()
  check('Kennzeichen und VIN sind ohne Freigabe nicht dabei', !/M-BR 6156|WBA8E510X0K1234567|Autohaus Test/.test(sheet))
  check('Vorschau zeigt jedes Foto', (await page.locator('.anim-sheet img').count()) === 2)
  check('Beispiel ist gekennzeichnet', sheet.includes('kein echtes Angebot'))
  await shot('vorschau')
  const [download] = await Promise.all([page.waitForEvent('download'), button('PDF speichern').click()])
  await download.saveAs(`${OUT}/mappe.pdf`)
  const pdf = readFileSync(`${OUT}/mappe.pdf`).toString('latin1')
  check('PDF ist vollständig', pdf.startsWith('%PDF') && pdf.trimEnd().endsWith('%%EOF'))
  check('Zwei Fotos im PDF', (pdf.match(/DCTDecode/g) ?? []).length === 2)
  check('Kein Aufnahmeort in den Fotos', !/Exif|GEHEIMER-ORT/.test(pdf))

  for (const hash of ['#/', '#/history', '#/sale', '#/vehicle', '#/more']) {
    await goto(hash)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check(`${hash} scrollt nicht seitlich`, wide <= 1)
  }
} catch (err) {
  problems.push(`Abbruch: ${err.message.split('\n')[0]}`)
} finally {
  await browser.close()
  preview.stop()
}

if (problems.length) {
  console.log('\nPROBLEME:')
  for (const p of problems) console.log(' -', p)
  process.exit(1)
}
console.log('\nOK – Historie und Verkaufsmappe funktionieren von Anfang bis Ende.')
