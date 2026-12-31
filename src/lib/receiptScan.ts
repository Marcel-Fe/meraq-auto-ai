import type Anthropic from '@anthropic-ai/sdk'
import type {
  ActivityEntry,
  DocumentCategory,
  FuelEntry,
  FuelUnit,
  MaintenanceItem,
  MaintenanceKind,
  Vehicle,
  VehicleDocument,
} from '../types'
import { askAiStructured, userMessage } from './ai/client'
import { SYSTEM_RECEIPT } from './ai/prompts'
import { fromDayInput, isoDay, parseAmount, parseMileage } from './entryForm'
import { unitsFor } from './fuel'
import { cleanHsn, cleanTsn } from './partRequest'
import { uid } from './format'

/**
 * Ein Foto, die App sortiert ein: Tankbeleg ins Tankbuch, Rechnung in Historie und
 * Dokumente, HU-Bericht setzt den nächsten Termin. Die KI liest nur ab. Wohin etwas
 * gehört und was daraus folgt, entscheidet dieser Code.
 */

export const RECEIPT_KINDS = ['fuel', 'workshop', 'inspection', 'registration', 'insurance', 'other'] as const
export type ReceiptKind = (typeof RECEIPT_KINDS)[number]

const MAINTENANCE: MaintenanceKind[] = [
  'oil', 'inspection', 'brake-fluid', 'air-filter', 'cabin-filter', 'spark-plugs', 'timing-belt', 'ac-service',
  'tires', 'battery', 'hu', 'chain', 'valve-clearance', 'coolant', 'dpf', 'hv-battery',
]
const UNITS: FuelUnit[] = ['l', 'kWh', 'kg']

export interface Receipt {
  kind: ReceiptKind
  title: string
  vendor?: string
  /** Tag als JJJJ-MM-TT */
  day?: string
  totalEur?: number
  mileage?: number
  amount?: number
  unit?: FuelUnit
  fuelName?: string
  /** HU fällig oder Vertragsende */
  validUntil?: string
  services: string[]
  maintenanceKinds: MaintenanceKind[]
  plate?: string
  vin?: string
  hsn?: string
  tsn?: string
  firstRegistration?: string
  displacementCcm?: number
  co2GramPerKm?: number
  note?: string
}

const text = (description: string) => ({ type: 'string', description })
const number = (description: string) => ({ type: 'number', description })

const SCHEMA = {
  type: 'object',
  properties: {
    kind: {
      type: 'string',
      enum: [...RECEIPT_KINDS, 'none'],
      description:
        'fuel = Tankbeleg oder Ladebeleg, workshop = Rechnung von Werkstatt, Reifenhändler oder Teilehandel, ' +
        'inspection = HU- oder AU-Bericht, registration = Fahrzeugschein, insurance = Kfz-Versicherung, ' +
        'other = anderer Beleg rund ums Auto (Parken, Maut, Wäsche, Steuer), none = kein Beleg oder nicht lesbar',
    },
    title: text('Kurze Bezeichnung, höchstens 60 Zeichen, ohne Datum und Betrag, z. B. "Ölwechsel und Inspektion"'),
    vendor: text('Name von Tankstelle, Werkstatt, Prüfstelle oder Versicherung'),
    date: text('Datum des Belegs im Format JJJJ-MM-TT'),
    totalGrossEur: number('Endsumme brutto in Euro. Bei gemischten Tankbelegen nur der Betrag für Kraftstoff oder Strom'),
    mileage: number('Kilometerstand laut Beleg, nur die Zahl'),
    amount: number('Nur Tank- und Ladebelege: getankte Menge'),
    unit: { type: 'string', enum: UNITS, description: 'Einheit der Menge: l, kWh oder kg' },
    fuelName: text('Nur Tankbelege: Sorte wie aufgedruckt, z. B. "Super E10" oder "Diesel"'),
    validUntil: text('HU-Bericht: nächste HU. Versicherung: Vertragsende. Format JJJJ-MM-TT, bei Monatsangabe der letzte Tag'),
    services: { type: 'array', items: { type: 'string' }, description: 'Werkstatt: Arbeiten und Teile, je sehr kurz' },
    maintenanceKinds: {
      type: 'array',
      items: { type: 'string', enum: MAINTENANCE },
      description:
        'Werkstatt: eindeutig erledigte Wartungsarten. oil = Ölwechsel, inspection = Inspektion, brake-fluid = Bremsflüssigkeit, ' +
        'air-filter = Luftfilter, cabin-filter = Innenraumfilter, spark-plugs = Zünd- oder Glühkerzen, timing-belt = Zahnriemen, ' +
        'ac-service = Klimaservice, tires = neue Reifen, battery = Starterbatterie, hu = Hauptuntersuchung, chain = Antriebskette, ' +
        'valve-clearance = Ventilspiel, coolant = Kühlmittel, dpf = Partikelfilter, hv-battery = Hochvoltbatterie. Im Zweifel weglassen.',
    },
    plate: text('Kennzeichen des Fahrzeugs, wenn es auf dem Beleg steht'),
    vin: text('Nur Fahrzeugschein: Feld E, 17 Stellen'),
    hsn: text('Nur Fahrzeugschein: Feld 2.1, vier Ziffern'),
    tsn: text('Nur Fahrzeugschein: erste drei Stellen aus Feld 2.2'),
    firstRegistration: text('Nur Fahrzeugschein: Feld B, JJJJ-MM-TT'),
    displacementCcm: number('Nur Fahrzeugschein: Feld P.1'),
    co2GramPerKm: number('Nur Fahrzeugschein: Feld V.7'),
    note: text('Was unklar oder nicht lesbar war. Sonst weglassen'),
  },
  required: ['kind', 'title'],
} as unknown as Anthropic.Tool.InputSchema

export async function scanReceipt(image: string, signal?: AbortSignal): Promise<Receipt | string> {
  const answer = await askAiStructured<Record<string, unknown>>({
    system: SYSTEM_RECEIPT,
    messages: [userMessage('Lies diesen Beleg aus und bestimme, was es ist.', image)],
    toolName: 'beleg_einsortieren',
    toolDescription: 'Erkennt die Art eines Belegs rund ums Auto und liest die Angaben für die Ablage aus.',
    schema: SCHEMA,
    signal,
  })
  return cleanReceipt(answer)
}

const inRange = (v: unknown, max: number) => {
  const n = Number(v)
  return v != null && v !== '' && Number.isFinite(n) && n > 0 && n < max ? n : undefined
}
const line = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)

/** Was die KI liefert, wird geprüft, bevor es ein Formular füllt. Ein String ist eine Meldung für den Nutzer */
export function cleanReceipt(raw: Record<string, unknown>, now = new Date()): Receipt | string {
  const kind = RECEIPT_KINDS.find((k) => k === raw.kind)
  if (!kind) return line(raw.note, 200) ?? 'Darauf war kein Beleg zu erkennen. Fotografiere ihn ganz, flach und bei gutem Licht.'
  const day = (v: unknown) => isoDay(line(v, 30)) || undefined
  const date = day(raw.date)
  const round = (n?: number) => (n == null ? undefined : Math.round(n * 100) / 100)
  const vin = line(raw.vin, 30)?.replace(/\s/g, '').toUpperCase()
  const list = (v: unknown) => (Array.isArray(v) ? v : [])
  return {
    kind,
    title: line(raw.title, 60) ?? KIND_TEXT[kind].name,
    vendor: line(raw.vendor, 80),
    // Ein Beleg aus der Zukunft ist ein Lesefehler
    day: date && +new Date(date) <= +now ? date : undefined,
    totalEur: round(inRange(raw.totalGrossEur, 200_000)),
    // „45.321 km“ kommt manchmal als Kommazahl an, dann lieber leer als falsch
    mileage: Number.isInteger(Number(raw.mileage)) ? inRange(raw.mileage, 3_000_000) : undefined,
    amount: round(inRange(raw.amount, 2_000)),
    unit: UNITS.find((u) => u === raw.unit),
    fuelName: line(raw.fuelName, 40),
    validUntil: day(raw.validUntil),
    services: list(raw.services).flatMap((s) => line(s, 80) ?? []).slice(0, 12),
    maintenanceKinds: MAINTENANCE.filter((k) => list(raw.maintenanceKinds).includes(k)),
    plate: line(raw.plate, 15)?.toUpperCase(),
    vin: vin?.length === 17 ? vin : undefined,
    hsn: line(raw.hsn, 10) ? cleanHsn(String(raw.hsn)) : undefined,
    tsn: line(raw.tsn, 20) ? cleanTsn(String(raw.tsn)) : undefined,
    firstRegistration: day(raw.firstRegistration),
    displacementCcm: inRange(raw.displacementCcm, 30_000),
    co2GramPerKm: inRange(raw.co2GramPerKm, 2_000),
    note: line(raw.note, 200),
  }
}

export const KIND_TEXT: Record<ReceiptKind, { name: string; target: string }> = {
  fuel: { name: 'Tankbeleg', target: 'Tankbuch' },
  workshop: { name: 'Rechnung', target: 'Historie und Dokumente' },
  inspection: { name: 'HU-Bericht', target: 'Historie und Dokumente' },
  registration: { name: 'Fahrzeugschein', target: 'Fahrzeug und Dokumente' },
  insurance: { name: 'Versicherung', target: 'Dokumente' },
  other: { name: 'Sonstiger Beleg', target: 'Historie und Dokumente' },
}

const CATEGORY: Partial<Record<ReceiptKind, DocumentCategory>> = {
  workshop: 'Rechnung',
  inspection: 'HU-Bericht',
  registration: 'Fahrzeugschein',
  insurance: 'Versicherung',
  other: 'Sonstiges',
}

const plain = (plate?: string) => plate?.replace(/[^A-ZÄÖÜ0-9]/gi, '').toUpperCase()

/** Steht das Kennzeichen eines anderen eigenen Fahrzeugs auf dem Beleg, gehört er dorthin */
export function vehicleFor(receipt: Receipt, vehicles: Vehicle[], active: Vehicle): Vehicle {
  const hit = (v: Vehicle) =>
    (!!receipt.vin && v.vin?.trim() === receipt.vin) || (!!receipt.plate && !!v.plate && plain(v.plate) === plain(receipt.plate))
  return hit(active) ? active : (vehicles.find(hit) ?? active)
}

/** Angaben zum Prüfen, alle als Text wie in den Eingabefeldern */
export interface ReceiptDraft {
  kind: ReceiptKind
  title: string
  vendor: string
  day: string
  total: string
  mileage: string
  amount: string
  unit: FuelUnit
  full: boolean
  validUntil: string
  maintenanceIds: string[]
}

const german = (n?: number) => (n == null ? '' : String(n).replace('.', ','))

export function draftFrom(receipt: Receipt, vehicle: Vehicle, maintenance: MaintenanceItem[], tankLiters?: number, now = new Date()): ReceiptDraft {
  const units = unitsFor(vehicle)
  return {
    kind: receipt.kind,
    title: receipt.title,
    vendor: receipt.vendor ?? '',
    day: receipt.day ?? isoDay(now.toISOString()),
    total: german(receipt.totalEur),
    mileage: german(receipt.mileage),
    amount: german(receipt.amount),
    unit: units.find((u) => u === receipt.unit) ?? units[0],
    // Ohne Tankgröße gilt wie im Tankbuch „voll“, das ist der häufigste Fall
    full: !tankLiters || !receipt.amount || receipt.amount >= tankLiters * 0.7,
    validUntil: receipt.validUntil ?? '',
    maintenanceIds: maintenance
      .filter((m) => receipt.maintenanceKinds.includes(m.kind) || (receipt.kind === 'inspection' && m.kind === 'hu'))
      .map((m) => m.id),
  }
}

/** Ein Tankbeleg für das falsche Auto soll auffallen, bevor er den Verbrauch verfälscht */
export function fuelMismatch(receipt: Receipt, vehicle: Vehicle): string | undefined {
  if (receipt.kind !== 'fuel') return undefined
  if (receipt.unit && !unitsFor(vehicle).includes(receipt.unit)) return `Auf dem Beleg stehen ${receipt.unit}, das passt nicht zu ${vehicle.fuel}.`
  const name = receipt.fuelName?.toLowerCase() ?? ''
  const diesel = /diesel/.test(name)
  const petrol = /super|benzin|e10|e5/.test(name) && !diesel
  if ((diesel && ['Benzin', 'LPG', 'CNG'].includes(vehicle.fuel)) || (petrol && vehicle.fuel === 'Diesel'))
    return `Auf dem Beleg steht „${receipt.fuelName}“, Dein ${vehicle.model} fährt mit ${vehicle.fuel}.`
  return undefined
}

/** Leere Fahrzeugfelder füllen; was schon eingetragen ist, bleibt */
export function vehicleGaps(receipt: Receipt, vehicle: Vehicle): Partial<Vehicle> {
  if (receipt.kind !== 'registration') return {}
  const { vin, hsn, tsn, plate, firstRegistration, displacementCcm, co2GramPerKm } = receipt
  const found: Partial<Vehicle> = { vin, hsn, tsn, plate, firstRegistration, displacementCcm, co2GramPerKm }
  return Object.fromEntries(Object.entries(found).filter(([k, v]) => v && !vehicle[k as keyof Vehicle]))
}

export interface Filing {
  vehicleId: string
  fuel?: FuelEntry
  document?: VehicleDocument
  activity?: ActivityEntry
  vehiclePatch: Partial<Vehicle>
  maintenance: { id: string; patch: Partial<MaintenanceItem> }[]
}

/** Übersetzt die geprüften Angaben in Einträge. Ein String sagt, was noch fehlt */
export function fileAs(draft: ReceiptDraft, receipt: Receipt, vehicle: Vehicle, fileKey?: string, now = new Date()): Filing | string {
  if (!draft.day || +new Date(draft.day) > +now) return 'Bitte das Datum prüfen.'
  const date = fromDayInput(draft.day)
  const mileage = parseMileage(draft.mileage)
  const costEur = parseAmount(draft.total)

  if (draft.kind === 'fuel') {
    const amount = parseAmount(draft.amount)
    if (!amount) return 'Bitte die getankte Menge eintragen.'
    return {
      vehicleId: vehicle.id,
      fuel: { id: uid(), vehicleId: vehicle.id, date, amount, unit: draft.unit, full: draft.full, mileage, totalEur: costEur },
      vehiclePatch: {},
      maintenance: [],
    }
  }

  const title = draft.title.trim() || KIND_TEXT[draft.kind].name
  const until = draft.validUntil ? fromDayInput(draft.validUntil) : undefined
  const document: VehicleDocument = {
    id: uid(),
    vehicleId: vehicle.id,
    title,
    category: CATEGORY[draft.kind] ?? 'Sonstiges',
    date,
    expiresAt: until,
    fileKey,
    mimeType: fileKey ? 'image/jpeg' : undefined,
  }
  const event = draft.kind === 'workshop' || draft.kind === 'inspection' || (draft.kind === 'other' && !!costEur)
  return {
    vehicleId: vehicle.id,
    document,
    activity: event
      ? {
          id: uid(),
          vehicleId: vehicle.id,
          date,
          title,
          detail: receipt.services.join(', ') || undefined,
          workshop: draft.vendor.trim() || undefined,
          icon: 'invoice',
          kind: draft.kind === 'inspection' ? 'hu' : draft.kind === 'other' ? 'other' : undefined,
          source: 'receipt',
          documentId: document.id,
          costEur,
          mileage,
        }
      : undefined,
    vehiclePatch: {
      ...(draft.kind === 'registration' && vehicleGaps(receipt, vehicle)),
      ...(draft.kind === 'inspection' && until && !(vehicle.huDue && +new Date(vehicle.huDue) > +new Date(until)) && { huDue: until }),
    },
    maintenance: event
      ? draft.maintenanceIds.map((id) => ({ id, patch: { lastDoneAt: date, ...(mileage != null && { lastDoneKm: mileage }) } }))
      : [],
  }
}

/** Derselbe Beleg zweimal fotografiert ist der häufigste Fehler */
export function alreadyFiled(filing: Filing, fuel: FuelEntry[], activities: ActivityEntry[]): boolean {
  const same = (a: string, b: string) => isoDay(a) === isoDay(b)
  const { fuel: f, activity: a } = filing
  if (f) return fuel.some((x) => x.vehicleId === f.vehicleId && same(x.date, f.date) && x.amount === f.amount)
  return !!a?.costEur && activities.some((x) => x.vehicleId === a.vehicleId && same(x.date, a.date) && x.costEur === a.costEur)
}
