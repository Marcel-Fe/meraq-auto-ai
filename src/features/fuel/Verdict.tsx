import { Symbol3D } from '../../components/Symbol'
import { cn } from '../../components/ui'
import { RESERVE_KM, breakEvenCents, type Advice, type Car } from '../../lib/fuelAdvice'
import { formatEurCents } from '../../lib/format'

const nr = (n: number, digits = 1) => n.toLocaleString('de-DE', { maximumFractionDigits: digits })

export function Verdict({ advice, car, nameOf, place, unit, askRange = true }: { advice: Advice; car: Car; nameOf: (id: string) => string; place: string; unit: string; askRange?: boolean }) {
  const { best, reason, saving, risky } = advice
  if (!best) {
    return (
      <div className="glow-danger flex items-center gap-3 rounded-[20px] p-4">
        <Symbol3D name="warndreieck" size={56} />
        <div className="min-w-0">
          <p className="text-[18px] leading-tight font-bold">Das schaffst Du nicht sicher</p>
          <p className="mt-1 text-[13.5px] leading-relaxed">
            Deine Reichweite ist kürzer als der Weg. Suche über Google Maps eine {place}, die näher liegt.
          </p>
        </div>
      </div>
    )
  }
  const extra = best.onRoute ? breakEvenCents(car, best.price, 10) : 0
  const text =
    reason === 'nearest'
      ? `Es bleiben weniger als ${RESERVE_KM} km Reserve. Nimm die nächste ${place}, der Preis ist jetzt zweitrangig.`
      : reason === 'closer'
        ? `Der Unterschied liegt bei nur ${formatEurCents(saving)}. Dafür lohnt kein weiterer Weg.`
        : reason === 'cheaper'
          ? `Du sparst ${formatEurCents(saving)} gegenüber der nächstbesten, der Umweg ist schon eingerechnet.`
          : advice.rated.length > 1
            ? `Die einzige, die Du sicher erreichst. Du zahlst etwa ${formatEurCents(best.total)}.`
            : `Hier zahlst Du etwa ${formatEurCents(best.total)}. Trage eine zweite ${place} ein, um zu vergleichen.`
  return (
    <div data-verdict={best.id} className={cn('rounded-[20px] p-4', reason === 'nearest' ? 'glow-amber' : 'glow-ok')}>
      <div className="flex items-center gap-3.5">
        <Symbol3D name={reason === 'nearest' ? 'warndreieck' : reason === 'cheaper' ? 'sparschwein' : unit === 'kWh' ? 'laden' : 'tanken'} size={62} glow />
        <div className="min-w-0">
          <p className="text-[12.5px] text-ink-muted">Mein Rat</p>
          <p className="text-[20px] leading-tight font-bold break-words">{nameOf(best.id)}</p>
          <p className="tnum mt-1 text-[13.5px] leading-relaxed">{text}</p>
        </div>
      </div>
      {risky && (
        <p className="mt-3 border-t border-white/12 pt-3 text-[13px] leading-relaxed">
          {nameOf(risky.id)} wäre billiger, aber mit {nr(car.kmLeft ?? 0, 0)} km Reichweite nicht sicher zu erreichen.
        </p>
      )}
      {askRange && car.kmLeft == null && (
        <p className="mt-3 border-t border-white/12 pt-3 text-[13px] leading-relaxed">
          Trage oben ein, wie weit Du noch kommst. Dann warnt Dich die App, wenn es knapp wird.
        </p>
      )}
      {advice.rated.length === 1 && extra > 0 && (
        <p className="tnum mt-3 border-t border-white/12 pt-3 text-[13px] leading-relaxed">
          Gut zu wissen: 10 km Umweg lohnen sich erst, wenn es dort mehr als {extra} Cent je {unit === 'l' ? 'Liter' : unit} billiger ist.
        </p>
      )}
    </div>
  )
}
