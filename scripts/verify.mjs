/**
 * Die vollständige Absicherung in einem Lauf.
 *
 * Der Vorschau-Server wird einmal gestartet und an alle Prüfskripte
 * weitergereicht – jedes einzeln zu starten kostet je 10 Sekunden Anlauf, und
 * ein daneben laufender Hintergrund-Server stirbt in dieser Umgebung.
 *
 * Was vorher passieren muss: `npm run build`. Ohne frisches dist/ prüft der Lauf
 * einen alten Stand.
 *
 * Aufruf: npm run verify
 */
import { spawn } from 'node:child_process'
import { startPreview } from './preview-server.mjs'

/** Braucht kein Netz und keinen Server – läuft zuerst, weil es Sekunden dauert */
const PURE = [
  ['Rechenkerne', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-calc.mjs']],
  ['Kalender-Datei', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-ics.mjs']],
  ['Verkaufswert', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-value.mjs']],
  ['Historie und Verkaufsmappe', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-history.mjs']],
  ['Tankbuch, Woche, Reisen, Quiz', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-week.mjs']],
  ['Alltag, Mitteilungen, freie Dienste', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-live.mjs']],
  ['Mechaniker', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-mechanic.mjs']],
  ['Haendler-Anfrage', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-part-request.mjs']],
  ['Schluesselnummern', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-type-keys.mjs']],
  ['Beleg-Scan', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-receipt.mjs']],
  ['Fahrt und Spritpreise', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-trip.mjs']],
  ['Sicherung', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-backup.mjs']],
  ['Spracheingabe', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-voice.mjs']],
  ['Kostenrahmen', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-part-cost.mjs']],
  ['Anleitungs-Vergleich', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-guide-cost.mjs']],
  ['Rechnungspruefung', ['--experimental-strip-types', '--import', './scripts/ts-resolve.mjs', 'scripts/test-invoice.mjs']],
  ['Fahrzeugbild', ['--experimental-strip-types', 'scripts/test-vehicle-image.mjs']],
  ['Bauteilfoto', ['--experimental-strip-types', 'scripts/test-part-image.mjs']],
]

/** Über die Oberfläche – bekommt die Adresse des laufenden Servers */
const UI = [
  ['Smoke-Test', 'scripts/smoke-test.mjs'],
  ['Fahrzeugtypen', 'scripts/test-vehicles.mjs'],
  ['KI-Anbieter', 'scripts/test-ai-providers.mjs'],
  ['Werkstattsuche', 'scripts/test-workshops.mjs'],
  ['Bauteil-Suche', 'scripts/test-part-search.mjs'],
  ['Rechnung erklaeren', 'scripts/test-invoice-scan.mjs'],
  ['Historie (Oberflaeche)', 'scripts/test-history-ui.mjs'],
  ['Tankbuch bis Quiz (Oberflaeche)', 'scripts/test-week-ui.mjs'],
  ['Mechaniker (Oberflaeche)', 'scripts/test-mechanic-ui.mjs'],
  ['Haendler-Anfrage (Oberflaeche)', 'scripts/test-part-request-ui.mjs'],
  ['Sicherung (Oberflaeche)', 'scripts/test-backup-ui.mjs'],
  ['Schluesselnummern (Oberflaeche)', 'scripts/test-type-keys-ui.mjs'],
  ['Neue Version (Oberflaeche)', 'scripts/test-update-ui.mjs'],
  ['Beleg-Scan (Oberflaeche)', 'scripts/test-receipt-ui.mjs'],
  ['Fahrt und Spritpreise (Oberflaeche)', 'scripts/test-trip-ui.mjs'],
  ['Spracheingabe (Oberflaeche)', 'scripts/test-voice-input.mjs'],
]

const failed = []

function run(name, args) {
  return new Promise((resolve) => {
    console.log(`\n=== ${name} ===`)
    const child = spawn(process.execPath, args, { stdio: 'inherit' })
    child.on('exit', (code) => {
      if (code !== 0) failed.push(name)
      resolve()
    })
  })
}

for (const [name, args] of PURE) await run(name, args)

const preview = await startPreview(4173)
try {
  for (const [name, script] of UI) await run(name, [script, preview.base])
} finally {
  preview.stop()
}

console.log('\n========================================')
if (failed.length) {
  console.log(`FEHLGESCHLAGEN: ${failed.join(', ')}`)
  process.exit(1)
}
console.log(`OK – alle ${PURE.length + UI.length} Prüfungen bestanden.`)
