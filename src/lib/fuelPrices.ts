import type { Vehicle } from '../types'

/**
 * Echte Spritpreise aus der amtlichen Meldestelle (MTS-K) über Tankerkönig, nur Deutschland.
 * Jeder Nutzer trägt seinen eigenen kostenlosen Schlüssel ein: Im öffentlichen Quelltext
 * darf keiner stehen, und einen Server, der ihn verstecken könnte, gibt es nicht.
 *
 * Regeln des Anbieters: nur auf Tippen abfragen, höchstens etwa eine Anfrage je Minute,
 * Quelle nennen (CC BY 4.0).
 */
export type Grade = 'e5' | 'e10' | 'diesel'

export interface LiveStation {
  id: string
  name: string
  address: string
  lat: number
  lon: number
  /** Luftlinie in Kilometern */
  km: number
  price: number
  open: boolean
}

export class FuelPriceError extends Error {}

/** Welche Sorte zum Fahrzeug passt. Autogas, Erdgas und Strom meldet die Stelle nicht */
export function gradeFor(vehicle: Vehicle, e10 = false): Grade | undefined {
  if (vehicle.fuel === 'Diesel') return 'diesel'
  return ['Benzin', 'Hybrid', 'Plug-in-Hybrid'].includes(vehicle.fuel) ? (e10 ? 'e10' : 'e5') : undefined
}

/** Mehr erlaubt der Dienst je Anfrage nicht. Nicht mit mehreren Kreisen umgehen: Flächenabfragen sperren den Schlüssel */
export const MAX_RADIUS_KM = 25

const cache = new Map<string, { at: number; stations: unknown }>()
const CACHE_MS = 5 * 60_000

export async function findPrices(
  at: { lat: number; lon: number },
  radiusKm: number,
  grade: Grade,
  key: string,
  signal?: AbortSignal,
): Promise<LiveStation[]> {
  // Drei Stellen sind rund 100 Meter, die Haustür braucht der Dienst nicht
  const where = { lat: at.lat.toFixed(3), lng: at.lon.toFixed(3), rad: String(Math.min(MAX_RADIUS_KM, radiusKm)) }
  const id = [...Object.values(where), key.trim()].join('|')
  const known = cache.get(id)
  if (known && Date.now() - known.at < CACHE_MS) return readStations(known.stations, grade)

  const controller = new AbortController()
  const stop = () => controller.abort()
  const timer = setTimeout(stop, 12_000)
  signal?.addEventListener('abort', stop)
  try {
    const query = new URLSearchParams({ ...where, type: 'all', sort: 'dist', apikey: key.trim() })
    const res = await fetch(`https://creativecommons.tankerkoenig.de/json/list.php?${query}`, { signal: controller.signal })
    const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; stations?: unknown } | null
    if (!res.ok || !data?.ok) throw new FuelPriceError(explain(data?.message, res.status))
    cache.set(id, { at: Date.now(), stations: data.stations })
    return readStations(data.stations, grade)
  } catch (err) {
    if (err instanceof FuelPriceError || signal?.aborted) throw err
    throw new FuelPriceError('Der Preisdienst antwortet gerade nicht. Versuch es gleich noch einmal.')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
  }
}

function explain(message = '', status = 0) {
  if (/key/i.test(message) || status === 401 || status === 403) return 'Der Preisdienst nimmt Deinen Schlüssel nicht an. Prüfe ihn in den Einstellungen.'
  if (/limit|too many/i.test(message) || status === 429 || status === 503) return 'Zu viele Abfragen kurz nacheinander. Warte eine Minute und versuch es noch einmal.'
  return 'Der Preisdienst antwortet gerade nicht. Versuch es gleich noch einmal.'
}

/** Nur Tankstellen mit gültigem Preis für die gesuchte Sorte */
export function readStations(raw: unknown, grade: Grade): LiveStation[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((s): LiveStation[] => {
    if (typeof s !== 'object' || !s) return []
    const { id, name, brand, street, houseNumber, place, lat, lng, dist, isOpen } = s as Record<string, unknown>
    const price = (s as Record<string, unknown>)[grade]
    if (typeof id !== 'string' || typeof price !== 'number' || !(price > 0.3 && price < 9)) return []
    if (![lat, lng, dist].every(Number.isFinite)) return []
    const words = (...parts: unknown[]) => parts.filter((p) => typeof p === 'string' && p.trim()).join(' ').trim()
    return [{
      id,
      name: words(brand) || words(name) || 'Tankstelle',
      address: [words(street, houseNumber), words(place)].filter(Boolean).join(', '),
      lat: lat as number,
      lon: lng as number,
      km: dist as number,
      price,
      open: isOpen === true,
    }]
  })
}

/** Straßen sind länger als die Luftlinie, im Schnitt grob um dieses Verhältnis */
export const ROAD_FACTOR = 1.3
