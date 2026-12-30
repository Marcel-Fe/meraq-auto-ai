import type { TravelPlan, Vehicle } from '../types'
import { ENERGY_PRICES } from './costs'

/** Reisevorbereitung ohne Live-Daten: Route und Umgebung übernimmt die Karten-App. */

export const emptyTravelPlan = (): TravelPlan => ({ from: '', to: '', done: [], own: [], helpPhone: '' })

/** Offizielles Adressformat von Google Maps; öffnet am Handy die App, sonst die Seite */
export function routeUrl(from: string, to: string) {
  const params = new URLSearchParams({ api: '1', destination: to.trim(), travelmode: 'driving' })
  // Ohne Start nimmt die Karten-App den aktuellen Standort – MERAQ muss ihn nicht kennen
  if (from.trim()) params.set('origin', from.trim())
  return `https://www.google.com/maps/dir/?${params}`
}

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
