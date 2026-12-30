import type {
  ActivityEntry,
  EventKind,
  MaintenanceKind,
  VehicleDocument,
} from '../types'

/**
 * Das Fahrzeuggedächtnis: ordnet den Verlauf nach Art der Arbeit, macht ihn
 * durchsuchbar und sagt zu jedem Eintrag, woher er stammt.
 *
 * Es gibt bewusst keine zweite Liste neben den Aktivitäten. Kosten, Vergleich und
 * Verkaufs-Check rechnen alle mit `ActivityEntry` – zwei Bestände liefen auseinander.
 */

export const EVENT_LABELS: Record<EventKind, string> = {
  hu: 'HU / AU',
  oil: 'Ölwechsel',
  inspection: 'Inspektion',
  'timing-belt': 'Zahnriemen / Steuerkette',
  brakes: 'Bremsen',
  tires: 'Reifen',
  battery: 'Batterie',
  service: 'Sonstige Wartung',
  repair: 'Reparatur',
  other: 'Sonstiges',
  note: 'Notiz der App',
}

/** Zur Auswahl beim Eintragen. `note` legt nur die App selbst an. */
export const SELECTABLE_KINDS = (Object.keys(EVENT_LABELS) as EventKind[]).filter((k) => k !== 'note')

export type HistoryFilter = 'all' | 'service' | 'repair' | 'hu' | 'tires' | 'receipt'

export const FILTERS: { value: HistoryFilter; label: string }[] = [
  { value: 'all', label: 'Alle' },
  { value: 'service', label: 'Wartung' },
  { value: 'repair', label: 'Reparatur' },
  { value: 'hu', label: 'HU / AU' },
  { value: 'tires', label: 'Reifen' },
  { value: 'receipt', label: 'Mit Beleg' },
]

const FILTER_KINDS: Record<Exclude<HistoryFilter, 'all' | 'receipt'>, EventKind[]> = {
  service: ['oil', 'inspection', 'timing-belt', 'battery', 'service'],
  repair: ['repair', 'brakes'],
  hu: ['hu'],
  tires: ['tires'],
}

const MAINTENANCE_EVENT: Partial<Record<MaintenanceKind, EventKind>> = {
  oil: 'oil',
  inspection: 'inspection',
  'timing-belt': 'timing-belt',
  tires: 'tires',
  battery: 'battery',
  hu: 'hu',
}

export const eventKindOfMaintenance = (kind: MaintenanceKind): EventKind =>
  MAINTENANCE_EVENT[kind] ?? 'service'

/**
 * Reihenfolge zählt: „Bremsflüssigkeit" ist Wartung und darf nicht bei den
 * Bremsen landen, „HU" nur als eigenes Großwort (sonst träfe es „Schuh").
 */
const KEYWORDS: [RegExp, EventKind][] = [
  [/(^|[^A-Za-zÄÖÜäöüß])(HU|AU|TÜV)(?![A-Za-zÄÖÜäöüß])|[Hh]auptuntersuchung|[Aa]bgasuntersuchung/, 'hu'],
  [/zahnriemen|steuerkette/i, 'timing-belt'],
  [/bremsflüssigkeit|luftfilter|innenraumfilter|pollenfilter|zündkerze|glühkerze|klimaservice|kühlmittel/i, 'service'],
  [/ölwechsel|ölservice|motoröl/i, 'oil'],
  [/inspektion/i, 'inspection'],
  [/brems/i, 'brakes'],
  [/reifen|radwechsel/i, 'tires'],
  [/batterie/i, 'battery'],
]

const kindFromText = (text: string) => KEYWORDS.find(([re]) => re.test(text))?.[1]

export function eventKindOf(entry: ActivityEntry): EventKind {
  if (entry.kind) return entry.kind
  if (['mileage', 'document', 'diagnosis', 'reminder'].includes(entry.icon)) return 'note'
  // Der Titel nennt die Hauptarbeit, der Zusatz oft nur Beiwerk
  const byText = kindFromText(entry.title) ?? kindFromText(entry.detail ?? '')
  if (byText) return byText
  if (entry.icon === 'oil') return 'oil'
  return entry.icon === 'repair' ? 'repair' : 'other'
}

export function filterHistory(
  entries: ActivityEntry[],
  filter: HistoryFilter,
  query = '',
): ActivityEntry[] {
  const words = query.toLocaleLowerCase('de-DE').split(/\s+/).filter(Boolean)
  return entries.filter((e) => {
    const kind = eventKindOf(e)
    if (filter === 'receipt' && !e.documentId) return false
    if (filter !== 'all' && filter !== 'receipt' && !FILTER_KINDS[filter].includes(kind)) return false
    if (!words.length) return true
    const text = [
      e.title,
      e.detail,
      e.workshop,
      EVENT_LABELS[kind],
      e.mileage != null ? `${e.mileage} ${e.mileage.toLocaleString('de-DE')}` : '',
      new Date(e.date).getFullYear(),
    ]
      .join(' ')
      .toLocaleLowerCase('de-DE')
    return words.every((w) => text.includes(w))
  })
}

/** Neueste zuerst, nach Jahr gebündelt */
export function groupByYear(entries: ActivityEntry[]): { year: number; entries: ActivityEntry[] }[] {
  const groups = new Map<number, ActivityEntry[]>()
  for (const e of [...entries].sort((a, b) => +new Date(b.date) - +new Date(a.date))) {
    const year = new Date(e.date).getFullYear()
    groups.set(year, [...(groups.get(year) ?? []), e])
  }
  return [...groups].map(([year, list]) => ({ year, entries: list }))
}

/** Herkunft in Alltagssprache. Unbekanntes wird als unbekannt benannt. */
export function sourceLabel(entry: ActivityEntry): string {
  switch (entry.source) {
    case 'user':
      return 'Von Dir eingetragen'
    case 'receipt':
      return 'Vom Beleg gelesen, von Dir übernommen'
    case 'app':
      return 'In der App abgehakt'
    default:
      return 'Herkunft nicht vermerkt'
  }
}

export const receiptOf = (entry: ActivityEntry, documents: VehicleDocument[]) =>
  entry.documentId ? documents.find((d) => d.id === entry.documentId) : undefined

/** Passendes Symbol, damit Startseite und Verlauf neue Einträge richtig zeigen */
export function iconForKind(kind: EventKind): ActivityEntry['icon'] {
  if (kind === 'oil') return 'oil'
  return kind === 'other' ? 'invoice' : 'repair'
}

/** Was am Formular nicht stimmt – leer heißt: speicherbar */
export function entryProblem(
  draft: { title: string; day: string },
  now = new Date(),
): string | undefined {
  if (!draft.title.trim()) return 'Bitte eintragen, was gemacht wurde.'
  const date = new Date(draft.day)
  if (!draft.day || Number.isNaN(date.getTime())) return 'Bitte ein gültiges Datum wählen.'
  if (date.getTime() > now.getTime()) {
    return 'Das Datum liegt in der Zukunft. Hier steht nur, was schon erledigt ist.'
  }
  return undefined
}

/** Letzter Eintrag je wichtiger Arbeit; `entry` fehlt, wenn dazu nichts bekannt ist */
export function latestByKind(activities: ActivityEntry[]) {
  return (['hu', 'inspection', 'oil', 'brakes', 'tires', 'battery'] as const)
    .map((kind) => ({
      kind,
      label: EVENT_LABELS[kind],
      entry: activities
        .filter((a) => eventKindOf(a) === kind)
        .reduce<ActivityEntry | undefined>((best, a) => (!best || +new Date(a.date) > +new Date(best.date) ? a : best), undefined),
    }))
}
