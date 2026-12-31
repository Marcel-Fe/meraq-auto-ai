/**
 * Umzug über die Oberfläche: sichern, auf einem leeren Gerät einspielen,
 * Fotos vergleichen, rückgängig machen, kaputte Datei abweisen.
 *
 * Aufruf: npm run test:backupui (vorher `npm run build`)
 */
import { chromium, devices, webkit } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { ensurePreview } from './preview-server.mjs'

const OUT = 'screenshots/sicherung'
mkdirSync(OUT, { recursive: true })
const problems = []
const check = (name, ok) => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}`)
  if (!ok) problems.push(name)
}
const preview = await ensurePreview(process.argv[2])
const wanted = process.env.BROWSER
const browser = wanted === 'webkit' ? await webkit.launch() : await chromium.launch(wanted ? { channel: wanted } : {})

/** Zugriff auf die Dateiablage, wie die App sie anlegt */
const files = (page, put) =>
  page.evaluate(
    (entries) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('meraq-files', 1)
        open.onupgradeneeded = () => open.result.createObjectStore('files')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const store = open.result.transaction('files', 'readwrite').objectStore('files')
          for (const [k, v] of Object.entries(entries ?? {})) store.put(v, k)
          const keys = store.getAllKeys()
          keys.onsuccess = () => {
            open.result.close()
            resolve(keys.result)
          }
        }
      }),
    put,
  )
const device = async () => {
  const context = await browser.newContext({ ...devices['iPhone 14'], viewport: { width: 390, height: 664 }, locale: 'de-DE', acceptDownloads: true })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message.slice(0, 200)}`))
  page.on('console', (m) => m.type() === 'error' && problems.push(`[console] ${m.text().slice(0, 200)}`))
  await page.goto(preview.base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Überspringen' }).click()
  await page.waitForTimeout(400)
  return page
}
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('meraq-auto-ai')).state)
const text = (page) => page.evaluate(() => document.body.innerText)

try {
  console.log('Altes Handy')
  const old = await device()
  const JPG = await old.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 40
    c.getContext('2d').fillRect(5, 5, 20, 20)
    return c.toDataURL('image/jpeg')
  })
  await files(old, { belegbild: JPG })
  await old.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('meraq-auto-ai'))
    const id = saved.state.activeVehicleId
    saved.state.vehicles[0].model = 'Umzugswagen'
    saved.state.settings.googleApiKey = 'AIza-GEHEIM'
    saved.state.documents = [{ id: 'dok', vehicleId: id, title: 'Werkstattrechnung', category: 'Rechnung', date: '2026-02-01T10:00:00.000Z', fileKey: 'belegbild', mimeType: 'image/jpeg' }]
    localStorage.setItem('meraq-auto-ai', JSON.stringify(saved))
  })
  await old.reload({ waitUntil: 'networkidle' })
  await old.getByRole('link', { name: 'Mehr' }).last().click()
  await old.getByRole('link', { name: /Sichern und umziehen/ }).click()
  await old.getByText(/noch keine Sicherung/).waitFor()
  check('Sagt, dass es noch keine gibt', true)
  await old.getByRole('button', { name: 'Sicherung erstellen' }).click()
  await old.locator('[data-backup-ready]').waitFor()
  check('Foto ist gezählt', (await text(old)).includes('1 Foto ·'))
  await old.screenshot({ path: `${OUT}/bereit.png`, timeout: 40_000 })
  const [download] = await Promise.all([old.waitForEvent('download'), old.getByRole('button', { name: 'Auf diesem Gerät speichern' }).click()])
  const path = `${OUT}/sicherung.json`
  await download.saveAs(path)
  await old.getByText('Zuletzt gesichert').waitFor()
  check('Merkt sich den Tag', true)
  await old.context().close()

  console.log('Neues Handy')
  const fresh = await device()
  const demo = await state(fresh)
  await files(fresh, { altesbild: JPG })
  await fresh.evaluate(() => (window.location.hash = '#/backup'))
  const pick = (file) => fresh.getByLabel('Sicherungsdatei').setInputFiles(file)
  writeFileSync(`${OUT}/kaputt.json`, '{"app":"meraq-auto-ai","data":')
  await pick(`${OUT}/kaputt.json`)
  await fresh.getByRole('alert').waitFor()
  check('Kaputte Datei ändert nichts', (await state(fresh)).vehicles[0].model === demo.vehicles[0].model)
  await pick(path)
  await fresh.locator('[data-backup-preview]').waitFor()
  check('Zeigt vorher den Inhalt', /Umzugswagen[\s\S]*1 Dokument, 1 Foto/.test(await text(fresh)))
  await fresh.screenshot({ path: `${OUT}/vorschau.png`, fullPage: true })
  await fresh.getByRole('button', { name: 'Jetzt einspielen' }).click()
  await fresh.getByText('Sicherung ist eingespielt').waitFor()
  await fresh.screenshot({ path: `${OUT}/eingespielt.png`, timeout: 40_000 })
  let now = await state(fresh)
  check('Fahrzeug und Beleg sind da', now.vehicles[0].model === 'Umzugswagen' && now.documents[0].title === 'Werkstattrechnung')
  check('Foto ist da', (await files(fresh)).includes('belegbild'))
  check('Schlüssel ist nicht mitgewandert', now.settings.googleApiKey === '')

  await fresh.getByRole('button', { name: 'Rückgängig' }).click()
  await fresh.waitForTimeout(400)
  now = await state(fresh)
  check('Rückgängig holt den alten Stand', now.vehicles[0].model === demo.vehicles[0].model && now.documents.length === 0)
  check('Eingespieltes Foto ist wieder weg', !(await files(fresh)).includes('belegbild'))

  await pick(path)
  await fresh.getByRole('button', { name: 'Jetzt einspielen' }).click()
  await fresh.getByText('Sicherung ist eingespielt').waitFor()
  await files(fresh, { geplant: JPG })
  check('Vor dem Neustart vorgemerkt', (await state(fresh)).settings.staleFiles?.includes('belegbild'))
  await fresh.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('meraq-auto-ai'))
    saved.state.settings.staleFiles.push('geplant')
    localStorage.setItem('meraq-auto-ai', JSON.stringify(saved))
  })
  await fresh.reload({ waitUntil: 'networkidle' })
  const left = await files(fresh)
  check('Start räumt Übriggebliebenes weg, Benutztes bleibt', left.includes('belegbild') && !left.includes('geplant') && !(await state(fresh)).settings.staleFiles)
  check('Bleibt nach dem Neustart', (await state(fresh)).vehicles[0].model === 'Umzugswagen')
  await fresh.evaluate(() => (window.location.hash = '#/documents'))
  await fresh.getByRole('button', { name: /^Werkstattrechnung/ }).click()
  await fresh.locator('img[src^="data:image/jpeg"]').first().waitFor()
  check('Beleg lässt sich öffnen', true)

  console.log('Weggetippt, während die Fotos noch geschrieben werden')
  const hasty = await device()
  const many = JSON.parse(readFileSync(path, 'utf8'))
  const doc = many.data.documents[0]
  for (let i = 0; i < 150; i++) {
    many.data.documents.push({ ...doc, id: `dok${i}`, fileKey: `foto${i}` })
    many.files[`foto${i}`] = JPG
  }
  const manyPath = `${OUT}/viele-fotos.json`
  writeFileSync(manyPath, JSON.stringify(many))
  await hasty.evaluate(() => (window.location.hash = '#/backup'))
  await hasty.locator('input[type="file"]').setInputFiles(manyPath)
  const go = hasty.getByRole('button', { name: 'Jetzt einspielen' })
  await go.waitFor()
  const unfinished = await go.evaluate(async (button) => {
    button.click()
    await new Promise((r) => setTimeout(r, 30))
    window.location.hash = '#/more'
    await new Promise((r) => setTimeout(r, 30))
    return JSON.parse(localStorage.getItem('meraq-auto-ai')).state.documents.length === 0
  })
  check('Das Einspielen lief beim Verlassen noch', unfinished)
  await hasty.waitForFunction(() => {
    const s = JSON.parse(localStorage.getItem('meraq-auto-ai')).state
    return s.documents.length === 151 && !s.settings.staleFiles
  })
  check('Trotzdem ist jedes Foto da', (await files(hasty)).filter((k) => /^(foto\d+|belegbild)$/.test(k)).length === 151)
} catch (err) {
  problems.push(`Abbruch: ${err.message.split('\n')[0]}`)
  for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}/abbruch.png`, timeout: 40_000 }).catch(() => undefined)
} finally {
  await browser.close()
  preview.stop()
}

if (problems.length) {
  console.log('\nPROBLEME:')
  for (const p of problems) console.log(` - ${p}`)
  process.exit(1)
}
console.log('\nOK – Der Umzug auf ein neues Gerät klappt samt Fotos.')
