import type { Everyday, FuelEntry, MaintenanceItem, Vehicle } from '../types'
import { WEATHER_TEXT, formatDuration, shownWeather } from './live'
import { tankLevel } from './notices'
import { todayTiles, type TodayTile } from './today'
import { formatKm } from './format'

export type HomeTile = Omit<TodayTile, 'id'> & {
  id: TodayTile['id'] | 'commute' | 'weather' | 'tank'
  weatherIcon?: string
}

/**
 * Die drei Kacheln unter „Heute". Überfälliges geht immer vor, danach der Alltag
 * (Arbeitsweg, Wetter, Tank), und was davon fehlt, füllen HU, Wartung und Verbrauch auf.
 */
export function homeTiles(
  vehicle: Vehicle,
  maintenance: MaintenanceItem[],
  fuel: FuelEntry[],
  everyday: Everyday,
  now = new Date(),
): HomeTile[] {
  const daily: HomeTile[] = []
  const { commute } = everyday
  const weather = shownWeather(everyday.weather, now)
  if (commute) {
    daily.push({ id: 'commute', label: 'Arbeitsweg', value: formatKm(commute.km), hint: `≈ ${formatDuration(commute.minutes)}`, alert: false, to: '/week' })
  }
  if (weather) {
    daily.push({ id: 'weather', label: 'Wetter', value: `${weather.temp} °C`, hint: WEATHER_TEXT[weather.icon] ?? 'gerade bei Dir', alert: false, to: '/travel', weatherIcon: weather.icon })
  }
  const tank = tankLevel(vehicle, fuel, everyday, now)
  if (tank) {
    const low = tank.percent <= 25
    const electric = vehicle.fuel === 'Elektro'
    daily.push({
      id: 'tank',
      label: electric ? 'Akku' : 'Tank',
      value: `≈ ${tank.percent} %`,
      hint: low ? (electric ? 'Bald laden' : 'Bald tanken') : `etwa ${formatKm(tank.kmLeft)}`,
      alert: low,
      to: low ? '/refuel' : '/fuel',
    })
  }
  const all: HomeTile[] = [...daily, ...todayTiles(vehicle, maintenance, fuel)]
  const picked = [...all.filter((t) => t.alert), ...all.filter((t) => !t.alert)].slice(0, 3)
  return all.filter((t) => picked.includes(t))
}
