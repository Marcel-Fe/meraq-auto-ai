import type { ActivityEntry, SaleFolder, Vehicle, VehicleDocument } from '../types'
import { DEMO_VEHICLE_ID } from '../data/demoVehicle'
import { formatDate, formatEur, formatEurCents, formatKm, formatNumber } from './format'
import { eventKindOf, receiptOf } from './history'

/**
 * Stellt zusammen, was in der Verkaufsmappe steht. Vorschau, PDF und
 * Inseratstext lesen alle dieses eine Ergebnis – was der Nutzer in der Vorschau
 * nicht sieht, kann so auch nicht im PDF landen.
 */

export const emptySaleFolder = (): SaleFolder => ({
  photoKeys: [],
  description: '',
  equipment: '',
  defects: '',
  contact: '',
  show: { plate: false, vin: false, costs: false, details: false, contact: false },
  hiddenEntryIds: [],
  documentIds: [],
})

export interface SaleHistoryLine {
  date: string
  title: string
  mileage?: string
  detail?: string
  cost?: string
  hasReceipt: boolean
}

export interface SaleContent {
  title: string
  subtitle: string
  /** Beispielfahrzeug – muss auf jeder Ausgabe erkennbar sein */
  isDemo: boolean
  price?: string
  facts: [label: string, value: string][]
  equipment: string
  description: string
  defects: string
  history: SaleHistoryLine[]
  contact?: string
}

/** Einträge, die für einen Käufer zählen: Arbeiten am Fahrzeug, keine App-Notizen */
export const saleEntries = (activities: ActivityEntry[]) =>
  activities
    .filter((a) => eventKindOf(a) !== 'note')
    .sort((a, b) => +new Date(b.date) - +new Date(a.date))

export function buildSaleContent(
  vehicle: Vehicle,
  folder: SaleFolder,
  activities: ActivityEntry[],
  documents: VehicleDocument[],
): SaleContent {
  const { show } = folder
  const facts: [string, string | undefined][] = [
    ['Erstzulassung', vehicle.firstRegistration && formatDate(vehicle.firstRegistration)],
    ['Baujahr', String(vehicle.year)],
    ['Kilometerstand', `${formatKm(vehicle.mileage)} (${formatDate(vehicle.mileageUpdatedAt)})`],
    ['Leistung', `${vehicle.powerKw} kW (${Math.round(vehicle.powerKw * 1.35962)} PS)`],
    ['Kraftstoff', vehicle.fuel],
    ['Getriebe', vehicle.transmission],
    ['Hubraum', vehicle.displacementCcm ? `${formatNumber(vehicle.displacementCcm)} cm³` : undefined],
    ['Nächste HU', vehicle.huDue && formatDate(vehicle.huDue)],
    ['Karosserie', vehicle.bodyType],
    ['Farbe', vehicle.color],
    ['Kennzeichen', show.plate ? vehicle.plate : undefined],
    ['Fahrgestellnummer', show.vin ? vehicle.vin : undefined],
  ]

  return {
    title: `${vehicle.make} ${vehicle.model}`.trim(),
    subtitle: [vehicle.variant, String(vehicle.year), formatKm(vehicle.mileage)].filter(Boolean).join(' · '),
    isDemo: vehicle.id === DEMO_VEHICLE_ID,
    price: folder.priceEur ? formatEur(folder.priceEur) : undefined,
    facts: facts.filter((f): f is [string, string] => !!f[1]),
    equipment: folder.equipment.trim(),
    description: folder.description.trim(),
    defects: folder.defects.trim(),
    history: saleEntries(activities)
      .filter((a) => !folder.hiddenEntryIds.includes(a.id))
      .map((a) => ({
        date: formatDate(a.date),
        title: a.title,
        mileage: a.mileage != null ? formatKm(a.mileage) : undefined,
        // Im Zusatz stehen oft Werkstatt und Rechnungspositionen – nur auf Wunsch
        detail: show.details
          ? [a.detail, a.workshop].filter(Boolean).join(' · ') || undefined
          : undefined,
        cost: show.costs && a.costEur != null ? formatEurCents(a.costEur) : undefined,
        hasReceipt: !!receiptOf(a, documents),
      })),
    contact: show.contact ? folder.contact.trim() || undefined : undefined,
  }
}

/** Text zum Einfügen in ein Inserat */
export function listingText(c: SaleContent): string {
  const block = (heading: string, lines: string[]) => (lines.length ? [heading, ...lines, ''] : [])
  return [
    c.isDemo ? 'BEISPIEL – kein echtes Angebot\n' : '',
    c.title,
    c.price ? `Preis: ${c.price}` : '',
    '',
    ...block('Fahrzeugdaten', c.facts.map(([label, value]) => `- ${label}: ${value}`)),
    ...block('Beschreibung', c.description ? [c.description] : []),
    ...block('Ausstattung', c.equipment ? [c.equipment] : []),
    ...block(
      'Wartung und Reparaturen',
      c.history.map(
        (h) =>
          `- ${[h.date, h.title, h.mileage, h.detail, h.cost].filter(Boolean).join(', ')}${h.hasReceipt ? ' (Beleg vorhanden)' : ''}`,
      ),
    ),
    ...block('Bekannte Mängel und Schäden', [c.defects || 'Keine Angabe']),
    ...block('Kontakt', c.contact ? [c.contact] : []),
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
