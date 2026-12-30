import type { ActivityEntry, FuelEntry, MaintenanceItem, Vehicle, VehicleDocument } from '../types'
import { formatDate, formatKm, formatRelative } from './format'
import { averageConsumption, consumptionLegs, unitsFor } from './fuel'
import { maintenanceStatus, sortByUrgency } from './maintenance'

/** Ein Hinweis unter „Heute" auf der Startseite */
export interface TodayHint {
  id: string
  tone: 'danger' | 'warn' | 'info'
  title: string
  text: string
  to: string
}

const DAY = 86_400_000
const RANK = { danger: 0, warn: 1, info: 2 }

/** Ab hier gilt der Kilometerstand als veraltet – Wartung und Wert hängen daran */
export const MILEAGE_STALE_DAYS = 60

const daysUntil = (iso: string, now: Date) => (new Date(iso).getTime() - now.getTime()) / DAY

export function mileageIsStale(vehicle: Vehicle, now = new Date()) {
  const age = -daysUntil(vehicle.mileageUpdatedAt, now)
  return !(age <= MILEAGE_STALE_DAYS)
}

/**
 * Was heute wirklich ansteht, das Dringendste zuerst. Nur aus gespeicherten
 * Daten – Wetter, Verkehr und Spritpreise bräuchten einen Anbieter und fehlen
 * deshalb, statt mit Platzhaltern dazustehen.
 */
export function todayHints(
  vehicle: Vehicle,
  maintenance: MaintenanceItem[],
  documents: VehicleDocument[],
  now = new Date(),
): TodayHint[] {
  const hints: TodayHint[] = []

  if (vehicle.huDue) {
    const days = daysUntil(vehicle.huDue, now)
    if (days < 60) {
      hints.push({
        id: 'hu',
        tone: days < 0 ? 'danger' : 'warn',
        title: days < 0 ? 'Hauptuntersuchung überfällig' : 'Hauptuntersuchung steht an',
        text: `Termin ${formatDate(vehicle.huDue)} · ${formatRelative(vehicle.huDue)}`,
        to: '/workshops',
      })
    }
  }

  for (const doc of documents) {
    if (!doc.expiresAt) continue
    const days = daysUntil(doc.expiresAt, now)
    if (days >= 60) continue
    hints.push({
      id: `doc-${doc.id}`,
      tone: days < 0 ? 'danger' : 'warn',
      title: `${doc.title} ${days < 0 ? 'ist abgelaufen' : 'läuft bald ab'}`,
      text: `${formatDate(doc.expiresAt)} · ${formatRelative(doc.expiresAt)}`,
      to: '/documents',
    })
  }

  for (const s of sortByUrgency(maintenance.map((m) => maintenanceStatus(m, vehicle)))) {
    if (s.state === 'ok') continue
    hints.push({
      id: s.item.id,
      tone: s.state === 'overdue' ? 'danger' : s.state === 'due' ? 'warn' : 'info',
      title: s.item.label,
      text: `Laut Wartungsplan ${s.dueLabel}`,
      to: '/maintenance',
    })
  }

  if (mileageIsStale(vehicle, now)) {
    hints.push({
      id: 'mileage',
      tone: 'info',
      title: 'Kilometerstand aktualisieren',
      text: `Zuletzt am ${formatDate(vehicle.mileageUpdatedAt)} eingetragen`,
      to: '/vehicle',
    })
  }

  return hints.sort((a, b) => RANK[a.tone] - RANK[b.tone])
}

/** Die drei Kacheln unter „Heute": HU, nächste Wartung, Verbrauch. Ohne Angabe steht da, was fehlt */
export interface TodayTile {
  id: 'hu' | 'maintenance' | 'fuel'
  label: string
  value: string
  hint: string
  alert: boolean
  to: string
}

export function todayTiles(vehicle: Vehicle, maintenance: MaintenanceItem[], fuel: FuelEntry[]): TodayTile[] {
  const huOver = !!vehicle.huDue && new Date(vehicle.huDue).getTime() < Date.now()
  const next = sortByUrgency(maintenance.map((m) => maintenanceStatus(m, vehicle)))[0]
  const over = next?.state === 'overdue'
  const byKm = next?.kmLeft != null && (next.daysLeft == null || next.kmLeft / 40 < next.daysLeft)
  const measured = averageConsumption(consumptionLegs(fuel, unitsFor(vehicle)[0]))
  const per100 = measured?.per100 ?? vehicle.consumption
  const electric = vehicle.fuel === 'Elektro'
  return [
    {
      id: 'hu',
      label: 'HU / AU',
      value: !vehicle.huDue ? '—' : huOver ? 'überfällig' : new Date(vehicle.huDue).toLocaleDateString('de-DE', { month: '2-digit', year: 'numeric' }),
      hint: !vehicle.huDue ? 'Datum eintragen' : huOver ? `seit ${formatDate(vehicle.huDue)}` : formatRelative(vehicle.huDue),
      alert: huOver,
      to: vehicle.huDue ? '/workshops' : `/vehicle/${vehicle.id}/edit`,
    },
    {
      id: 'maintenance',
      label: next?.item.label ?? 'Wartung',
      value: !next
        ? '—'
        : over
          ? 'fällig'
          : byKm
            ? formatKm(next.kmLeft ?? 0)
            : next.daysLeft != null
              ? `${Math.max(0, next.daysLeft)} Tage`
              : '—',
      hint: next ? 'laut Wartungsplan' : 'Plan anlegen',
      alert: over,
      to: '/maintenance',
    },
    {
      id: 'fuel',
      label: 'Verbrauch',
      value: per100 ? `${per100.toLocaleString('de-DE', { maximumFractionDigits: 1 })} ${unitsFor(vehicle)[0]}` : '—',
      hint: measured ? 'je 100 km, gemessen' : per100 ? 'je 100 km, Angabe' : electric ? 'Laden eintragen' : 'Tanken eintragen',
      alert: false,
      to: '/fuel',
    },
  ]
}

/** Erfasste Kosten eines Kalendermonats samt Tanken; `offset` 0 = laufender, 1 = Vormonat */
export function monthCosts(
  activities: ActivityEntry[],
  fuel: FuelEntry[],
  offset = 0,
  now = new Date(),
) {
  const month = new Date(now.getFullYear(), now.getMonth() - offset, 1)
  const paid = [
    ...activities.map((a) => ({ date: a.date, eur: a.costEur })),
    ...fuel.map((f) => ({ date: f.date, eur: f.totalEur })),
  ]
  const entries = paid.filter((p) => {
    const d = new Date(p.date)
    return (
      p.eur != null && d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth()
    )
  })
  return {
    label: month.toLocaleDateString('de-DE', { month: 'long' }),
    count: entries.length,
    totalEur: entries.reduce((sum, p) => sum + (p.eur ?? 0), 0),
  }
}
