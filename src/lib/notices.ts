import type { ActivityEntry, Everyday, FuelEntry, MaintenanceItem, TravelPlan, Vehicle, VehicleDocument } from '../types'
import { averageConsumption, consumptionLegs, unitsFor } from './fuel'
import { ENERGY_PRICES } from './costs'
import { todayHints } from './today'

export type NoticeGroup = 'fuel' | 'maintenance' | 'deadline' | 'trip'

export interface Notice {
  id: string
  group: NoticeGroup
  tone: 'danger' | 'amber' | 'teal' | 'violet' | 'blue'
  title: string
  text: string
  to: string
}

const DAY = 86_400_000
const nr = (n: number, digits = 1) => n.toLocaleString('de-DE', { maximumFractionDigits: digits })

export interface TankLevel {
  percent: number
  kmLeft: number
}

/**
 * Tankstand geschätzt aus der letzten vollen Füllung. Gefahrene Kilometer kommen aus
 * dem Kilometerstand oder, wenn der noch der alte ist, aus dem eigenen Tagesschnitt.
 * Fehlt eine der Angaben, gibt es keine Schätzung.
 */
export function tankLevel(vehicle: Vehicle, fuel: FuelEntry[], everyday: Everyday, now = new Date()): TankLevel | undefined {
  const size = everyday.tankLiters
  const unit = unitsFor(vehicle)[0]
  const mine = fuel.filter((f) => f.unit === unit && f.mileage != null).sort((a, b) => +new Date(a.date) - +new Date(b.date))
  const last = mine.filter((f) => f.full).at(-1)
  const per100 = averageConsumption(consumptionLegs(fuel, unit))?.per100 ?? vehicle.consumption
  if (!size || !per100 || last?.mileage == null) return undefined
  // Nach einer Teilfüllung ist der Stand nicht mehr aus der letzten vollen ableitbar
  if (fuel.some((f) => f.unit === unit && +new Date(f.date) > +new Date(last.date))) return undefined

  const first = mine[0]
  const days = (+new Date(last.date) - +new Date(first.date)) / DAY
  const perDay = days >= 7 && first.mileage != null ? (last.mileage - first.mileage) / days : (vehicle.annualKm ?? 0) / 365
  const since = Math.max(0, (now.getTime() - +new Date(last.date)) / DAY)
  const driven = Math.max(vehicle.mileage - last.mileage, perDay * since, 0)
  const left = Math.max(0, size - (driven / 100) * per100)
  return { percent: Math.round(Math.min(1, left / size) * 100), kmLeft: Math.round(((left / per100) * 100) / 10) * 10 }
}

/** Kosten des Arbeitswegs hin und zurück, mit dem zuletzt selbst bezahlten Preis */
export function commuteCost(vehicle: Vehicle, fuel: FuelEntry[], everyday: Everyday): number | undefined {
  const unit = unitsFor(vehicle)[0]
  const per100 = averageConsumption(consumptionLegs(fuel, unit))?.per100 ?? vehicle.consumption
  if (!everyday.commute || !per100) return undefined
  const price = lastPrice(vehicle, fuel) ?? (ENERGY_PRICES[vehicle.fuel] ?? ENERGY_PRICES.Benzin).price
  return ((everyday.commute.km * 2) / 100) * per100 * price
}

const prices = (vehicle: Vehicle, fuel: FuelEntry[]) =>
  fuel
    .filter((f) => f.unit === unitsFor(vehicle)[0] && f.totalEur && f.amount > 0)
    .sort((a, b) => +new Date(a.date) - +new Date(b.date))
    .map((f) => (f.totalEur ?? 0) / f.amount)

export const lastPrice = (vehicle: Vehicle, fuel: FuelEntry[]) => prices(vehicle, fuel).at(-1)

/** Alles, worauf die App von sich aus hinweist, das Dringendste zuerst */
export function notices(
  input: {
    vehicle: Vehicle
    maintenance: MaintenanceItem[]
    documents: VehicleDocument[]
    fuel: FuelEntry[]
    activities: ActivityEntry[]
    plan: TravelPlan
    tripDone: number
    tripTotal: number
    everyday: Everyday
  },
  now = new Date(),
): Notice[] {
  const { vehicle, maintenance, documents, fuel, plan, everyday, tripDone, tripTotal } = input
  const out: Notice[] = todayHints(vehicle, maintenance, documents, now).map((h) => ({
    id: h.id,
    group: h.id === 'hu' || h.id.startsWith('doc-') ? 'deadline' : 'maintenance',
    tone: h.tone === 'danger' ? 'danger' : h.tone === 'warn' ? 'amber' : 'violet',
    title: h.title,
    text: h.text,
    to: h.to,
  }))
  const electric = vehicle.fuel === 'Elektro'

  const tank = tankLevel(vehicle, fuel, everyday, now)
  if (tank && tank.percent <= 25) {
    out.unshift({
      id: 'tank',
      group: 'fuel',
      tone: 'danger',
      title: electric ? 'Bald laden' : 'Bald tanken',
      text: `Geschätzt noch ${tank.percent} %, das reicht für etwa ${nr(tank.kmLeft, 0)} km. Vergleiche, wo es sich lohnt.`,
      to: '/refuel',
    })
  }

  const weather = everyday.weather
  if (weather && now.getTime() - +new Date(weather.at) < 6 * 3_600_000 && weather.temp <= 3) {
    out.push({
      id: 'frost',
      group: 'maintenance',
      tone: 'blue',
      title: weather.temp <= 0 ? 'Es ist Frost' : 'Glätte möglich',
      text: `${weather.temp} °C bei Dir. Denk an Scheibenfrostschutz, Eiskratzer und mehr Abstand.`,
      to: '/maintenance',
    })
  }

  const legs = consumptionLegs(fuel, unitsFor(vehicle)[0])
  const average = averageConsumption(legs.slice(0, -1))
  const latest = legs.at(-1)
  if (average && latest && legs.length >= 3 && latest.per100 > average.per100 * 1.1) {
    out.push({
      id: 'consumption',
      group: 'fuel',
      tone: 'amber',
      title: 'Verbrauch gestiegen',
      text: `${nr(latest.per100)} statt sonst ${nr(average.per100)} ${latest ? unitsFor(vehicle)[0] : ''}/100 km. Prüfe zuerst den Reifendruck.`,
      to: '/fuel',
    })
  }

  const paid = prices(vehicle, fuel)
  if (paid.length >= 3) {
    const before = paid.slice(0, -1).reduce((s, p) => s + p, 0) / (paid.length - 1)
    const cents = Math.round((before - paid[paid.length - 1]) * 100)
    if (cents >= 2) {
      out.push({
        id: 'price',
        group: 'fuel',
        tone: 'teal',
        title: electric ? 'Günstig geladen' : 'Günstig getankt',
        text: `${cents} ct je ${electric ? 'kWh' : 'Liter'} unter Deinem Schnitt. Dort lohnt es sich wieder.`,
        to: '/fuel',
      })
    }
  }

  if (plan.to.trim() && tripDone < tripTotal) {
    const days = plan.day ? Math.ceil((+new Date(plan.day) - now.getTime()) / DAY) : undefined
    if (days == null || (days >= 0 && days <= 30)) {
      out.push({
        id: 'trip',
        group: 'trip',
        tone: days != null && days <= 3 ? 'amber' : 'blue',
        title: `Reise nach ${plan.to.trim()}`,
        text: `${days == null ? '' : days === 0 ? 'Heute geht es los. ' : `Noch ${days} ${days === 1 ? 'Tag' : 'Tage'}. `}${tripTotal - tripDone} Punkte im Urlaubscheck sind offen.`,
        to: '/travel',
      })
    }
  }

  const rank = { danger: 0, amber: 1, teal: 2, violet: 2, blue: 2 }
  return out.sort((a, b) => rank[a.tone] - rank[b.tone])
}
