import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Navigation } from 'lucide-react'
import { Symbol3D, type SymbolName } from '../../components/Symbol'
import { Page } from '../../app/AppShell'
import { RouteMap } from '../../components/RouteMap'
import { ScreenHead } from '../../components/ScreenHead'
import { UndoBar } from '../../components/UndoBar'
import { useActiveVehicle, useTravelPlan } from '../../store/useAppStore'
import { breaksFor, routeUrl, searchUrl, telHref, tripCost } from '../../lib/travel'
import { formatDuration } from '../../lib/live'
import { formatEur, formatKm } from '../../lib/format'
import { forgetTrip, tripUndo } from '../../lib/tripUndo'
import { TripPlan } from './TripPlan'

export default function RouteScreen() {
  const vehicle = useActiveVehicle()
  const plan = useTravelPlan(vehicle?.id)
  const route = plan.route
  const [undo, setUndo] = useState(() => tripUndo(vehicle?.id))
  const [livePrice, setLivePrice] = useState<number>()
  const head = <ScreenHead backTo="/travel" title="Route & Stopps" icon={<Symbol3D name="route" size={50} />} subtitle="Strecke, Zeit, Pausen und Kosten" />

  if (!vehicle || !route) {
    return (
      <Page>
        {head}
        <div className="glow-blue space-y-4 rounded-[20px] p-5 text-center">
          <p className="text-[14px] leading-relaxed">Trage unter „Reisen“ ein Ziel ein und lass die Strecke berechnen.</p>
          <Link to="/travel" className="brand-gradient flex h-12 items-center justify-center rounded-2xl font-semibold text-white">
            Zu den Reisen
          </Link>
        </div>
      </Page>
    )
  }

  const electric = vehicle.fuel === 'Elektro'
  const cost = tripCost(vehicle, route.km, plan.price ?? livePrice)
  const stops = breaksFor(route.minutes)
  const facts: { symbol: SymbolName; value: string; hint: string }[] = [
    { symbol: 'auto', value: formatKm(route.km), hint: `ca. ${formatDuration(route.minutes)}` },
    { symbol: electric ? 'laden' : 'tanken', value: cost ? `ca. ${formatEur(cost.eur)}` : '—', hint: electric ? 'Strom' : 'Kraftstoff' },
    { symbol: 'historie', value: `${stops} ${stops === 1 ? 'Pause' : 'Pausen'}`, hint: 'alle 2 Stunden' },
  ]
  const places: { symbol: SymbolName; title: string; text: string; query: string }[] = [
    ...(electric ? [] : [{ symbol: 'tanken' as const, title: 'Tankstellen', text: 'Mit aktuellen Preisen', query: 'Tankstelle' }]),
    ...(electric || vehicle.fuel === 'Plug-in-Hybrid'
      ? [{ symbol: 'laden' as const, title: 'Ladepunkte', text: 'Schnell laden am Ziel', query: 'Ladestation Elektroauto' }]
      : []),
    { symbol: 'camping', title: 'Camping', text: 'Plätze zum Übernachten', query: 'Campingplatz' },
    { symbol: 'auto', title: 'Parken', text: 'Parkplätze am Ziel', query: 'Parkplatz' },
    { symbol: 'werkstatt', title: 'Werkstätten', text: 'Falls unterwegs etwas ist', query: 'Autowerkstatt' },
  ]
  const link = 'underline underline-offset-2'

  return (
    <Page>
      {head}
      <div className="anim-fade-up space-y-3">
        <div className="overflow-hidden rounded-[24px] border border-brand-teal/35">
          <RouteMap route={route} />
        </div>
        <p className="text-right text-[11px] text-ink-muted">
          Karte ©{' '}
          <a className={link} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap-Mitwirkende
          </a>
          , Strecke{' '}
          <a className={link} href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">
            FOSSGIS
          </a>{' '}
          ·{' '}
          <a className={link} href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">
            Fehler melden
          </a>
        </p>
        <div className="glow-teal grid grid-cols-3 divide-x divide-white/12 rounded-[20px] py-4 text-center">
          {facts.map((f) => (
            <div key={f.hint} className="min-w-0 px-1.5">
              <Symbol3D name={f.symbol} size={46} className="mx-auto" />
              <p className="tnum mt-1.5 text-[15px] font-bold">{f.value}</p>
              <p className="tnum text-[11.5px] text-ink-muted">{f.hint}</p>
            </div>
          ))}
        </div>
        <p className="text-[12px] leading-relaxed text-ink-muted">
          Zeit ohne Stau, Kosten für die einfache Fahrt ohne Maut
          {cost && ` mit ${plan.price || livePrice ? '' : 'angenommenen '}${cost.price.toLocaleString('de-DE', { maximumFractionDigits: 3 })} € je ${cost.unit === 'l' ? 'Liter' : cost.unit}`}.
          {!cost && ' Für die Kosten fehlt noch der Verbrauch, trage ihn hier drunter ein.'}
        </p>
        <a
          href={routeUrl(plan.from, plan.to)}
          target="_blank"
          rel="noreferrer"
          className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-brand-teal text-[16px] font-semibold text-[#04211d] active:scale-[.98]"
        >
          <Navigation size={18} />
          In Google Maps starten
        </a>
        <TripPlan key={`${vehicle.id}-${plan.to}`} vehicle={vehicle} route={route} onPrice={setLivePrice} />
        <h2 className="pt-3 text-[17px] font-semibold">Rund um {route.to.label.split(',')[0]}</h2>
        {places.map((p) => (
          <a
            key={p.title}
            href={searchUrl(p.query, route.to.city ?? route.to.label)}
            target="_blank"
            rel="noreferrer"
            className="glass flex items-center gap-4 rounded-[18px] px-4 py-3.5 active:scale-[.99]"
          >
            <Symbol3D name={p.symbol} size={46} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">{p.title}</span>
              <span className="block text-[12.5px] text-ink-muted">{p.text} · Google Maps</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-ink-muted" />
          </a>
        ))}
        <div className="glow-aura flex items-center gap-4 rounded-[20px] px-4 py-3.5">
          <Symbol3D name="warndreieck" size={48} />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">Pannenhilfe</p>
            <p className="text-[12.5px] text-ink-muted">
              {plan.helpPhone.trim() ? 'Deine gespeicherte Nummer' : 'Nummer unter „Reisen“ eintragen'}
            </p>
          </div>
          {plan.helpPhone.trim() && (
            <a
              href={telHref(plan.helpPhone)}
              aria-label="Pannenhilfe anrufen"
              className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-brand-teal/25 text-brand-teal"
            >
              <Symbol3D name="telefon" size={36} />
            </a>
          )}
        </div>
      </div>
      {undo?.replaced && (
        <UndoBar
          text={`${undo.name} ersetzt ${undo.replaced}`}
          onUndo={() => {
            undo.back()
            setUndo(null)
          }}
          onDismiss={() => {
            forgetTrip()
            setUndo(null)
          }}
        />
      )}
    </Page>
  )
}
