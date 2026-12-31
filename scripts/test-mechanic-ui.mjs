/**
 * Der Weg vom Bemerkten zum Bauteil über die Oberfläche.
 *
 * Aufruf: npm run test:mechanicui (vorher `npm run build`)
 */
import { chromium, devices, webkit } from 'playwright'
import { mkdirSync } from 'node:fs'
import { ensurePreview } from './preview-server.mjs'

const OUT = 'screenshots/mechaniker'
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
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message.slice(0, 200)}`))
  page.on('console', (m) => m.type() === 'error' && problems.push(`[console] ${m.text().slice(0, 200)}`))
  const text = () => page.evaluate(() => document.body.innerText)
  await page.goto(preview.base, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Überspringen' }).click()
  await page.getByRole('link', { name: /Kleiner Mechaniker/ }).click()
  await page.getByText('Was merkst Du').waitFor()
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${OUT}/start.png`, timeout: 40_000 })
  await page.getByRole('link', { name: 'Bremse', exact: true }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${OUT}/bereich.png`, timeout: 40_000 })
  await page.getByRole('link', { name: /Schleift oder kratzt/ }).click()
  await page.locator('[data-urgency="stop"]').waitFor()
  check('Warnung steht ganz oben', (await page.locator('[data-urgency]').boundingBox()).y < 330)
  await page.screenshot({ path: `${OUT}/warnung.png`, timeout: 40_000 })
  await page.locator('[data-stage] button').first().waitFor()
  check('Bauteil ist im Modell benannt', (await text()).includes('Hier sitzt es: Bremsscheibe'))
  check('Kosten stehen dabei', /Bremsbeläge \+ Scheiben vorne[\s\S]*€/.test(await text()))
  check('Hinweis auf die Werkstatt', (await text()).includes('gehören in die Werkstatt'))
  await page.locator('[data-stage]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(6000)
  await page.screenshot({ path: `${OUT}/bauteil.png`, timeout: 40_000 })
  await page.evaluate(() => (window.location.hash = '#/mechanic?bereich=start&problem=dead'))
  await page.getByRole('button', { name: /Starterbatterie leer/ }).waitFor()
  await page.getByRole('button', { name: /Anlasser defekt/ }).click()
  check('Andere Ursache lässt sich wählen', (await text()).includes('keinen festen Platz'))
  await page.getByRole('link', { name: 'KI genauer fragen' }).click()
  const question = await page.locator('textarea').first().inputValue()
  check('Frage ist vorbereitet, aber nicht gesendet', question.includes('Anlasser defekt'))
  await page.goBack()
  await page.goBack()
  await page.evaluate(() => (window.location.hash = '#/mechanic?problem=gibtsnicht'))
  await page.getByText('Was merkst Du').waitFor()
  check('Unbekanntes Problem landet auf der Übersicht', true)
  for (const hash of ['#/mechanic', '#/mechanic?bereich=light', '#/mechanic?bereich=smell&problem=smoke']) {
    await page.evaluate((h) => (window.location.hash = h), hash)
    await page.waitForTimeout(400)
    check(`${hash} scrollt nicht seitlich`, await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1))
  }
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
console.log('\nOK – Vom Problem zum Bauteil geht es ohne Umweg.')
