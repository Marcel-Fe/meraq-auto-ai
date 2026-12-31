import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, LocateFixed, Navigation } from 'lucide-react'
import { Symbol3D } from '../../components/Symbol'
import { Button, Skeleton, cn } from '../../components/ui'
import { useAppStore } from '../../store/useAppStore'
import { FuelPriceError, ROAD_FACTOR, findPrices, gradeFor, type LiveStation } from '../../lib/fuelPrices'
import { adviseFuel, type Car } from '../../lib/fuelAdvice'
import { formatEurCents } from '../../lib/format'
import { pinUrl } from '../../lib/travel'
import type { Vehicle } from '../../types'
import { Verdict } from './Verdict'

const GRADE_NAME = { e5: 'Super E5', e10: 'Super E10', diesel: 'Diesel' }
const price = (n: number) => `${n.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} €`

/** Echte Preise rund um einen Ort, sortiert nach dem, was die Füllung samt Umweg kostet */
export function LivePrices({
  vehicle,
  car,
  locate,
  label,
  radiusKm,
  onBest,
}: {
  vehicle: Vehicle
  car?: Car
  locate: () => Promise<{ lat: number; lon: number }>
  label: string
  radiusKm: number
  onBest?: (price: number) => void
}) {
  const { fuelKey, e10 } = useAppStore((s) => s.settings)
  const grade = gradeFor(vehicle, e10)
  const [stations, setStations] = useState<LiveStation[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [all, setAll] = useState(false)

  const load = async () => {
    if (!grade || !fuelKey || busy) return
    setBusy(true)
    setError('')
    try {
      const found = (await findPrices(await locate(), radiusKm, grade, fuelKey)).filter((s) => s.open)
      setStations(found)
      if (found.length) onBest?.(Math.min(...found.map((s) => s.price)))
    } catch (err) {
      setError(err instanceof FuelPriceError || err instanceof Error ? err.message : 'Das hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  if (!grade) return null
  if (!fuelKey) {
    return (
      <Link to="/settings?feld=preise" className="glow-amber flex items-center gap-3.5 rounded-[18px] p-3.5 active:scale-[.99]">
        <Symbol3D name="tanken" size={46} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">Echte Spritpreise einschalten</span>
          <span className="block text-[12.5px] leading-snug text-ink-muted">Einmal einen kostenlosen Schlüssel eintragen</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-ink-muted" />
      </Link>
    )
  }

  const advice =
    car && stations?.length
      ? adviseFuel(car, stations.map((s) => ({ id: s.id, price: s.price, km: Math.round(s.km * ROAD_FACTOR * 10) / 10, onRoute: false })))
      : undefined
  const totalOf = (id: string) => advice?.rated.find((r) => r.id === id)?.total
  const sorted = [...(stations ?? [])]
    .sort((a, b) => Number(b.id === advice?.best?.id) - Number(a.id === advice?.best?.id) || (totalOf(a.id) ?? a.price) - (totalOf(b.id) ?? b.price) || a.km - b.km)
  const shown = all ? sorted : sorted.slice(0, 5)

  return (
    <div className="space-y-3" data-prices>
      {!stations && !busy && (
        <Button type="button" full icon={<LocateFixed size={18} />} onClick={() => void load()}>
          {label}
        </Button>
      )}
      {busy && <Skeleton className="h-20 w-full" />}
      {error && <p role="alert" className="text-[13px] leading-relaxed text-warn">{error}</p>}
      {stations?.length === 0 && <p className="text-[13.5px] leading-relaxed text-ink-muted">Im Umkreis von {radiusKm} km hat gerade keine Tankstelle mit Preis für {GRADE_NAME[grade]} offen.</p>}
      {advice && car && (
        <Verdict advice={advice} car={car} nameOf={(id) => stations?.find((s) => s.id === id)?.name ?? 'Tankstelle'} place="Tankstelle" unit="l" askRange={!onBest} />
      )}
      {shown.length > 0 && (
        <>
          <ul className="space-y-2">
            {shown.map((s) => {
              const total = totalOf(s.id)
              return (
                <li key={s.id}>
                  <a
                    href={pinUrl(s)}
                    target="_blank"
                    rel="noreferrer"
                    className={cn('flex items-center gap-3 rounded-[16px] p-3 active:scale-[.99]', s.id === advice?.best?.id ? 'glow-ok' : 'glass')}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-semibold">{s.name}</span>
                      <span className="block truncate text-[12px] text-ink-muted">{s.address}</span>
                      <span className="tnum block text-[12px] text-ink-muted">
                        etwa {(s.km * ROAD_FACTOR).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km{total != null && ` · mit Umweg ${formatEurCents(total)}`}
                      </span>
                    </span>
                    <span className="tnum shrink-0 text-[18px] font-bold">{price(s.price)}</span>
                    <Navigation size={16} className="shrink-0 text-brand-teal" />
                  </a>
                </li>
              )
            })}
          </ul>
          {sorted.length > shown.length && (
            <Button type="button" variant="outline" full onClick={() => setAll(true)}>
              Alle {sorted.length} Tankstellen zeigen
            </Button>
          )}
          <p className="text-[11px] leading-relaxed text-ink-muted">
            {GRADE_NAME[grade]}, Stand jetzt. Entfernung aus der Luftlinie geschätzt. Quelle:{' '}
            <a className="underline underline-offset-2" href="https://www.tankerkoenig.de" target="_blank" rel="noreferrer">Tankerkönig</a>, MTS-K,{' '}
            <a className="underline underline-offset-2" href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noreferrer">CC BY 4.0</a>
          </p>
        </>
      )}
    </div>
  )
}
