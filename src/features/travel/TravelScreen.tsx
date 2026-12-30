import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Check, ChevronRight, MapPinned, Navigation, Pencil, Phone, Plus, X } from 'lucide-react'
import { HomeHeader, Page } from '../../app/AppShell'
import { Button, Card, Field, Input, SectionTitle, cn } from '../../components/ui'
import { DataSources } from '../../components/DataSources'
import { Photo } from '../../components/Photo'
import { ScreenHead } from '../../components/ScreenHead'
import { UndoBar } from '../../components/UndoBar'
import { Symbol3D } from '../../components/Symbol'
import { WeatherIcon } from '../../components/WeatherIcon'
import type { PhotoId } from '../../data/photos'
import { TRIP_IDEAS, checklistFor } from '../../data/travel'
import { useActiveVehicle, useAppStore, useTravelPlan } from '../../store/useAppStore'
import { WEATHER_MAX_AGE_MS, WEATHER_TEXT, findWeather, formatDuration, shownWeather } from '../../lib/live'
import { breaksFor, routeUrl, telHref, tripCost } from '../../lib/travel'
import { formatEur, formatKm, uid } from '../../lib/format'
import type { TravelPlan } from '../../types'
import { TripSheet } from './TripSheet'

const GROUPS = ['Fahrzeug', 'Papiere', 'An Bord'] as const

/** Bekannte Ziele bekommen ihr Bild, alle anderen eine Passstraße als Stimmungsbild */
const photoFor = (to: string): PhotoId =>
  /garda/i.test(to) ? 'garda' : /amalfi|positano/i.test(to) ? 'kueste' : (TRIP_IDEAS.find((t) => t.to === to)?.photo ?? (to ? 'pass' : 'garda'))

export default function TravelScreen() {
  const vehicle = useActiveVehicle()
  const plan = useTravelPlan(vehicle?.id)
  const home = useAppStore((s) => s.everyday.home)
  const updateTravelPlan = useAppStore((s) => s.updateTravelPlan)
  const planned = useLocation().state as { planned: string; before: Partial<TravelPlan> } | null
  const [editing, setEditing] = useState(false)
  const [own, setOwn] = useState('')
  const [undo, setUndo] = useState<{ text: string; back: () => void } | null>(() =>
    planned && vehicle
      ? { text: `${planned.planned} ist eingeplant`, back: () => {
          const { before } = planned
          // Ein inzwischen gelöschtes Zuhause darf nicht über die alte Strecke zurückkommen
          const gone = !before.from?.trim() && !useAppStore.getState().everyday.home
          updateTravelPlan(vehicle.id, gone ? { ...before, route: undefined, km: undefined } : before)
        } }
      : null,
  )

  const route = plan.route
  const vehicleId = vehicle?.id
  const over = !!plan.day && +new Date(plan.day) < Date.now() - 86_400_000
  const asked = route?.weather?.at
  useEffect(() => {
    if (!vehicleId || !route || !asked || over || Date.now() - +new Date(asked) < WEATHER_MAX_AGE_MS) return
    const controller = new AbortController()
    findWeather(route.to, controller.signal)
      .then((weather) => weather && !controller.signal.aborted && updateTravelPlan(vehicleId, { route: { ...route, weather } }))
      // Ohne Netz bleibt der letzte Stand gespeichert, wird aber bald nicht mehr gezeigt
      .catch(() => undefined)
    return () => controller.abort()
  }, [vehicleId, route, asked, over, updateTravelPlan])

  if (!vehicle) {
    return (
      <Page>
        <HomeHeader />
        <Card className="text-center">
          <p className="mb-4 text-[14px] text-ink-muted">Lege zuerst Dein Fahrzeug an.</p>
          <Link to="/vehicle/new">
            <Button>Fahrzeug anlegen</Button>
          </Link>
        </Card>
      </Page>
    )
  }

  const update = (patch: Parameters<typeof updateTravelPlan>[1]) => updateTravelPlan(vehicle.id, patch)
  const items = checklistFor(vehicle)
  const all = [...items.map((i) => i.id), ...plan.own.map((i) => i.id)]
  const done = all.filter((id) => plan.done.includes(id)).length
  const cost = tripCost(vehicle, plan.km, plan.price)
  const electric = vehicle.fuel === 'Elektro'
  const toggle = (id: string) =>
    update({ done: plan.done.includes(id) ? plan.done.filter((d) => d !== id) : [...plan.done, id] })

  const to = plan.to.trim()
  const weather = over ? undefined : shownWeather(route?.weather)
  const pauses = route && breaksFor(route.minutes)

  return (
    <Page>
      <ScreenHead title="Reisen" icon={<Symbol3D name="koffer" size={50} />} subtitle="Deine nächste Tour, gut vorbereitet" />
      <div className="anim-fade-up space-y-3">
        <div className="relative overflow-hidden rounded-[24px] border border-white/14">
          <Photo id={photoFor(to)} eager className="absolute inset-0 h-full w-full" />
          <div className="relative flex min-h-[262px] flex-col justify-end bg-gradient-to-t from-[#05070d] via-[#05070d]/55 to-transparent p-4">
            <p className="text-[23px] leading-tight font-bold break-words">{to || 'Wohin geht die Reise?'}</p>
            <p className="tnum mt-1 text-[13.5px] leading-relaxed">
              {to ? `${plan.from.trim() || home?.label || 'Dein Standort'} → ${to}` : 'Ziel eintragen, den Rest rechnet die App.'}
              {plan.km && (
                <span className="block">
                  ca. {formatKm(plan.km)}
                  {route && plan.km === route.km && ` · ${formatDuration(route.minutes)}`}
                </span>
              )}
            </p>
            <div className="mt-3.5 flex items-center gap-2">
              {to ? (
                <>
                  <a
                    href={routeUrl(plan.from, plan.to)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Route starten, Google Maps öffnen"
                    className="flex h-12 items-center gap-2 rounded-full bg-brand-teal px-5 text-[15.5px] font-semibold text-[#04211d] active:scale-[.97]"
                  >
                    <Navigation size={18} />
                    Route starten
                  </a>
                  {route ? (
                    <Link to="/route" className="ml-auto flex h-12 items-center gap-1 px-1 text-[14.5px] font-medium">
                      Details
                      <ChevronRight size={18} />
                    </Link>
                  ) : (
                    <button type="button" onClick={() => setEditing(true)} className="ml-auto flex h-12 items-center gap-1 px-1 text-[14px] font-medium">
                      Berechnen
                      <ChevronRight size={18} />
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="flex h-12 items-center gap-2 rounded-full bg-brand-teal px-5 text-[15.5px] font-semibold text-[#04211d] active:scale-[.97]"
                >
                  <MapPinned size={18} />
                  Reise planen
                </button>
              )}
            </div>
          </div>
          {to && (
            <button
              type="button"
              aria-label="Reise ändern"
              onClick={() => setEditing(true)}
              className="absolute top-2.5 right-2.5 grid h-11 w-11 place-items-center rounded-full bg-black/45"
            >
              <Pencil size={18} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {weather ? (
            <TripFact
              icon={<WeatherIcon icon={weather.icon} />}
              value={`${weather.temp} °C`}
              label={WEATHER_TEXT[weather.icon] ?? 'am Ziel'}
            />
          ) : (
            <TripFact icon={<Symbol3D name="route" />} value={plan.km ? formatKm(plan.km) : '—'} label="Strecke" />
          )}
          <TripFact
            icon={<Symbol3D name={electric ? 'laden' : 'tanken'} />}
            value={cost ? `ca. ${formatEur(cost.eur)}` : '—'}
            label={electric ? 'Strom' : 'Kraftstoff'}
          />
          {pauses != null ? (
            <TripFact icon={<Symbol3D name="historie" />} value={`${pauses} ${pauses === 1 ? 'Stopp' : 'Stopps'}`} label="empfohlen" />
          ) : (
            <TripFact icon={<Symbol3D name="anleitung" />} value={`${done}/${all.length}`} label="vorbereitet" />
          )}
        </div>

        {route && <DataSources weather={!!weather} route />}

        <a href="#/travel" onClick={(e) => { e.preventDefault(); document.getElementById('check')?.scrollIntoView({ behavior: 'smooth' }) }} className="glow-teal flex items-center gap-4 rounded-[20px] p-4 active:scale-[.99]">
          <Symbol3D name="koffer" size={60} />
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold">Urlaubscheck</span>
            <span className="block text-[13px] text-ink-muted">Fahrzeug, Papiere und Gepäck</span>
            <span className="tnum mt-2 block text-[13px]">{done} von {all.length} erledigt</span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/12">
              <span className="block h-full rounded-full bg-gradient-to-r from-brand-teal to-ok" style={{ width: `${(done / all.length) * 100}%` }} />
            </span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-ink-muted" />
        </a>

        <Link to="/discover" className="relative block h-[104px] overflow-hidden rounded-[20px] border border-white/14 active:scale-[.99]">
          <Photo id="alpen" className="absolute inset-0 h-full w-full" />
          <span className="absolute inset-0 bg-gradient-to-r from-[#05070d]/90 via-[#05070d]/45 to-transparent" />
          <span className="absolute inset-y-0 left-4 flex flex-col justify-center">
            <span className="text-[17px] font-bold">Noch kein Ziel?</span>
            <span className="text-[13px]">Schöne Strecken und Ausflüge entdecken</span>
          </span>
        </Link>

        <section id="check" className="scroll-mt-20 pt-3">
          <SectionTitle title="Urlaubsvorbereitung" />
          <Card className="space-y-4">
            {GROUPS.map((group) => (
              <div key={group}>
                <p className="mb-1 text-[12.5px] font-semibold text-ink-faint">{group}</p>
                {items
                  .filter((i) => i.group === group)
                  .map((i) => (
                    <CheckLine key={i.id} label={i.label} checked={plan.done.includes(i.id)} onToggle={() => toggle(i.id)} />
                  ))}
                {group === 'An Bord' &&
                  plan.own.map((i) => (
                    <CheckLine
                      key={i.id}
                      label={i.label}
                      checked={plan.done.includes(i.id)}
                      onToggle={() => toggle(i.id)}
                      onRemove={() => {
                        const before = plan.own
                        update({ own: before.filter((o) => o.id !== i.id) })
                        setUndo({ text: `„${i.label}“ entfernt`, back: () => update({ own: before }) })
                      }}
                    />
                  ))}
              </div>
            ))}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (!own.trim()) return
                update({ own: [...plan.own, { id: uid(), label: own.trim() }] })
                setOwn('')
              }}
            >
              <Input aria-label="Eigener Punkt" value={own} placeholder="Eigener Punkt, z. B. Kühlbox" onChange={(e) => setOwn(e.target.value)} />
              <Button type="submit" variant="outline" aria-label="Punkt hinzufügen" className="h-auto min-w-12">
                <Plus size={18} />
              </Button>
            </form>
          </Card>
          {done > 0 && (
            <Button
              className="mt-2"
              full
              variant="ghost"
              onClick={() => {
                const before = plan.done
                update({ done: [] })
                setUndo({ text: 'Alle Haken entfernt', back: () => update({ done: before }) })
              }}
            >
              Für die nächste Reise zurücksetzen
            </Button>
          )}
        </section>

        <section className="pt-3">
          <SectionTitle title="Bei einer Panne" />
          <Card className="space-y-4">
            <div className="flex items-center gap-3.5">
              <Symbol3D name="warndreieck" size={52} />
              <p className="text-[13.5px] leading-relaxed text-ink-muted">Warnblinker an, Weste an, Warndreieck aufstellen, hinter die Leitplanke.</p>
            </div>
            <Field label="Nummer Deiner Pannenhilfe" hint="Steht auf der Karte Deiner Versicherung oder Deines Automobilclubs">
              <Input type="tel" value={plan.helpPhone} placeholder="Nummer eintragen" onChange={(e) => update({ helpPhone: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              {plan.helpPhone.trim() && (
                <a href={telHref(plan.helpPhone)} className="glass flex h-12 items-center justify-center gap-2 rounded-[14px] text-[14px] font-semibold text-brand-teal">
                  <Phone size={16} />
                  Pannenhilfe
                </a>
              )}
              <a
                href="tel:112"
                className={cn(
                  'flex h-12 items-center justify-center gap-2 rounded-[14px] border border-danger/30 bg-danger/15 text-[14px] font-semibold text-danger',
                  !plan.helpPhone.trim() && 'col-span-2',
                )}
              >
                <Phone size={16} />
                Notruf 112
              </a>
            </div>
            <p className="text-[12px] text-ink-muted">Die 112 gilt in allen Ländern der EU.</p>
          </Card>
        </section>

      </div>
      {editing && <TripSheet vehicle={vehicle} onClose={() => setEditing(false)} />}
      {undo && (
        <UndoBar
          text={undo.text}
          onUndo={() => {
            undo.back()
            setUndo(null)
          }}
          onDismiss={() => setUndo(null)}
        />
      )}
    </Page>
  )
}

function CheckLine({
  label,
  checked,
  onToggle,
  onRemove,
}: {
  label: string
  checked: boolean
  onToggle: () => void
  onRemove?: () => void
}) {
  return (
    <div className="flex items-center">
      <button type="button" role="checkbox" aria-checked={checked} onClick={() => onToggle()} className="flex min-h-11 flex-1 items-center gap-3 text-left">
        <span
          className={cn(
            'grid h-5 w-5 shrink-0 place-items-center rounded-md border',
            checked ? 'border-brand-teal bg-brand-teal text-bg' : 'border-white/25',
          )}
        >
          {checked && <Check size={13} />}
        </span>
        <span className={cn('text-[14px] leading-snug', checked && 'text-ink-muted')}>{label}</span>
      </button>
      {onRemove && (
        <button type="button" aria-label={`${label} entfernen`} onClick={() => onRemove()} className="grid h-11 w-11 place-items-center text-ink-faint">
          <X size={16} />
        </button>
      )}
    </div>
  )
}

function TripFact({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className="glass flex min-w-0 flex-col items-center gap-1 rounded-[18px] px-1.5 py-3.5 text-center">
      {icon}
      <span className="tnum mt-0.5 text-[16px] font-bold">{value}</span>
      <span className="text-[12px] leading-tight text-ink-muted">{label}</span>
    </div>
  )
}
