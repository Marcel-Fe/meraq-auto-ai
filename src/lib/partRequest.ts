import type { Vehicle } from '../types'
import { formatDate } from './format'

/** Feld 2.1 im Fahrzeugschein: vier Ziffern */
export const cleanHsn = (input: string) => input.replace(/\D/g, '').slice(0, 4)

/** Feld 2.2 im Fahrzeugschein: Dahinter stehen noch Variante und Prüfziffer, für Händler zählen nur die ersten drei Stellen */
export const cleanTsn = (input: string) => input.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 3)

/** Beide Nummern oder keine: Eine halbe Schlüsselnummer führt beim Händler zum falschen Fahrzeug */
export function typeKey(vehicle: Vehicle): { hsn: string; tsn: string } | null {
  const hsn = cleanHsn(vehicle.hsn ?? '')
  const tsn = cleanTsn(vehicle.tsn ?? '')
  // 0000 steht im Schein, wenn das Fahrzeug einzeln zugelassen wurde und es gar keine Nummer gibt
  return hsn.length === 4 && tsn.length === 3 && hsn !== '0000' && tsn !== '000' ? { hsn, tsn } : null
}

/**
 * Fertige Anfrage an Teilehändler oder Werkstatt. Enthält nur, was das Fahrzeug beschreibt –
 * Kennzeichen nie, die Fahrgestellnummer nur, wenn der Nutzer sie für diese Anfrage freigibt.
 */
export function buildPartRequest(vehicle: Vehicle, partName: string, options: { vin?: boolean } = {}): string {
  const key = typeKey(vehicle)
  const lines: [string, string | undefined][] = [
    ['Fahrzeug', [vehicle.make, vehicle.model, vehicle.variant].filter(Boolean).join(' ')],
    ['HSN / TSN', key ? `${key.hsn} / ${key.tsn}` : undefined],
    ['Baujahr', String(vehicle.year)],
    ['Erstzulassung', vehicle.firstRegistration ? formatDate(vehicle.firstRegistration) : undefined],
    ['Antrieb', `${vehicle.fuel}, ${vehicle.transmission}`],
    ['Leistung', `${vehicle.powerKw} kW (${Math.round(vehicle.powerKw * 1.36)} PS)`],
    ['Hubraum', vehicle.displacementCcm ? `${vehicle.displacementCcm} cm³` : undefined],
    ['Fahrgestellnummer', options.vin ? vehicle.vin?.trim() || undefined : undefined],
  ]
  return [
    'Guten Tag,',
    '',
    `ich suche für mein Fahrzeug: ${partName}`,
    '',
    ...lines.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`),
    '',
    'Welche Ausführung passt, was kostet sie und ab wann ist sie da?',
    '',
    'Vielen Dank',
  ].join('\n')
}
