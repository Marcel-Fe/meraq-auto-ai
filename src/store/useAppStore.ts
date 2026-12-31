import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useShallow } from 'zustand/react/shallow'
import type {
  ActivityEntry,
  ChatThread,
  DiagnosisEntry,
  Everyday,
  FuelEntry,
  MaintenanceItem,
  PartScan,
  Quote,
  QuizState,
  QuoteItem,
  SaleFolder,
  TravelPlan,
  Vehicle,
  VehicleDocument,
  WorkshopSearch,
} from '../types'
import { demoActivities, demoDiagnoses, demoVehicle } from '../data/demoVehicle'
import { defaultMaintenance } from '../lib/maintenance'
import { fileKeysOf, type Profile } from '../lib/backup'
import { deleteFile } from '../lib/fileStore'
import { todayIso, uid } from '../lib/format'
import { eventKindOfMaintenance } from '../lib/history'
import { emptySaleFolder } from '../lib/saleFolder'
import { emptyTravelPlan } from '../lib/travel'
import type { Filing } from '../lib/receiptScan'

export type AiModel = 'claude-sonnet-5' | 'claude-opus-5' | 'claude-haiku-4-5-20251001'

/** Google ist der kostenlose Weg, Anthropic der für die beste Qualität */
export type AiProvider = 'google' | 'anthropic'

interface Settings {
  provider: AiProvider
  /** Anthropic-Schlüssel (beginnt mit sk-ant-) */
  apiKey: string
  model: AiModel
  /** Schlüssel aus Google AI Studio – kostenlos, ohne Kreditkarte */
  googleApiKey: string
  /** Modellname bei Google, z. B. gemini-flash-latest */
  googleModel: string
  userName: string
  hourlyRateEur: number
  onboardingDone: boolean
  /** Darf die App ein frei lizenziertes Fahrzeugfoto aus dem Netz holen? */
  webImages: boolean
  /** Wann zuletzt eine Sicherung gespeichert wurde */
  lastBackupAt?: string
  /** Fotos, die nach dem Einspielen einer Sicherung übrig sind; `sweepFiles` räumt sie weg */
  staleFiles?: string[]
  /** Eigener kostenloser Schlüssel für echte Spritpreise (Tankerkönig) */
  fuelKey?: string
  /** Tankt Super E10 statt E5 */
  e10?: boolean
}

interface AppState {
  vehicles: Vehicle[]
  activeVehicleId: string | null
  maintenance: MaintenanceItem[]
  activities: ActivityEntry[]
  diagnoses: DiagnosisEntry[]
  documents: VehicleDocument[]
  partScans: PartScan[]
  quotes: Quote[]
  threads: ChatThread[]
  activeThreadId: string | null
  /** Letzte Werkstattsuche – der Kartendienst ist zeitweise überlastet, dann steht wenigstens das da */
  workshopSearch: WorkshopSearch | null
  /**
   * Abgehakte Schritte je Fahrzeug und Anleitung, Schlüssel aus `guideKey()`.
   * Gehört in den Store, weil die Arbeit am Fahrzeug länger dauert als eine
   * Sitzung: Wer unter dem Auto liegt und die App wegwischt, will nicht wieder
   * bei Schritt 1 anfangen.
   */
  guideProgress: Record<string, number[]>
  /** Verkaufsmappe je Fahrzeug */
  saleFolders: Record<string, SaleFolder>
  fuelEntries: FuelEntry[]
  travelPlans: Record<string, TravelPlan>
  favoriteTrips: string[]
  everyday: Everyday
  quiz: QuizState
  settings: Settings

  // Fahrzeuge
  addVehicle: (v: Omit<Vehicle, 'id' | 'createdAt' | 'mileageUpdatedAt'>) => string
  updateVehicle: (id: string, patch: Partial<Vehicle>) => void
  removeVehicle: (id: string) => void
  setActiveVehicle: (id: string) => void
  setMileage: (id: string, mileage: number) => void

  // Wartung
  /** `detail` überschreibt den Zusatz im Verlauf – z. B. „selbst erledigt nach Anleitung" */
  completeMaintenance: (itemId: string, detail?: string) => void
  updateMaintenance: (itemId: string, patch: Partial<MaintenanceItem>) => void
  addMaintenance: (item: Omit<MaintenanceItem, 'id' | 'custom'>) => void
  removeMaintenance: (itemId: string) => void

  // Aktivitäten
  addActivity: (a: Omit<ActivityEntry, 'id'>) => void
  updateActivity: (id: string, patch: Partial<ActivityEntry>) => void
  removeActivity: (id: string) => void
  /** Macht `removeActivity` rückgängig – der Eintrag kommt samt Id zurück */
  restoreActivity: (entry: ActivityEntry) => void

  // Tank- und Ladebuch
  /** Speichert neu oder ersetzt den Eintrag mit derselben Id (auch für „Rückgängig") */
  saveFuel: (entry: FuelEntry) => void
  removeFuel: (id: string) => void

  /** Legt einen gescannten Beleg mit allen Folgen ab und gibt zurück, wie sich das zurücknehmen lässt */
  fileReceipt: (filing: Filing) => () => void

  // Reisen und Quiz
  updateEveryday: (patch: Partial<Everyday>) => void
  updateTravelPlan: (vehicleId: string, patch: Partial<TravelPlan>) => void
  toggleFavoriteTrip: (id: string) => void
  answerQuiz: (day: string, answer: number, right: boolean) => void

  // Verkaufsmappe
  updateSaleFolder: (vehicleId: string, patch: Partial<SaleFolder>) => void

  // Anleitungen
  toggleGuideStep: (vehicleId: string, guideId: string, step: number) => void
  resetGuideProgress: (vehicleId: string, guideId: string) => void

  // Diagnose
  addDiagnosis: (d: Omit<DiagnosisEntry, 'id'>) => string
  updateDiagnosis: (id: string, patch: Partial<DiagnosisEntry>) => void
  removeDiagnosis: (id: string) => void

  // Dokumente
  /** `log: false`, wenn das Dokument nur Beleg eines Eintrags ist – sonst stünde es doppelt im Verlauf */
  addDocument: (d: Omit<VehicleDocument, 'id'>, options?: { log?: boolean }) => string
  updateDocument: (id: string, patch: Partial<VehicleDocument>) => void
  removeDocument: (id: string) => void
  /** Nimmt ein Löschen zurück, samt der Verweise aus Historie und Verkaufsmappe */
  restoreDocument: (doc: VehicleDocument, activityIds: string[], inSaleFolder: boolean) => void

  // Gemerkte Foto-Analysen aus dem Teilefinder
  addPartScan: (scan: Omit<PartScan, 'id'>) => string
  removePartScan: (id: string) => void

  // Kostenvoranschläge
  createQuote: (vehicleId: string, hourlyRateEur: number) => string
  addQuoteItem: (quoteId: string, item: Omit<QuoteItem, 'id'>) => void
  updateQuoteItem: (quoteId: string, itemId: string, patch: Partial<QuoteItem>) => void
  removeQuoteItem: (quoteId: string, itemId: string) => void
  updateQuote: (quoteId: string, patch: Partial<Quote>) => void
  removeQuote: (quoteId: string) => void

  // Chat
  newThread: () => string
  setActiveThread: (id: string) => void
  removeThread: (id: string) => void
  restoreThread: (thread: ChatThread, index: number, active: boolean) => void
  appendMessage: (threadId: string, msg: ChatThread['messages'][number]) => void
  patchMessage: (threadId: string, msgId: string, patch: Partial<ChatThread['messages'][number]>) => void

  // Werkstattsuche
  setWorkshopSearch: (search: WorkshopSearch | null) => void

  // Einstellungen
  updateSettings: (patch: Partial<Settings>) => void
  resetAll: () => void
  /** Ersetzt den ganzen Bestand durch eine Sicherung. Schlüssel und Bildersuche bleiben, wie sie auf diesem Gerät sind */
  restoreBackup: (data: object, version: number, profile?: Partial<Profile>) => void
}

function seedState() {
  return {
    vehicles: [demoVehicle],
    activeVehicleId: demoVehicle.id,
    maintenance: defaultMaintenance(demoVehicle),
    activities: demoActivities(demoVehicle.id),
    diagnoses: demoDiagnoses(demoVehicle.id),
    documents: [] as VehicleDocument[],
    partScans: [] as PartScan[],
    quotes: [] as Quote[],
    threads: [] as ChatThread[],
    activeThreadId: null,
    workshopSearch: null as WorkshopSearch | null,
    guideProgress: {} as Record<string, number[]>,
    saleFolders: {} as Record<string, SaleFolder>,
    fuelEntries: [] as FuelEntry[],
    travelPlans: {} as Record<string, TravelPlan>,
    favoriteTrips: [] as string[],
    everyday: {} as Everyday,
    quiz: { day: '', answers: [], played: 0, right: 0 } as QuizState,
  }
}

/** Der Fortschritt hängt am Fahrzeug: derselbe Ölwechsel am Zweitwagen fängt neu an */
const guideKey = (vehicleId: string, guideId: string) => `${vehicleId}|${guideId}`

/**
 * Baut den Wartungsplan für ein Fahrzeug neu auf und übernimmt dabei, was der
 * Nutzer bereits erledigt hat – erkannt an der Wartungsart bzw. der Bezeichnung.
 *
 * Selbst angelegte Positionen bleiben unangetastet, selbst angepasste Intervalle
 * behalten Vorrang: Der Neuaufbau soll den Plan an das Fahrzeug anpassen, nicht
 * die Arbeit des Nutzers löschen.
 */
function mergeMaintenance(existing: MaintenanceItem[], vehicle: Vehicle): MaintenanceItem[] {
  const own = existing.filter((m) => m.custom)
  const standard = existing.filter((m) => !m.custom)

  const rebuilt = defaultMaintenance(vehicle).map((fresh) => {
    const previous =
      standard.find((m) => m.kind === fresh.kind && m.label === fresh.label) ??
      standard.find((m) => m.kind === fresh.kind)
    if (!previous) return fresh
    return {
      ...fresh,
      lastDoneKm: previous.lastDoneKm ?? fresh.lastDoneKm,
      lastDoneAt: previous.lastDoneAt ?? fresh.lastDoneAt,
      note: previous.note,
      intervalKm: previous.edited ? previous.intervalKm : fresh.intervalKm,
      intervalMonths: previous.edited ? previous.intervalMonths : fresh.intervalMonths,
      edited: previous.edited,
    }
  })

  return [...rebuilt, ...own]
}

const defaultSettings: Settings = {
  // Vorgabe ist der kostenlose Weg – niemand soll für einen ersten Eindruck zahlen müssen
  provider: 'google',
  apiKey: '',
  model: 'claude-sonnet-5',
  googleApiKey: '',
  googleModel: 'gemini-flash-latest',
  userName: '',
  hourlyRateEur: 110,
  onboardingDone: false,
  webImages: true,
}

/** Steigt mit jeder Änderung am gespeicherten Aufbau, siehe migrateState */
export const STORE_VERSION = 11

function migrateState(persisted: unknown, from: number): AppState {
  let state = persisted as AppState
  if (!state?.vehicles) return state

  // v1 → v2: der Wartungsplan hängt jetzt am Fahrzeug (Motorrad, Lkw, Elektro …)
  // und wird für alle bestehenden Fahrzeuge neu aufgebaut. Erledigte Stände bleiben.
  if (from < 2) {
    state = {
      ...state,
      maintenance: state.vehicles.flatMap((v) =>
        mergeMaintenance((state.maintenance ?? []).filter((m) => m.vehicleId === v.id), v),
      ),
    }
  }

  // v2 → v3: Kostenvoranschläge kamen dazu
  if (from < 3) {
    state = { ...state, quotes: state.quotes ?? [] }
  }

  // v3 → v4: Wartungspositionen sind anpassbar. Bestehende Positionen stammen
  // alle aus dem Standardplan – sie gelten deshalb als weder selbst angelegt
  // noch angepasst, damit ein späterer Neuaufbau sie aktualisieren darf.
  if (from < 4) {
    state = {
      ...state,
      maintenance: (state.maintenance ?? []).map((m) => ({
        ...m,
        custom: m.custom ?? false,
        edited: m.edited ?? false,
      })),
    }
  }

  // v4 → v5: gemerkte Foto-Analysen aus dem Teilefinder kamen dazu
  if (from < 5) {
    state = { ...state, partScans: state.partScans ?? [] }
  }

  // v5 → v6: Fahrzeugbilder aus freien Quellen. Bestandsnutzer bekommen die
  // Funktion aktiv, können sie aber in den Einstellungen abschalten.
  if (from < 6) {
    state = {
      ...state,
      settings: { ...state.settings, webImages: state.settings?.webImages ?? true },
    }
  }

  // v6 → v7: Die KI läuft jetzt wahlweise über Google (kostenlos) oder Anthropic.
  // Wer schon einen Anthropic-Schlüssel hinterlegt hat, bleibt dort – ein stiller
  // Anbieterwechsel würde einen laufenden Assistenten unbrauchbar machen.
  if (from < 7) {
    const s = state.settings ?? defaultSettings
    state = {
      ...state,
      settings: {
        ...defaultSettings,
        ...s,
        provider: s.apiKey?.trim() ? 'anthropic' : 'google',
        googleApiKey: s.googleApiKey ?? '',
        googleModel: s.googleModel ?? defaultSettings.googleModel,
      },
    }
  }

  // v7 → v8: Die Werkstattsuche merkt sich ihr letztes Ergebnis
  if (from < 8) {
    state = { ...state, workshopSearch: state.workshopSearch ?? null }
  }

  // v8 → v9: Anleitungen merken sich die abgehakten Schritte
  if (from < 9) {
    state = { ...state, guideProgress: state.guideProgress ?? {} }
  }

  // v9 → v10: Fahrzeughistorie, Verkaufsmappe, Tankbuch, Reisen und Quiz. Alte Verlaufseinträge bleiben
  // unverändert: Ihre Herkunft ist nicht bekannt und wird nicht nachträglich erfunden.
  if (from < 10) {
    const fresh = seedState()
    state = {
      ...state,
      saleFolders: state.saleFolders ?? fresh.saleFolders,
      fuelEntries: state.fuelEntries ?? fresh.fuelEntries,
      travelPlans: state.travelPlans ?? fresh.travelPlans,
      favoriteTrips: state.favoriteTrips ?? fresh.favoriteTrips,
      quiz: state.quiz ?? fresh.quiz,
    }
  }

  // v10 → v11: Zuhause, Arbeitsweg und Tankgröße für die Startseite
  if (from < 11) {
    state = { ...state, everyday: state.everyday ?? {} }
  }

  return state
}

/** Nimmt nur zurück, was seitdem niemand geändert hat. Spätere Einträge bleiben */
function takeBack<T extends object>(now: T, before?: T, after?: T): T {
  if (!before || !after) return now
  const out = { ...now }
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof T>)
    if (before[key] !== after[key] && now[key] === after[key]) out[key] = before[key]
  return out
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...seedState(),
      settings: defaultSettings,

      addVehicle: (v) => {
        const vehicle: Vehicle = {
          ...v,
          id: uid(),
          createdAt: todayIso(),
          mileageUpdatedAt: todayIso(),
        }
        set((s) => ({
          vehicles: [...s.vehicles, vehicle],
          activeVehicleId: vehicle.id,
          maintenance: [...s.maintenance, ...defaultMaintenance(vehicle)],
        }))
        return vehicle.id
      },

      updateVehicle: (id, patch) =>
        set((s) => {
          const before = s.vehicles.find((v) => v.id === id)
          const vehicles = s.vehicles.map((v) => (v.id === id ? { ...v, ...patch } : v))
          const after = vehicles.find((v) => v.id === id)
          if (!before || !after) return { vehicles }

          // Antriebsart, Fahrzeugart oder Getriebe bestimmen, welche Wartungspositionen
          // überhaupt existieren. Wird das korrigiert, muss der Plan mitwandern –
          // sonst behält ein nachträglich als Elektro erfasstes Fahrzeug den Ölwechsel.
          const relevantChange =
            (patch.fuel && patch.fuel !== before.fuel) ||
            (patch.kind && patch.kind !== before.kind) ||
            (patch.transmission && patch.transmission !== before.transmission)

          if (!relevantChange) return { vehicles }

          return {
            vehicles,
            maintenance: [
              ...s.maintenance.filter((m) => m.vehicleId !== id),
              ...mergeMaintenance(s.maintenance.filter((m) => m.vehicleId === id), after),
            ],
          }
        }),

      removeVehicle: (id) => {
        // Scans und Fotos liegen in IndexedDB. Ohne das Aufräumen hier blieben sie
        // nach dem Löschen des Fahrzeugs unsichtbar auf dem Gerät.
        const before = get()
        const fileKeys = [
          ...before.documents.filter((d) => d.vehicleId === id).map((d) => d.fileKey),
          ...before.partScans.filter((p) => p.vehicleId === id).map((p) => p.fileKey),
          ...(before.saleFolders[id]?.photoKeys ?? []),
        ]
        for (const key of fileKeys) if (key) void deleteFile(key).catch(() => undefined)

        set((s) => {
          const vehicles = s.vehicles.filter((v) => v.id !== id)
          return {
            vehicles,
            activeVehicleId: s.activeVehicleId === id ? (vehicles[0]?.id ?? null) : s.activeVehicleId,
            maintenance: s.maintenance.filter((m) => m.vehicleId !== id),
            activities: s.activities.filter((a) => a.vehicleId !== id),
            diagnoses: s.diagnoses.filter((d) => d.vehicleId !== id),
            documents: s.documents.filter((d) => d.vehicleId !== id),
            partScans: s.partScans.filter((p) => p.vehicleId !== id),
            quotes: s.quotes.filter((q) => q.vehicleId !== id),
            guideProgress: Object.fromEntries(
              Object.entries(s.guideProgress).filter(([key]) => !key.startsWith(`${id}|`)),
            ),
            saleFolders: Object.fromEntries(
              Object.entries(s.saleFolders).filter(([key]) => key !== id),
            ),
            fuelEntries: s.fuelEntries.filter((f) => f.vehicleId !== id),
            travelPlans: Object.fromEntries(
              Object.entries(s.travelPlans).filter(([key]) => key !== id),
            ),
          }
        })
      },

      setActiveVehicle: (id) => set({ activeVehicleId: id }),

      setMileage: (id, mileage) => {
        const vehicle = get().vehicles.find((v) => v.id === id)
        if (!vehicle || mileage === vehicle.mileage) return
        set((s) => ({
          vehicles: s.vehicles.map((v) =>
            v.id === id ? { ...v, mileage, mileageUpdatedAt: todayIso() } : v,
          ),
          activities: [
            {
              id: uid(),
              vehicleId: id,
              date: todayIso(),
              title: 'Kilometerstand aktualisiert',
              detail: `${mileage.toLocaleString('de-DE')} km`,
              kind: 'note' as const,
              source: 'app' as const,
              icon: 'mileage' as const,
              mileage,
            },
            ...s.activities,
          ],
        }))
      },

      completeMaintenance: (itemId, detail) => {
        const { maintenance, vehicles, activeVehicleId } = get()
        const item = maintenance.find((m) => m.id === itemId)
        const vehicle = vehicles.find((v) => v.id === (item?.vehicleId ?? activeVehicleId))
        if (!item || !vehicle) return
        set((s) => ({
          maintenance: s.maintenance.map((m) =>
            m.id === itemId ? { ...m, lastDoneKm: vehicle.mileage, lastDoneAt: todayIso() } : m,
          ),
          activities: [
            {
              id: uid(),
              vehicleId: vehicle.id,
              date: todayIso(),
              title: `${item.label} erledigt`,
              detail: detail
                ? `${detail} · bei ${vehicle.mileage.toLocaleString('de-DE')} km`
                : `bei ${vehicle.mileage.toLocaleString('de-DE')} km`,
              icon: item.kind === 'oil' ? ('oil' as const) : ('repair' as const),
              kind: eventKindOfMaintenance(item.kind),
              source: 'app' as const,
              mileage: vehicle.mileage,
            },
            ...s.activities,
          ],
        }))
      },

      updateMaintenance: (itemId, patch) =>
        set((s) => ({ maintenance: s.maintenance.map((m) => (m.id === itemId ? { ...m, ...patch } : m)) })),

      addMaintenance: (item) =>
        set((s) => ({ maintenance: [...s.maintenance, { ...item, id: uid(), custom: true }] })),

      removeMaintenance: (itemId) =>
        set((s) => ({ maintenance: s.maintenance.filter((m) => m.id !== itemId) })),

      addActivity: (a) => set((s) => ({ activities: [{ ...a, id: uid() }, ...s.activities] })),

      updateActivity: (id, patch) =>
        set((s) => ({ activities: s.activities.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),

      removeActivity: (id) => set((s) => ({ activities: s.activities.filter((a) => a.id !== id) })),

      restoreActivity: (entry) =>
        set((s) =>
          s.activities.some((a) => a.id === entry.id) ? s : { activities: [entry, ...s.activities] },
        ),

      saveFuel: (entry) =>
        set((s) => ({
          fuelEntries: [entry, ...s.fuelEntries.filter((f) => f.id !== entry.id)],
          // Beim Tanken liest man den km-Stand ohnehin ab – ihn noch einmal am
          // Fahrzeug einzutragen wäre doppelte Arbeit. Ältere Belege ändern nichts.
          vehicles: s.vehicles.map((v) =>
            v.id === entry.vehicleId && entry.mileage != null && entry.mileage > v.mileage
              ? { ...v, mileage: entry.mileage, mileageUpdatedAt: entry.date }
              : v,
          ),
        })),

      removeFuel: (id) => set((s) => ({ fuelEntries: s.fuelEntries.filter((f) => f.id !== id) })),

      fileReceipt: ({ vehicleId, fuel, document, activity, vehiclePatch, maintenance }) => {
        const before = get()
        const vehicle = before.vehicles.find((v) => v.id === vehicleId)
        const items = before.maintenance.filter((m) => maintenance.some((x) => x.id === m.id))
        if (fuel) get().saveFuel(fuel)
        set((s) => ({
          documents: document ? [document, ...s.documents] : s.documents,
          activities: activity ? [activity, ...s.activities] : s.activities,
          vehicles: s.vehicles.map((v) =>
            v.id === vehicleId
              ? { ...v, ...vehiclePatch, ...((activity?.mileage ?? 0) > v.mileage && { mileage: activity?.mileage, mileageUpdatedAt: activity?.date }) }
              : v,
          ),
          maintenance: s.maintenance.map((m) => {
            const patch = maintenance.find((x) => x.id === m.id)?.patch
            // Alte Belege nachreichen darf einen neueren Stand nicht zurückdrehen
            return patch && !(m.lastDoneAt && patch.lastDoneAt && +new Date(m.lastDoneAt) > +new Date(patch.lastDoneAt)) ? { ...m, ...patch } : m
          }),
        }))
        const after = get()
        return () =>
          set((s) => ({
            fuelEntries: s.fuelEntries.filter((f) => f.id !== fuel?.id),
            documents: s.documents.filter((d) => d.id !== document?.id),
            activities: s.activities.filter((a) => a.id !== activity?.id),
            vehicles: s.vehicles.map((v) => (v.id === vehicleId ? takeBack(v, vehicle, after.vehicles.find((x) => x.id === v.id)) : v)),
            maintenance: s.maintenance.map((m) => takeBack(m, items.find((x) => x.id === m.id), after.maintenance.find((x) => x.id === m.id))),
          }))
      },

      updateEveryday: (patch) =>
        set((s) => {
          const { home, work } = s.everyday
          const next = { ...s.everyday, ...patch }
          const gone = [home, work].flatMap((p) => (p && p !== next.home && p !== next.work ? p : []))
          return {
          everyday: next,
          // Reisen von oder zu diesen Orten tragen sie in sich. Ohne das hier blieben sie nach dem Löschen dort stehen
          ...((gone.length > 0 || home !== next.home) && {
            travelPlans: Object.fromEntries(
              Object.entries(s.travelPlans).map(([id, p]) => {
                const isGone = (label: string, at?: { lat: number; lon: number }) =>
                  gone.some((g) => g.label === label.trim() || (at && at.lat === g.lat && at.lon === g.lon))
                const target = isGone(p.to, p.route?.to)
                const start = isGone(p.from, p.route?.from)
                if (!target && !start && !(p.route && !p.from.trim() && home !== next.home)) return [id, p]
                return [id, { ...p, to: target ? '' : p.to, from: start ? '' : p.from, route: undefined, km: p.km === p.route?.km ? undefined : p.km }]
              }),
            ),
          }),
          }
        }),

      updateTravelPlan: (vehicleId, patch) =>
        set((s) => ({
          travelPlans: {
            ...s.travelPlans,
            [vehicleId]: { ...(s.travelPlans[vehicleId] ?? emptyTravelPlan()), ...patch },
          },
        })),

      toggleFavoriteTrip: (id) =>
        set((s) => ({
          favoriteTrips: s.favoriteTrips.includes(id)
            ? s.favoriteTrips.filter((t) => t !== id)
            : [...s.favoriteTrips, id],
        })),

      answerQuiz: (day, answer, right) =>
        set((s) => ({
          quiz: {
            day,
            answers: [...(s.quiz.day === day ? s.quiz.answers : []), answer],
            played: s.quiz.played + 1,
            right: s.quiz.right + (right ? 1 : 0),
          },
        })),

      updateSaleFolder: (vehicleId, patch) =>
        set((s) => ({
          saleFolders: {
            ...s.saleFolders,
            [vehicleId]: { ...(s.saleFolders[vehicleId] ?? emptySaleFolder()), ...patch },
          },
        })),

      toggleGuideStep: (vehicleId, guideId, step) =>
        set((s) => {
          const key = guideKey(vehicleId, guideId)
          const current = s.guideProgress[key] ?? []
          const next = current.includes(step)
            ? current.filter((i) => i !== step)
            : [...current, step].sort((a, b) => a - b)
          const progress = { ...s.guideProgress }
          // Leere Einträge nicht behalten – sonst wächst der Speicher mit jedem Blick in eine Anleitung
          if (next.length) progress[key] = next
          else delete progress[key]
          return { guideProgress: progress }
        }),

      resetGuideProgress: (vehicleId, guideId) =>
        set((s) => {
          const progress = { ...s.guideProgress }
          delete progress[guideKey(vehicleId, guideId)]
          return { guideProgress: progress }
        }),

      addDiagnosis: (d) => {
        const entry: DiagnosisEntry = { ...d, id: uid() }
        set((s) => ({
          diagnoses: [entry, ...s.diagnoses],
          activities: [
            {
              id: uid(),
              vehicleId: d.vehicleId,
              date: d.date,
              title: `Fehlercode ${d.code} erfasst`,
              detail: d.title,
              icon: 'diagnosis' as const,
              kind: 'note' as const,
              source: 'app' as const,
            },
            ...s.activities,
          ],
        }))
        return entry.id
      },

      updateDiagnosis: (id, patch) =>
        set((s) => ({ diagnoses: s.diagnoses.map((d) => (d.id === id ? { ...d, ...patch } : d)) })),

      removeDiagnosis: (id) => set((s) => ({ diagnoses: s.diagnoses.filter((d) => d.id !== id) })),

      addDocument: (d, options) => {
        const doc: VehicleDocument = { ...d, id: uid() }
        set((s) => ({
          documents: [doc, ...s.documents],
          activities: options?.log === false ? s.activities : [
            {
              id: uid(),
              vehicleId: d.vehicleId,
              date: todayIso(),
              title: 'Dokument hinzugefügt',
              detail: d.title,
              icon: 'document' as const,
              kind: 'note' as const,
              source: 'app' as const,
            },
            ...s.activities,
          ],
        }))
        return doc.id
      },

      updateDocument: (id, patch) =>
        set((s) => ({ documents: s.documents.map((d) => (d.id === id ? { ...d, ...patch } : d)) })),

      removeDocument: (id) =>
        set((s) => ({
          documents: s.documents.filter((d) => d.id !== id),
          // Ein Verweis ins Leere würde weiter „Beleg vorhanden" behaupten
          activities: s.activities.map((a) =>
            a.documentId === id ? { ...a, documentId: undefined } : a,
          ),
          saleFolders: Object.fromEntries(
            Object.entries(s.saleFolders).map(([key, folder]) => [
              key,
              { ...folder, documentIds: folder.documentIds.filter((d) => d !== id) },
            ]),
          ),
        })),

      restoreDocument: (doc, activityIds, inSaleFolder) =>
        set((s) => {
          const folder = s.saleFolders[doc.vehicleId]
          return {
            documents: [doc, ...s.documents],
            activities: s.activities.map((a) =>
              activityIds.includes(a.id) ? { ...a, documentId: doc.id } : a,
            ),
            saleFolders:
              inSaleFolder && folder
                ? { ...s.saleFolders, [doc.vehicleId]: { ...folder, documentIds: [...folder.documentIds, doc.id] } }
                : s.saleFolders,
          }
        }),

      addPartScan: (scan) => {
        const entry: PartScan = { ...scan, id: uid() }
        set((s) => ({ partScans: [entry, ...s.partScans] }))
        return entry.id
      },

      removePartScan: (id) => set((s) => ({ partScans: s.partScans.filter((p) => p.id !== id) })),

      createQuote: (vehicleId, hourlyRateEur) => {
        const quote: Quote = {
          id: uid(),
          vehicleId,
          title: 'Kostenvoranschlag',
          createdAt: todayIso(),
          hourlyRateEur,
          items: [],
        }
        set((s) => ({ quotes: [quote, ...s.quotes] }))
        return quote.id
      },

      addQuoteItem: (quoteId, item) =>
        set((s) => ({
          quotes: s.quotes.map((q) =>
            q.id === quoteId ? { ...q, items: [...q.items, { ...item, id: uid() }] } : q,
          ),
        })),

      updateQuoteItem: (quoteId, itemId, patch) =>
        set((s) => ({
          quotes: s.quotes.map((q) =>
            q.id === quoteId
              ? { ...q, items: q.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }
              : q,
          ),
        })),

      removeQuoteItem: (quoteId, itemId) =>
        set((s) => ({
          quotes: s.quotes.map((q) =>
            q.id === quoteId ? { ...q, items: q.items.filter((i) => i.id !== itemId) } : q,
          ),
        })),

      updateQuote: (quoteId, patch) =>
        set((s) => ({ quotes: s.quotes.map((q) => (q.id === quoteId ? { ...q, ...patch } : q)) })),

      removeQuote: (quoteId) => set((s) => ({ quotes: s.quotes.filter((q) => q.id !== quoteId) })),

      newThread: () => {
        const thread: ChatThread = {
          id: uid(),
          title: 'Neue Unterhaltung',
          createdAt: todayIso(),
          updatedAt: todayIso(),
          messages: [],
        }
        set((s) => ({ threads: [thread, ...s.threads], activeThreadId: thread.id }))
        return thread.id
      },

      setActiveThread: (id) => set({ activeThreadId: id }),

      removeThread: (id) =>
        set((s) => {
          const threads = s.threads.filter((t) => t.id !== id)
          return { threads, activeThreadId: s.activeThreadId === id ? (threads[0]?.id ?? null) : s.activeThreadId }
        }),

      restoreThread: (thread, index, active) =>
        set((s) => ({
          // Eine beim Löschen abgebrochene Antwort schriebe sonst für immer weiter
          threads: [
            ...s.threads.slice(0, index),
            { ...thread, messages: thread.messages.map((m) => ({ ...m, pending: false })) },
            ...s.threads.slice(index),
          ],
          activeThreadId: active ? thread.id : s.activeThreadId,
        })),

      appendMessage: (threadId, msg) =>
        set((s) => ({
          threads: s.threads.map((t) =>
            t.id === threadId
              ? {
                  ...t,
                  messages: [...t.messages, msg],
                  updatedAt: todayIso(),
                  // Der erste Nutzersatz wird zum Titel der Unterhaltung
                  title:
                    t.messages.length === 0 && msg.role === 'user'
                      ? msg.content.slice(0, 48) || 'Neue Unterhaltung'
                      : t.title,
                }
              : t,
          ),
        })),

      patchMessage: (threadId, msgId, patch) =>
        set((s) => ({
          threads: s.threads.map((t) =>
            t.id === threadId
              ? { ...t, messages: t.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)) }
              : t,
          ),
        })),

      setWorkshopSearch: (search) => set({ workshopSearch: search }),

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      // Wer die Bildersuche im Netz abgeschaltet hat, soll sie nicht durchs Zurücksetzen wiederbekommen
      resetAll: () =>
        set((s) => ({
          ...seedState(),
          settings: { ...defaultSettings, onboardingDone: true, webImages: s.settings.webImages },
        })),

      restoreBackup: (data, version, profile) =>
        set((s) => {
          const empty = { ...seedState(), maintenance: [], activities: [], diagnoses: [] }
          const { settings: _settings, ...restored } = migrateState({ ...empty, ...data, settings: s.settings }, version)
          return {
            ...restored,
            // Der Assistent zeigt nur die offene Unterhaltung, sonst wären die alten nicht zu erreichen
            activeThreadId: restored.threads[0]?.id ?? null,
            settings: {
              ...s.settings,
              onboardingDone: true,
              userName: profile?.userName ?? s.settings.userName,
              hourlyRateEur: profile?.hourlyRateEur ?? s.settings.hourlyRateEur,
              // Ein „Aus“ zieht mit um, ein „An“ überstimmt die Wahl auf diesem Gerät nicht
              webImages: s.settings.webImages && profile?.webImages !== false,
            },
          }
        }),
    }),
    {
      name: 'meraq-auto-ai',
      version: STORE_VERSION,
      migrate: migrateState,
      // Streamende Nachrichten nicht als "pending" speichern – sonst hängen sie nach Reload
      partialize: (s) => ({
        ...s,
        threads: s.threads.map((t) => ({
          ...t,
          messages: t.messages.map(({ pending: _pending, ...m }) => m),
        })),
      }),
    },
  ),
)

/**
 * Löscht vorgemerkte Fotos, auf die nichts mehr verweist. Läuft auch beim Start der App,
 * falls sie mitten im Einspielen oder vor dem Schließen der Meldung beendet wurde.
 */
export async function sweepFiles() {
  const { settings, updateSettings } = useAppStore.getState()
  const marked = settings.staleFiles
  if (!marked?.length) return
  const used = new Set(fileKeysOf(useAppStore.getState() as unknown as Record<string, unknown>))
  try {
    for (const key of marked) if (!used.has(key)) await deleteFile(key)
    updateSettings({ staleFiles: undefined })
  } catch {
    // Bleibt vorgemerkt, der nächste Start versucht es wieder
  }
}

// ---- Selektoren ----
//
// Die Listen-Selektoren filtern und sortieren und liefern damit bei jedem Aufruf
// ein neues Array. Ohne `useShallow` würde React das als Änderung werten und in
// eine Render-Schleife laufen (React-Fehler #185). useShallow vergleicht die
// Elemente einzeln – die stammen unverändert aus dem Store.

const byDateDesc = <T extends { date: string }>(a: T, b: T) => +new Date(b.date) - +new Date(a.date)

export const useActiveVehicle = () =>
  useAppStore((s) => s.vehicles.find((v) => v.id === s.activeVehicleId) ?? s.vehicles[0] ?? null)

export const useVehicleMaintenance = () =>
  useAppStore(useShallow((s) => s.maintenance.filter((m) => m.vehicleId === s.activeVehicleId)))

export const useVehicleActivities = () =>
  useAppStore(
    useShallow((s) => s.activities.filter((a) => a.vehicleId === s.activeVehicleId).sort(byDateDesc)),
  )

export const useVehicleFuel = () =>
  useAppStore(
    useShallow((s) => s.fuelEntries.filter((f) => f.vehicleId === s.activeVehicleId).sort(byDateDesc)),
  )

const EMPTY_TRAVEL_PLAN = emptyTravelPlan()

export const useTravelPlan = (vehicleId: string | undefined) =>
  useAppStore((s) => (vehicleId ? s.travelPlans[vehicleId] : undefined) ?? EMPTY_TRAVEL_PLAN)

const EMPTY_SALE_FOLDER = emptySaleFolder()

/** Ohne Mappe immer dasselbe leere Objekt, sonst Render-Schleife wie bei NO_STEPS */
export const useSaleFolder = (vehicleId: string | undefined) =>
  useAppStore((s) => (vehicleId ? s.saleFolders[vehicleId] : undefined) ?? EMPTY_SALE_FOLDER)

/**
 * Alle Aktivitäten, unabhängig vom aktiven Fahrzeug – Grundlage des Vergleichs
 * mehrerer Fahrzeuge. Hier ohne `useShallow`: Der Selektor filtert und sortiert
 * nicht, sondern reicht das Array unverändert aus dem Store durch. Die Referenz
 * bleibt damit stabil. Gefiltert wird erst in `compareVehicles()`.
 */
export const useAllActivities = () => useAppStore((s) => s.activities)

export const useVehicleDiagnoses = () =>
  useAppStore(
    useShallow((s) => s.diagnoses.filter((d) => d.vehicleId === s.activeVehicleId).sort(byDateDesc)),
  )

export const useVehicleDocuments = () =>
  useAppStore(
    useShallow((s) => s.documents.filter((d) => d.vehicleId === s.activeVehicleId).sort(byDateDesc)),
  )

/**
 * Abgehakte Schritte einer Anleitung. Ohne Eintrag kommt immer dasselbe leere
 * Array zurück – eine frische Referenz je Render würde React in eine Schleife
 * schicken (Fehler #185).
 */
const NO_STEPS: number[] = []

export const useGuideProgress = (vehicleId: string | undefined, guideId: string | undefined) =>
  useAppStore(
    useShallow((s) =>
      vehicleId && guideId ? (s.guideProgress[`${vehicleId}|${guideId}`] ?? NO_STEPS) : NO_STEPS,
    ),
  )

export const useVehiclePartScans = () =>
  useAppStore(
    useShallow((s) => s.partScans.filter((p) => p.vehicleId === s.activeVehicleId).sort(byDateDesc)),
  )
