import { todayIso } from './format'

/** Umwandlung zwischen Formularfeldern und gespeicherten Werten */

/** "2026-06-04" aus einem ISO-Datum oder einer KI-Angabe – für <input type="date"> */
export function isoDay(value?: string) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Wert eines Datumsfeldes zurück in ein volles ISO-Datum */
export function fromDayInput(value: string) {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? todayIso() : d.toISOString()
}

/** Versteht „1.234,50", „1234.5" und „1.234" (deutscher Tausenderpunkt) */
export function parseAmount(value: string) {
  let text = value.replace(/[\s€]/g, '')
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '')
  const n = Number(text)
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined
}

export function parseMileage(value: string) {
  const n = Number(value.replace(/\D/g, ''))
  return Number.isFinite(n) && n > 0 ? n : undefined
}
