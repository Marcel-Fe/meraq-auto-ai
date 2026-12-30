import { Badge } from './ui'

/** Veränderung zur Vorwoche. Weniger ist bei Kosten und Verbrauch gut; `neutral` wertet nicht */
export function ChangeBadge({ percent, neutral = false }: { percent?: number; neutral?: boolean }) {
  if (percent == null) return null
  const tone = neutral || percent === 0 ? 'neutral' : percent < 0 ? 'ok' : 'warn'
  return (
    <Badge tone={tone} className="tnum px-2.5 py-1 text-[12px]">
      {percent > 0 ? '+' : percent < 0 ? '−' : '±'}
      {Math.abs(percent)} %
    </Badge>
  )
}
