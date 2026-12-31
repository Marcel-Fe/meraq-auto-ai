import type { LiveWeather, Place, RouteInfo } from '../types'
import { MY_LOCATION } from './travel'

/**
 * Freie Dienste ohne Schlüssel und Konto. Gefragt wird nur nach einem Tippen des
 * Nutzers oder für den Ort, den er selbst eingetragen hat. Übertragen werden Orte,
 * nie Name oder Fahrzeug.
 *
 * Antworten werden geprüft, bevor sie in den Speicher gehen: Ein kaputter Wert käme
 * sonst bei jedem Start wieder.
 *
 * Suche: Photon (OpenStreetMap) · Strecke: FOSSGIS/OSRM (höchstens 1 Anfrage je
 * Sekunde) · Wetter: Deutscher Wetterdienst über Bright Sky.
 */
async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  // `AbortSignal.any` fehlt in älteren Safari-Versionen
  const controller = new AbortController()
  const stop = () => controller.abort()
  const timer = setTimeout(stop, 12_000)
  signal?.addEventListener('abort', stop)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
  }
}

/** Drei Stellen sind rund 100 Meter: für Strecke und Karte genug, für die Haustür nicht */
const coarse = (n: number) => Number(n.toFixed(3))

interface PhotonResult {
  features?: {
    properties: { type?: string; name?: string; street?: string; housenumber?: string; city?: string; country?: string }
    geometry: { coordinates: [number, number] }
  }[]
}

/** Unsinnige Werte eines Dienstes würden gespeichert und die Karte endlos Kacheln zählen lassen */
const onMap = (lon: unknown, lat: unknown) =>
  Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon as number) <= 180 && Math.abs(lat as number) <= 85

export async function findPlace(query: string): Promise<Place | null> {
  const url = `https://photon.komoot.io/api/?${new URLSearchParams({ q: query.trim(), limit: '1', lang: 'de' })}`
  const hit = (await getJson<PhotonResult>(url)).features?.[0]
  const [lon, lat] = hit?.geometry?.coordinates ?? []
  if (!hit || lon == null || lat == null || !onMap(lon, lat)) return null
  const p = hit.properties
  const street = [p.street, p.housenumber].filter(Boolean).join(' ')
  const label = [p.name ?? street, p.city !== p.name ? p.city : '', p.country !== 'Deutschland' ? p.country : '']
  const isPlace = ['city', 'locality', 'district', 'county', 'state'].includes(p.type ?? '')
  return {
    label: label.filter(Boolean).join(', '),
    city: p.city ?? (isPlace ? p.name : undefined),
    lon: coarse(lon),
    lat: coarse(lat),
  }
}

interface OsrmResult {
  code: string
  routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[]
}

export async function findRoute(from: Place, to: Place): Promise<RouteInfo | null> {
  const points = `${coarse(from.lon)},${coarse(from.lat)};${coarse(to.lon)},${coarse(to.lat)}`
  const data = await getJson<OsrmResult>(
    `https://routing.openstreetmap.de/routed-car/route/v1/driving/${points}?overview=simplified&geometries=geojson`,
  )
  const route = data.routes?.[0]
  if (data.code !== 'Ok' || !route || !Number.isFinite(route.distance) || !Number.isFinite(route.duration)) return null
  return {
    from,
    to,
    km: Math.max(1, Math.round(route.distance / 1000)),
    minutes: Math.round(route.duration / 60),
    line: thin((route.geometry?.coordinates ?? []).filter(([lon, lat]) => onMap(lon, lat))),
  }
}

/** Für ein Handybild reichen gut hundert Punkte; der Rest würde nur den Speicher füllen */
export function thin(line: [number, number][], max = 140): [number, number][] {
  const step = Math.max(1, Math.ceil(line.length / max))
  return line
    .filter((_, i) => i % step === 0 || i === line.length - 1)
    .map(([lon, lat]) => [Number(lon.toFixed(4)), Number(lat.toFixed(4))])
}

interface BrightSky {
  weather?: { temperature: number | null; icon: string | null }
}

export async function findWeather(place: Place, signal?: AbortSignal): Promise<LiveWeather | null> {
  // Zwei Stellen sind rund ein Kilometer: fürs Wetter genau genug, für die Haustür nicht
  const at = new URLSearchParams({ lat: place.lat.toFixed(2), lon: place.lon.toFixed(2) })
  const w = (await getJson<BrightSky>(`https://api.brightsky.dev/current_weather?${at}`, signal)).weather
  if (w?.temperature == null || !Number.isFinite(w.temperature)) return null
  return { at: new Date().toISOString(), temp: Math.round(w.temperature), icon: w.icon && Object.hasOwn(WEATHER_TEXT, w.icon) ? w.icon : '' }
}

/** Ort und Land zu einem Punkt der Strecke */
export async function placeAt(at: { lat: number; lon: number }, signal?: AbortSignal): Promise<{ city?: string; country?: string }> {
  const query = new URLSearchParams({ lat: at.lat.toFixed(2), lon: at.lon.toFixed(2), lang: 'de' })
  const data = await getJson<{ features?: { properties: { city?: string; name?: string; county?: string; type?: string; countrycode?: string } }[] }>(
    `https://photon.komoot.io/reverse?${query}`,
    signal,
  )
  const p = data.features?.[0]?.properties
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
  return { city: text(p?.city) ?? (p?.type === 'city' ? text(p.name) : undefined) ?? text(p?.county), country: text(p?.countrycode)?.toUpperCase() }
}

export interface DayForecast {
  min: number
  max: number
  rainMm: number
  snow: boolean
}

/** Vorhersage für die Stunden von 6 bis 21 Uhr. Reicht nur gut eine Woche voraus, danach nichts */
export async function findForecast(place: Place, day: string, signal?: AbortSignal): Promise<DayForecast | undefined> {
  const next = new Date(`${day}T12:00:00`)
  if (Number.isNaN(+next)) return undefined
  next.setDate(next.getDate() + 1)
  const last = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
  const query = new URLSearchParams({ lat: place.lat.toFixed(2), lon: place.lon.toFixed(2), date: day, last_date: last, tz: 'Europe/Berlin' })
  const data = await getJson<{ weather?: { timestamp: string; temperature: number | null; precipitation: number | null; icon: string | null }[] }>(
    `https://api.brightsky.dev/weather?${query}`,
    signal,
  )
  const hours = (data.weather ?? []).filter((h) => String(h.timestamp).startsWith(day) && Number(String(h.timestamp).slice(11, 13)) >= 6 && Number(String(h.timestamp).slice(11, 13)) <= 21)
  const temps = hours.map((h) => h.temperature).filter((t): t is number => Number.isFinite(t))
  if (temps.length < 6) return undefined
  return {
    min: Math.round(Math.min(...temps)),
    max: Math.round(Math.max(...temps)),
    rainMm: Math.round(hours.reduce((s, h) => s + (Number(h.precipitation) || 0), 0) * 10) / 10,
    snow: hours.some((h) => h.icon === 'snow' || h.icon === 'sleet'),
  }
}

/** Fragt den Standort einmal ab. Der Ort heißt bewusst nur „Mein Standort“ */
export function currentPlace(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Dein Browser kennt keinen Standort.'))
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ label: MY_LOCATION, lat: coarse(pos.coords.latitude), lon: coarse(pos.coords.longitude) }),
      (err) => reject(new Error(err.code === err.PERMISSION_DENIED ? 'Der Standort ist nicht freigegeben. Erlaube ihn oder trage den Ort ein.' : 'Der Standort ließ sich nicht ermitteln. Trage den Ort ein.')),
      { timeout: 10_000, maximumAge: 120_000 },
    )
  })
}

export const WEATHER_TEXT: Record<string, string> = {
  'clear-day': 'sonnig',
  'clear-night': 'klar',
  'partly-cloudy-day': 'leicht bewölkt',
  'partly-cloudy-night': 'leicht bewölkt',
  cloudy: 'bewölkt',
  fog: 'neblig',
  wind: 'windig',
  rain: 'Regen',
  sleet: 'Schneeregen',
  snow: 'Schnee',
  hail: 'Hagel',
  thunderstorm: 'Gewitter',
}

/** Nach einer Stunde wird neu gefragt, nach drei Stunden nichts mehr angezeigt */
export const WEATHER_MAX_AGE_MS = 60 * 60_000
export const shownWeather = (weather?: LiveWeather, now = new Date()) =>
  weather && now.getTime() - +new Date(weather.at) < 3 * WEATHER_MAX_AGE_MS ? weather : undefined

export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`
}
