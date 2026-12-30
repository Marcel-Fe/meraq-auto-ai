import type { FuelEntry, FuelUnit, Vehicle } from '../types'

/** Tank- und Ladebuch: gemessener Verbrauch statt Herstellerangabe */

export function unitsFor(vehicle: Vehicle): FuelUnit[] {
  if (vehicle.fuel === 'Elektro') return ['kWh']
  if (vehicle.fuel === 'Plug-in-Hybrid') return ['l', 'kWh']
  return vehicle.fuel === 'CNG' ? ['kg'] : ['l']
}

export const UNIT_NAME: Record<FuelUnit, string> = { l: 'Liter', kWh: 'kWh', kg: 'Kilogramm' }

/** Älteste zuerst; am selben Tag entscheidet der Kilometerstand */
const chronological = (a: FuelEntry, b: FuelEntry) =>
  a.date.slice(0, 10).localeCompare(b.date.slice(0, 10)) || (a.mileage ?? 0) - (b.mileage ?? 0)

export interface Leg {
  /** Eintrag, der die Strecke abschließt */
  entryId: string
  date: string
  km: number
  amount: number
  per100: number
}

/**
 * Gemessene Strecken von Volltanken zu Volltanken. Nur dann ist bekannt, wie viel
 * wirklich verfahren wurde: Teilfüllungen dazwischen zählen mit. Fehlt irgendwo
 * der Kilometerstand oder läuft er rückwärts, gibt es keine Zahl.
 */
export function consumptionLegs(entries: FuelEntry[], unit: FuelUnit): Leg[] {
  const legs: Leg[] = []
  let start: number | null = null
  let sum = 0
  for (const e of entries.filter((x) => x.unit === unit).sort(chronological)) {
    if (start != null) sum += e.amount
    if (!e.full) continue
    if (e.mileage == null) {
      start = null
      continue
    }
    if (start != null && e.mileage > start) {
      const km = e.mileage - start
      legs.push({ entryId: e.id, date: e.date, km, amount: sum, per100: (sum / km) * 100 })
    }
    start = e.mileage
    sum = 0
  }
  return legs
}

/** Durchschnitt über die Strecke gewichtet, nicht über die Einzelwerte */
export function averageConsumption(legs: Leg[]): { per100: number; km: number } | undefined {
  const km = legs.reduce((s, l) => s + l.km, 0)
  if (!km) return undefined
  return { per100: (legs.reduce((s, l) => s + l.amount, 0) / km) * 100, km }
}

export function fuelProblem(
  draft: { day: string; amount?: number; full: boolean; mileage?: number },
  now = new Date(),
): string | undefined {
  if (!draft.amount) return 'Bitte die Menge eintragen.'
  const date = new Date(draft.day)
  if (!draft.day || Number.isNaN(date.getTime())) return 'Bitte ein gültiges Datum wählen.'
  if (date.getTime() > now.getTime()) return 'Das Datum liegt in der Zukunft.'
  return undefined
}
