import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Heart, MapPinned } from 'lucide-react'
import { Symbol3D } from '../../components/Symbol'
import { Page } from '../../app/AppShell'
import { Photo } from '../../components/Photo'
import { ScreenHead } from '../../components/ScreenHead'
import { Button, Row, RowGroup, SectionTitle, cn } from '../../components/ui'
import { TRIP_IDEAS } from '../../data/travel'
import { PHOTOS } from '../../data/photos'
import { searchUrl } from '../../lib/travel'
import { rememberTrip } from '../../lib/tripUndo'
import { useActiveVehicle, useAppStore, useTravelPlan } from '../../store/useAppStore'

const TILES = [
  { symbol: 'berge' as const, tone: 'glow-teal', title: 'Wochenendtrips', text: 'Kurz raus, viel erleben', query: 'Ausflugsziele' },
  { symbol: 'camping' as const, tone: 'glow-amber', title: 'Campingplätze', text: 'Zum Übernachten', query: 'Campingplatz' },
  { symbol: 'familie' as const, tone: 'glow-blue', title: 'Mit der Familie', text: 'Für Groß und Klein', query: 'Ausflugsziele mit Kindern' },
]

export default function DiscoverScreen() {
  const vehicle = useActiveVehicle()
  const plan = useTravelPlan(vehicle?.id)
  const favorites = useAppStore((s) => s.favoriteTrips)
  const home = useAppStore((s) => s.everyday.home)
  const toggleFavoriteTrip = useAppStore((s) => s.toggleFavoriteTrip)
  const updateTravelPlan = useAppStore((s) => s.updateTravelPlan)
  const navigate = useNavigate()
  const [onlySaved, setOnlySaved] = useState(false)
  // Bei einer genauen Adresse reicht der Ort, die Straße muss Google nicht erfahren
  const near = home?.city ?? ''
  const ideas = TRIP_IDEAS.filter((t) => !onlySaved || favorites.includes(t.id))
  const toTrips = () => document.getElementById('strecken')?.scrollIntoView({ behavior: 'smooth' })
  const tile = 'flex min-h-[132px] flex-col items-center justify-center gap-1 rounded-[20px] p-3 text-center active:scale-[.98]'

  return (
    <Page>
      <ScreenHead backTo="/" title="Entdecken" icon={<Symbol3D name="kompass" size={50} />} subtitle="Ideen für Deine nächste Tour" />
      <div className="anim-fade-up space-y-3">
        <button
          type="button"
          onClick={() => toTrips()}
          className="relative block h-[230px] w-full overflow-hidden rounded-[24px] border border-white/14 text-left active:scale-[.99]"
        >
          <Photo id="kueste" eager className="absolute inset-0 h-full w-full" />
          <span className="absolute inset-0 bg-gradient-to-t from-[#05070d] via-[#05070d]/30 to-transparent" />
          <span className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3">
            <span>
              <span className="block text-[21px] leading-tight font-bold">Einfach losfahren</span>
              <span className="mt-1 block text-[13.5px]">{TRIP_IDEAS.length} Ferienstraßen mit Aussicht</span>
            </span>
            <ChevronRight size={22} className="shrink-0" />
          </span>
        </button>
        <div className="grid grid-cols-2 gap-3">
          {TILES.map((t) => (
            <a key={t.title} href={searchUrl(t.query, near)} target="_blank" rel="noreferrer" className={cn(tile, t.tone)}>
              <Symbol3D name={t.symbol} size={64} />
              <span className="mt-1 text-[15px] font-semibold">{t.title}</span>
              <span className="text-[12.5px] text-ink-muted">{t.text}</span>
            </a>
          ))}
          <button type="button" onClick={() => toTrips()} className={cn(tile, 'glow-violet')}>
            <Symbol3D name="route" size={64} />
            <span className="mt-1 text-[15px] font-semibold">Schöne Strecken</span>
            <span className="text-[12.5px] text-ink-muted">Kurven, Natur, Aussicht</span>
          </button>
        </div>
        <p className="text-[12px] leading-relaxed text-ink-muted">
          Trips, Camping und Familie öffnen eine Suche in Google Maps{near ? ` rund um ${near}` : ' in Deiner Nähe'}.
        </p>
        <button
          type="button"
          aria-pressed={onlySaved}
          onClick={() => {
            setOnlySaved((v) => !v)
            toTrips()
          }}
          className="glass flex w-full items-center gap-3.5 rounded-[20px] p-4 text-left active:scale-[.99]"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-brand-teal/18 text-brand-teal">
            <Heart size={23} fill={onlySaved ? 'currentColor' : 'none'} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15.5px] font-semibold">Meine Reiseideen</span>
            <span className="tnum block text-[13px] text-ink-muted">
              {favorites.length} gespeichert
            </span>
          </span>
          <span className="flex shrink-0 -space-x-5 pr-1">
            <Photo id="mosel" className="h-12 w-16 -rotate-6 rounded-lg border-2 border-white/80" />
            <Photo id="alpen" className="h-12 w-16 rotate-6 rounded-lg border-2 border-white/80" />
          </span>
        </button>

        <section id="strecken" className="scroll-mt-20 pt-3">
          <SectionTitle title={onlySaved ? 'Gespeicherte Strecken' : 'Schöne Strecken'} />
          {ideas.length === 0 && (
            <p className="glass rounded-[20px] p-4 text-[14px] text-ink-muted">
              Noch nichts gespeichert. Tippe bei einer Strecke auf das Herz.
            </p>
          )}
          <div className="space-y-4">
            {ideas.map((t) => {
              const liked = favorites.includes(t.id)
              return (
                <article key={t.id} className="glass overflow-hidden rounded-[24px]">
                  <div className="relative h-48">
                    <Photo id={t.photo} className="absolute inset-0 h-full w-full" />
                    <span className="absolute inset-0 bg-gradient-to-t from-[#0c1222] via-[#0c1222]/25 to-black/20" />
                    <button
                      type="button"
                      aria-label={`${t.name} merken`}
                      aria-pressed={liked}
                      onClick={() => toggleFavoriteTrip(t.id)}
                      className={cn('absolute top-2 right-2 grid h-11 w-11 place-items-center rounded-full bg-black/45', liked ? 'text-danger' : 'text-white')}
                    >
                      <Heart size={21} fill={liked ? 'currentColor' : 'none'} />
                    </button>
                    <div className="absolute inset-x-4 bottom-2.5">
                      <p className="text-[19px] font-bold">{t.name}</p>
                      <p className="text-[13px] text-brand-teal">
                        {t.from} – {t.to}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-3 p-4 pt-2">
                    <p className="text-[13.5px] leading-relaxed text-ink-muted">{t.text}</p>
                    <Button
                      full
                      variant="outline"
                      icon={<MapPinned size={17} />}
                      onClick={() => {
                        if (!vehicle) return navigate('/vehicle/new')
                        const { from, to, route, km } = plan
                        updateTravelPlan(vehicle.id, { from: t.from, to: t.to, route: undefined, km: undefined })
                        rememberTrip(vehicle.id, t.name, { from, to, route, km })
                        navigate('/travel')
                      }}
                    >
                      Als Reise einplanen
                    </Button>
                  </div>
                </article>
              )
            })}
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-ink-muted">
            Google Maps schlägt den schnellsten Weg vor. Der ausgeschilderten Ferienstraße folgst Du vor Ort über die
            Schilder.
          </p>
        </section>
        <RowGroup>
          <Row icon={<Symbol3D name="strom" size={32} />} title="Auto-Quiz" subtitle="Fünf Fragen am Tag" to="/quiz" />
        </RowGroup>
        <details className="text-[12px] leading-relaxed text-ink-muted">
          <summary className="flex min-h-11 cursor-pointer items-center">Bildnachweise</summary>
          <ul className="space-y-1.5 pb-2">
            {Object.values(PHOTOS).map((p) => (
              <li key={p.page}>
                <a href={p.page} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                  {p.title}
                </a>
                , {p.author},{' '}
                <a href={p.licenseUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                  {p.license}
                </a>
                , zugeschnitten und verkleinert
              </li>
            ))}
          </ul>
        </details>
      </div>
    </Page>
  )
}
