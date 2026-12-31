/**
 * Prüft die Händler-Anfrage: vollständig, ohne private Angaben, ohne halbe Schlüsselnummern.
 *
 * Aufruf: npm run test:partrequest
 */
import { buildPartRequest, cleanHsn, cleanTsn, typeKey } from '../src/lib/partRequest.ts'

const problems = []
const check = (name, ok, detail = '') => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}${ok ? '' : ` ${detail}`}`)
  if (!ok) problems.push(name)
}
const car = {
  id: 'v', kind: 'car', make: 'VW', model: 'Golf', variant: 'Variant', year: 2018, mileage: 50000,
  mileageUpdatedAt: '2026-06-01', fuel: 'Benzin', transmission: 'Schaltgetriebe', powerKw: 96, condition: 'gut',
  createdAt: '2024-01-01', plate: 'M-XY 123', vin: 'WVWTESTVN00000001', hsn: '0603', tsn: 'BJM',
  firstRegistration: '2018-03-15', displacementCcm: 1498,
}

console.log('Schlüsselnummern')
check('HSN behält die führende Null', cleanHsn(' 0603 ') === '0603')
check('TSN nimmt nur die ersten drei Stellen', cleanTsn('bjm000123') === 'BJM')
check('Halbe HSN zählt nicht', typeKey({ ...car, hsn: '603' }) === null)
check('Fehlende TSN zählt nicht', typeKey({ ...car, tsn: '' }) === null)

check('0000 heißt: keine Nummer', typeKey({ ...car, hsn: '0000', tsn: '000' }) === null)

console.log('Anfrage')
const text = buildPartRequest(car, 'Bremsscheiben vorne')
for (const part of ['Bremsscheiben vorne', 'VW Golf Variant', '0603 / BJM', 'Baujahr: 2018', '96 kW (131 PS)', '1498 cm³', 'Benzin, Schaltgetriebe'])
  check(`nennt „${part}“`, text.includes(part), text)
check('Kennzeichen steht nie darin', !buildPartRequest(car, 'x', { vin: true }).includes('M-XY'))
check('Fahrgestellnummer nur nach Freigabe', !text.includes(car.vin) && buildPartRequest(car, 'x', { vin: true }).includes(car.vin))
const bare = buildPartRequest({ ...car, hsn: '06', vin: ' ', variant: undefined, firstRegistration: '', displacementCcm: undefined }, 'Luftfilter', { vin: true })
check('Leere Angaben fallen ganz weg', !/HSN|Fahrgestell|Erstzulassung|Hubraum|undefined/.test(bare), bare)

if (problems.length) {
  console.log(`\n${problems.length} PROBLEM(E)`)
  process.exit(1)
}
console.log('\nOK – Die Anfrage stimmt.')
