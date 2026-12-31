/**
 * Fahrtplan, Umgebung und Spritpreise als reine Logik, ohne Netz. Aufruf: npm run test:trip
 */
import { planStops, pointAt, tripHints } from '../src/lib/tripPlan.ts'
import { buildNearbyQuery, sortNearby } from '../src/lib/nearby.ts'
import { findPrices, gradeFor, readStations } from '../src/lib/fuelPrices.ts'
import { MY_LOCATION, routeUrl } from '../src/lib/travel.ts'

const problems = []
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}${ok ? '' : ` – ${JSON.stringify(got)} statt ${JSON.stringify(want)}`}`)
  if (!ok) problems.push(name)
}
const place = (label, lat, lon) => ({ label, lat, lon })
const route = (km, minutes) => ({ from: place('A', 48, 10), to: place('B', 48, 14), km, minutes, line: [[10, 48], [12, 48], [14, 48]] })
const car = (patch = {}) => ({ id: 'v', kind: 'car', make: 'VW', model: 'Golf', year: 2018, mileage: 50000, fuel: 'Benzin', ...patch })
const short = (stops) => stops.map((s) => [s.km, s.pause, s.fuel])

console.log('Stopps')
eq('Mitte der Linie', Math.round(pointAt(route(400, 240), 200).lon * 10) / 10, 12)
eq('Hinter dem Ziel bleibt es beim Ziel', Math.round(pointAt(route(400, 240), 900).lon), 14)
eq('Kurze Fahrt ohne Pause', short(planStops(route(20, 25), 300)), [])
eq('Tank reicht: nur Pausen', short(planStops(route(400, 300), 600)), [[133, true, false], [267, true, false]])
eq('Tanken in der passenden Pause', short(planStops(route(400, 300), 350, 700)), [[133, true, false], [267, true, true]])
eq('Fast leer: gleich tanken', planStops(route(400, 300), 30, 700)[0].km, 0)
eq('Langstrecke braucht zwei Tankstopps', planStops(route(1300, 780), 400, 600).filter((s) => s.fuel).length, 2)
eq('Kein Stopp hinter dem Ziel', planStops(route(1300, 780), 100, 90).every((s) => s.km <= 1300), true)
eq('Unbekannte Reichweite: kein geratener Tankstopp', planStops(route(400, 300)).some((s) => s.fuel), false)

console.log('Darauf achten')
const hints = (patch) => tripHints({ vehicle: car(), route: route(400, 300), kmLeft: 500, countries: ['DE'], maintenance: [], diagnoses: [], ...patch }, new Date('2026-06-15T12:00:00')).map((h) => h.id)
eq('Inland im Sommer', hints({}), ['pressure'])
eq('Österreich und Italien', hints({ countries: ['DE', 'AT', 'IT'] }), ['vignette', 'toll', 'abroad', 'pressure'])
eq('HU läuft ab, Fehler zuerst', hints({ vehicle: car({ huDue: '2026-06-20' }), diagnoses: [{ severity: 'critical', resolved: false }] }).slice(0, 2), ['fault', 'hu'])
eq('Motorrad ohne Winterreifen-Hinweis', hints({ vehicle: car({ kind: 'motorcycle' }), forecast: { min: 0, max: 3, rainMm: 0, snow: false } }).includes('winter'), false)

console.log('Umgebung')
const stops = [{ id: 'p', lat: 48, lon: 12, pause: true, fuel: false }, { id: 'f', lat: 48, lon: 13, pause: false, fuel: true }]
const q = buildNearbyQuery(stops, car())
eq('Fragt Essen an der Pause, Tankstelle am Tankstopp', [/restaurant.*48\.000,12\.000/.test(q), /amenity=fuel\]\(around:5000,48\.000,13\.000/.test(q)], [true, true])
eq('E-Auto fragt Ladestationen', buildNearbyQuery(stops, car({ fuel: 'Elektro' })).includes('charging_station'), true)
const near = sortNearby([
  { type: 'node', id: 1, lat: 48.02, lon: 12, tags: { amenity: 'restaurant', name: 'Fern', cuisine: 'italian' } },
  { type: 'node', id: 2, lat: 48.001, lon: 12, tags: { amenity: 'cafe', name: 'Nah' } },
  { type: 'node', id: 2, lat: 48.001, lon: 12, tags: { amenity: 'cafe', name: 'Nah' } },
  { type: 'node', id: 3, lat: 48, lon: 13, tags: { amenity: 'fuel', brand: 'Marke' } },
  { type: 'node', id: 4, tags: { amenity: 'restaurant', name: 'Ohne Ort' } },
], stops)
eq('Sortiert, ohne Dubletten', [near.p.map((x) => x.name), near.p[1].label, near.f.map((x) => x.name)], [['Nah', 'Fern'], 'Restaurant · italienisch', ['Marke']])

console.log('Spritpreise')
eq('Sorte je Fahrzeug', [gradeFor(car()), gradeFor(car(), true), gradeFor(car({ fuel: 'Diesel' }), true), gradeFor(car({ fuel: 'Elektro' })), gradeFor(car({ fuel: 'LPG' }))], ['e5', 'e10', 'diesel', undefined, undefined])
const st = (patch) => ({ id: 'a', name: 'Eins', lat: 48, lng: 12, dist: 2, e5: 1.749, isOpen: true, ...patch })
eq('Ohne gültigen Preis nicht dabei', readStations([st(), st({ id: 'b', e5: false }), st({ id: 'c', e5: 17 }), null, st({ id: 'd', lat: null })], 'e5').map((s) => s.id), ['a'])
let calls = []
globalThis.fetch = async (url) => (calls.push(String(url)), { ok: true, status: 200, json: async () => ({ ok: true, stations: [st()] }) })
await findPrices({ lat: 48.123456, lon: 12.987654 }, 99, 'e5', ' k ')
await findPrices({ lat: 48.123456, lon: 12.987654 }, 99, 'diesel', 'k')
eq('Eine Anfrage für alle Sorten, gerundet, höchstens 25 km', [calls.length, /lat=48\.123&lng=12\.988&rad=25&/.test(calls[0]), calls[0].endsWith('apikey=k')], [1, true, true])
calls = []
await findPrices({ lat: 48.123456, lon: 12.987654 }, 99, 'e5', 'anderer')
eq('Neuer Schlüssel wird wirklich geprüft', calls.length, 1)
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: false, message: 'apikey nicht angegeben, falsch' }) })
eq('Falscher Schlüssel in Klartext', await findPrices({ lat: 1, lon: 1 }, 5, 'e5', 'x').catch((e) => /Schlüssel nicht an/.test(e.message)), true)
eq('Standort geht nicht als Ortsname an die Karte', routeUrl(MY_LOCATION, 'Rom').includes('origin'), false)

console.log(problems.length ? `\nFEHLER: ${problems.join(', ')}` : '\nOK')
process.exit(problems.length ? 1 : 0)
