import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, ChevronRight, SlidersHorizontal, Sparkles } from 'lucide-react'
import { HomeHeader, Page } from '../../app/AppShell'
import { Badge, Button, Card, EmptyState, Row, RowGroup, SectionTitle, Tile, cn } from '../../components/ui'
import { AuraBars } from '../../components/AuraLine'
import { ChangeBadge } from '../../components/ChangeBadge'
import { DataSources } from '../../components/DataSources'
import { EventIcon } from '../../components/EventIcon'
import { NoticeCard } from '../../components/NoticeCard'
import { Photo } from '../../components/Photo'
import { Sparkline } from '../../components/Sparkline'
import { VehicleCard } from '../../components/VehicleCard'
import { WeatherIcon } from '../../components/WeatherIcon'
import { Symbol3D, type SymbolName } from '../../components/Symbol'
import { useActiveVehicle, useAppStore, useVehicleActivities, useVehicleFuel, useVehicleMaintenance } from '../../store/useAppStore'
import { valuate, valueHistory } from '../../lib/valuation'
import { DEMO_VEHICLE_ID } from '../../data/demoVehicle'
import { eventKindOf } from '../../lib/history'
import { monthCosts } from '../../lib/today'
import { homeTiles, type HomeTile } from '../../lib/homeTiles'
import { shownWeather } from '../../lib/live'
import { weekCosts } from '../../lib/week'
import { formatDate, formatEur, formatEurCents } from '../../lib/format'
import { hasApiKey } from '../../lib/ai/client'
import { useNotices } from '../notices/useNotices'
import { DestinationCard } from './DestinationCard'
import { EverydaySheet } from './EverydaySheet'
import { useHomeWeather } from './useHomeWeather'

const QUICK_ACTIONS: { symbol: SymbolName; label: string; to: string }[] = [
  { symbol: 'ki', label: 'Frag MERAQ', to: '/assistant' },
  { symbol: 'sparschwein', label: 'Kosten', to: '/costs' },
  { symbol: 'route', label: 'Route', to: '/travel' },
  { symbol: 'wartung', label: 'Wartung', to: '/maintenance' },
  { symbol: 'beleg', label: 'Beleg scannen', to: '/scan' },
  { symbol: 'tanken', label: 'Tanken', to: '/fuel' },
  { symbol: 'historie', label: 'Historie', to: '/history' },
  { symbol: 'verkaufen', label: 'Verkaufen', to: '/sale' },
]

const ALL_FEATURES: { symbol: SymbolName; label: string; to: string }[] = [
  { symbol: 'kanister', label: 'Wo tanken?', to: '/refuel' },
  { symbol: 'dokumente', label: 'Dokumente', to: '/documents' },
  { symbol: 'beleg', label: 'Rechnung erklären', to: '/invoice' },
  { symbol: 'kamera', label: 'Teil im Foto', to: '/part-finder' },
  { symbol: 'diagnose', label: 'Diagnose', to: '/diagnosis' },
  { symbol: 'handbuch', label: 'Handbuch', to: '/manual' },
  { symbol: 'anleitung', label: 'Anleitungen', to: '/guides' },
  { symbol: 'marktwert', label: 'Marktwert', to: '/value' },
  { symbol: 'bremse', label: 'Teile & Preise', to: '/parts' },
  { symbol: 'rechner', label: 'Reparatur\u00ADkosten', to: '/repair-costs' },
  { symbol: 'lupe', label: 'Nachschlagen', to: '/lookup' },
  { symbol: 'formular', label: 'Voranschlag', to: '/quote' },
  { symbol: 'werkstatt', label: 'Werkstatt', to: '/workshops' },
  { symbol: 'glocke', label: 'Erinnerungen', to: '/reminders' },
  { symbol: 'kompass', label: 'Entdecken', to: '/discover' },
  { symbol: 'waage', label: 'Vergleichen', to: '/compare' },
]

export default function DashboardScreen() {
  const vehicle = useActiveVehicle()
  const activities = useVehicleActivities()
  const maintenance = useVehicleMaintenance()
  const fuel = useVehicleFuel()
  const userName = useAppStore((s) => s.settings.userName)
  const keySet = hasApiKey()

  const valuation = useMemo(() => (vehicle ? valuate(vehicle) : null), [vehicle])
  const history = useMemo(() => (vehicle ? valueHistory(vehicle, 12) : []), [vehicle])

  const everyday = useAppStore((s) => s.everyday)
  const [setup, setSetup] = useState(false)
  const notices = useNotices()
  useHomeWeather()

  const tiles = useMemo(
    () => (vehicle ? homeTiles(vehicle, maintenance, fuel, everyday) : []),
    [vehicle, maintenance, fuel, everyday],
  )
  const weather = shownWeather(everyday.weather)
  // Was schon als Kachel dasteht, muss nicht noch einmal als Karte kommen
  const hints = notices.filter((n) => !tiles.some((t) => t.id === n.id))
  const costs = useMemo(() => (vehicle ? weekCosts(vehicle, activities, fuel) : null), [vehicle, activities, fuel])
  const month = useMemo(() => monthCosts(activities, fuel), [activities, fuel])
  const recent = useMemo(
    () => activities.filter((a) => eventKindOf(a) !== 'note').slice(0, 3),
    [activities],
  )

  if (!vehicle) {
    return (
      <Page>
        <HomeHeader />
        <EmptyState
          icon={<Symbol3D name="auto" size={64} />}
          title="Noch kein Fahrzeug angelegt"
          text="Lege Dein Fahrzeug an – danach kennt die App Deine Daten und kann konkret rechnen."
          action={
            <Link to="/vehicle/new">
              <Button>Fahrzeug anlegen</Button>
            </Link>
          }
        />
      </Page>
    )
  }

  const electric = vehicle.fuel === 'Elektro'
  const trend = history.length > 1 ? history[history.length - 1].value - history[0].value : 0
  const trendPct = history.length > 1 && history[0].value ? (trend / history[0].value) * 100 : 0

  return (
    <Page>
      <HomeHeader
        right={
          <>
          <Link
            to="/notifications"
            aria-label={notices.length ? `Mitteilungen, ${notices.length} neu` : 'Mitteilungen'}
            className="relative grid h-11 w-11 place-items-center rounded-full text-ink-muted active:bg-white/6"
          >
            <Bell size={20} />
            {notices.length > 0 && (
              <span className="tnum absolute top-1 right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand-violet px-1 text-[10.5px] font-bold text-white">
                {notices.length}
              </span>
            )}
          </Link>
          <Link
            to="/assistant"
            aria-label="KI-Assistent"
            className="relative grid h-10 w-10 place-items-center rounded-full text-ink-muted active:bg-white/6"
          >
            <Sparkles size={20} />
            {!keySet && (
              <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-danger" />
            )}
          </Link>
          </>
        }
      />

      <div className="anim-fade-up space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-bold">
            Hallo{userName ? ` ${userName}` : ''} <span className="inline-block">👋</span>
          </h1>
          <p className="mt-0.5 text-[13.5px] text-ink-muted">Dein smarter Mobilitätsbegleiter</p>
          </div>
          {/* Verdrängen Warnungen die Wetterkachel, bleibt das Wetter hier sichtbar */}
          {weather && !tiles.some((t) => t.id === 'weather') && (
            <p className="glass flex shrink-0 items-center gap-2 rounded-full py-1.5 pr-3.5 pl-2.5">
              <WeatherIcon icon={weather.icon} size={28} />
              <span className="tnum text-[15px] font-bold">{weather.temp} °C</span>
            </p>
          )}
        </div>

        <VehicleCard vehicle={vehicle} />

        {vehicle.id === DEMO_VEHICLE_ID && (
          <Link
            to="/vehicle/new"
            className="-mt-3 flex min-h-11 items-center justify-between gap-3 rounded-[14px] border border-warn/25 bg-warn/8 px-3.5 text-[13px]"
          >
            <span className="text-warn">Das ist ein Beispielfahrzeug</span>
            <span className="shrink-0 font-semibold">Eigenes anlegen</span>
          </Link>
        )}

        <section>
          <div className="mb-3 flex min-h-11 items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold">
              Heute <span className="text-[14px] font-normal text-ink-muted">· Dein Überblick</span>
            </h2>
            {everyday.home && (
              <button
                type="button"
                aria-label="Alltag anpassen"
                onClick={() => setSetup(true)}
                className="-mr-2 grid h-11 w-11 place-items-center text-ink-muted"
              >
                <SlidersHorizontal size={18} />
              </button>
            )}
          </div>
          <div className="mb-3 grid grid-cols-3 gap-3">
            {tiles.map((t) => (
              <TodayTileCard key={t.id} tile={t} electric={electric} />
            ))}
          </div>
          {!everyday.home && (
            <button
              type="button"
              onClick={() => setSetup(true)}
              className="glow-aura mb-3 flex w-full items-center gap-3.5 rounded-[20px] p-4 text-left active:scale-[.99]"
            >
              <Symbol3D name="wolke-sonne" size={48} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">Wetter, Arbeitsweg und Tank anzeigen</span>
                <span className="block text-[13px] text-ink-muted">Einmal einrichten, dann läuft es von selbst</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-ink-muted" />
            </button>
          )}
          <div className="space-y-3">
            {hints.slice(0, 2).map((n) => (
              <NoticeCard key={n.id} notice={n} />
            ))}
          </div>
          {(weather || everyday.commute) && (
            <div className="mt-2">
              <DataSources weather={!!weather} route={!!everyday.commute} />
            </div>
          )}
          {hints.length > 2 && (
            <Link to="/notifications" className="flex h-11 items-center justify-center gap-1 text-[13.5px] font-medium text-brand-blue">
              Alle {notices.length} Mitteilungen
              <ChevronRight size={15} />
            </Link>
          )}
        </section>

        <DestinationCard key={vehicle.id} vehicleId={vehicle.id} />

        <Link to="/mechanic" className="glow-violet flex items-center gap-3.5 rounded-[20px] p-4 active:scale-[.99]">
          <Symbol3D name="werkzeug" size={50} />
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold">Kleiner Mechaniker</span>
            <span className="block text-[13px] leading-snug text-ink-muted">Geräusch, Leuchte, startet nicht? Ich zeige Dir, wo es sitzen kann.</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-ink-muted" />
        </Link>

        <Link to={costs ? '/week' : '/costs'} className="glow-teal flex items-center gap-3.5 rounded-[20px] p-4 active:scale-[.99]">
          <Symbol3D name="euro" size={50} />
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] whitespace-nowrap">{costs ? 'Kosten diese Woche' : `Kosten im ${month.label}`}</span>
            <span className="tnum block text-[23px] leading-tight font-bold">
              {costs ? formatEurCents(costs.now) : month.count ? formatEurCents(month.totalEur) : 'Noch keine'}
            </span>
          </span>
          {costs && <AuraBars values={costs.bars} />}
          {costs?.percent != null && (
            <span className="shrink-0 text-center">
              <ChangeBadge percent={costs.percent} />
              <span className="mt-1 block text-[11px] text-ink-muted">zur Vorwoche</span>
            </span>
          )}
        </Link>

        <section>
          <SectionTitle title="Schnellaktionen" />
          <div className="grid grid-cols-4 gap-2.5">
            {QUICK_ACTIONS.map((a) => (
              <Tile key={a.to} symbol={a.to === '/fuel' && electric ? 'laden' : a.symbol} label={a.to === '/fuel' && electric ? 'Laden' : a.label} to={a.to} highlight={a.to === '/assistant'} />
            ))}
          </div>
        </section>

        {!keySet && (
          <Link
            to="/settings"
            className="glass flex items-center gap-3 rounded-[18px] border-brand-blue/30 p-3.5 active:scale-[.99]"
          >
            <Symbol3D name="ki" size={44} />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold">KI-Assistent aktivieren</span>
              <span className="block text-[12px] text-ink-muted">
                Kostenlos einrichten – dauert eine Minute
              </span>
            </span>
          </Link>
        )}

        <section>
          <SectionTitle title="Zuletzt am Fahrzeug" action="Alle" to="/history" />
          <RowGroup>
            {recent.map((a) => (
              <Row
                key={a.id}
                icon={<EventIcon kind={eventKindOf(a)} />}
                title={a.title}
                subtitle={formatDate(a.date)}
                right={
                  a.costEur != null ? (
                    <span className="tnum shrink-0 text-[13px] font-medium">{formatEur(a.costEur)}</span>
                  ) : undefined
                }
                to="/history"
              />
            ))}
            {recent.length === 0 && (
              <Row
                icon={<Symbol3D name="beleg" size={30} />}
                title="Ersten Beleg scannen"
                subtitle="So beginnt die Geschichte Deines Fahrzeugs"
                to="/scan"
              />
            )}
          </RowGroup>
        </section>

        <section>
          <SectionTitle title="Entdecken" />
          <Link
            to="/travel"
            className="relative mb-2.5 block h-[168px] overflow-hidden rounded-[22px] border border-white/14 active:scale-[.99]"
          >
            <Photo id="garda" className="absolute inset-0 h-full w-full" />
            <span className="absolute inset-0 bg-gradient-to-t from-[#05070d] via-[#05070d]/35 to-transparent" />
            <span className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-3">
              <span>
                <span className="block text-[18px] font-bold">Nächste Reise</span>
                <span className="block text-[13px] text-ink">Route, Urlaubscheck und schöne Strecken</span>
              </span>
              <ChevronRight size={20} className="shrink-0" />
            </span>
          </Link>
          <RowGroup>
            <Row icon={<Symbol3D name="kompass" size={30} />} title="Schöne Strecken" subtitle="Ferienstraßen und Ausflüge mit Bildern" to="/discover" />
            <Row
              icon={<Symbol3D name="kalender" size={30} />}
              title="Meine Woche"
              subtitle="Kilometer, Ausgaben und Verbrauch"
              to="/week"
            />
            <Row icon={<Symbol3D name="strom" size={30} />} title="Auto-Quiz" subtitle="Fünf Fragen am Tag" to="/quiz" />
          </RowGroup>
        </section>

        {valuation && (
          <section>
            <SectionTitle title="Geschätzter Marktwert" action="Details" to="/value" />
            <Card>
              <div className="flex items-end justify-between gap-3">
                <p className="tnum text-[30px] leading-none font-bold">{formatEur(valuation.privateSale)}</p>
                <Badge tone={trend >= 0 ? 'ok' : 'danger'}>
                  {trend >= 0 ? '+' : ''}
                  {trendPct.toFixed(1).replace('.', ',')} %
                </Badge>
              </div>
              <p className="mt-1.5 text-[12px] text-ink-faint">
                Schätzung für Privatverkauf · letzte 12 Monate
              </p>
              <div className="mt-3">
                <Sparkline values={history.map((h) => h.value)} />
              </div>
            </Card>
          </section>
        )}

        <section>
          <SectionTitle title="Alle Funktionen" />
          <div className="grid grid-cols-4 gap-2.5">
            {ALL_FEATURES.map((a) => (
              <Tile key={a.to} symbol={a.to === '/refuel' && electric ? 'strom' : a.symbol} label={a.to === '/refuel' && electric ? 'Wo laden?' : a.label} to={a.to} />
            ))}
          </div>
        </section>

        <p className="pt-2 text-center text-[11px] leading-relaxed text-ink-faint">
          Marktwert, Teile- und Reparaturpreise sind Schätzungen auf Basis offengelegter Formeln –
          keine verbindlichen Angebote.
        </p>
      </div>
      {setup && <EverydaySheet electric={electric} onClose={() => setSetup(false)} />}
    </Page>
  )
}

const TILE_SYMBOL: Record<HomeTile['id'], SymbolName> = { hu: 'schild', maintenance: 'wartung', fuel: 'tacho', commute: 'arbeitsweg', tank: 'tanken', weather: 'wolke-sonne' }

function TodayTileCard({ tile, electric }: { tile: HomeTile; electric: boolean }) {
  // Ein Häkchen-Schild neben „überfällig“ würde das Gegenteil sagen
  const symbol = tile.id === 'hu' && tile.alert ? 'warndreieck' : tile.id === 'tank' && electric ? 'laden' : TILE_SYMBOL[tile.id]
  return (
    <Link
      to={tile.to}
      className={cn(
        'flex min-h-[146px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-[18px] px-1.5 py-3 text-center active:scale-[.97]',
        tile.alert ? 'glow-danger' : 'glass',
      )}
    >
      {tile.weatherIcon != null ? (
        <WeatherIcon icon={tile.weatherIcon} size={52} />
      ) : (
        <Symbol3D name={symbol} size={52} glow />
      )}
      <span className="mt-1.5 line-clamp-1 w-full text-[12.5px]">{tile.label}</span>
      <span className={cn('tnum text-[18px] leading-tight font-bold', tile.alert && 'text-danger')}>{tile.value}</span>
      <span className={cn('text-[11.5px] leading-tight', tile.alert ? 'text-danger' : 'text-ink-muted')}>{tile.hint}</span>
    </Link>
  )
}
