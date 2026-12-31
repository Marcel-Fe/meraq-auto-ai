/**
 * Prüft die Sicherungsdatei: Hin und zurück geht nichts verloren, Schlüssel bleiben
 * draußen, und kaputte oder fremde Dateien bringen die App nicht aus dem Tritt.
 *
 * Aufruf: npm run test:backup
 */
import { createBackup, parseBackup } from '../src/lib/backup.ts'
import { demoActivities, demoDiagnoses, demoVehicle } from '../src/data/demoVehicle.ts'
import { defaultMaintenance } from '../src/lib/maintenance.ts'

const problems = []
const eq = (name, got, want) => {
  const sorted = (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v)
  const [a, b] = [JSON.stringify(got, sorted), JSON.stringify(want, sorted)]
  console.log(`  ${a === b ? 'OK   ' : 'FEHLER'} ${name}${a === b ? '' : ` – ${a} statt ${b}`}`)
  if (a !== b) problems.push(name)
}
const JPG = 'data:image/jpeg;base64,AAAA'
const vehicle = { id: 'v', kind: 'car', make: 'VW', model: 'Golf', year: 2018, mileage: 50000, mileageUpdatedAt: '2026-06-01', fuel: 'Benzin', transmission: 'Schaltgetriebe', powerKw: 96, condition: 'gut', createdAt: '2024-01-01' }
const folder = { photoKeys: ['bild', 'weg'], description: '', equipment: '', defects: '', contact: '', show: {}, hiddenEntryIds: [], documentIds: ['d'] }
const state = {
  vehicles: [vehicle],
  activeVehicleId: 'v',
  documents: [{ id: 'd', vehicleId: 'v', title: 'Rechnung „Müller"', category: 'Rechnung', date: '2026-01-02', fileKey: 'beleg' }],
  activities: [{ id: 'a', vehicleId: 'v', date: '2026-01-02', title: 'Ölwechsel', icon: 'oil' }],
  saleFolders: { v: folder },
  everyday: { tankLiters: 50, home: { label: 'Zuhause', lat: 50, lon: 9 } },
  settings: { apiKey: 'sk-ant-GEHEIM', googleApiKey: 'AIza-GEHEIM' },
}
const files = { beleg: JPG, bild: JPG, cache: 'fremd' }
const made = await createBackup(state, 11, async (k) => files[k], { userName: 'Test', hourlyRateEur: 110, webImages: false })
const text = await made.blob.text()

console.log('Hin und zurück')
const back = parseBackup(text, 11)
eq('Fahrzeug, Beleg, Historie', [back.data.vehicles, back.data.documents, back.data.activities], [state.vehicles, state.documents, state.activities])
eq('Alltag und Mappe', [back.data.everyday.tankLiters, back.data.saleFolders], [50, state.saleFolders])
eq('Fotos sind dabei', [...back.files], [['beleg', JPG], ['bild', JPG]])
eq('Fehlendes Foto wird gemeldet', [made.photos, made.missing, back.missingFiles], [2, 1, 1])
eq('Kein Schlüssel in der Datei', /GEHEIM|apiKey/i.test(text), false)
eq('Zwischenspeicher bleibt draußen', text.includes('fremd'), false)
eq('Ohne Fotos ist die Datei lesbar', typeof parseBackup(await (await createBackup({ vehicles: [vehicle] }, 11, async () => undefined, { userName: '', hourlyRateEur: 1 })).blob.text(), 11), 'object')

const seed = { vehicles: [demoVehicle], maintenance: defaultMaintenance(demoVehicle), activities: demoActivities(demoVehicle.id), diagnoses: demoDiagnoses(demoVehicle.id) }
const demo = parseBackup(await (await createBackup(seed, 11, async () => undefined, { userName: '', hourlyRateEur: 1, webImages: true })).blob.text(), 11)
eq('Alles, was die App selbst anlegt, bleibt unverändert', [demo.skipped, demo.data.vehicles, demo.data.maintenance, demo.data.activities, demo.data.diagnoses], [0, seed.vehicles, seed.maintenance, seed.activities, seed.diagnoses])

console.log('Fremdes und Kaputtes')
const change = (patch) => parseBackup(JSON.stringify({ ...JSON.parse(text), ...patch }), 11)
const withData = (patch) => change({ data: { ...JSON.parse(text).data, ...patch } })
eq('Abgeschnittene Datei', typeof parseBackup(text.slice(0, -20), 11), 'string')
eq('Andere JSON-Datei', typeof parseBackup('{"a":1}', 11), 'string')
eq('Nur null', typeof parseBackup('null', 11), 'string')
eq('Neuere Version', /neueren Version/.test(change({ version: 12 })), true)
eq('Kein Fahrzeug', typeof withData({ vehicles: [{ id: 'x' }] }), 'string')
const messy = withData({ activities: [null, 5, { id: 'a' }, state.activities[0], state.activities[0]], fuelEntries: [{ id: 'f', vehicleId: 'v', date: 'morgen', amount: 1, unit: 'l' }], travelPlans: { v: { from: 1 } }, everyday: { commute: 'x', tankLiters: 40 } })
eq('Unlesbares fällt weg und wird gezählt', [messy.data.activities.length, messy.data.fuelEntries.length, messy.skipped], [1, 0, 6])
eq('Halber Alltag', messy.data.everyday, { tankLiters: 40 })
eq('Unbekannte Felder bleiben draußen', 'settings' in withData({ settings: { apiKey: 'x' } }).data, false)
const web = { dataUrl: JPG, title: 'Golf', author: 'A', license: 'CC', pageUrl: 'https://commons.wikimedia.org/x' }
const image = (patch) => withData({ vehicles: [{ ...vehicle, ...patch }] }).data.vehicles[0]
eq('Eigene Bilder bleiben', image({ photo: JPG, webImage: web }), { ...vehicle, photo: JPG, webImage: web })
eq('Fremde Adressen und Programmcode fallen weg', image({ photo: 'https://fremd.example/x.jpg', webImage: { ...web, pageUrl: ' JavaScript:alert(1)' } }), vehicle)
eq('Einträge ohne Fahrzeug fallen weg', withData({ documents: [{ ...state.documents[0], vehicleId: 'weg' }], saleFolders: { weg: folder } }).files.size, 0)
eq('Abgeschaltete Fotosuche zieht mit um', back.profile.webImages, false)
eq('Datei mit fremdem Inhalt', change({ files: { beleg: 'data:text/html,<script>', bild: JPG } }).missingFiles, 2)
eq('Falscher Inhalt in freiwilligen Feldern fällt weg', image({ consumption: { toString: 1 }, plate: {}, annualKm: 'viel', huDue: 'bald', unbekannt: [1] }), vehicle)
eq('Unbekannte Fahrzeugart wird abgelehnt', typeof withData({ vehicles: [{ ...vehicle, kind: 'ufo' }] }), 'string')
for (const id of ['constructor', '__proto__', 'toString']) eq(`Kennung „${id}“ wird abgelehnt`, typeof withData({ vehicles: [{ ...vehicle, id }], activeVehicleId: id }), 'string')
const service = seed.maintenance[0]
eq('Unmögliches Wartungsintervall fällt weg', withData({ vehicles: [demoVehicle], maintenance: [service, { ...service, id: 'x', intervalMonths: 1e12 }] }).data.maintenance.length, 1)
const chat = { id: 't', title: 'Frage', createdAt: '2026-01-01', updatedAt: '2026-01-01', messages: [{ id: 'm', role: 'user', content: 'Hallo', createdAt: '2026-01-01', image: 'https://fremd.example/x.png', error: {}, pending: true }] }
eq('Unterhaltung bleibt, Fremdes darin nicht', Object.keys(withData({ threads: [chat] }).data.threads[0].messages[0]).sort(), ['content', 'createdAt', 'id', 'role'])
eq('Aktives Fahrzeug passt immer', withData({ activeVehicleId: 'gibtsnicht' }).data.activeVehicleId, 'v')

console.log('Früherer Textexport')
const old = parseBackup(JSON.stringify({ exportedAt: '2026-06-01T10:00:00Z', vehicles: [vehicle], activities: state.activities, settings: { userName: 'Alt', apiKey: '' } }), 11)
eq('Lässt sich einspielen', [old.data.vehicles.length, old.profile.userName, old.version], [1, 'Alt', 3])

if (problems.length) {
  console.log(`\n${problems.length} PROBLEME`)
  process.exit(1)
}
console.log('\nOK – Die Sicherung ist vollständig und verträgt kaputte Dateien.')
