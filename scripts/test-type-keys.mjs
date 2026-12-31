/**
 * Prüft das Nachschlagen von HSN und TSN an der echten Liste in public/kba.
 *
 * Aufruf: npm run test:typekeys
 */
import { readFileSync, readdirSync } from 'node:fs'
import { describeType, findType, isTypeFile, searchTypeFile } from '../src/lib/typeKeys.ts'

const problems = []
const check = (name, ok, detail = '') => {
  console.log(`  ${ok ? 'OK   ' : 'FEHLER'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}`)
  if (!ok) problems.push(name)
}
const file = (hsn) => readFileSync(new URL(`../public/kba/${hsn.slice(0, 2)}.txt`, import.meta.url), 'utf8')
const look = (hsn, tsn) => searchTypeFile(file(hsn), hsn, tsn)

console.log('Echte Schlüsselnummern')
for (const [hsn, tsn, make, model, kind] of [
  ['0603', 'BQS', 'Volkswagen', 'Passat'],
  ['0603', 'CED', 'Volkswagen', 'T-Roc'],
  ['0603', 'BGU', 'Volkswagen', 'up!'],
  ['0005', 'BZU', 'BMW', '118i'],
  ['0005', 'CYC', 'Mini', 'Cooper SE'],
  ['0005', 'CTN', 'BMW Motorrad', 'R 1250 GS', 'motorcycle'],
  ['1313', 'AHN', 'Smart', 'Fortwo Coupe MHD'],
  ['1313', 'AGX', 'Mercedes-Benz', 'C 220 CDI'],
  ['1889', 'ABU', 'Opel', 'Corsa'],
  ['1889', 'ACH', 'Peugeot', '208'],
  ['1889', 'AAH', 'Citroën', 'Berlingo'],
  ['1727', 'AAM', 'Fiat', '500'],
  ['1727', 'AVP', 'Jeep', 'Compass'],
  ['8260', undefined, 'Chevrolet', 'Matiz'],
  ['1480', 'AAR', 'Tesla', 'Model 3'],
  ['7593', 'ATK', 'Cupra', 'Ateca'],
  ['1590', 'ADU', 'Jaguar', 'XE'],
  ['1590', 'AEH', 'Land Rover', 'Range Rover Evoque'],
]) {
  const key = tsn ?? file(hsn).split(`#${hsn}|`)[1].split('\n').find((l) => l.includes('|CHEVROLET MATIZ|')).slice(0, 3)
  const res = look(hsn, key)
  const m = res.match
  check(`${hsn}/${key} → ${make} ${model}`, m?.make === make && m.models[0] === model && m.kind === kind && m.registered > 0, res)
}

console.log('Ehrlichkeit')
check('Unbekannte TSN bleibt unbekannt', look('0603', '000').state === 'unknown')
check('Unbekannte HSN bleibt unbekannt', look('0699', 'ABC').state === 'unknown')
check('Gleiche TSN eines anderen Herstellers zählt nicht', look('0005', 'BQS').match?.make !== 'Volkswagen')
check('Eine fremde Seite ist nicht die Liste', !isTypeFile('<!doctype html>') && isTypeFile(file('0603')))
const shared = describeType('PSA AUTOMOBILES (F)', 'BERLINGO,PARTNER,RIFTER,D', 5)
check('Baugleich für mehrere Marken: keine raten', shared.make === undefined && shared.models.join() === 'Berlingo,Partner,Rifter', shared)
check('Platzhalter sind keine Modelle', describeType('RENAULT (F)', 'CAPTUR,CLIO,XXXX', 1).models.join() === 'Captur,Clio' && describeType('X', '-', 1).models.length === 0)

console.log('Netz')
const real = globalThis.fetch
const answer = (fn) => (globalThis.fetch = fn)
answer(async () => { throw new TypeError('offline') })
check('Ohne Netz heißt es nicht „unbekannt“', (await findType('0603', 'BQS', '/')).state === 'offline')
answer(async () => new Response('x', { status: 503 }))
check('Störung heißt es nicht „unbekannt“', (await findType('0603', 'BQS', '/')).state === 'offline')
answer(async () => new Response('', { status: 404 }))
check('Fehlende Datei heißt unbekannt', (await findType('4999', 'BQS', '/')).state === 'unknown')
let asked = ''
answer(async (url) => { asked = url; return new Response(file('0603')) })
check('Lädt nur die eine passende Datei', (await findType('0603', 'bqs000123', '/app/')).state === 'found' && asked === '/app/kba/06.txt', asked)
asked = ''
check('Zweite Nummer kommt ohne neuen Abruf aus', (await findType('0603', 'AMD', '/app/')).match?.models[0] === 'Golf' && asked === '', asked)
globalThis.fetch = real

console.log('Ganze Liste')
let all = 0, noMake = 0, noModel = 0, broken = 0
const missing = {}
for (const f of readdirSync(new URL('../public/kba/', import.meta.url))) {
  let maker = ''
  for (const line of readFileSync(new URL(`../public/kba/${f}`, import.meta.url), 'utf8').split('\n')) {
    if (line[0] === '#') maker = line.slice(6).trim()
    else if (line) {
      const [, names, n] = line.split('|')
      const m = describeType(maker, names, +n)
      all += +n
      if (!m.make) { noMake += +n; missing[maker] = (missing[maker] ?? 0) + +n }
      if (!m.models.length) noModel += +n
      if (m.models.some((x) => !x || /undefined/.test(x)) || !(+n >= 0)) broken++
    }
  }
}
console.log(`  ${all} Fahrzeuge, ohne Marke ${(noMake / all * 100).toFixed(1)} %, ohne Modell ${(noModel / all * 100).toFixed(1)} %`)
if (process.env.LIST) console.log(Object.entries(missing).sort((a, b) => b[1] - a[1]).slice(0, 40))
check('Keine kaputten Einträge', broken === 0, broken)

if (problems.length) {
  console.log(`\n${problems.length} PROBLEM(E)`)
  process.exit(1)
}
