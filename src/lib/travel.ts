import type { TravelPlan, Vehicle } from '../types'
import { ENERGY_PRICES } from './costs'

/** Reisevorbereitung ohne Live-Daten: Route und Umgebung übernimmt die Karten-App. */

export const emptyTravelPlan = (): TravelPlan => ({ from: '', to: '', done: [], own: [], helpPhone: '' })

/** Start „wo ich gerade bin“. Kein Ort für die Suche, die Karten-App fragt ihn selbst ab */
export const MY_LOCATION = 'Mein Standort'

/** Offizielles Adressformat von Google Maps; öffnet am Handy die App, sonst die Seite */
export function routeUrl(from: string, to: string) {
  const params = new URLSearchParams({ api: '1', destination: to.trim(), travelmode: 'driving' })
  // Ohne Start nimmt die Karten-App den aktuellen Standort – MERAQ muss ihn nicht kennen
  if (from.trim() && from.trim() !== MY_LOCATION) params.set('origin', from.trim())
  return `https://www.google.com/maps/dir/?${params}`
}

/** Genau dieser Punkt in der Karten-App */
export const pinUrl = (at: { lat: number; lon: number }) =>
  `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: `${at.lat},${at.lon}`, travelmode: 'driving' })}`

export const searchUrl = (query: string, near: string) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: near.trim() ? `${query} ${near.trim()}` : query })}`

export interface TripCost {
  amount: number
  unit: string
  eur: number
  consumption: number
  price: number
}

/** Kosten der Strecke – nur mit bekanntem Verbrauch, geraten wird er hier nicht */
export function tripCost(vehicle: Vehicle, km?: number, price?: number): TripCost | undefined {
  if (!km || !vehicle.consumption) return undefined
  const energy = ENERGY_PRICES[vehicle.fuel] ?? ENERGY_PRICES.Benzin
  const used = price ?? energy.price
  const amount = (km / 100) * vehicle.consumption
  return { amount, unit: energy.unit, eur: amount * used, consumption: vehicle.consumption, price: used }
}

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`

/** Eine Pause alle zwei Stunden, die letzte Etappe endet am Ziel */
export const breaksFor = (minutes: number) => Math.max(0, Math.ceil(minutes / 120) - 1)
