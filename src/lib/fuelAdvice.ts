/** Tank-Berater: Welche von mehreren Tankstellen lohnt sich wirklich, mit Umweg und Restreichweite */

export interface Station {
  id: string
  /** € je Liter, kWh oder Kilogramm */
  price: number
  /** Einfache Entfernung in Kilometern */
  km: number
  onRoute: boolean
}

export interface Car {
  per100: number
  amount: number
  /** Restreichweite; unbekannt = es wird nicht vor einem leeren Tank gewarnt */
  kmLeft?: number
}

export type Reach = 'ok' | 'tight' | 'out'

export interface Rated extends Station {
  /** Zusätzliche Kilometer hin und zurück */
  detourKm: number
  detourEur: number
  /** Füllung samt Umweg */
  total: number
  reach: Reach
}

export interface Advice {
  best?: Rated
  /** 'closer': Der Preisunterschied ist den Weg nicht wert; 'nearest': alle sind knapp, Sicherheit geht vor */
  reason: 'only' | 'cheaper' | 'closer' | 'nearest' | 'none'
  /** Vorsprung vor der nächstbesten erreichbaren Tankstelle */
  saving: number
  /** Billiger, aber mit der Restreichweite nicht sicher zu erreichen */
  risky?: Rated
  rated: Rated[]
}

/** So viele Kilometer sollen bei der Ankunft mindestens noch übrig sein */
export const RESERVE_KM = 15
/** Darunter lohnt das Umfahren nicht: Preise ändern sich schneller, als man dort ist */
export const MIN_SAVING = 0.5

const reachOf = (km: number, kmLeft?: number): Reach =>
  kmLeft == null || kmLeft - km >= RESERVE_KM ? 'ok' : kmLeft > km ? 'tight' : 'out'

export function adviseFuel(car: Car, stations: Station[]): Advice {
  const rated = stations.map((s): Rated => {
    const detourKm = s.onRoute ? 0 : s.km * 2
    const detourEur = (detourKm / 100) * car.per100 * s.price
    return { ...s, detourKm, detourEur, total: car.amount * s.price + detourEur, reach: reachOf(s.km, car.kmLeft) }
  })
  const safe = rated.filter((r) => r.reach === 'ok').sort((a, b) => a.total - b.total)

  if (!safe.length) {
    const nearest = rated.filter((r) => r.reach === 'tight').sort((a, b) => a.km - b.km)[0]
    return { best: nearest, reason: nearest ? 'nearest' : 'none', saving: 0, rated }
  }

  const [cheapest, second] = safe
  const best = safe
    .filter((r) => r.total - cheapest.total < MIN_SAVING)
    .sort((a, b) => a.detourKm - b.detourKm || a.km - b.km || a.total - b.total)[0]
  const risky = rated.filter((r) => r.reach !== 'ok' && best.total - r.total >= MIN_SAVING).sort((a, b) => a.total - b.total)[0]
  const gap = second ? second.total - cheapest.total : 0
  return {
    best,
    reason: !second ? 'only' : gap < MIN_SAVING ? 'closer' : 'cheaper',
    saving: gap,
    risky,
    rated,
  }
}

/** Ab wie viel Cent Preisunterschied sich ein Umweg gegenüber einer Tankstelle am Weg rechnet */
export function breakEvenCents(car: Car, price: number, detourKm: number) {
  const used = (detourKm / 100) * car.per100
  return Math.ceil(((price * used) / (car.amount + used)) * 100)
}

/** Versteht „1,749", „1.749", „174,9" und „1749" – parseAmount läse den Punkt als Tausender */
export function parsePrice(value: string) {
  const n = Number(value.replace(/[\s€]/g, '').replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0) return undefined
  const euro = n >= 1000 ? n / 1000 : n >= 10 ? n / 100 : n
  return euro < 10 ? Math.round(euro * 1000) / 1000 : undefined
}

/** Entfernung; anders als bei Geldbeträgen ist die Null hier eine gültige Angabe */
export function parseKm(value: string) {
  const text = value.replace(/km|\s/gi, '').replace(',', '.')
  const n = Number(text)
  return text && Number.isFinite(n) && n >= 0 && n < 2000 ? n : undefined
}
