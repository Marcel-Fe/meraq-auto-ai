import { Symbol3D, type SymbolName } from './Symbol'

const SYMBOLS: Record<string, SymbolName> = {
  'clear-day': 'sonne',
  'clear-night': 'nacht',
  'partly-cloudy-day': 'wolke-sonne',
  'partly-cloudy-night': 'nacht',
  cloudy: 'wolke',
  fog: 'nebel',
  wind: 'nebel',
  rain: 'regen',
  sleet: 'schnee',
  snow: 'schnee',
  hail: 'regen',
  thunderstorm: 'gewitter',
}

export function WeatherIcon({ icon, size = 44 }: { icon: string; size?: number }) {
  return <Symbol3D name={SYMBOLS[icon] ?? 'wolke'} size={size} />
}
