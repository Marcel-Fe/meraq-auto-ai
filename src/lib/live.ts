import type { LiveWeather, Place, RouteInfo } from '../types'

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
