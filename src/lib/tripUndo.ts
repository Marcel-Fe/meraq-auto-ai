import { useAppStore } from '../store/useAppStore'
import type { TravelPlan } from '../types'

interface Replaced {
  vehicleId: string
  /** So heißt die neue Reise in der Meldung */
  name: string
  to: string
  before: Partial<TravelPlan>
  home: unknown
  work: unknown
}

/**
 * Der verdrängte Reiseplan, nur im Arbeitsspeicher: Er trägt Orte in sich. Im
 * Browser-Verlauf kämen sie nach dem Löschen des Zuhauses über „Rückgängig“ zurück.
 */
let last: Replaced | null = null

export function rememberTrip(vehicleId: string, name: string, before: Partial<TravelPlan>) {
  const { everyday, travelPlans } = useAppStore.getState()
  last = { vehicleId, name, to: travelPlans[vehicleId]?.to ?? '', before, home: everyday.home, work: everyday.work }
}

export const forgetTrip = () => {
  last = null
}

/** Gilt nur, solange weder Ziel noch gespeicherte Orte geändert wurden */
export function tripUndo(vehicleId?: string): { name: string; replaced?: string; back: () => void } | null {
  const saved = last
  const valid = () => {
    const { everyday, travelPlans } = useAppStore.getState()
    return !!saved && saved.vehicleId === vehicleId && travelPlans[saved.vehicleId]?.to === saved.to && everyday.home === saved.home && everyday.work === saved.work
  }
  if (!saved || !valid()) return null
  return {
    name: saved.name,
    replaced: saved.before.to?.trim() || undefined,
    back: () => {
      if (valid()) useAppStore.getState().updateTravelPlan(saved.vehicleId, saved.before)
      forgetTrip()
    },
  }
}
