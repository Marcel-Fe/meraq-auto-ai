/**
 * Tankbuch, Woche, Reisen und Quiz über die Oberfläche, dazu die Übernahme
 * eines alten Datenbestands (Store-Version 9).
 *
 * Aufruf: npm run test:weekui (vorher `npm run build`)
 */
import { chromium, devices, webkit } from 'playwright'
import { mkdirSync } from 'node:fs'
import { ensurePreview } from './preview-server.mjs'

const OUT = 'screenshots/unterwegs'
mkdirSync(OUT, { recursive: true })
const problems = []
const check = (name, ok) => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}`)
  if (!ok) problems.push(name)
}
const preview = await ensurePreview(process.argv[2])
// BROWSER=msedge oder BROWSER=webkit prüft dasselbe in Edge bzw. der Safari-Technik
const wanted = process.env.BROWSER
const browser = wanted === 'webkit' ? await webkit.launch() : await chromium.launch(wanted ? { channel: wanted } : {})
try {
  const context = await browser.newContext({ ...devices['iPhone 14'], viewport: { width: 390, height: 664 }, locale: 'de-DE' })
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
  const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true, timeout: 30_000 })

  await page.goto(preview.base, { waitUntil: 'networkidle' })
  await button('Überspringen').click({ timeout: 15000 })
  await page.waitForTimeout(500)
  await shot('start')

  console.log('Tankbuch')
  const now = new Date()
  const day = (back) => {
    const d = new Date(now)
    d.setDate(d.getDate() - back)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  await page.getByRole('link', { name: 'Tanken', exact: true }).click()
  for (const [amount, eur, km, back] of [['40', '70', '68600', 8], ['30,5', '53,20', '69.100', 0]]) {
    await button('Tanken eintragen').click()
    await page.getByLabel('Menge (Liter)').fill(amount)
    await page.getByLabel('Bezahlt (€)').fill(eur)
    await page.getByLabel('Kilometerstand').fill(km)
    await page.getByLabel('Datum').fill(day(back))
    await button('Speichern', true).click()
    await page.waitForTimeout(300)
  }
  let t = await text()
  check('Verbrauch wird gemessen', t.includes('6,1 l/100 km') && t.includes('über 500 km'))
  await shot('tankbuch')
  await button(/30,5 l/).click()
  await button('Eintrag löschen').click()
  await page.waitForTimeout(200)
  check('Gelöscht, Verbrauch verschwindet', (await text()).includes('Noch nicht messbar'))
  await button('Rückgängig').click()
  await page.waitForTimeout(200)
  await button(/weiterrechnen/).click()
  await goto('#/vehicle')
  check('Kilometerstand ist mitgewandert', (await text()).includes('69.100 km'))

  console.log('Tank-Berater')
  await goto('#/fuel')
  await page.getByRole('link', { name: /Wo tanken/ }).click()
  await page.waitForTimeout(400)
  check('Verbrauch ist vorbelegt', (await page.getByLabel('l/100 km').inputValue()) === '6,1')
  await page.getByLabel('Reicht noch (km)').fill('50')
  await page.getByLabel('Menge (l)').fill('40')
  const station = (id) => page.locator(`[data-station="${id}"]`)
  for (const [id, name, price, km] of [['1', 'An der Autobahn', '1,949', '5'], ['2', 'Im Dorf', '1,749', '8']]) {
    await station(id).getByLabel(`Name ${id}`).fill(name)
    await station(id).getByLabel(/Preis/).fill(price)
    await station(id).getByLabel('Entfernung (km)').fill(km)
  }
  await station('2').getByRole('button', { name: 'Extra hinfahren' }).click()
  const verdict = page.locator('[data-verdict]')
  check('Rät zur günstigeren samt Umweg', /Im Dorf[\s\S]*Du sparst 6,29/.test(await verdict.innerText()))
  await shot('tank-berater')
  await station('2').getByRole('button', { name: 'Liegt am Weg' }).click()
  await station('2').getByLabel('Entfernung (km)').fill('45')
  check('Warnt vor leerem Tank', /An der Autobahn[\s\S]*Die einzige, die Du sicher erreichst[\s\S]*nicht sicher zu erreichen/.test(await verdict.innerText()))
  await page.getByLabel('Reicht noch (km)').fill('3')
  check('Sagt, wenn keine erreichbar ist', (await text()).includes('Das schaffst Du nicht sicher'))

  console.log('Woche')
  await goto('#/week')
  t = await text()
  check('Ausgaben und Kilometer dieser Woche', t.includes('53,20') && t.includes('500 km'))
  await button('Eine Woche zurück').click()
  await page.waitForTimeout(200)
  await button('Eine Woche vor').click()
  await shot('woche')

  console.log('Reisen')
  await page.getByRole('link', { name: 'Reisen' }).last().click()
  await page.waitForTimeout(400)
  check('Ohne Ziel kein Verweis', (await page.getByRole('link', { name: /Google Maps öffnen/ }).count()) === 0)
  // Die freien Dienste werden ersetzt: Der Test soll fremde Server nicht belasten
  const asked = []
  const reply = (body) => (r) => {
    asked.push(r.request().url())
    return r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } })
  }
  await page.route('https://photon.komoot.io/**', (r) => {
    if (r.request().url().includes('/reverse')) return reply({ features: [{ properties: { city: 'Bozen', countrycode: 'IT' } }] })(r)
    const q = new URL(r.request().url()).searchParams.get('q')
    const [name, lon, lat, country] = /Riva/.test(q) ? ['Riva del Garda', 10.84, 45.885, 'Italien'] : /Dachau/.test(q) ? ['Dachau', 11.43, 48.26, 'Deutschland'] : ['München', 11.575, 48.137, 'Deutschland']
    return reply({ features: [{ properties: { name, country }, geometry: { coordinates: [lon, lat] } }] })(r)
  })
  await page.route('https://routing.openstreetmap.de/**', reply({ code: 'Ok', routes: [{ distance: 390000, duration: 18600, geometry: { coordinates: [[11.575, 48.137], [11.4, 47.27], [11.35, 46.5], [10.84, 45.885]] } }] }))
  await page.route('https://api.brightsky.dev/**', reply({ weather: { temperature: 14.2, icon: 'partly-cloudy-day' } }))
  await page.route('**/api/interpreter', reply({ elements: [{ type: 'node', id: 1, lat: 47, lon: 11.4, tags: { amenity: 'restaurant', name: 'Testwirt' } }] }))
  await page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e8ecd8"/></svg>' }))

  await button('Reise planen').click()
  await page.getByLabel('Wohin?').fill('Riva del Garda')
  const href = await page.getByRole('link', { name: /Google Maps öffnen/ }).getAttribute('href')
  check('Route führt zum Ziel', href?.includes('destination=Riva+del+Garda'))
  await page.getByLabel('Strecke (km)').fill('500')
  await page.getByLabel(/Preis je Liter/).fill('2')
  check('Kosten mit gemessenem Verbrauch', (await text()).includes('ca. 61'))
  check('Bis hierher wurde kein Dienst gefragt', asked.length === 0)
  await button('Strecke berechnen').click()
  check('Ohne Start wird nachgefragt', (await page.getByRole('alert').innerText()).includes('losfährst'))
  await page.getByLabel('Von wo?').fill('München')
  await shot('reise-planen')
  await button('Strecke berechnen').click()
  await page.getByRole('link', { name: 'Details' }).waitFor()
  t = await text()
  check('Strecke, Zeit, Wetter und Pausen sind da', /390 km · 5 h 10 min/.test(t) && t.includes('14 °C') && t.includes('2 Stopps'))
  check('Kein Fahrzeug in den Anfragen', asked.length === 4 && !asked.some((u) => /bmw|320/i.test(u)))
  await page.getByRole('link', { name: 'Details' }).click()
  await page.getByRole('img', { name: /Karte: München/ }).waitFor()
  await page.waitForTimeout(400)
  t = await text()
  check('Karte nennt die Quelle', t.includes('OpenStreetMap-Mitwirkende') && t.includes('390 km'))
  await shot('route')
  await page.getByRole('link', { name: 'Zurück' }).click()
  await page.getByRole('checkbox', { name: /Reifendruck/ }).click()
  await page.getByLabel('Eigener Punkt').fill('Kühlbox')
  await button('Punkt hinzufügen').click()
  await button('Kühlbox entfernen').click()
  await button('Rückgängig').click()
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  t = await text()
  check('Reise überlebt den Neustart', t.includes('Kühlbox') && t.includes('1 von'))
  await shot('reisen')

  console.log('Entdecken')
  await goto('#/discover')
  await button('Moselweinstraße merken').click()
  await button(/Meine Reiseideen/).click()
  check('Nur Gemerktes', (await page.locator('article').count()) === 1)
  check('Fotos sind geladen', await page.locator('article img').first().evaluate((i) => i.decode().then(() => i.naturalWidth > 500)))
  await button(/Meine Reiseideen/).click()
  await page.getByText('Bildnachweise').click()
  check('Jedes Foto hat Urheber und Lizenz', (await page.locator('details li').count()) === 9 && (await text()).includes('CC BY-SA'))
  await shot('entdecken')
  await button('Als Reise einplanen').first().click()
  await button('Rückgängig').click()
  check('Einplanen lässt sich zurücknehmen', (await text()).includes('Riva del Garda'))

  console.log('Alltag')
  await goto('#/')
  await button(/Wetter, Arbeitsweg und Tank/).click()
  await page.getByLabel('Zuhause').fill('München')
  await page.getByLabel('Arbeit', { exact: false }).fill('Dachau')
  await page.getByLabel('Tankgröße (Liter)').fill('55')
  await shot('alltag')
  await button('Übernehmen').click()
  // „Arbeitsweg“ steht auch auf dem Einrichten-Knopf, erst die Strecke zeigt das Ergebnis
  await page.getByText('390 km').first().waitFor()
  t = await text()
  // Das Beispielauto hat Überfälliges, das geht der Tankkachel vor
  check('Arbeitsweg und Wetter stehen da, mit Quelle', t.includes('390 km') && t.includes('14 °C') && t.includes('Deutscher Wetterdienst'))
  // Eine Fahrt zur Arbeit trägt beide Orte in sich und muss beim Löschen mit verschwinden
  const plans = () => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('meraq-auto-ai')).state.travelPlans))
  const tripBefore = await plans()
  await button('Zur Arbeit').click()
  await page.waitForURL(/#\/route/)
  check('Arbeitsweg wird als Fahrt geplant', /Dachau/.test(await plans()))
  await button('Rückgängig').click()
  await page.waitForTimeout(300)
  check('Rückgängig bringt die alte Reise zurück', (await plans()).includes('Riva del Garda') && !(await plans()).includes('Dachau') && tripBefore.includes('Riva'))
  await goto('#/')
  await button('Alltag anpassen').click()
  await page.getByLabel('Zuhause').fill('')
  await page.getByLabel('Arbeit', { exact: false }).fill('')
  await button('Übernehmen').click()
  await button(/Wetter, Arbeitsweg und Tank/).waitFor()
  check('Orte sind wieder gelöscht', !/München|11\.575/.test(await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('meraq-auto-ai')).state.everyday))))
  await shot('start-eingerichtet')
  await goto('#/notifications')
  await button('Reise', true).click()
  check('Mitteilung zur Reise', (await text()).includes('Reise nach Riva del Garda'))
  await button('Alle', true).click()
  await shot('mitteilungen')
  await goto('#/ecosystem')
  await shot('welt')

  console.log('Quiz')
  await goto('#/quiz')
  for (let i = 0; i < 5; i++) {
    await page.locator('[data-answer="0"]').click()
    if (i === 0) await shot('quiz')
    await button(i < 4 ? 'Nächste Frage' : 'Ergebnis ansehen').click()
  }
  check('Ergebnis erscheint', /[0-5] von 5 richtig/.test(await text()))
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  check('Runde lässt sich nicht wiederholen', (await text()).includes('Morgen warten neue Fragen'))

  for (const hash of ['#/', '#/fuel', '#/refuel', '#/week', '#/travel', '#/route', '#/discover', '#/notifications', '#/ecosystem', '#/quiz']) {
    await goto(hash)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    check(`${hash} scrollt nicht seitlich`, wide <= 1)
  }

  console.log('Alter Datenbestand')
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('meraq-auto-ai'))
    for (const key of ['saleFolders', 'fuelEntries', 'travelPlans', 'favoriteTrips', 'quiz', 'everyday']) delete saved.state[key]
    saved.state.activities = [{ id: 'alt', vehicleId: saved.state.activeVehicleId, date: '2024-05-01T10:00:00.000Z', title: 'Alter Eintrag', icon: 'repair' }]
    saved.version = 9
    localStorage.setItem('meraq-auto-ai', JSON.stringify(saved))
  })
  await page.reload({ waitUntil: 'networkidle' })
  for (const hash of ['#/history', '#/sale', '#/fuel', '#/refuel', '#/week', '#/travel', '#/quiz']) {
    await goto(hash)
    check(`${hash} öffnet mit alten Daten`, (await text()).length > 60)
  }
  await goto('#/history')
  check('Alte Einträge bleiben erhalten', (await text()).includes('Alter Eintrag'))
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
console.log('\nOK – Tankbuch, Woche, Reisen und Quiz funktionieren.')
