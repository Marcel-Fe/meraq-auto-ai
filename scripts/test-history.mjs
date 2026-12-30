/**
 * Prüft die Logik hinter Fahrzeughistorie, „Heute" und Verkaufsmappe, ohne Netz.
 * Schwerpunkt: Nichts wird behauptet, was nicht belegt ist, und nichts
 * Persönliches gelangt ohne Zutun in die Mappe.
 *
 * Aufruf: npm run test:history
 */
import { entryProblem, eventKindOf, filterHistory, groupByYear, sourceLabel } from '../src/lib/history.ts'
import { mileageIsStale, monthCosts, todayHints } from '../src/lib/today.ts'
import { buildSaleContent, emptySaleFolder, listingText } from '../src/lib/saleFolder.ts'
import { parseAmount, parseMileage } from '../src/lib/entryForm.ts'
import { buildSalePdf } from '../src/lib/pdf/salePdf.ts'
import { vehicleContext } from '../src/lib/ai/prompts.ts'
import { textWidth, toPrintable, wrapText } from '../src/lib/pdf/pdfWriter.ts'
import { jpegSize } from '../src/lib/jpeg.ts'
import { DEMO_VEHICLE_ID } from '../src/data/demoVehicle.ts'
import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'

const problems = []
const check = (name, ok, detail = '') => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}${ok || !detail ? '' : ` – ${detail}`}`)
  if (!ok) problems.push(name)
}
const eq = (name, got, want) => check(name, got === want, `${got} statt ${want}`)

const NOW = new Date('2026-06-15T12:00:00Z')
let n = 0
const entry = (patch) => ({
  id: `a${++n}`, vehicleId: 'v1', date: '2026-06-01T00:00:00Z', title: 'X', icon: 'invoice', ...patch,
})
const vehicle = (patch = {}) => ({
  id: 'v1', kind: 'car', make: 'Škoda', model: 'Superb', year: 2010, mileage: 292000,
  mileageUpdatedAt: '2026-06-10T00:00:00Z', fuel: 'Diesel', transmission: 'Automatik', powerKw: 125,
  condition: 'gut', createdAt: '2024-01-01', plate: 'M-XY 123', vin: 'TMBTESTVIN0000001', ...patch,
})

console.log('Art des Ereignisses')
for (const [title, want] of [
  ['HU/AU bestanden', 'hu'], ['Hauptuntersuchung', 'hu'], ['TÜV neu', 'hu'],
  ['Schuhfach repariert', 'other'], ['Auspuff ersetzt', 'other'],
  ['Bremsflüssigkeit gewechselt', 'service'], ['Bremsscheiben vorn', 'brakes'],
  ['Zahnriemen und Wasserpumpe', 'timing-belt'], ['Ölwechsel und Inspektion', 'oil'],
  ['Neue Sommerreifen', 'tires'], ['Starterbatterie ersetzt', 'battery'],
]) eq(title, eventKindOf(entry({ title })), want)
eq('Eigene Angabe schlägt den Text', eventKindOf(entry({ title: 'Ölwechsel', kind: 'repair' })), 'repair')
eq('km-Stand ist nur eine Notiz', eventKindOf(entry({ title: 'Kilometerstand', icon: 'mileage' })), 'note')

console.log('Suchen, filtern, ordnen')
const list = [
  entry({ title: 'Bremsen vorn', date: '2024-03-01', workshop: 'Müller', mileage: 276830 }),
  entry({ title: 'Ölwechsel', date: '2026-01-05', documentId: 'd1' }),
  entry({ title: 'HU bestanden', date: '2024-09-01' }),
]
eq('Mehrere Suchwörter müssen alle passen', filterHistory(list, 'all', 'bremsen 2024').length, 1)
eq('… sonst kein Treffer', filterHistory(list, 'all', 'bremsen 2026').length, 0)
eq('Werkstatt ist suchbar', filterHistory(list, 'all', 'MÜLLER').length, 1)
eq('Kilometerstand mit Punkt ist suchbar', filterHistory(list, 'all', '276.830').length, 1)
eq('Filter Wartung', filterHistory(list, 'service').length, 1)
eq('Filter Beleg', filterHistory(list, 'receipt').length, 1)
eq('Jahre absteigend', groupByYear(list).map((g) => g.year).join(), '2026,2024')
eq('Im Jahr das Neueste zuerst', groupByYear(list)[1].entries[0].title, 'HU bestanden')
eq('Alte Einträge bekommen keine erfundene Herkunft', sourceLabel(entry({})), 'Herkunft nicht vermerkt')

console.log('Eingaben')
eq('1.234,50', parseAmount('1.234,50'), 1234.5)
eq('1.234 ist tausend', parseAmount('1.234 €'), 1234)
eq('189.5', parseAmount('189.5'), 189.5)
eq('Unsinn bleibt leer', parseAmount('abc'), undefined)
eq('Leeres bleibt leer', parseAmount(''), undefined)
eq('km mit Punkt', parseMileage('276.830 km'), 276830)
check('Ohne Titel nicht speicherbar', !!entryProblem({ title: ' ', day: '2026-01-01' }, NOW))
check('Zukunft nicht speicherbar', !!entryProblem({ title: 'X', day: '2026-07-01' }, NOW))
eq('Heute ist erlaubt', entryProblem({ title: 'X', day: '2026-06-15' }, NOW), undefined)

console.log('Heute')
eq('Nichts fällig, keine Hinweise', todayHints(vehicle(), [], [], NOW).length, 0)
eq('Abgelaufene HU ist rot', todayHints(vehicle({ huDue: '2026-05-01' }), [], [], NOW)[0]?.tone, 'danger')
eq('HU in einem Monat ist gelb', todayHints(vehicle({ huDue: '2026-07-15' }), [], [], NOW)[0]?.tone, 'warn')
eq('HU in einem Jahr schweigt', todayHints(vehicle({ huDue: '2027-06-15' }), [], [], NOW).length, 0)
check('Alter km-Stand fällt auf', mileageIsStale(vehicle({ mileageUpdatedAt: '2026-01-01' }), NOW))
check('Kaputtes Datum gilt als alt', mileageIsStale(vehicle({ mileageUpdatedAt: '' }), NOW))
const costs = [
  entry({ date: '2026-06-03T10:00:00', costEur: 100 }), entry({ date: '2026-06-09T10:00:00', costEur: 50 }),
  entry({ date: '2026-05-09T10:00:00', costEur: 20 }), entry({ date: '2025-06-09T10:00:00', costEur: 999 }),
]
eq('Kosten des Monats', monthCosts(costs, [{ id: 'f', vehicleId: 'v1', date: '2026-06-02T10:00:00', amount: 40, unit: 'l', full: true, totalEur: 70 }], 0, NOW).totalEur, 220)
eq('Vormonat', monthCosts(costs, [], 1, NOW).totalEur, 20)
eq('Vormonat des Januars', monthCosts(costs, [], 1, new Date('2026-01-10T12:00:00')).label, 'Dezember')

console.log('Verkaufsmappe gibt nichts ungefragt preis')
const secret = entry({
  title: 'Zahnriemenwechsel', date: '2023-03-12', mileage: 276830, costEur: 812.4,
  detail: 'Rechnung 4711', workshop: 'Autohaus Geheim', documentId: 'd1',
})
const acts = [secret, entry({ title: 'Kilometerstand aktualisiert', icon: 'mileage' }), entry({ title: 'Reifen', documentId: 'weg' })]
const docs = [{ id: 'd1', vehicleId: 'v1', title: 'R', category: 'Rechnung', date: '2023-03-12' }]
const folder = { ...emptySaleFolder(), contact: '0170 1234' }
const closed = listingText(buildSaleContent(vehicle(), folder, acts, docs))
for (const word of ['M-XY 123', 'TMBTESTVIN', '812', 'Autohaus Geheim', '4711', '0170'])
  check(`„${word}" fehlt ohne Freigabe`, !closed.includes(word))
check('App-Notizen fehlen', !closed.includes('Kilometerstand aktualisiert'))
check('Mängel: Keine Angabe statt „keine"', closed.includes('Keine Angabe'))
const allOn = { plate: true, vin: true, costs: true, details: true, contact: true }
const opened = listingText(buildSaleContent(vehicle(), { ...folder, show: allOn }, acts, docs))
for (const word of ['M-XY 123', 'TMBTESTVIN', '812,40', 'Autohaus Geheim', '0170'])
  check(`„${word}" erscheint nach Freigabe`, opened.includes(word))
const content = buildSaleContent(vehicle(), { ...folder, show: allOn, priceEur: 6900, equipment: 'Navi\nSitzheizung', description: 'Garagenwagen. '.repeat(30) }, acts, docs)
eq('Beleg nur, wenn das Dokument noch da ist', content.history.filter((h) => h.hasReceipt).length, 1)
eq('Abgewähltes fehlt', buildSaleContent(vehicle(), { ...folder, hiddenEntryIds: [secret.id] }, acts, docs).history.length, 1)
check('Beispielfahrzeug ist gekennzeichnet', listingText(buildSaleContent(vehicle({ id: DEMO_VEHICLE_ID }), folder, [], [])).startsWith('BEISPIEL'))

const VEHICLE_FOR_CONTEXT = {
  id: 'x', kind: 'car', make: 'Skoda', model: 'Octavia', year: 2018, mileage: 1, mileageUpdatedAt: '2026-01-01',
  fuel: 'Benzin', transmission: 'Schaltgetriebe', powerKw: 85, condition: 'gut', createdAt: '2026-01-01',
}
console.log('KI bekommt nur, was sie braucht')
const context = vehicleContext({ ...VEHICLE_FOR_CONTEXT, plate: 'M-XY 123', vin: 'TMBTESTVIN0000001' })
check('Modell ist dabei', context.includes('Octavia'))
check('Fahrgestellnummer und Kennzeichen nicht', !/TMBTESTVIN|M-XY/.test(context))

console.log('PDF')
check('Fremde Schrift fällt im PDF auf', toPrintable('Дом 5 😀') === '??? 5 ')
eq('Umlaute und € bleiben', toPrintable('Öl für 5 €'), 'Öl für 5 €')
eq('Fremde Zeichen werden lesbar', toPrintable('Dvořák 🚗 Łódź'), 'Dvorák  Lódz')
check('Zeilen passen in die Breite', wrapText('Donaudampfschifffahrt '.repeat(20), 200, 10).every((l) => textWidth(l, 10) <= 200))
check('Überlanges Wort wird zerteilt', wrapText('x'.repeat(300), 100, 10).every((l) => textWidth(l, 10) <= 100))
const jpg = async (w, h, background) => {
  const bytes = new Uint8Array(await sharp({ create: { width: w, height: h, channels: 3, background } }).jpeg().toBuffer())
  return { bytes, ...jpegSize(bytes) }
}
const photos = [await jpg(1200, 800, '#3b6ea8'), await jpg(600, 1000, '#a85b3b'), await jpg(900, 600, '#3ba86e'), await jpg(500, 500, '#888'), await jpg(900, 600, '#663399')]
eq('Bildmaße aus dem JPEG', `${photos[1].width}x${photos[1].height}`, '600x1000')
const many = { ...content, history: Array.from({ length: 45 }, (_, i) => ({ ...content.history[i % 2], title: `Arbeit ${i + 1}` })) }
const pdf = buildSalePdf(many, photos, [{ title: 'Rechnung Zahnriemen', image: photos[1] }])
const raw = Buffer.from(pdf).toString('latin1')
check('PDF-Kopf und -Ende', raw.startsWith('%PDF-1.4') && raw.trimEnd().endsWith('%%EOF'))
const xref = Number(raw.match(/startxref\n(\d+)/)[1])
eq('Verweistabelle liegt richtig', raw.slice(xref, xref + 4), 'xref')
const offsets = [...raw.slice(xref).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]))
check('Jeder Verweis trifft sein Objekt', offsets.every((o, i) => raw.startsWith(`${i + 1} 0 obj`, o)))
mkdirSync('screenshots/verkaufsmappe', { recursive: true })
writeFileSync('screenshots/verkaufsmappe/probe.pdf', pdf)

if (problems.length) {
  console.log(`\n${problems.length} PROBLEME`)
  process.exit(1)
}
console.log('\nOK – Historie, Heute und Verkaufsmappe rechnen richtig.')
