import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Symbol3D, type SymbolName } from '../../components/Symbol'
import { Button, Card, Field, Input, Skeleton, cn } from '../../components/ui'
import { useAppStore, useTravelPlan, useVehicleFuel, useVehicleMaintenance } from '../../store/useAppStore'
import { findForecast, formatDuration, placeAt, type DayForecast } from '../../lib/live'
import { findNearby, type NearbyPlace } from '../../lib/nearby'
import { tankLevel } from '../../lib/notices'
import { countryPoints, planStops, tripHints, type TripHint, type TripStop } from '../../lib/tripPlan'
import { gradeFor } from '../../lib/fuelPrices'
import { parseKm } from '../../lib/fuelAdvice'
import { unitsFor } from '../../lib/fuel'
import { formatKm } from '../../lib/format'
import { isoDay, parseAmount } from '../../lib/entryForm'
import { pinUrl } from '../../lib/travel'
import type { RouteInfo, Vehicle } from '../../types'
import { LivePrices } from '../fuel/LivePrices'

interface Found {
  places: Record<string, NearbyPlace[]>
  cities: Record<string, string | undefined>
  countryOf: Record<string, string | undefined>
  countries: string[]
  forecast?: DayForecast
  failed: boolean
}

/** Zurück und wieder hin soll die freien Dienste nicht noch einmal fragen. Nur im Arbeitsspeicher */
const cache = new Map<string, Found>()

async function lookUp(route: RouteInfo, stops: TripStop[], vehicle: Vehicle, day: string, signal: AbortSignal): Promise<Found> {
  const points = countryPoints(route, stops)
  const [places, forecast, ...at] = await Promise.all([
    findNearby(stops, vehicle, signal).catch(() => null),
    findForecast(route.to, day, signal).catch(() => undefined),
    ...points.map((p) => placeAt(p, signal).catch(() => ({}) as { city?: string; country?: string })),
  ])
  const named = stops.slice(0, 5)
  return {
    places: places ?? {},
    failed: !places,
    forecast,
    cities: Object.fromEntries(named.map((s, i) => [s.id, at[i]?.city])),
    countryOf: Object.fromEntries(named.map((s, i) => [s.id, at[i]?.country])),
    countries: [...new Set(at.flatMap((a) => a.country ?? []))],
  }
}

export function TripPlan({ vehicle, route, onPrice }: { vehicle: Vehicle; route: RouteInfo; onPrice: (price: number) => void }) {
  const plan = useTravelPlan(vehicle.id)
  const fuel = useVehicleFuel()
  const maintenance = useVehicleMaintenance()
  const everyday = useAppStore((s) => s.everyday)
  const allDiagnoses = useAppStore((s) => s.diagnoses)
  const updateTravelPlan = useAppStore((s) => s.updateTravelPlan)
  const updateVehicle = useAppStore((s) => s.updateVehicle)
  const [per100, setPer100] = useState(vehicle.consumption ? String(vehicle.consumption).replace('.', ',') : '')
  const guessed = tankLevel(vehicle, fuel, everyday)?.kmLeft
  const kmLeft = plan.rangeKm ?? guessed
  const [range, setRange] = useState(kmLeft != null ? String(kmLeft) : '')
  const [round, setRound] = useState(0)
  const [found, setFound] = useState<Found | null>(null)

  const electric = vehicle.fuel === 'Elektro'
  const fullKm = everyday.tankLiters && vehicle.consumption ? (everyday.tankLiters / vehicle.consumption) * 100 : undefined
  const stops = useMemo(() => planStops(route, kmLeft, fullKm), [route, kmLeft, fullKm])
  const today = isoDay(new Date().toISOString())
  const day = plan.day && plan.day > today ? plan.day : today
  const id = JSON.stringify([vehicle.fuel, route.from, route.to, route.km, day, stops.map((s) => [s.id, s.km, s.fuel])])

  useEffect(() => {
    const known = cache.get(id)
    if (known) {
      setFound(known)
      return
    }
    setFound(null)
    const controller = new AbortController()
    // Beim Tippen der Reichweite nicht für jede Ziffer fragen
    const timer = setTimeout(() => {
      void lookUp(route, stops, vehicle, day, controller.signal).then((result) => {
        if (controller.signal.aborted) return
        if (!result.failed) cache.set(id, result)
        setFound(result)
      })
    }, 700)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
    // `id` steht für alles, was die Abfrage verändert
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, round])

  const hints = tripHints({
    vehicle,
    route,
    day: plan.day,
    kmLeft,
    countries: found?.countries ?? [],
    forecast: found?.forecast,
    maintenance,
    diagnoses: allDiagnoses.filter((d) => d.vehicleId === vehicle.id),
  })
  const fuelStop = stops.find((s) => s.fuel)

  return (
    <>
      <Card className="grid grid-cols-2 items-end gap-3">
        <Field label="Reicht noch (km)">
          <Input
            inputMode="numeric"
            placeholder="z. B. 350"
            value={range}
            onChange={(e) => {
              setRange(e.target.value)
              updateTravelPlan(vehicle.id, { rangeKm: parseKm(e.target.value) })
            }}
          />
        </Field>
        <Field label={`${unitsFor(vehicle)[0]}/100 km`}>
          <Input
            inputMode="decimal"
            placeholder={electric ? '18' : '7,0'}
            value={per100}
            onChange={(e) => {
              setPer100(e.target.value)
              const n = parseAmount(e.target.value)
              updateVehicle(vehicle.id, { consumption: n && n < 100 ? n : undefined })
            }}
          />
        </Field>
        <p className="col-span-2 text-[12px] leading-relaxed text-ink-muted">Beides zeigt Dir der Bordcomputer. Den Verbrauch merkt sich die App.</p>
      </Card>

      <section aria-label="Dein Plan">
        <h2 className="mb-3 text-[17px] font-semibold">Dein Plan</h2>
        <ol className="space-y-3">
          <Point symbol="auto" title={route.from.label.split(',')[0]} time="Start">
            {kmLeft != null && !fuelStop && (
              <p className="text-[13px] leading-relaxed text-ok">{electric ? 'Der Akku' : 'Der Tank'} reicht bis zum Ziel.</p>
            )}
          </Point>
          {stops.map((s) => (
            <Stop key={s.id} stop={s} vehicle={vehicle} found={found} kmLeft={s === fuelStop && kmLeft != null ? Math.max(0, kmLeft - s.km) : undefined} onPrice={onPrice} />
          ))}
          <Point symbol="schild" title={route.to.label.split(',')[0]} time={`${formatKm(route.km)} · ${formatDuration(route.minutes)} Fahrzeit`}>
            {found?.forecast && (
              <p className="tnum text-[13px] text-ink-muted">
                {day === today ? 'Heute' : 'Am Reisetag'} {found.forecast.min} bis {found.forecast.max} °C
                {found.forecast.snow ? ', Schnee möglich' : found.forecast.rainMm >= 1 ? ', Regen möglich' : ', trocken'}
              </p>
            )}
          </Point>
        </ol>
        {found?.failed && (
          <div className="mt-3 space-y-2">
            <p role="alert" className="text-[13px] leading-relaxed text-warn">Restaurants und Tankstellen ließen sich gerade nicht laden.</p>
            <Button full variant="outline" onClick={() => setRound((n) => n + 1)}>Noch einmal versuchen</Button>
          </div>
        )}
      </section>

      <section aria-label="Darauf achten">
        <h2 className="mb-3 text-[17px] font-semibold">Darauf achten</h2>
        <ul className="space-y-2.5">
          {hints.map((h) => <li key={h.id}><Hint hint={h} /></li>)}
          {hints.length === 0 && <li className="text-[13.5px] text-ink-muted">Nichts Besonderes. Gute Fahrt!</li>}
        </ul>
      </section>
      <p className="text-[11px] leading-relaxed text-ink-muted">
        Restaurants und Tankstellen: ©{' '}
        <a className="underline underline-offset-2" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap-Mitwirkende</a>
        , ohne Bewertungen und nicht immer vollständig. Vorhersage: Deutscher Wetterdienst über{' '}
        <a className="underline underline-offset-2" href="https://brightsky.dev/" target="_blank" rel="noreferrer">Bright Sky</a>.
      </p>
    </>
  )
}

function Point({ symbol, title, time, children, tone }: { symbol: SymbolName; title: string; time: string; children?: React.ReactNode; tone?: string }) {
  return (
    <li className={cn('rounded-[20px] p-4', tone ?? 'glass')}>
      <div className="flex items-center gap-3">
        <Symbol3D name={symbol} size={44} />
        <div className="min-w-0">
          <p className="text-[16px] leading-tight font-semibold break-words">{title}</p>
          <p className="tnum mt-0.5 text-[12.5px] text-ink-muted">{time}</p>
        </div>
      </div>
      {children && <div className="mt-3 space-y-3">{children}</div>}
    </li>
  )
}

function Stop({ stop, vehicle, found, kmLeft, onPrice }: { stop: TripStop; vehicle: Vehicle; found: Found | null; kmLeft?: number; onPrice: (price: number) => void }) {
  const electric = vehicle.fuel === 'Elektro'
  const all = found?.places[stop.id] ?? []
  const pick = (type: NearbyPlace['type'], n: number) => all.filter((p) => p.type === type).slice(0, n)
  const live = stop.fuel && found?.countryOf[stop.id] === 'DE' && !!gradeFor(vehicle)
  const what = stop.pause ? (stop.fuel ? (electric ? 'Pause und laden' : 'Pause und tanken') : 'Pause') : electric ? 'Laden' : 'Tanken'
  const city = found?.cities[stop.id]
  const eat = [...pick('rest', 2), ...pick('food', 4)]
  const pumps = pick('fuel', 3)
  const amount = vehicle.kind === 'motorcycle' ? 12 : 40

  return (
    <Point
      symbol={stop.fuel ? (electric ? 'laden' : 'tanken') : 'historie'}
      title={city ? `${what} bei ${city}` : what}
      time={`nach ${formatKm(stop.km)} · ${formatDuration(stop.minutes)}`}
      tone={stop.fuel ? 'glow-amber' : undefined}
    >
      {!found && <Skeleton className="h-14 w-full" />}
      {live && (
        <LivePrices
          vehicle={vehicle}
          car={vehicle.consumption ? { per100: vehicle.consumption, amount, kmLeft } : undefined}
          locate={async () => stop}
          label="Preise hier holen"
          radiusKm={10}
          onBest={onPrice}
        />
      )}
      {stop.fuel && pumps.length > 0 && <Places title={electric ? 'Ladestationen' : 'Tankstellen'} list={pumps} />}
      {stop.pause && eat.length > 0 && <Places title="Essen und Rasten" list={eat} />}
      {found && !found.failed && ((stop.pause && !eat.length) || (stop.fuel && !pumps.length)) && (
        <p className="text-[13px] leading-relaxed text-ink-muted">
          Im Umkreis von 5 km ist hier {stop.fuel && !pumps.length ? (electric ? 'keine Ladestation' : 'keine Tankstelle') : 'kein Restaurant'} eingetragen. Halte etwas früher Ausschau.
        </p>
      )}
    </Point>
  )
}

function Places({ title, list }: { title: string; list: NearbyPlace[] }) {
  return (
    <div>
      <p className="mb-1 text-[12.5px] font-semibold text-ink-muted">{title}</p>
      <ul className="divide-y divide-white/8">
        {list.map((p) => (
          <li key={p.id}>
            <a href={pinUrl(p)} target="_blank" rel="noreferrer" className="flex min-h-12 items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium">{p.name}</span>
                <span className="tnum block truncate text-[12px] text-ink-muted">
                  {p.label} · {p.km.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km vom Haltepunkt
                </span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-ink-muted" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Hint({ hint }: { hint: TripHint }) {
  const look = cn('flex items-center gap-3.5 rounded-[18px] p-3.5', hint.tone === 'danger' ? 'glow-danger' : hint.tone === 'warn' ? 'glow-amber' : 'glass')
  const body = (
    <>
      <Symbol3D name={hint.symbol} size={44} />
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-semibold">{hint.title}</span>
        <span className="block text-[12.5px] leading-snug text-ink-muted">{hint.text}</span>
      </span>
      {(hint.to || hint.href) && <ChevronRight size={17} className="shrink-0 text-ink-muted" />}
    </>
  )
  if (hint.to) return <Link to={hint.to} className={look}>{body}</Link>
  if (hint.href) return <a href={hint.href} target="_blank" rel="noreferrer" className={look}>{body}</a>
  return <div className={look}>{body}</div>
}
