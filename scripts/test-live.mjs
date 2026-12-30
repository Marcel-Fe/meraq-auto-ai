/**
 * Prüft Alltag, Mitteilungen und die freien Dienste als reine Logik. Das Netz ist
 * ersetzt. Schwerpunkt: Was fehlt oder veraltet ist, wird nicht geraten.
 *
 * Aufruf: npm run test:live
 */
import { findPlace, findRoute, findWeather, formatDuration, thin } from '../src/lib/live.ts'
import { commuteCost, notices, tankLevel } from '../src/lib/notices.ts'
import { homeTiles } from '../src/lib/homeTiles.ts'
import { breaksFor, emptyTravelPlan } from '../src/lib/travel.ts'
import { percentChange, weekCosts } from '../src/lib/week.ts'
import { latestByKind } from '../src/lib/history.ts'

const problems = []
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}${ok ? '' : ` – ${JSON.stringify(got)} statt ${JSON.stringify(want)}`}`)
  if (!ok) problems.push(name)
}
const now = new Date('2026-06-15T12:00:00')
const car = (patch = {}) => ({ id: 'v', kind: 'car', make: 'VW', model: 'Golf', year: 2018, mileage: 51500, mileageUpdatedAt: '2026-06-14', fuel: 'Benzin', transmission: 'Schaltgetriebe', powerKw: 96, condition: 'gut', createdAt: '2024-01-01', ...patch })
let n = 0
const fill = (date, mileage, amount, patch = {}) => ({ id: `f${++n}`, vehicleId: 'v', date: `${date}T12:00:00`, mileage, amount, unit: 'l', full: true, ...patch })

console.log('Tankstand')
const book = [fill('2026-06-01', 50000, 40), fill('2026-06-11', 51000, 60)]
eq('Aus Kilometerstand und Verbrauch', tankLevel(car(), book, { tankLiters: 50 }, now), { percent: 40, kmLeft: 330 })
eq('Alter Kilometerstand: Tagesschnitt zählt', tankLevel(car({ mileage: 51000 }), book, { tankLiters: 50 }, now)?.percent, 52)
eq('Ohne Tankgröße keine Schätzung', tankLevel(car(), book, {}, now), undefined)
eq('Nach Teilfüllung keine Schätzung', tankLevel(car(), [...book, fill('2026-06-12', 51200, 10, { full: false })], { tankLiters: 50 }, now), undefined)
eq('Ohne Tankbuch keine Schätzung', tankLevel(car({ consumption: 6 }), [], { tankLiters: 50 }, now), undefined)
eq('Nie unter null', tankLevel(car({ mileage: 60000 }), book, { tankLiters: 50 }, now), { percent: 0, kmLeft: 0 })

console.log('Arbeitsweg')
eq('Hin und zurück mit bezahltem Preis', commuteCost(car(), [fill('2026-06-01', 50000, 40), fill('2026-06-11', 51000, 60, { totalEur: 120 })], { commute: { km: 25, minutes: 30 } }), 6)
eq('Ohne Arbeitsweg keine Zahl', commuteCost(car({ consumption: 6 }), [], {}), undefined)

console.log('Kacheln')
const day = { commute: { km: 24, minutes: 28 }, weather: { at: now.toISOString(), temp: 14, icon: 'partly-cloudy-day' }, tankLiters: 50 }
eq('Alltag zuerst', homeTiles(car(), [], book, day, now).map((t) => t.id), ['commute', 'weather', 'tank'])
eq('Überfällige HU verdrängt eine Kachel', homeTiles(car({ huDue: '2020-01-01' }), [], book, day, now).map((t) => t.id), ['commute', 'weather', 'hu'])
eq('Ohne Einrichtung die alten Kacheln', homeTiles(car(), [], [], {}, now).map((t) => t.id), ['hu', 'maintenance', 'fuel'])
eq('Altes Wetter verschwindet', homeTiles(car(), [], book, { ...day, weather: { ...day.weather, at: '2026-06-15T02:00:00' } }, now).some((t) => t.id === 'weather'), false)

console.log('Mitteilungen')
const input = (patch = {}) => ({ vehicle: car(), maintenance: [], documents: [], fuel: [], activities: [], plan: emptyTravelPlan(), tripDone: 0, tripTotal: 10, everyday: {}, ...patch })
eq('Nichts los, nichts gemeldet', notices(input(), now), [])
eq('Leerer Tank steht oben', notices(input({ vehicle: car({ mileage: 51700, huDue: '2026-07-10' }), fuel: book, everyday: { tankLiters: 50 } }), now).map((x) => x.id), ['tank', 'hu'])
eq('Frost', notices(input({ everyday: { weather: { at: now.toISOString(), temp: -2, icon: 'snow' } } }), now).map((x) => x.title), ['Es ist Frost'])
eq('Frost von gestern zählt nicht', notices(input({ everyday: { weather: { at: '2026-06-14T00:00:00', temp: -2, icon: 'snow' } } }), now), [])
const trip = (d) => notices(input({ plan: { ...emptyTravelPlan(), to: 'Riva', day: d } }), now).map((x) => x.id)
eq('Reise bald', trip('2026-06-20'), ['trip'])
eq('Reise heute', trip('2026-06-15'), ['trip'])
eq('Reise vorbei', trip('2026-06-01'), [])
eq('Reise in weiter Ferne', trip('2026-09-20'), [])

console.log('Rechnen')
eq('Pausen', [90, 120, 121, 310].map(breaksFor), [0, 0, 1, 2])
eq('Dauer', [28, 60, 310].map(formatDuration), ['28 min', '1 h', '5 h 10 min'])
eq('Veränderung', [percentChange(88, 100), percentChange(1, 0), percentChange(undefined, 5)], [-12, undefined, undefined])
eq('Wochenkosten nur mit Eintrag', weekCosts(car(), [], [], now), null)
eq('Wochenkosten', weekCosts(car(), [], [fill('2026-06-15', 1, 1, { totalEur: 88 }), fill('2026-06-09', 1, 1, { totalEur: 100 })], now)?.percent, -12)
eq('Linie bleibt klein und endet am Ziel', [thin(Array.from({ length: 5000 }, (_, i) => [i, i])).length <= 141, thin(Array.from({ length: 5000 }, (_, i) => [i, i])).at(-1)], [true, [4999, 4999]])
const acts = [{ id: 'a', vehicleId: 'v', date: '2024-01-01', title: 'HU', icon: 'other', kind: 'hu' }, { id: 'b', vehicleId: 'v', date: '2026-01-01', title: 'HU', icon: 'other', kind: 'hu' }]
eq('Neueste HU, Fehlendes bleibt leer', latestByKind(acts).slice(0, 2).map((l) => l.entry?.id ?? null), ['b', null])

console.log('Dienste')
const asked = []
let reply = {}
globalThis.fetch = async (url) => {
  asked.push(String(url))
  return { ok: true, json: async () => reply }
}
reply = { features: [{ properties: { type: 'house', street: 'Hauptstraße', housenumber: '5', city: 'Garching', country: 'Deutschland' }, geometry: { coordinates: [11.65123, 48.24987] } }] }
const place = await findPlace(' Garching ')
eq('Ort', [place.label, place.city], ['Hauptstraße 5, Garching', 'Garching'])
reply = { features: [] }
eq('Unbekannter Ort', await findPlace('xyz'), null)
reply = { weather: { temperature: 13.6, icon: 'rain' } }
eq('Wetter gerundet', (await findWeather(place)).temp, 14)
eq('Wetterdienst bekommt nur die ungefähre Lage', /lat=48\.25&lon=11\.65$/.test(asked.at(-1)), true)
reply = { weather: { temperature: null, icon: null } }
eq('Kein Messwert, kein Wetter', await findWeather(place), null)
reply = { weather: { temperature: 5, icon: 'constructor' } }
eq('Unbekanntes Wetterzeichen wird verworfen', (await findWeather(place)).icon, '')
reply = { features: [{ properties: { name: 'X' }, geometry: { coordinates: ['a', null] } }] }
eq('Kaputte Koordinaten werden verworfen', await findPlace('X'), null)
reply = { features: [{ properties: { type: 'street', name: 'Geheimweg' }, geometry: { coordinates: [11.65123, 48.24987] } }] }
const street = await findPlace('Geheimweg')
eq('Straße gilt nicht als Stadt, Lage nur grob', [street.city, street.lon], [undefined, 11.651])
reply = { code: 'Ok', routes: [{ geometry: { coordinates: [] } }] }
eq('Strecke ohne Länge wird verworfen', await findRoute(place, place), null)
reply = { code: 'NoRoute' }
eq('Keine Strecke', await findRoute(place, place), null)
reply = { code: 'Ok', routes: [{ distance: 390400, duration: 18600, geometry: { coordinates: [[11.5, 48.1], [10.8, 45.9]] } }] }
const route = await findRoute(place, place)
eq('Strecke', [route.km, route.minutes], [390, 310])
eq('Kein Fahrzeug und kein Name in den Anfragen', asked.some((u) => /golf|vw|vehicle/i.test(u)), false)

if (problems.length) {
  console.log(`\n${problems.length} PROBLEM(E): ${problems.join(' · ')}`)
  process.exit(1)
}
console.log('\nOK – Alltag, Mitteilungen und Dienste rechnen richtig.')
