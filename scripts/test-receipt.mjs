/**
 * Beleg-Scan als reine Logik: Was die KI liest, landet richtig, Unsinn fällt durch,
 * Vorhandenes wird nicht überschrieben. Aufruf: npm run test:receipt
 */
import { cleanSchema } from '../src/lib/ai/google.ts'
import { alreadyFiled, cleanReceipt, draftFrom, fileAs, fuelMismatch, vehicleFor } from '../src/lib/receiptScan.ts'

const problems = []
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}${ok ? '' : ` – ${JSON.stringify(got)} statt ${JSON.stringify(want)}`}`)
  if (!ok) problems.push(name)
}
const now = new Date('2026-06-15T12:00:00')
const car = (patch = {}) => ({ id: 'v', kind: 'car', make: 'VW', model: 'Golf', year: 2018, mileage: 51500, fuel: 'Benzin', plate: 'M-AB 123', ...patch })
const read = (raw) => cleanReceipt(raw, now)
const oil = { id: 'm1', vehicleId: 'v', label: 'Ölwechsel', kind: 'oil' }
const hu = { id: 'm2', vehicleId: 'v', label: 'HU', kind: 'hu' }

console.log('Lesen')
eq('Kein Beleg gibt eine Meldung', typeof read({ kind: 'none' }), 'string')
eq('Unbekannte Art gibt eine Meldung', typeof read({ kind: 'toString' }), 'string')
const bad = read({ kind: 'fuel', title: 5, date: '2027-01-01', totalGrossEur: -3, amount: 'viel', unit: 'gal', services: 'x', maintenanceKinds: ['oil', 'quatsch'] })
eq('Unsinn fällt durch', [bad.title, bad.day, bad.totalEur, bad.amount, bad.unit, bad.services, bad.maintenanceKinds], ['Tankbeleg', undefined, undefined, undefined, undefined, [], ['oil']])

eq('Kilometer als Kommazahl bleibt leer', read({ kind: 'workshop', mileage: 45.321 }).mileage, undefined)

console.log('Schema für Google')
eq('Feld „title“ bleibt, Schlüsselwort „title“ geht', cleanSchema({ type: 'object', title: 'X', additionalProperties: false, properties: { title: { type: 'string', title: 'Y', default: '' } }, required: ['title'] }), { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] })

console.log('Tankbeleg')
const fuel = read({ kind: 'fuel', title: 'Super', date: '2026-06-14', totalGrossEur: 71.15, amount: 40.68, unit: 'l', fuelName: 'Super E10' })
const f = fileAs(draftFrom(fuel, car(), [], 50, now), fuel, car(), undefined, now)
eq('Menge, Betrag, voll', [f.fuel.amount, f.fuel.totalEur, f.fuel.unit, f.fuel.full], [40.68, 71.15, 'l', true])
eq('Nur ins Tankbuch', [f.document, f.activity], [undefined, undefined])
eq('Kleine Menge ist nicht voll', draftFrom({ ...fuel, amount: 10 }, car(), [], 50, now).full, false)
eq('Ohne Menge wird nachgefragt', typeof fileAs({ ...draftFrom(fuel, car(), [], 50, now), amount: '' }, fuel, car(), undefined, now), 'string')
eq('Super im Diesel fällt auf', !!fuelMismatch(fuel, car({ fuel: 'Diesel' })), true)
eq('Super im Benziner passt', fuelMismatch(fuel, car()), undefined)
eq('Doppelter Beleg fällt auf', alreadyFiled(f, [f.fuel], []), true)
eq('Anderes Fahrzeug ist nicht doppelt', alreadyFiled(f, [{ ...f.fuel, vehicleId: 'x' }], []), false)

console.log('Rechnung')
const bill = read({ kind: 'workshop', title: 'Ölwechsel', vendor: 'Werkstatt', date: '2026-06-10', totalGrossEur: 189.9, mileage: 51400, services: ['Öl', 'Filter'], maintenanceKinds: ['oil'], plate: 'M AB123' })
const b = fileAs(draftFrom(bill, car(), [oil, hu], 50, now), bill, car(), 'doc-1', now)
eq('Dokument und Historie hängen zusammen', [b.document.category, b.document.fileKey, b.activity.documentId === b.document.id, b.activity.costEur], ['Rechnung', 'doc-1', true, 189.9])
eq('Nur der Ölwechsel ist erledigt', b.maintenance.map((m) => [m.id, m.patch.lastDoneKm]), [['m1', 51400]])
eq('Datum in der Zukunft geht nicht', typeof fileAs({ ...draftFrom(bill, car(), [], 50, now), day: '2026-07-01' }, bill, car(), 'x', now), 'string')

console.log('HU, Schein, Fahrzeug')
const tuv = read({ kind: 'inspection', title: 'HU', date: '2026-06-10', validUntil: '2028-06-30' })
const h = fileAs(draftFrom(tuv, car(), [oil, hu], 50, now), tuv, car(), 'd', now)
eq('Neuer HU-Termin und Haken', [h.vehiclePatch.huDue?.slice(0, 7), h.maintenance.map((m) => m.id)], ['2028-06', ['m2']])
eq('Alter Bericht verkürzt den Termin nicht', fileAs(draftFrom(tuv, car(), [], 50, now), tuv, car({ huDue: '2030-01-01' }), 'd', now).vehiclePatch, {})
const reg = read({ kind: 'registration', title: 'Schein', date: '2018-03-01', hsn: '0603', tsn: 'bpx', plate: 'X-Y 1' })
eq('Schein füllt nur Lücken', fileAs(draftFrom(reg, car(), [], 50, now), reg, car(), 'd', now).vehiclePatch, { hsn: '0603', tsn: 'BPX' })
const other = car({ id: 'w', plate: 'B-CD 9' })
eq('Kennzeichen wählt das Fahrzeug', vehicleFor({ ...bill, plate: 'B CD 9' }, [car(), other], car()).id, 'w')
eq('Unbekanntes Kennzeichen: aktives Fahrzeug', vehicleFor({ ...bill, plate: 'Z Z 1' }, [car(), other], car()).id, 'v')

console.log(problems.length ? `\nFEHLER: ${problems.join(', ')}` : '\nOK')
process.exit(problems.length ? 1 : 0)
