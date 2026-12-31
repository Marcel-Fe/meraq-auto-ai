import type { DiagnosisEntry, MaintenanceItem, RouteInfo, Vehicle } from '../types'
import type { SymbolName } from '../components/Symbol'
import type { DayForecast } from './live'
import { distanceKm } from '../data/workshops'
import { maintenanceStatus } from './maintenance'
import { breaksFor } from './travel'
import { RESERVE_KM } from './fuelAdvice'
import { formatDate, formatKm } from './format'

/** Aus einer Strecke wird ein Plan: Wo Pause, wo tanken, worauf achten. Reine Rechnung, ohne Netz */

export interface TripStop {
  id: string
  /** Kilometer ab Start */
  km: number
  minutes: number
  lat: number
  lon: number
  pause: boolean
  fuel: boolean
}

/** Punkt auf der Linie nach so vielen Kilometern. Die Linie ist ausgedünnt, deshalb anteilig */
export function pointAt(route: RouteInfo, km: number): { lat: number; lon: number } {
  const { line } = route
  if (line.length < 2) return { lat: route.to.lat, lon: route.to.lon }
  const parts = line.slice(1).map(([lon, lat], i) => distanceKm(line[i][1], line[i][0], lat, lon))
  let left = (Math.min(Math.max(km, 0), route.km) / route.km) * parts.reduce((s, d) => s + d, 0)
  for (let i = 0; i < parts.length; i++) {
    if (left <= parts[i] && parts[i] > 0) {
      const t = left / parts[i]
      return { lon: line[i][0] + (line[i + 1][0] - line[i][0]) * t, lat: line[i][1] + (line[i + 1][1] - line[i][1]) * t }
    }
    left -= parts[i]
  }
  return { lat: route.to.lat, lon: route.to.lon }
}

/** Puffer vor dem Tankstopp: Reserve und Weg bis zur Tankstelle */
const FUEL_BUFFER_KM = 40
/** So weit vor dem spätesten Punkt darf schon in der Pause getankt werden */
const COMBINE_KM = 120

/**
 * Alle zwei Stunden eine Pause; ab 45 Minuten ein Vorschlag auf halbem Weg. Getankt wird
 * möglichst in einer Pause, sonst kurz bevor es knapp wird. `fullKm` ist die Reichweite
 * nach dem Volltanken, damit auch der zweite Tankstopp stimmt.
 */
export function planStops(route: RouteInfo, kmLeft?: number, fullKm?: number): TripStop[] {
  const count = breaksFor(route.minutes) || (route.minutes >= 45 ? 1 : 0)
  const make = (id: string, km: number, patch: Partial<TripStop>): TripStop => ({
    id,
    km: Math.round(km),
    minutes: Math.round((km / route.km) * route.minutes),
    ...pointAt(route, km),
    pause: false,
    fuel: false,
    ...patch,
  })
  const stops = Array.from({ length: count }, (_, i) => make(`pause-${i + 1}`, (route.km * (i + 1)) / (count + 1), { pause: true }))

  let start = 0
  let range = kmLeft
  for (let n = 1; range != null && n <= 5 && start + range < route.km + RESERVE_KM; n++) {
    const latest = Math.max(start, start + range - FUEL_BUFFER_KM)
    const pause = stops.filter((s) => s.pause && !s.fuel && s.km > start && s.km <= latest && latest - s.km <= COMBINE_KM).at(-1)
    if (pause) pause.fuel = true
    else stops.push(make(`fuel-${n}`, latest, { fuel: true }))
    const at = pause?.km ?? latest
    // Ohne bekannte Reichweite nach dem Volltanken wäre der nächste Stopp geraten
    if (!fullKm || fullKm <= FUEL_BUFFER_KM * 2) break
    start = at
    range = fullKm
  }
  return stops.sort((a, b) => a.km - b.km)
}

/** Punkte, an denen nach dem Land gefragt wird: alle Stopps, das Ziel und bei langen Strecken Zwischenpunkte */
export function countryPoints(route: RouteInfo, stops: TripStop[]): { lat: number; lon: number }[] {
  const between = route.km > 150 ? [0.3, 0.6, 0.85].map((f) => pointAt(route, route.km * f)) : []
  return [...stops.slice(0, 5), ...between, { lat: route.to.lat, lon: route.to.lon }]
}

const VIGNETTE: Record<string, string> = {
  AT: 'Österreich', CH: 'Schweiz', CZ: 'Tschechien', SI: 'Slowenien', SK: 'Slowakei', HU: 'Ungarn', RO: 'Rumänien', BG: 'Bulgarien',
}
const TOLL: Record<string, string> = {
  IT: 'Italien', FR: 'Frankreich', HR: 'Kroatien', ES: 'Spanien', PT: 'Portugal', PL: 'Polen', GR: 'Griechenland', RS: 'Serbien', IE: 'Irland', NO: 'Norwegen',
}
export const TOLL_INFO_URL = 'https://www.adac.de/reise-freizeit/maut-vignette/'

export interface TripHint {
  id: string
  symbol: SymbolName
  tone: 'danger' | 'warn' | 'info'
  title: string
  text: string
  to?: string
  href?: string
}

const and = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`)

/** Worauf bei dieser Fahrt mit diesem Fahrzeug zu achten ist, das Dringendste zuerst */
export function tripHints(
  input: {
    vehicle: Vehicle
    route: RouteInfo
    day?: string
    kmLeft?: number
    countries: string[]
    forecast?: DayForecast
    maintenance: MaintenanceItem[]
    diagnoses: DiagnosisEntry[]
  },
  now = new Date(),
): TripHint[] {
  const { vehicle, route, countries, forecast, maintenance, diagnoses, kmLeft } = input
  const out: TripHint[] = []
  const start = input.day && +new Date(input.day) > +now ? new Date(input.day) : now
  const electric = vehicle.fuel === 'Elektro'

  if (diagnoses.some((d) => !d.resolved && d.severity === 'critical'))
    out.push({ id: 'fault', symbol: 'warndreieck', tone: 'danger', title: 'Offener Fehler am Fahrzeug', text: 'Ein schwerer Fehlercode ist noch nicht erledigt. Lass ihn vor der Fahrt prüfen.', to: '/diagnosis' })

  if (vehicle.huDue && !Number.isNaN(+new Date(vehicle.huDue)) && +new Date(vehicle.huDue) < +start + 14 * 86_400_000) {
    const over = +new Date(vehicle.huDue) < +start
    out.push({ id: 'hu', symbol: over ? 'warndreieck' : 'schild', tone: over ? 'danger' : 'warn', title: over ? 'HU ist dann abgelaufen' : 'HU läuft bald ab', text: `Fällig am ${formatDate(vehicle.huDue)}. Vereinbare den Termin am besten vor der Fahrt.`, to: '/workshops' })
  }

  for (const item of maintenance) {
    const { state, kmLeft: left } = maintenanceStatus(item, vehicle)
    if (item.kind === 'hu') continue
    if (state === 'overdue' || (left != null && left < route.km * 2))
      out.push({ id: `m-${item.id}`, symbol: 'wartung', tone: 'warn', title: state === 'overdue' ? `${item.label} ist überfällig` : `${item.label} wird unterwegs fällig`, text: 'Laut Wartungsplan. Vor einer langen Fahrt lohnt sich ein Blick.', to: '/maintenance' })
  }

  if (kmLeft == null)
    out.push({ id: 'range', symbol: electric ? 'laden' : 'tanken', tone: 'info', title: `Wie weit reicht der ${electric ? 'Akku' : 'Tank'}?`, text: `Trage die Reichweite ein, dann plant die App den ${electric ? 'Ladestopp' : 'Tankstopp'} mit.` })

  const sticker = countries.filter((c) => VIGNETTE[c]).map((c) => VIGNETTE[c])
  const toll = countries.filter((c) => TOLL[c]).map((c) => TOLL[c])
  if (sticker.length)
    out.push({ id: 'vignette', symbol: 'autobahn', tone: 'warn', title: `Vignette: ${and(sticker)}`, text: 'Für Autobahnen vor der Fahrt kaufen. Manche Tunnel und Pässe kosten extra.', href: TOLL_INFO_URL })
  if (toll.length)
    out.push({ id: 'toll', symbol: 'euro', tone: 'info', title: `Maut: ${and(toll)}`, text: 'Dort kosten viele Autobahnen je nach Strecke. Die Maut steckt nicht in den Kosten oben.', href: TOLL_INFO_URL })
  if (countries.some((c) => c !== 'DE'))
    out.push({ id: 'abroad', symbol: 'formular', tone: 'info', title: 'Es geht ins Ausland', text: 'Nimm Ausweis und Versicherungskarte mit. Tempolimits und Pflichtausrüstung sind dort anders.', href: 'https://www.adac.de/reise-freizeit/reiseplanung/' })

  const frost = !!forecast && (forecast.min <= 3 || forecast.snow)
  if (forecast?.snow || (forecast && forecast.min <= 0))
    out.push({ id: 'ice', symbol: 'schnee', tone: 'warn', title: forecast.snow ? 'Schnee am Ziel möglich' : 'Frost am Ziel', text: `${forecast.min} bis ${forecast.max} °C. Plane mehr Zeit und Abstand ein.` })
  else if (forecast && forecast.rainMm >= 3)
    out.push({ id: 'rain', symbol: 'regen', tone: 'info', title: 'Regen am Ziel', text: `${forecast.min} bis ${forecast.max} °C und Regen. Prüfe Wischer und Reifenprofil.` })
  if (vehicle.kind !== 'motorcycle' && (frost || [10, 11, 0, 1, 2].includes(start.getMonth())))
    out.push({ id: 'winter', symbol: 'reifen', tone: 'info', title: 'Winterreifen drauf?', text: 'Bei Glätte, Schnee und Matsch sind sie in Deutschland Pflicht. In den Bergen können Schneeketten verlangt sein.' })

  if (route.km >= 200)
    out.push({ id: 'pressure', symbol: 'druckmesser', tone: 'info', title: 'Reifendruck prüfen', text: `${formatKm(route.km)} mit Gepäck: Der Druck für volle Beladung steht oft im Tankdeckel oder an der Tür.`, to: '/travel' })

  const rank = { danger: 0, warn: 1, info: 2 }
  return out.sort((a, b) => rank[a.tone] - rank[b.tone])
}
