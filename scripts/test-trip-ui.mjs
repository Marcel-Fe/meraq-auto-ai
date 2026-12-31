/**
 * Vom Ziel auf der Startseite bis zum fertigen Plan samt Spritpreisen. Alle Dienste sind
 * abgefangen, fremde Server werden nicht belastet. Aufruf: npm run test:tripui
 */
import * as browsers from 'playwright'
import { mkdirSync } from 'node:fs'
import { ensurePreview } from './preview-server.mjs'

const OUT = 'screenshots/fahrt'
mkdirSync(OUT, { recursive: true })
const problems = []
const check = (name, ok) => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}`)
  if (!ok) problems.push(name)
}
const preview = await ensurePreview(process.argv[2])
const kind = process.env.BROWSER ?? 'chromium'
const browser = kind === 'webkit' ? await browsers.webkit.launch() : await browsers.chromium.launch(kind === 'msedge' ? { channel: 'msedge' } : {})

try {
  const { defaultBrowserType: _, ...phone } = browsers.devices['iPhone 14']
  const context = await browser.newContext({ ...phone, viewport: { width: 390, height: 664 }, locale: 'de-DE', serviceWorkers: 'block', geolocation: { latitude: 48.137154, longitude: 11.576124 }, permissions: ['geolocation'] })
  const page = await context.newPage()
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message.slice(0, 200)}`))
  const asked = []
  let mapDown = false
  const reply = (body, status = 200) => (r) => {
    asked.push(`${r.request().url()} ${r.request().postData() ?? ''}`)
    return r.fulfill({ status, json: body, headers: { 'access-control-allow-origin': '*' } })
  }
  await page.route('https://photon.komoot.io/**', (r) => {
    const url = new URL(r.request().url())
    if (url.pathname === '/reverse') {
      const south = Number(url.searchParams.get('lat')) < 47.4
      return reply({ features: [{ properties: south ? { city: 'Bozen', countrycode: 'IT' } : { city: 'Rosenheim', countrycode: 'DE' } }] })(r)
    }
    if (/Nirgendwo/.test(url.searchParams.get('q'))) return reply({ features: [] })(r)
    return reply({ features: [{ properties: { name: 'Riva del Garda', country: 'Italien', type: 'city' }, geometry: { coordinates: [10.84, 45.885] } }] })(r)
  })
  await page.route('https://routing.openstreetmap.de/**', reply({ code: 'Ok', routes: [{ distance: 390000, duration: 18600, geometry: { coordinates: [[11.575, 48.137], [11.8, 47.8], [11.4, 47.27], [11.35, 46.5], [10.84, 45.885]] } }] }))
  await page.route('https://api.brightsky.dev/**', (r) => {
    const date = new URL(r.request().url()).searchParams.get('date')
    if (!date) return reply({ weather: { temperature: 14.2, icon: 'partly-cloudy-day' } })(r)
    return reply({ weather: Array.from({ length: 24 }, (_, h) => ({ timestamp: `${date}T${String(h).padStart(2, '0')}:00:00+02:00`, temperature: 5 + h / 2, precipitation: 0.5, icon: 'rain' })) })(r)
  })
  await page.route('**/api/interpreter', (r) => {
    if (mapDown) return reply({}, 504)(r)
    // Rund um jeden gefragten Punkt ein Restaurant und eine Tankstelle
    const query = decodeURIComponent(r.request().postData() ?? '')
    const at = [...query.matchAll(/around:5000,([\d.]+),([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])
    return reply({ elements: at.flatMap(([lat, lon], i) => [
      { type: 'node', id: i * 2, lat: lat + 0.01, lon, tags: { amenity: 'restaurant', name: 'Testwirt', cuisine: 'regional' } },
      { type: 'node', id: i * 2 + 1, lat, lon: lon + 0.01, tags: { amenity: 'fuel', name: 'Testtanke' } },
    ]) })(r)
  })
  await page.route('https://creativecommons.tankerkoenig.de/**', (r) => {
    if (!r.request().url().includes('apikey=test-schluessel')) return reply({ ok: false, message: 'apikey falsch' })(r)
    const st = (id, brand, price, dist, isOpen = true) => ({ id, brand, name: brand, street: 'Hauptstr.', houseNumber: '1', place: 'Testort', lat: 48.1, lng: 11.5, dist, e5: price, e10: price - 0.06, diesel: price - 0.1, isOpen })
    return reply({ ok: true, stations: [st('1', 'Teure Nahe', 1.999, 0.5), st('2', 'Günstige', 1.699, 3), st('3', 'Geschlossene', 1.499, 1, false), ...[1, 2, 3, 4, 5].map((n) => st(`w${n}`, `Weitere ${n}`, 2.1 + n / 100, 10 + n))] })(r)
  })
  await page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#dde6cf"/></svg>' }))

  const text = () => page.evaluate(() => document.body.innerText)
  const goto = async (hash) => {
    await page.evaluate((h) => (window.location.hash = h), hash)
    await page.waitForTimeout(600)
  }
  const button = (name) => page.getByRole('button', { name })

  await page.goto(preview.base)
  await button('Überspringen').click({ timeout: 20_000 })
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

  console.log('Spritpreise')
  await goto('#/refuel')
  await page.getByRole('link', { name: /Echte Spritpreise einschalten/ }).click()
  await page.waitForTimeout(400)
  const key = page.getByLabel('Schlüssel für Spritpreise')
  await key.fill('falsch')
  await button('Prüfen und einschalten').click()
  await page.getByText('nimmt Deinen Schlüssel nicht an').waitFor()
  check('Falscher Schlüssel wird nicht gespeichert', !(await page.evaluate(() => JSON.stringify(localStorage))).includes('"falsch'))
  await key.fill('test-schluessel')
  await button('Prüfen und einschalten').click()
  await page.getByText('Echte Preise sind eingeschaltet').waitFor()
  await key.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${OUT}/einstellung.png` })
  await goto('#/refuel')
  await page.getByLabel('Reicht noch (km)').fill('50')
  await page.getByLabel('l/100 km').fill('7')
  const before = asked.length
  await page.waitForTimeout(300)
  check('Ohne Tippen wird nicht gefragt', asked.length === before)
  await button('Echte Preise in der Nähe holen').click()
  await button('Alle 7 Tankstellen zeigen').click()
  check('Sucht im größten erlaubten Umkreis und zeigt alle', asked.some((u) => u.includes('tankerkoenig') && u.includes('rad=25')) && (await text()).includes('Weitere 5'))
  await page.locator('[data-verdict]').waitFor()
  check('Rät zur günstigeren samt Umweg', /Günstige[\s\S]*Du sparst/.test(await page.locator('[data-verdict]').innerText()))
  check('Geschlossene fehlt, Quelle steht dabei', !(await text()).includes('Geschlossene') && (await text()).includes('CC BY 4.0'))
  check('Standort nur gerundet', asked.at(-1).includes('lat=48.137&') && !asked.join().includes('48.137154'))
  await page.screenshot({ path: `${OUT}/preise.png`, fullPage: true })

  console.log('Wohin')
  await goto('#/')
  const form = page.getByRole('form', { name: 'Fahrt planen' })
  await form.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${OUT}/startseite.png` })
  await form.getByLabel('Ziel').fill('Nirgendwo')
  await button('Fahrt berechnen').click()
  await form.getByRole('alert').waitFor()
  check('Unbekannter Ort wird erklärt', (await form.getByRole('alert').innerText()).includes('nicht gefunden'))
  await form.getByLabel('Ziel').fill('Riva del Garda')
  await button('Fahrt berechnen').click()
  await page.waitForURL(/#\/route/)
  await page.getByText('Testwirt').first().waitFor()
  check('Fehlender Verbrauch wird genannt', (await text()).includes('fehlt noch der Verbrauch'))
  await page.getByLabel('l/100 km').fill('7')
  let t = await text()
  check('Strecke, Zeit und Kosten', t.includes('390 km') && t.includes('5 h 10 min') && /ca\. \d+/.test(t))
  check('Pausen mit Ort und Essen', t.includes('Pause bei') && t.includes('Restaurant · regional'))
  check('Maut im Ausland', t.includes('Maut: Italien') && t.includes('Es geht ins Ausland'))
  check('Fragt nach der Reichweite', t.includes('Wie weit reicht der Tank?'))
  await page.getByLabel('Reicht noch (km)').fill('150')
  await button('Preise hier holen').waitFor()
  check('Preise erst nach dem Tippen', !asked.slice(before + 1).join().includes('tankerkoenig'))
  await button('Preise hier holen').click()
  await page.getByText('Teure Nahe').waitFor()
  t = await text()
  check('Tankstopp mit echten Preisen', /tanken bei Rosenheim/i.test(t) && t.includes('1,699'))
  check('Kosten rechnen mit dem echten Preis', t.includes('mit 1,699 € je Liter'))
  await page.screenshot({ path: `${OUT}/plan.png`, fullPage: true })
  await page.getByLabel('Reicht noch (km)').fill('900')
  await page.getByText('Der Tank reicht bis zum Ziel').waitFor()
  check('Voller Tank braucht keinen Stopp', !(await text()).includes('Teure Nahe'))
  check('Kein Überlauf zur Seite', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

  console.log('Ausfall')
  mapDown = true
  await page.getByLabel('Reicht noch (km)').fill('60')
  await button('Noch einmal versuchen').waitFor({ timeout: 40_000 })
  check('Der Plan steht auch ohne Umgebung', (await text()).includes('Darauf achten') && (await text()).includes('390 km'))
  mapDown = false
  await button('Noch einmal versuchen').click()
  await page.getByText('Testwirt').first().waitFor()
  check('Neuer Versuch klappt', true)
  check('Fahrzeug geht an keinen Dienst', !/golf|volkswagen/i.test(asked.join()))
} catch (err) {
  problems.push(String(err).slice(0, 400))
} finally {
  await browser.close()
  preview.stop?.()
}
console.log(problems.length ? `\nFEHLER:\n${problems.join('\n')}` : '\nOK – Ziel, Plan und Preise stimmen.')
process.exit(problems.length ? 1 : 0)
