/**
 * Sicherungsdatei: alles, was der Nutzer angelegt hat, samt Fotos und Belegen.
 * Schlüssel der KI-Anbieter gehören nie hinein. Beim Einlesen gilt die Datei als
 * fremd: Was nicht passt, wird ausgelassen, sonst hinge die App nach dem Einspielen fest.
 */

import type {
  ActivityEntry,
  ChatMessage,
  ChatThread,
  DetectedPart,
  DiagnosisEntry,
  FuelEntry,
  MaintenanceItem,
  PartScan,
  Quote,
  QuoteItem,
  Vehicle,
  VehicleDocument,
  VehicleWebImage,
} from '../types'

const APP = 'meraq-auto-ai'
/** Version der Datei selbst; der Datenbestand trägt zusätzlich seine Store-Version */
const FORMAT = 2

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
/** Darüber hinaus ergibt die Fälligkeit kein gültiges Datum mehr */
const isMonths = (v: unknown): v is number => isNum(v) && v >= 0 && v <= 1200
const isDate = (v: unknown) => isStr(v) && !Number.isNaN(+new Date(v))
const strings = (v: unknown) => Array.isArray(v) && v.every(isStr)

const isBool = (v: unknown) => typeof v === 'boolean'
const isImage = (v: unknown) => isStr(v) && /^data:image\//i.test(v)
const oneOf = (...values: string[]) => (v: unknown) => isStr(v) && values.includes(v)

/**
 * Bauplan eines Eintrags. `Required<T>` erzwingt beim Bauen, dass jedes Feld aus types.ts
 * hier steht: Ein vergessenes Feld ginge sonst beim Umzug still verloren.
 */
interface Plan<T> {
  must: (keyof T & string)[]
  fields: { [K in keyof Required<T>]: (v: unknown) => boolean }
}

/** Übernimmt nur bekannte Felder mit passendem Wert; fehlt etwas Nötiges, ist der Eintrag unlesbar */
function tidy<T>(value: unknown, { must, fields }: Plan<T>): Rec | undefined {
  if (!isRec(value)) return undefined
  const out: Rec = {}
  for (const [key, fits] of Object.entries(fields) as [string, (v: unknown) => boolean][]) {
    if (Object.hasOwn(value, key) && fits(value[key])) out[key] = value[key]
  }
  return must.every((key) => out[key] !== undefined) ? out : undefined
}
const matches = <T>(plan: Plan<T>) => (v: unknown) => tidy(v, plan) !== undefined
const listOf = <T>(plan: Plan<T>) => (v: unknown) => Array.isArray(v) && v.every(matches(plan))

const WEB_IMAGE: Plan<VehicleWebImage> = {
  must: ['dataUrl', 'title', 'pageUrl', 'author', 'license'],
  fields: {
    // Nur mitgebrachte Bilder: Eine Internetadresse würde beim Anzeigen einen fremden Server aufrufen
    dataUrl: isImage,
    title: isStr,
    pageUrl: (v) => isStr(v) && /^https:\/\/([a-z]+\.)?(wikimedia|wikipedia)\.org\//.test(v),
    articleTitle: isStr,
    articleUrl: isStr,
    author: isStr,
    license: isStr,
  },
}
const VEHICLE: Plan<Vehicle> = {
  must: ['id', 'kind', 'make', 'model', 'year', 'mileage', 'mileageUpdatedAt', 'fuel', 'transmission', 'powerKw', 'condition', 'createdAt'],
  fields: {
    id: isStr,
    kind: oneOf('car', 'motorcycle', 'truck', 'bus', 'van', 'camper'),
    make: isStr,
    model: isStr,
    variant: isStr,
    year: isNum,
    mileage: isNum,
    mileageUpdatedAt: isDate,
    vin: isStr,
    hsn: isStr,
    tsn: isStr,
    plate: isStr,
    fuel: oneOf('Diesel', 'Benzin', 'Elektro', 'Hybrid', 'Plug-in-Hybrid', 'LPG', 'CNG'),
    transmission: oneOf('Automatik', 'Schaltgetriebe'),
    powerKw: isNum,
    bodyType: isStr,
    firstRegistration: isDate,
    huDue: isDate,
    condition: oneOf('sehr gut', 'gut', 'befriedigend', 'reparaturbedürftig'),
    listPriceNew: isNum,
    photo: isImage,
    webImage: matches(WEB_IMAGE),
    webImageChecked: isBool,
    color: isStr,
    createdAt: isDate,
    displacementCcm: isNum,
    co2GramPerKm: isNum,
    consumption: isNum,
    annualKm: isNum,
    insuranceYearlyEur: isNum,
  },
}
const MAINTENANCE: Plan<MaintenanceItem> = {
  must: ['id', 'vehicleId', 'kind', 'label', 'intervalKm', 'intervalMonths'],
  fields: {
    id: isStr,
    vehicleId: isStr,
    kind: oneOf('oil', 'inspection', 'brake-fluid', 'air-filter', 'cabin-filter', 'spark-plugs', 'timing-belt', 'ac-service', 'tires', 'battery', 'hu', 'chain', 'valve-clearance', 'coolant', 'dpf', 'hv-battery'),
    label: isStr,
    intervalKm: isNum,
    intervalMonths: isMonths,
    lastDoneKm: isNum,
    lastDoneAt: isDate,
    note: isStr,
    custom: isBool,
    edited: isBool,
  },
}
const ACTIVITY: Plan<ActivityEntry> = {
  must: ['id', 'vehicleId', 'date', 'title', 'icon'],
  fields: {
    id: isStr,
    vehicleId: isStr,
    date: isDate,
    title: isStr,
    detail: isStr,
    icon: oneOf('oil', 'invoice', 'diagnosis', 'reminder', 'document', 'mileage', 'repair'),
    costEur: isNum,
    mileage: isNum,
    kind: oneOf('hu', 'oil', 'inspection', 'timing-belt', 'brakes', 'tires', 'battery', 'service', 'repair', 'other', 'note'),
    source: oneOf('user', 'receipt', 'app'),
    documentId: isStr,
    workshop: isStr,
  },
}
const DIAGNOSIS: Plan<DiagnosisEntry> = {
  must: ['id', 'vehicleId', 'date', 'code', 'title', 'severity', 'system'],
  fields: { id: isStr, vehicleId: isStr, date: isDate, code: isStr, title: isStr, severity: oneOf('info', 'warn', 'critical'), system: isStr, explanation: isStr, resolved: isBool },
}
const DOCUMENT: Plan<VehicleDocument> = {
  must: ['id', 'vehicleId', 'title', 'category', 'date'],
  fields: {
    id: isStr,
    vehicleId: isStr,
    title: isStr,
    category: oneOf('Fahrzeugschein', 'Fahrzeugbrief', 'HU-Bericht', 'Rechnung', 'Serviceheft', 'Versicherung', 'Garantie', 'Kaufvertrag', 'Sonstiges'),
    date: isDate,
    expiresAt: isDate,
    fileKey: isStr,
    mimeType: isStr,
    note: isStr,
    extracted: isStr,
  },
}
const PART: Plan<DetectedPart> = {
  must: ['label', 'x', 'y', 'fn', 'looksLike', 'confidence'],
  fields: { label: isStr, x: isNum, y: isNum, fn: isStr, looksLike: isStr, problems: strings, confidence: oneOf('sicher', 'wahrscheinlich', 'unsicher') },
}
const SCAN: Plan<PartScan> = {
  must: ['id', 'vehicleId', 'date', 'title', 'parts'],
  fields: { id: isStr, vehicleId: isStr, date: isDate, title: isStr, fileKey: isStr, parts: listOf(PART), note: isStr },
}
const QUOTE_ITEM: Plan<QuoteItem> = {
  must: ['id', 'name', 'quantity', 'laborHours', 'partsMinEur', 'partsMaxEur'],
  fields: { id: isStr, jobId: isStr, name: isStr, quantity: isNum, laborHours: isNum, partsMinEur: isNum, partsMaxEur: isNum },
}
const QUOTE: Plan<Quote> = {
  must: ['id', 'vehicleId', 'title', 'createdAt', 'hourlyRateEur', 'items'],
  fields: { id: isStr, vehicleId: isStr, title: isStr, createdAt: isDate, hourlyRateEur: isNum, items: listOf(QUOTE_ITEM) },
}
// `pending` gehört nie in eine Datei: Die Nachricht würde nach dem Einspielen ewig laden
const MESSAGE: Plan<ChatMessage> = {
  must: ['id', 'role', 'content', 'createdAt'],
  fields: { id: isStr, role: oneOf('user', 'assistant'), content: isStr, image: isImage, createdAt: isDate, pending: () => false, error: isStr },
}
const THREAD: Plan<ChatThread> = {
  must: ['id', 'title', 'createdAt', 'updatedAt', 'messages'],
  fields: { id: isStr, title: isStr, createdAt: isDate, updatedAt: isDate, messages: listOf(MESSAGE) },
}
const FUEL: Plan<FuelEntry> = {
  must: ['id', 'vehicleId', 'date', 'amount', 'unit', 'full'],
  fields: { id: isStr, vehicleId: isStr, date: isDate, amount: isNum, unit: oneOf('l', 'kWh', 'kg'), full: isBool, mileage: isNum, totalEur: isNum },
}

/** Verschachteltes wird ebenfalls auf die bekannten Felder gekürzt */
const nested = <T>(row: Rec | undefined, key: string, plan: Plan<T>) => {
  if (!row || row[key] === undefined) return row
  const value = row[key]
  return { ...row, [key]: Array.isArray(value) ? value.map((v) => tidy(v, plan)) : tidy(value, plan) }
}

const LISTS: Record<string, (row: unknown) => Rec | undefined> = {
  vehicles: (r) => nested(tidy(r, VEHICLE), 'webImage', WEB_IMAGE),
  maintenance: (r) => tidy(r, MAINTENANCE),
  activities: (r) => tidy(r, ACTIVITY),
  diagnoses: (r) => tidy(r, DIAGNOSIS),
  documents: (r) => tidy(r, DOCUMENT),
  partScans: (r) => nested(tidy(r, SCAN), 'parts', PART),
  quotes: (r) => nested(tidy(r, QUOTE), 'items', QUOTE_ITEM),
  threads: (r) => nested(tidy(r, THREAD), 'messages', MESSAGE),
  fuelEntries: (r) => tidy(r, FUEL),
}

/** Einträge, die an der Kennung des Fahrzeugs hängen */
const RECORDS: Record<string, (v: unknown) => boolean> = {
  saleFolders: (v) => isRec(v) && strings(v.photoKeys) && strings(v.hiddenEntryIds) && strings(v.documentIds) && isRec(v.show) && Object.values(v.show).every(isBool) && (v.priceEur === undefined || isNum(v.priceEur)) && [v.description, v.equipment, v.defects, v.contact].every(isStr),
  travelPlans: (v) => isRec(v) && isStr(v.from) && isStr(v.to) && isStr(v.helpPhone) && strings(v.done) && Array.isArray(v.own) && v.own.every((o) => isRec(o) && isStr(o.id) && isStr(o.label)) && (v.day === undefined || isStr(v.day)) && [v.km, v.price, v.rangeKm].every((n) => n === undefined || isNum(n)) && (v.route === undefined || isRoute(v.route)),
  guideProgress: (v) => Array.isArray(v) && v.every(isNum),
}

const isPlace = (v: unknown): v is Rec => isRec(v) && isStr(v.label) && (v.city === undefined || isStr(v.city)) && isNum(v.lat) && isNum(v.lon)
const isWeather = (v: unknown) => isRec(v) && isDate(v.at) && isNum(v.temp) && isStr(v.icon)
const isRoute = (v: unknown) =>
  isRec(v) && isPlace(v.from) && isPlace(v.to) && isNum(v.km) && isNum(v.minutes) && Array.isArray(v.line) &&
  v.line.every((p) => Array.isArray(p) && p.length === 2 && p.every(isNum)) && (v.weather === undefined || isWeather(v.weather))

export const DATA_KEYS = [...Object.keys(LISTS), ...Object.keys(RECORDS), 'activeVehicleId', 'favoriteTrips', 'everyday', 'quiz'] as const

/** Die wenigen Einstellungen, die mit umziehen */
export interface Profile {
  userName: string
  hourlyRateEur: number
  webImages: boolean
}

export interface Backup {
  exportedAt?: string
  /** Store-Version, aus der die Daten stammen */
  version: number
  data: Rec
  files: Map<string, string>
  /** Übersprungene Einträge und Dateien */
  skipped: number
  /** Belege oder Fotos, auf die verwiesen wird, die aber nicht in der Datei stecken */
  missingFiles: number
}

/** Verweise auf Fotos und Scans in der Dateiablage */
export function fileKeysOf(data: Rec): string[] {
  const list = (key: string) => (Array.isArray(data[key]) ? (data[key] as unknown[]).filter(isRec) : [])
  const folders = isRec(data.saleFolders) ? Object.values(data.saleFolders).filter(isRec) : []
  const keys = [
    ...[...list('documents'), ...list('partScans')].map((d) => d.fileKey),
    ...folders.flatMap((f) => (Array.isArray(f.photoKeys) ? (f.photoKeys as unknown[]) : [])),
  ]
  return [...new Set(keys.filter((k): k is string => isStr(k) && k !== ''))]
}

/** Als Blob in Stücken, damit das Handy nicht alle Fotos auf einmal als einen Text halten muss */
export async function createBackup(
  state: object,
  version: number,
  readFile: (key: string) => Promise<string | undefined>,
  profile: Profile,
  now = new Date(),
): Promise<{ blob: Blob; photos: number; missing: number }> {
  const all = state as Rec
  const data = Object.fromEntries(DATA_KEYS.map((k) => [k, all[k]]))
  const head = JSON.stringify({ app: APP, format: FORMAT, version, exportedAt: now.toISOString(), profile, data })
  const parts: BlobPart[] = [head.slice(0, -1), ',"files":{']
  let photos = 0
  let missing = 0
  for (const key of fileKeysOf(data)) {
    const content = await readFile(key)
    if (!content) {
      missing++
      continue
    }
    parts.push(new Blob([`${photos ? ',' : ''}${JSON.stringify(key)}:${JSON.stringify(content)}`]))
    photos++
  }
  parts.push('}}')
  return { blob: new Blob(parts, { type: 'application/json' }), photos, missing }
}

/** Nimmt Adressen heraus, die beim Antippen Programmcode ausführen könnten */
function harmless(value: unknown): unknown {
  if (isStr(value)) return /^\s*(javascript|vbscript|data:text)/i.test(value) ? '' : value
  if (Array.isArray(value)) return value.map(harmless)
  if (isRec(value)) return Object.fromEntries(Object.entries(value).filter(([k]) => k !== '__proto__').map(([k, v]) => [k, harmless(v)]))
  return value
}

const FILE_TYPE = /^data:(image\/(jpeg|png|webp|gif|heic|heif)|application\/pdf)[;,]/i

/** Liest eine Sicherung. Ein Text als Ergebnis ist die Meldung an den Nutzer */
export function parseBackup(text: string, storeVersion: number): (Backup & { profile?: Partial<Profile> }) | string {
  const foreign = 'Das ist keine Sicherung von MERAQ AUTO AI.'
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return 'Die Datei lässt sich nicht lesen. Vielleicht wurde sie nicht vollständig gespeichert.'
  }
  if (!isRec(raw)) return foreign
  // Der frühere Textexport hatte weder Kennung noch Version
  const old = raw.app === undefined && isStr(raw.exportedAt) && Array.isArray(raw.vehicles)
  if (!old && raw.app !== APP) return foreign
  const version = old ? 3 : raw.version
  if (!isNum(version)) return foreign
  if (version > storeVersion || (isNum(raw.format) && raw.format > FORMAT)) {
    return 'Die Sicherung stammt aus einer neueren Version. Schließe die App, öffne sie neu und versuche es noch einmal.'
  }
  const source = harmless(old ? raw : raw.data)
  if (!isRec(source)) return foreign

  let skipped = 0
  const data: Rec = {}
  for (const [key, read] of Object.entries(LISTS)) {
    if (!Array.isArray(source[key])) continue
    const seen = new Set<unknown>()
    data[key] = (source[key] as unknown[]).flatMap((raw) => {
      const row = read(raw)
      // Ohne sein Fahrzeug wäre ein Eintrag in der App nicht zu sehen und nicht zu löschen
      const homeless = row && 'vehicleId' in row && !(data.vehicles as Rec[] | undefined)?.some((v) => v.id === row.vehicleId)
      // Kennungen wie „constructor“ träfen beim Nachschlagen auf eingebaute Eigenschaften von JavaScript
      if (!row || row.id === '' || String(row.id) in {} || seen.has(row.id) || homeless) {
        skipped++
        return []
      }
      seen.add(row.id)
      return [row]
    })
  }
  const vehicles = (data.vehicles ?? []) as Rec[]
  if (!vehicles.length) return 'In der Datei steckt kein lesbares Fahrzeug.'
  for (const [key, valid] of Object.entries(RECORDS)) {
    if (!isRec(source[key])) continue
    const entries = Object.entries(source[key] as Rec)
    const good = entries.filter(([k, v]) => valid(v) && vehicles.some((car) => car.id === k.split('|')[0]))
    skipped += entries.length - good.length
    data[key] = Object.fromEntries(good)
  }
  data.activeVehicleId = vehicles.some((v) => v.id === source.activeVehicleId) ? source.activeVehicleId : vehicles[0].id
  if (strings(source.favoriteTrips)) data.favoriteTrips = source.favoriteTrips
  if (isRec(source.everyday)) {
    const { home, work, commute, tankLiters, weather } = source.everyday
    data.everyday = {
      ...(isPlace(home) && { home }),
      ...(isPlace(work) && { work }),
      ...(isRec(commute) && isNum(commute.km) && isNum(commute.minutes) && { commute }),
      ...(isNum(tankLiters) && { tankLiters }),
      ...(isWeather(weather) && { weather }),
    }
  }
  const quiz = source.quiz
  if (isRec(quiz) && isStr(quiz.day) && isNum(quiz.played) && isNum(quiz.right) && Array.isArray(quiz.answers) && quiz.answers.every(isNum)) data.quiz = quiz

  const files = new Map<string, string>()
  const stored = isRec(raw.files) ? raw.files : {}
  const wanted = fileKeysOf(data)
  let missingFiles = 0
  for (const key of wanted) {
    const content = Object.hasOwn(stored, key) ? stored[key] : undefined
    if (isStr(content) && FILE_TYPE.test(content)) files.set(key, content)
    else missingFiles++
  }
  const profile = isRec(raw.profile) ? raw.profile : isRec(raw.settings) ? raw.settings : undefined
  return {
    exportedAt: isDate(raw.exportedAt) ? (raw.exportedAt as string) : undefined,
    version,
    data,
    files,
    skipped,
    missingFiles,
    profile: profile && {
      userName: isStr(profile.userName) && profile.userName ? profile.userName : undefined,
      hourlyRateEur: isNum(profile.hourlyRateEur) && profile.hourlyRateEur > 0 ? profile.hourlyRateEur : undefined,
      webImages: profile.webImages !== false,
    },
  }
}
