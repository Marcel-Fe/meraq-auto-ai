/**
 * Prüft Tankbuch, Wochenbericht, Reisekosten und Quiz als reine Logik.
 * Schwerpunkt: Fehlt eine Angabe, gibt es keine Zahl statt einer geratenen.
 *
 * Aufruf: npm run test:week
 */
import { averageConsumption, consumptionLegs, fuelProblem, unitsFor } from '../src/lib/fuel.ts'
import { weekArchive, weekReport, weekStart } from '../src/lib/week.ts'
import { routeUrl, telHref, tripCost } from '../src/lib/travel.ts'
import { checklistFor } from '../src/data/travel.ts'
import { QUIZ, ROUND_SIZE, roundFor } from '../src/data/quiz.ts'

const problems = []
const eq = (name, got, want) => {
  const ok = got === want
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}${ok ? '' : ` – ${got} statt ${want}`}`)
  if (!ok) problems.push(name)
}
let n = 0
const fill = (date, mileage, amount, patch = {}) => ({ id: `f${++n}`, vehicleId: 'v', date: `${date}T12:00:00`, mileage, amount, unit: 'l', full: true, ...patch })
const car = (patch = {}) => ({ id: 'v', kind: 'car', make: 'VW', model: 'Golf', year: 2018, mileage: 50000, mileageUpdatedAt: '2026-06-01', fuel: 'Benzin', transmission: 'Schaltgetriebe', powerKw: 96, condition: 'gut', createdAt: '2024-01-01', ...patch })
const avg = (list, unit = 'l') => averageConsumption(consumptionLegs(list, unit))?.per100

console.log('Verbrauch')
eq('Eine Füllung reicht nicht', avg([fill('2026-06-01', 1000, 40)]), undefined)
eq('Voll zu voll', avg([fill('2026-06-01', 1000, 40), fill('2026-06-08', 1500, 30)]), 6)
eq('Teilfüllung zählt mit', avg([fill('2026-06-01', 1000, 40), fill('2026-06-04', 1200, 10, { full: false }), fill('2026-06-08', 1500, 20)]), 6)
eq('Reihenfolge der Eingabe ist egal', avg([fill('2026-06-08', 1500, 30), fill('2026-06-01', 1000, 40)]), 6)
eq('Ohne km-Stand keine Zahl', avg([fill('2026-06-01', 1000, 40), fill('2026-06-08', undefined, 30), fill('2026-06-15', 2000, 30)]), undefined)
eq('Rückwärts laufender km-Stand ergibt nichts', avg([fill('2026-06-01', 1500, 40), fill('2026-06-08', 1000, 30)]), undefined)
eq('Nach der Strecke gewichtet', avg([fill('2026-06-01', 0, 1), fill('2026-06-02', 100, 10), fill('2026-06-03', 1000, 45)]), 5.5)
eq('Strom und Benzin getrennt', avg([fill('2026-06-01', 1000, 9, { unit: 'kWh' }), fill('2026-06-02', 1100, 6)]), undefined)
eq('Plug-in-Hybrid hat beides', unitsFor(car({ fuel: 'Plug-in-Hybrid' })).join(), 'l,kWh')
eq('Ohne Menge nicht speicherbar', !!fuelProblem({ day: '2026-06-01', full: true }), true)

console.log('Wochenbericht')
const NOW = new Date('2026-06-17T12:00:00') // Mittwoch
eq('Woche beginnt am Montag', weekStart(NOW).getDate(), 15)
eq('Sonntag gehört noch dazu', weekStart(new Date('2026-06-21T23:00:00')).getDate(), 15)
eq('Zeitumstellung verschiebt nichts', weekStart(new Date('2026-04-01T12:00:00'), 1).getHours(), 0)
eq('Leere Woche', weekReport(car(), [], [], 0, NOW).isEmpty, true)
const fuel = [fill('2026-06-10', 1000, 40, { totalEur: 70 }), fill('2026-06-16', 1500, 30, { totalEur: 50 })]
const acts = [{ id: 'a', vehicleId: 'v', date: '2026-06-15T08:00:00', title: 'Reifen', icon: 'repair', costEur: 100 }]
const week = weekReport(car(), acts, fuel, 0, NOW)
eq('Kilometer seit der letzten Ablesung', week.km?.driven, 500)
eq('… und seit wann', week.km?.since.slice(0, 10), '2026-06-10')
eq('Ausgaben aus Belegen und Tanken', week.costEur, 150)
eq('Verbrauch der Woche', week.consumption?.per100, 6)
eq('Arbeiten', week.works.length, 1)
eq('Vorwoche nur mit eigenen Beträgen', weekReport(car(), acts, fuel, 1, NOW).costEur, 70)
eq('Ohne frühere Ablesung keine Kilometer', weekReport(car(), [], [fuel[1]], 0, NOW).km, undefined)
eq('Ohne Beträge keine 0 €', weekReport(car(), [], [fill('2026-06-16', 1, 30)], 0, NOW).costEur, undefined)
eq('Archiv nur mit Inhalt', weekArchive(car(), acts, fuel, NOW).map((w) => w.offset).join(), '1')

console.log('Reisen')
eq('Kosten der Strecke', tripCost(car({ consumption: 6 }), 500, 2)?.eur, 60)
eq('Ohne Verbrauch keine Schätzung', tripCost(car(), 500, 2), undefined)
eq('Sonderzeichen im Ziel', new URL(routeUrl('', 'Köln & Umland')).searchParams.get('destination'), 'Köln & Umland')
eq('Ohne Start kein leerer Start', new URL(routeUrl(' ', 'Köln')).searchParams.has('origin'), false)
eq('Telefonnummer', telHref('+49 (89) 22-22'), 'tel:+49892222')
const ids = (v) => checklistFor(v).map((i) => i.id)
eq('E-Auto ohne Ölstand', ids(car({ fuel: 'Elektro' })).includes('oil'), false)
eq('E-Auto mit Ladekabel', ids(car({ fuel: 'Elektro' })).includes('cable'), true)
eq('Motorrad mit Kette, ohne Wischer', ids(car({ kind: 'motorcycle' })).filter((i) => ['chain', 'wipers'].includes(i)).join(), 'chain')

console.log('Quiz')
eq('Keine doppelten Fragen', new Set(QUIZ.map((q) => q.id)).size, QUIZ.length)
eq('Keine doppelten Antworten', QUIZ.every((q) => new Set(q.answers).size === 3), true)
eq('Runde ohne Wiederholung', new Set(roundFor(NOW).map((q) => q.id)).size, ROUND_SIZE)
const days = QUIZ.length / ROUND_SIZE
eq('In vier Tagen kommt jede Frage', new Set(Array.from({ length: days }, (_, i) => roundFor(new Date(2026, 5, i + 1))).flat().map((q) => q.id)).size, QUIZ.length)

if (problems.length) {
  console.log(`\n${problems.length} PROBLEME`)
  process.exit(1)
}
console.log('\nOK – Tankbuch, Woche, Reisen und Quiz rechnen richtig.')
