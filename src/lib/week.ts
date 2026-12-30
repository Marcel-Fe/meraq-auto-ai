import type { ActivityEntry, FuelEntry, Vehicle } from '../types'
import { averageConsumption, consumptionLegs, unitsFor } from './fuel'
import { eventKindOf } from './history'

/**
 * Der Wochenbericht. Er wird bei jedem Öffnen aus den Einträgen gerechnet statt
 * gespeichert: So bleibt jede frühere Woche abrufbar, und ein nachgetragener
 * Beleg steht auch in der Woche, in die er gehört.
 */
export interface WeekReport {
  start: Date
  /** Sonntag, für die Anzeige */
  lastDay: Date
  km?: { driven: number; since: string }
  costEur?: number
  fuelCount: number
  consumption?: { per100: number; unit: string }
  works: ActivityEntry[]
  isEmpty: boolean
}

/** Montag 0 Uhr der Woche, `offset` Wochen zurück. Über das Datum gerechnet, damit die Zeitumstellung nichts verschiebt */
export function weekStart(now: Date, offset = 0) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - offset * 7)
  return d
}

export function weekReport(
  vehicle: Vehicle,
  activities: ActivityEntry[],
  fuel: FuelEntry[],
  offset = 0,
  now = new Date(),
): WeekReport {
  const start = weekStart(now, offset)
  const end = weekStart(now, offset - 1)
  const lastDay = new Date(end)
  lastDay.setDate(lastDay.getDate() - 1)
  const inWeek = (iso: string) => {
    const t = new Date(iso).getTime()
    return t >= start.getTime() && t < end.getTime()
  }

  const readings = [...activities, ...fuel]
    .filter((e): e is typeof e & { mileage: number } => e.mileage != null)
    .map((e) => ({ date: e.date, km: e.mileage }))
    .sort((a, b) => +new Date(a.date) - +new Date(b.date) || a.km - b.km)
  const before = readings.filter((r) => new Date(r.date).getTime() < start.getTime()).at(-1)
  const last = readings.filter((r) => inWeek(r.date)).at(-1)
  const driven = before && last ? last.km - before.km : 0

  const paid = [...activities.map((a) => ({ date: a.date, eur: a.costEur })), ...fuel.map((f) => ({ date: f.date, eur: f.totalEur }))]
    .filter((p) => p.eur != null && inWeek(p.date))
  const refuels = fuel.filter((f) => inWeek(f.date))
  const works = activities.filter((a) => inWeek(a.date) && eventKindOf(a) !== 'note')

  const unit = unitsFor(vehicle)[0]
  const average = averageConsumption(consumptionLegs(fuel, unit).filter((l) => inWeek(l.date)))

  return {
    start,
    lastDay,
    km: before && driven > 0 ? { driven, since: before.date } : undefined,
    costEur: paid.length ? paid.reduce((s, p) => s + (p.eur ?? 0), 0) : undefined,
    fuelCount: refuels.length,
    consumption: average && { per100: average.per100, unit },
    works,
    isEmpty: !paid.length && !refuels.length && !works.length && !(driven > 0),
  }
}

/** Kilometerstände bis zum Ende der Woche, für die Kurve. Nur abgelesene Werte, nichts dazwischen erfunden */
export function mileageCurve(activities: ActivityEntry[], fuel: FuelEntry[], report: WeekReport): number[] {
  const end = new Date(report.lastDay.getFullYear(), report.lastDay.getMonth(), report.lastDay.getDate() + 1)
  return [...activities, ...fuel]
    .filter((e): e is typeof e & { mileage: number } => e.mileage != null && new Date(e.date) < end)
    .sort((a, b) => +new Date(a.date) - +new Date(b.date) || a.mileage - b.mileage)
    .slice(-8)
    .map((e) => e.mileage)
}

/** Was an der Woche auffällt. Gerechnet aus den Einträgen, ohne KI und ohne Vermutung über das Warum */
export interface Insight {
  icon: 'cost' | 'fuel' | 'road' | 'commute' | 'work'
  text: string
}

export const percentChange = (now?: number, before?: number) =>
  now == null || !before ? undefined : Math.round(((now - before) / before) * 100)

export function weekInsights(
  report: WeekReport,
  previous: WeekReport,
  fuel: FuelEntry[],
  vehicle: Vehicle,
  commuteEur?: number,
): Insight[] {
  const out: Insight[] = []
  const nr = (n: number, digits = 1) => n.toLocaleString('de-DE', { maximumFractionDigits: digits })
  const p = percentChange(report.costEur, previous.costEur)
  if (p != null) {
    out.push({
      icon: 'cost',
      text: p === 0 ? 'Du hast so viel ausgegeben wie in der Vorwoche.' : `Du hast ${Math.abs(p)} % ${p < 0 ? 'weniger' : 'mehr'} ausgegeben als in der Vorwoche.`,
    })
  }
  const legs = consumptionLegs(fuel, unitsFor(vehicle)[0])
  const average = averageConsumption(legs)
  if (report.consumption && average && legs.length > 1) {
    const diff = report.consumption.per100 - average.per100
    out.push({
      icon: 'fuel',
      text: Math.abs(diff) < 0.1
        ? `Dein Verbrauch liegt genau im Schnitt von ${nr(average.per100)} ${report.consumption.unit}.`
        : `Dein Verbrauch liegt ${nr(Math.abs(diff))} ${report.consumption.unit} ${diff < 0 ? 'unter' : 'über'} Deinem Schnitt.`,
    })
  }
  if (report.km && report.consumption && report.costEur != null && !report.works.length) {
    out.push({ icon: 'road', text: `Das sind rund ${nr((report.costEur / report.km.driven) * 100, 2)} € je 100 km.` })
  }
  if (commuteEur) {
    out.push({ icon: 'commute', text: `Dein Arbeitsweg kostet hin und zurück etwa ${nr(commuteEur, 2)} €, bei fünf Tagen rund ${nr(commuteEur * 5, 0)} € in der Woche.` })
  }
  if (report.works.length) {
    out.push({ icon: 'work', text: `${report.works.length === 1 ? 'Eine Arbeit' : `${report.works.length} Arbeiten`} am Fahrzeug erledigt.` })
  }
  return out
}

/** Frühere Wochen mit Einträgen, neueste zuerst, höchstens ein Jahr zurück */
export function weekArchive(
  vehicle: Vehicle,
  activities: ActivityEntry[],
  fuel: FuelEntry[],
  now = new Date(),
): { offset: number; report: WeekReport }[] {
  return Array.from({ length: 52 }, (_, i) => i + 1)
    .map((offset) => ({ offset, report: weekReport(vehicle, activities, fuel, offset, now) }))
    .filter((w) => !w.report.isEmpty)
}

/** Ausgaben der laufenden Woche mit den fünf davor. Ohne Eintrag in dieser Woche gibt es nichts zu zeigen */
export function weekCosts(vehicle: Vehicle, activities: ActivityEntry[], fuel: FuelEntry[], now = new Date()) {
  const weeks = [5, 4, 3, 2, 1, 0].map((offset) => weekReport(vehicle, activities, fuel, offset, now).costEur)
  const current = weeks[5]
  if (current == null) return null
  return { now: current, bars: weeks.map((w) => w ?? 0), percent: percentChange(current, weeks[4]) }
}
