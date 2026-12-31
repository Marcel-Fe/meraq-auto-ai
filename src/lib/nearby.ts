import type { Vehicle } from '../types'
import { distanceKm } from '../data/workshops'
import { queryOsm, type OverpassElement } from './workshopSearch'

/** Essen, Rasten und Tanken rund um die Stopps, aus OpenStreetMap. Eine Abfrage für alle Stopps zusammen */

export interface NearbyPlace {
  id: string
  type: 'food' | 'rest' | 'fuel'
  name: string
  /** „Restaurant“, „Café“, „Raststätte“ … dazu die Küche, wenn sie eingetragen ist */
  label: string
  lat: number
  lon: number
  /** Luftlinie zum Stopp */
  km: number
  hours?: string
}

interface Around {
  id: string
  lat: number
  lon: number
  pause: boolean
  fuel: boolean
}

const RADIUS_M = 5000
const LABEL: Record<string, string> = {
  restaurant: 'Restaurant', fast_food: 'Imbiss', cafe: 'Café', services: 'Raststätte', rest_area: 'Rastplatz', fuel: 'Tankstelle', charging_station: 'Ladestation',
}
const CUISINE: Record<string, string> = {
  regional: 'regional', german: 'deutsch', bavarian: 'bayerisch', italian: 'italienisch', pizza: 'Pizza', burger: 'Burger', kebab: 'Döner', asian: 'asiatisch',
  chinese: 'chinesisch', greek: 'griechisch', indian: 'indisch', turkish: 'türkisch', sushi: 'Sushi', vietnamese: 'vietnamesisch', thai: 'thailändisch', coffee_shop: 'Kaffee', sandwich: 'Sandwich', chicken: 'Hähnchen', austrian: 'österreichisch',
}

const pumpFor = (vehicle: Vehicle) =>
  vehicle.fuel === 'Elektro'
    ? '[amenity=charging_station]'
    : vehicle.fuel === 'LPG'
      ? '[amenity=fuel]["fuel:lpg"=yes]'
      : vehicle.fuel === 'CNG'
        ? '[amenity=fuel]["fuel:cng"=yes]'
        : '[amenity=fuel]'

export function buildNearbyQuery(stops: Around[], vehicle: Vehicle): string {
  const parts = stops.flatMap((s) => {
    const at = `(around:${RADIUS_M},${s.lat.toFixed(3)},${s.lon.toFixed(3)})`
    return [
      ...(s.pause ? [`nwr[amenity~"^(restaurant|fast_food|cafe)$"][name]${at};out center tags 80;`, `nwr[highway~"^(services|rest_area)$"][name]${at};out center tags 10;`] : []),
      ...(s.fuel ? [`nwr${pumpFor(vehicle)}${at};out center tags 40;`] : []),
    ]
  })
  return `[out:json][timeout:20];${parts.join('')}`
}

export async function findNearby(stops: Around[], vehicle: Vehicle, signal?: AbortSignal) {
  if (!stops.some((s) => s.pause || s.fuel)) return {}
  return sortNearby(await queryOsm(buildNearbyQuery(stops, vehicle), signal), stops)
}

/** Ordnet Treffer dem nächsten Stopp zu, je Stopp die nächsten zuerst */
export function sortNearby(elements: OverpassElement[], stops: Around[]): Record<string, NearbyPlace[]> {
  const out: Record<string, NearbyPlace[]> = Object.fromEntries(stops.map((s) => [s.id, []]))
  const seen = new Set<string>()
  for (const el of elements) {
    const tags = el.tags ?? {}
    const lat = el.lat ?? el.center?.lat
    const lon = el.lon ?? el.center?.lon
    const what = tags.amenity ?? tags.highway ?? ''
    const id = `${el.type}/${el.id}`
    if (lat == null || lon == null || !LABEL[what] || seen.has(id)) continue
    const type = what === 'fuel' || what === 'charging_station' ? 'fuel' : what === 'services' || what === 'rest_area' ? 'rest' : 'food'
    const near = stops
      .filter((s) => (type === 'fuel' ? s.fuel : s.pause))
      .map((s) => ({ id: s.id, km: distanceKm(s.lat, s.lon, lat, lon) }))
      .sort((a, b) => a.km - b.km)[0]
    if (!near) continue
    seen.add(id)
    const kitchen = CUISINE[tags.cuisine?.split(';')[0] ?? '']
    out[near.id].push({
      id,
      type,
      name: (tags.name ?? tags.brand ?? tags.operator ?? LABEL[what]).trim().slice(0, 60),
      label: [LABEL[what], kitchen].filter(Boolean).join(' · '),
      lat,
      lon,
      km: near.km,
      hours: tags.opening_hours,
    })
  }
  for (const list of Object.values(out)) list.sort((a, b) => a.km - b.km)
  return out
}
