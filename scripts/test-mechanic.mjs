/**
 * Prüft das Mechaniker-Wissen: Jeder Verweis führt zu etwas, das es gibt, und kein
 * Fahrzeug bekommt Ursachen genannt, die es nicht haben kann.
 *
 * Aufruf: npm run test:mechanic
 */
import { readFileSync } from 'node:fs'
import { SYMPTOM_GROUPS, symptomsFor } from '../src/data/symptoms.ts'
import { MANUAL_ZONES, manualZonesFor } from '../src/data/manual.ts'
import { GUIDES } from '../src/data/guides.ts'
import { repairJobsFor } from '../src/data/parts.ts'
import { workSymbol } from '../src/lib/workSymbol.ts'

const problems = []
const check = (name, ok, detail = '') => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}${ok ? '' : ` ${detail}`}`)
  if (!ok) problems.push(name)
}
const car = (patch = {}) => ({ id: 'v', kind: 'car', make: 'VW', model: 'Golf', year: 2018, mileage: 50000, mileageUpdatedAt: '2026-06-01', fuel: 'Benzin', transmission: 'Schaltgetriebe', powerKw: 96, condition: 'gut', createdAt: '2024-01-01', ...patch })
const fleet = {
  Benziner: car(),
  Diesel: car({ fuel: 'Diesel', kind: 'van' }),
  'E-Auto': car({ fuel: 'Elektro', transmission: 'Automatik' }),
  'Plug-in-Hybrid': car({ fuel: 'Plug-in-Hybrid', transmission: 'Automatik' }),
  Motorrad: car({ kind: 'motorcycle', powerKw: 70 }),
}
const ids = (v) => symptomsFor(v).map((s) => s.id)
const words = (v) => symptomsFor(v).flatMap((s) => [s.title, s.advice, ...s.checks, ...s.causes.flatMap((c) => [c.label, c.sign])]).join(' ')

console.log('Verweise')
const all = Object.values(fleet)
const spots = new Set([...MANUAL_ZONES.flatMap((z) => z.hotspots), ...all.flatMap((v) => manualZonesFor(v).flatMap((z) => z.hotspots))].map((h) => h.id))
const jobs = new Set(all.flatMap((v) => repairJobsFor(v).map((j) => j.id)))
const guides = new Set(GUIDES.map((g) => g.id))
const source = readFileSync(new URL('../src/data/symptoms.ts', import.meta.url), 'utf8')
const refs = (key) => [...source.matchAll(new RegExp(`${key}: '([^']+)'`, 'g'))].map((m) => m[1])
for (const [name, key, known] of [['Bauteile', 'spot', spots], ['Reparaturen', 'jobId', jobs], ['Anleitungen', 'guideId', guides]]) {
  const missing = refs(key).filter((id) => !known.has(id))
  check(`${name} gibt es alle`, refs(key).length > 0 && missing.length === 0, missing.join())
}
check('Keine doppelte Kennung', new Set(refs('id')).size === refs('id').length)

console.log('Fahrzeuge')
for (const [name, v] of Object.entries(fleet)) {
  const list = symptomsFor(v)
  check(`${name}: jeder Bereich, jedes Problem mit Rat, Prüfung und Ursache`, list.length > 8 && list.every((s) => s.advice && s.checks.length && s.causes.length && SYMPTOM_GROUPS.some((g) => g.id === s.group)))
}
check('E-Auto ohne Öl, Auspuff, Zündung, Kupplung', !/Motoröl|Ölstand|Auspuff|Zündkerze|Glühkerze|Anlasser|Riemen|Kupplung verschlissen/.test(words(fleet['E-Auto'])), words(fleet['E-Auto']).match(/.{20}(Motoröl|Ölstand|Auspuff|Zündkerze|Anlasser|Riemen).{20}/)?.[0])
check('E-Auto kann „lädt nicht“', ids(fleet['E-Auto']).includes('no-charge') && !ids(fleet.Benziner).includes('no-charge'))
check('Diesel ohne Zündkerzen, Benziner ohne Glühkerzen', !/Zündkerze/.test(words(fleet.Diesel)) && !/Glühkerze/.test(words(fleet.Benziner)))
check('Motorrad ohne Handbremse, Klima, Airbag', !/Handbremse|Klima|Airbag|Lenkrad/.test(words(fleet.Motorrad)))
check('Nur das Motorrad hat eine Kette', ids(fleet.Motorrad).includes('chain-noise') && !ids(fleet.Benziner).includes('chain-noise'))

console.log('Sicherheit')
const everything = Object.values(fleet).flatMap(symptomsFor)
check('Bremse, Airbag und Reifen tragen den Werkstatt-Hinweis', everything.filter((s) => s.group === 'brake' || /airbag|tire|brake|abs/.test(s.id)).every((s) => s.safety))
check('Rote Leuchten und Bremsausfall heißen „Sofort anhalten“', ['oil-light', 'hot', 'brake-light', 'brake-soft', 'brake-grind', 'fuel-smell', 'burning'].every((id) => everything.filter((s) => s.id === id).every((s) => s.urgency === 'stop')))

const symbols = { Bremsflüssigkeit: 'bremsfluessigkeit', 'Bremsbeläge vorne wechseln': 'bremse', Luftfilter: 'luftfilter', Innenraumfilter: 'innenraumfilter', 'Steuerkette / Zahnriemen': 'zahnriemen', 'Antriebskette spannen und pflegen': 'kette', Ölwechsel: 'oel', 'Räder wechseln': 'reifen', Starterbatterie: 'batterie', Fensterheber: 'werkzeug' }
for (const [name, want] of Object.entries(symbols)) check(`Symbol zu „${name}“`, workSymbol(name, 'werkzeug') === want, workSymbol(name, 'werkzeug'))

if (problems.length) {
  console.log(`\n${problems.length} PROBLEME`)
  process.exit(1)
}
console.log('\nOK – Der Mechaniker nennt nur, was zum Fahrzeug passt.')
