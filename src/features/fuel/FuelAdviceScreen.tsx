import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPin, Plus } from 'lucide-react'
import { Page } from '../../app/AppShell'
import { ScreenHead } from '../../components/ScreenHead'
import { Symbol3D } from '../../components/Symbol'
import { Button, Card, EstimateNote, Field, Input, SectionTitle, Segmented, cn } from '../../components/ui'
import { useActiveVehicle, useAppStore, useVehicleFuel } from '../../store/useAppStore'
import { adviseFuel, parseKm, parsePrice, type Car, type Rated } from '../../lib/fuelAdvice'
import { averageConsumption, consumptionLegs, unitsFor } from '../../lib/fuel'
import { parseAmount } from '../../lib/entryForm'
import { tankLevel } from '../../lib/notices'
import { searchUrl } from '../../lib/travel'
import { formatEurCents } from '../../lib/format'
import { currentPlace } from '../../lib/live'
import { gradeFor } from '../../lib/fuelPrices'
import { LivePrices } from './LivePrices'
import { Verdict } from './Verdict'

interface Draft {
  id: string
  name: string
  price: string
  km: string
  way: 'on' | 'extra'
}

const draft = (id: string): Draft => ({ id, name: '', price: '', km: '', way: 'on' })
const nr = (n: number, digits = 1) => n.toLocaleString('de-DE', { maximumFractionDigits: digits })
const SEARCH: Record<string, string> = { Elektro: 'Ladestation', LPG: 'LPG Tankstelle', CNG: 'CNG Tankstelle' }

export default function FuelAdviceScreen() {
  const vehicle = useActiveVehicle()
  const entries = useVehicleFuel()
  const everyday = useAppStore((s) => s.everyday)
  const unit = vehicle ? unitsFor(vehicle)[0] : 'l'
  const [start] = useState(() => {
    if (!vehicle) return { kmLeft: '', per100: '', amount: '', guessed: false }
    const tank = tankLevel(vehicle, entries, everyday)
    const per100 = averageConsumption(consumptionLegs(entries, unit))?.per100 ?? vehicle.consumption
    const size = everyday.tankLiters
    const missing = size && tank ? size * (1 - tank.percent / 100) : undefined
    return {
      kmLeft: tank ? String(tank.kmLeft) : '',
      per100: per100 ? nr(per100) : '',
      amount: String(Math.max(5, Math.round(missing ?? (size ? size * 0.8 : vehicle.kind === 'motorcycle' ? 12 : unit === 'kg' ? 15 : 40)))),
      guessed: !!tank,
    }
  })
  const [kmLeft, setKmLeft] = useState(start.kmLeft)
  const [per100, setPer100] = useState(start.per100)
  const [amount, setAmount] = useState(start.amount)
  const [drafts, setDrafts] = useState([draft('1'), draft('2')])

  if (!vehicle) return null
  const electric = vehicle.fuel === 'Elektro'
  const place = electric ? 'Ladestation' : 'Tankstelle'
  const change = (id: string, patch: Partial<Draft>) => setDrafts((all) => all.map((d) => (d.id === id ? { ...d, ...patch } : d)))
  const nameOf = (id: string) => drafts.find((d) => d.id === id)?.name.trim() || `${place} ${id}`

  const used = parseAmount(per100)
  const fill = parseAmount(amount)
  const car: Car | undefined = used && fill ? { per100: used, amount: fill, kmLeft: parseKm(kmLeft) } : undefined
  const stations = drafts.flatMap((d) => {
    const price = parsePrice(d.price)
    const km = parseKm(d.km)
    return price != null && km != null ? [{ id: d.id, price, km, onRoute: d.way === 'on' }] : []
  })
  const advice = car && stations.length ? adviseFuel(car, stations) : undefined

  return (
    <Page>
      <ScreenHead
        title={electric ? 'Wo laden?' : 'Wo tanken?'}
        subtitle="Rechnet Umweg und Reichweite mit"
        icon={<Symbol3D name={electric ? 'laden' : 'tanken'} size={50} />}
        backTo="/fuel"
      />
      <div className="anim-fade-up space-y-5">
        <Card>
          <p className="mb-3 text-[15px] font-semibold">Dein {vehicle.make} {vehicle.model}</p>
          <div className="grid grid-cols-3 items-end gap-2.5">
            <Field label="Reicht noch (km)">
              <Input inputMode="numeric" placeholder="50" value={kmLeft} onChange={(e) => setKmLeft(e.target.value)} />
            </Field>
            <Field label={`Menge (${unit})`}>
              <Input inputMode="decimal" placeholder="40" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label={`${unit}/100 km`}>
              <Input inputMode="decimal" placeholder={electric ? '18' : '7,0'} value={per100} onChange={(e) => setPer100(e.target.value)} />
            </Field>
          </div>
          <p className="mt-2.5 text-[12.5px] leading-relaxed text-ink-muted">
            {start.guessed && kmLeft === start.kmLeft
              ? `Reichweite aus Deinem ${electric ? 'Ladebuch' : 'Tankbuch'} geschätzt. Genauer steht sie im Bordcomputer.`
              : 'Reichweite und Verbrauch zeigt Dir der Bordcomputer.'}
          </p>
        </Card>

        {gradeFor(vehicle) && (
          <section>
            <SectionTitle title="Preise in der Nähe" />
            <LivePrices vehicle={vehicle} car={car} locate={currentPlace} label="Echte Preise in der Nähe holen" radiusKm={10} />
          </section>
        )}

        <section>
          <SectionTitle title={gradeFor(vehicle) ? 'Selbst vergleichen' : 'Preise vergleichen'} />
          <a
            href={searchUrl(SEARCH[vehicle.fuel] ?? 'Tankstelle', '')}
            target="_blank"
            rel="noreferrer"
            className="glass mb-3 flex items-center gap-3 rounded-[18px] p-3.5 active:scale-[.99]"
          >
            <Symbol3D name="route" size={42} />
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">{electric ? 'Ladestationen' : 'Tankstellen'} in der Nähe</span>
              <span className="block text-[12.5px] leading-snug text-ink-muted">Öffnet Google Maps. Preis und Entfernung hier eintragen.</span>
            </span>
            <MapPin size={18} className="shrink-0 text-brand-teal" />
          </a>
          <div className="space-y-3">
            {drafts.map((d) => {
              const rated = advice?.rated.find((r) => r.id === d.id)
              const best = advice?.best?.id === d.id
              return (
                <div key={d.id} data-station={d.id} className={cn('space-y-3 rounded-[20px] p-4', best ? 'glow-ok' : 'glass')}>
                  <div className="flex items-center gap-2.5">
                    <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-full text-[15px] font-bold', best ? 'bg-ok text-[#04211d]' : 'bg-white/10')}>
                      {d.id}
                    </span>
                    <Input aria-label={`Name ${d.id}`} placeholder="Name, wenn Du magst" maxLength={40} value={d.name} onChange={(e) => change(d.id, { name: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Field label={`Preis (€ je ${unit === 'l' ? 'Liter' : unit})`}>
                      <Input inputMode="decimal" placeholder={electric ? '0,49' : '1,749'} value={d.price} onChange={(e) => change(d.id, { price: e.target.value })} />
                    </Field>
                    <Field label="Entfernung (km)">
                      <Input inputMode="decimal" placeholder="8" value={d.km} onChange={(e) => change(d.id, { km: e.target.value })} />
                    </Field>
                  </div>
                  <Segmented
                    options={[{ value: 'on', label: 'Liegt am Weg' }, { value: 'extra', label: 'Extra hinfahren' }] as const}
                    value={d.way}
                    onChange={(way) => change(d.id, { way })}
                  />
                  {rated && <Outcome rated={rated} />}
                </div>
              )
            })}
          </div>
          {drafts.length < 3 && (
            <Button full variant="outline" className="mt-3" icon={<Plus size={17} />} onClick={() => setDrafts((all) => [...all, draft('3')])}>
              Dritte {place} dazu
            </Button>
          )}
        </section>

        <div aria-live="polite">
          {car && advice ? (
            <Verdict advice={advice} car={car} nameOf={nameOf} place={place} unit={unit} />
          ) : (
            <Card className="flex items-center gap-3">
              <Symbol3D name="waage" size={46} />
              <p className="text-[13.5px] leading-relaxed text-ink-muted">
                {car
                  ? `Trage bei einer ${place} Preis und Entfernung ein. Ab zwei vergleicht die App.`
                  : 'Oben fehlen noch Menge oder Verbrauch.'}
              </p>
            </Card>
          )}
        </div>

        {advice?.best && (
          <Link
            to="/fuel?neu=1"
            className="brand-gradient flex h-[52px] items-center justify-center rounded-2xl text-[16px] font-semibold text-white active:scale-[.98]"
          >
            {electric ? 'Geladen? Eintragen' : 'Getankt? Eintragen'}
          </Link>
        )}
        <EstimateNote>
          So wird gerechnet: Menge × Preis, dazu {electric ? 'der Strom' : 'der Kraftstoff'} für den Umweg hin und zurück. Zeit und
          Verschleiß zählen nicht mit. Preise können sich bis zur Ankunft ändern.
        </EstimateNote>
      </div>
    </Page>
  )
}

function Outcome({ rated }: { rated: Rated }) {
  return (
    <div className="flex items-end justify-between gap-3 border-t border-white/10 pt-3">
      <p className={cn('text-[12.5px] leading-snug', rated.reach === 'ok' ? 'text-ink-muted' : 'font-medium text-warn')}>
        {rated.reach === 'out'
          ? 'Weiter weg, als Du noch kommst'
          : rated.reach === 'tight'
            ? 'Wird knapp'
            : rated.detourKm
              ? `inkl. ${nr(rated.detourKm)} km Umweg für ${formatEurCents(rated.detourEur)}`
              : 'ohne Umweg'}
      </p>
      <p className="tnum shrink-0 text-[19px] leading-none font-bold">{formatEurCents(rated.total)}</p>
    </div>
  )
}
