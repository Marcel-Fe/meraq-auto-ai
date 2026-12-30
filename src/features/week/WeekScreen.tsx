import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { Page } from '../../app/AppShell'
import { Badge, Button, Card, Row, RowGroup, SectionTitle, cn } from '../../components/ui'
import { AuraLine } from '../../components/AuraLine'
import { ChangeBadge } from '../../components/ChangeBadge'
import { ScreenHead } from '../../components/ScreenHead'
import { Symbol3D, type SymbolName } from '../../components/Symbol'
import { EventIcon } from '../../components/EventIcon'
import { useActiveVehicle, useAppStore, useVehicleActivities, useVehicleFuel } from '../../store/useAppStore'
import { mileageCurve, percentChange, weekArchive, weekInsights, weekReport, type Insight } from '../../lib/week'
import { commuteCost } from '../../lib/notices'
import { formatDate, formatEur, formatEurCents, formatKm } from '../../lib/format'
import { eventKindOf } from '../../lib/history'

const short = (d: Date) => d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })

export default function WeekScreen() {
  const vehicle = useActiveVehicle()
  const activities = useVehicleActivities()
  const fuel = useVehicleFuel()
  const everyday = useAppStore((s) => s.everyday)
  const [offset, setOffset] = useState(0)

  const report = useMemo(
    () => (vehicle ? weekReport(vehicle, activities, fuel, offset) : null),
    [vehicle, activities, fuel, offset],
  )
  const previous = useMemo(
    () => (vehicle ? weekReport(vehicle, activities, fuel, offset + 1) : null),
    [vehicle, activities, fuel, offset],
  )
  const archive = useMemo(
    () => (vehicle ? weekArchive(vehicle, activities, fuel) : []),
    [vehicle, activities, fuel],
  )
  if (!vehicle || !report) return null

  const curve = mileageCurve(activities, fuel, report)
  const insights = previous ? weekInsights(report, previous, fuel, vehicle, commuteCost(vehicle, fuel, everyday)) : []
  const electric = vehicle.fuel === 'Elektro'

  return (
    <Page>
      <ScreenHead title="Meine Woche" icon={<Symbol3D name="kalender" size={50} />} subtitle="Deine Mobilität im Überblick" backTo="/" />
      <div className="anim-fade-up space-y-5">
        <div className="glass flex items-center justify-between rounded-[16px] p-1">
          <button
            type="button"
            aria-label="Eine Woche zurück"
            onClick={() => setOffset((o) => o + 1)}
            className="grid h-11 w-11 place-items-center rounded-xl active:bg-white/6"
          >
            <ChevronLeft size={20} />
          </button>
          <p className="tnum flex items-center gap-2 text-[14.5px] font-semibold" aria-live="polite">
            <CalendarDays size={16} className="text-brand-teal" />
            {offset === 0 ? 'Diese Woche' : `${short(report.start)} – ${short(report.lastDay)}`}
          </p>
          <button
            type="button"
            aria-label="Eine Woche vor"
            disabled={offset === 0}
            onClick={() => setOffset((o) => o - 1)}
            className="grid h-11 w-11 place-items-center rounded-xl active:bg-white/6 disabled:opacity-30"
          >
            <ChevronRight size={20} />
          </button>
        </div>

        {report.isEmpty ? (
          <Card className="space-y-4 text-center">
            <p className="text-[14px] leading-relaxed text-ink-muted">
              {offset === 0
                ? 'Diese Woche ist noch nichts eingetragen.'
                : 'In dieser Woche wurde nichts eingetragen.'}
            </p>
            {offset === 0 && (
              <Link
                to="/fuel?neu=1"
                className="brand-gradient flex h-11 items-center justify-center rounded-[14px] text-[15px] font-semibold text-white"
              >
                {electric ? 'Laden eintragen' : 'Tanken eintragen'}
              </Link>
            )}
          </Card>
        ) : (
          <>
            <Card className="glow-blue overflow-hidden" padded={false}>
              <div className="flex items-start gap-3 p-4 pb-1">
                <Symbol3D name="tacho" size={54} />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] text-ink-muted">Kilometer</p>
                  <p className="tnum text-[28px] leading-tight font-bold">
                    {report.km ? formatKm(report.km.driven) : '—'}
                  </p>
                  <p className="text-[12px] text-ink-muted">
                    {report.km ? `seit Ablesung am ${formatDate(report.km.since)}` : 'Es fehlt ein Kilometerstand'}
                  </p>
                </div>
                <ChangeBadge percent={percentChange(report.km?.driven, previous?.km?.driven)} neutral />
              </div>
              <AuraLine values={curve} height={92} />
            </Card>
            <div className="grid grid-cols-2 gap-2.5">
              <Fact
                tone="glow-teal"
                symbol={electric ? 'laden' : 'tanken'}
                label="Verbrauch"
                value={
                  report.consumption &&
                  `${report.consumption.per100.toLocaleString('de-DE', { maximumFractionDigits: 1 })} ${report.consumption.unit}/100 km`
                }
                hint={report.consumption ? 'gemessen' : 'Diese Woche nicht messbar'}
                percent={percentChange(report.consumption?.per100, previous?.consumption?.per100)}
              />
              <Fact
                tone="glow-violet"
                symbol="euro"
                label="Kosten"
                value={report.costEur != null ? formatEurCents(report.costEur) : undefined}
                hint="eingetragene Beträge"
                percent={percentChange(report.costEur, previous?.costEur)}
              />
            </div>
            {insights.length > 0 && (
              <div className="glow-aura rounded-[20px] p-4">
                <div className="mb-3 flex items-center gap-2.5">
                  <Symbol3D name="ki" size={34} />
                  <p className="flex-1 text-[16px] font-semibold">MERAQ Insights</p>
                  <Badge tone="brand">Aus Deinen Einträgen</Badge>
                </div>
                <ul className="space-y-3.5">
                  {insights.map((i) => {
                    return (
                      <li key={i.text} className="flex gap-3.5 text-[14.5px] leading-relaxed">
                        <Symbol3D name={i.icon === 'fuel' && electric ? 'laden' : INSIGHT_SYMBOL[i.icon]} size={34} />
                        {i.text}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
            {report.works.length > 0 && (
              <section>
                <SectionTitle title="Am Fahrzeug erledigt" />
                <RowGroup>
                  {report.works.map((a) => (
                    <Row
                      key={a.id}
                      icon={<EventIcon kind={eventKindOf(a)} />}
                      title={a.title}
                      subtitle={formatDate(a.date)}
                      to="/history"
                    />
                  ))}
                </RowGroup>
              </section>
            )}
          </>
        )}

        {archive.length > 0 && (
          <section>
            <SectionTitle title="Frühere Wochen" />
            <RowGroup>
              {archive.map((w) => (
                <Row
                  key={w.offset}
                  icon={<Symbol3D name="kalender" size={32} />}
                  title={`${short(w.report.start)} – ${short(w.report.lastDay)} ${w.report.lastDay.getFullYear()}`}
                  subtitle={
                    [
                      w.report.costEur != null && formatEur(w.report.costEur),
                      w.report.km && `${formatKm(w.report.km.driven)} seit ${formatDate(w.report.km.since)}`,
                      w.report.works.length > 0 && `${w.report.works.length} Arbeit${w.report.works.length > 1 ? 'en' : ''}`,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Getankt'
                  }
                  onClick={() => {
                    setOffset(w.offset)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                />
              ))}
            </RowGroup>
          </section>
        )}
        {offset > 0 && (
          <Button full variant="outline" onClick={() => setOffset(0)}>
            Zurück zu dieser Woche
          </Button>
        )}
      </div>
    </Page>
  )
}

const INSIGHT_SYMBOL: Record<Insight['icon'], SymbolName> = { cost: 'euro', fuel: 'tanken', road: 'tacho', commute: 'arbeitsweg', work: 'wartung' }

function Fact({
  tone,
  symbol,
  label,
  value,
  hint,
  percent,
}: {
  tone: 'glow-teal' | 'glow-violet'
  symbol: SymbolName
  label: string
  value?: string
  hint: string
  percent?: number
}) {
  return (
    <div className={cn('rounded-[20px] p-4', tone)}>
      <p className="flex items-center gap-2 text-[13px] text-ink-muted">
        <Symbol3D name={symbol} size={36} />
        {label}
      </p>
      <p className="tnum mt-2 text-[19px] leading-tight font-bold">{value ?? '—'}</p>
      <p className="mt-1 mb-2 text-[12px] leading-snug text-ink-muted">{hint}</p>
      <ChangeBadge percent={percent} />
    </div>
  )
}
