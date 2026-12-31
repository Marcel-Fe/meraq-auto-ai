import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookOpen, Check, ChevronRight, MapPin, Sparkles } from 'lucide-react'
import { Page } from '../../app/AppShell'
import { ScreenHead } from '../../components/ScreenHead'
import { Symbol3D, type SymbolName } from '../../components/Symbol'
import { Button, Card, EstimateNote, SectionTitle, cn } from '../../components/ui'
import { SYMPTOM_GROUPS, symptomsFor, type FittingSymptom, type Urgency } from '../../data/symptoms'
import { manualZonesFor } from '../../data/manual'
import { repairJobsFor } from '../../data/parts'
import { formatEur, formatRange } from '../../lib/format'
import { useActiveVehicle, useAppStore } from '../../store/useAppStore'
import type { Vehicle } from '../../types'
import { PartStage } from './PartStage'

const URGENCY: Record<Urgency, { label: string; glow: string; symbol: SymbolName; dot: string }> = {
  stop: { label: 'Sofort anhalten', glow: 'glow-danger', symbol: 'warndreieck', dot: 'bg-danger' },
  soon: { label: 'Bald prüfen lassen', glow: 'glow-amber', symbol: 'werkstatt', dot: 'bg-warn' },
  watch: { label: 'In Ruhe prüfen', glow: 'glow-teal', symbol: 'schild', dot: 'bg-brand-teal' },
}

export default function MechanicScreen() {
  const vehicle = useActiveVehicle()
  const [params] = useSearchParams()
  const symptoms = useMemo(() => (vehicle ? symptomsFor(vehicle) : []), [vehicle])
  if (!vehicle) return null

  const symptom = symptoms.find((s) => s.id === params.get('problem'))
  if (symptom) return <Finding key={symptom.id} symptom={symptom} vehicle={vehicle} />

  const groups = SYMPTOM_GROUPS.filter((g) => symptoms.some((s) => s.group === g.id))
  const group = groups.find((g) => g.id === params.get('bereich'))
  return (
    <Page>
      <ScreenHead
        title="Kleiner Mechaniker"
        subtitle={group ? 'Was passt am besten?' : `Was merkst Du an Deinem ${vehicle.make}?`}
        icon={<Symbol3D name={group?.symbol ?? 'werkzeug'} size={50} />}
        backTo={group ? '/mechanic' : '/'}
      />
      {group ? (
        <section key={group.id} className="anim-fade-up">
          <SectionTitle title={group.label} />
          <div className="space-y-2.5">
            {symptoms
              .filter((s) => s.group === group.id)
              .map((s) => (
                <Link
                  key={s.id}
                  to={`/mechanic?bereich=${group.id}&problem=${s.id}`}
                  className="glass flex min-h-[64px] items-center gap-3.5 rounded-[18px] px-4 py-3 active:scale-[.99]"
                >
                  <span className={cn('h-3 w-3 shrink-0 rounded-full', URGENCY[s.urgency].dot)} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-snug font-semibold">{s.title}</span>
                    <span className="block text-[12.5px] text-ink-muted">{URGENCY[s.urgency].label}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-ink-faint" />
                </Link>
              ))}
          </div>
        </section>
      ) : (
        <div className="anim-fade-up space-y-5">
          <div className="grid grid-cols-2 gap-3">
            {groups.map((g) => (
              <Link
                key={g.id}
                to={`/mechanic?bereich=${g.id}`}
                className="glass flex flex-col items-center gap-2 rounded-[20px] px-3 py-4 text-center active:scale-[.98]"
              >
                <Symbol3D name={g.symbol} size={62} glow />
                <span className="text-[14.5px] leading-tight font-semibold">{g.label}</span>
              </Link>
            ))}
            <Link
              to="/assistant"
              className="glow-aura flex flex-col items-center gap-2 rounded-[20px] px-3 py-4 text-center active:scale-[.98]"
            >
              <Symbol3D name="ki" size={62} glow />
              <span className="text-[14.5px] leading-tight font-semibold">Etwas anderes</span>
            </Link>
          </div>
          <Link to="/diagnosis" className="block text-center text-[13.5px] text-brand-blue">
            Ich habe einen Fehlercode, z. B. P0420
          </Link>
        </div>
      )}
    </Page>
  )
}

function Finding({ symptom, vehicle }: { symptom: FittingSymptom; vehicle: Vehicle }) {
  const rate = useAppStore((s) => s.settings.hourlyRateEur)
  const [picked, setPicked] = useState(0)
  const zones = useMemo(() => manualZonesFor(vehicle), [vehicle])
  const jobs = useMemo(() => repairJobsFor(vehicle), [vehicle])
  const urgency = URGENCY[symptom.urgency]
  const cause = symptom.causes[picked]

  // Hat die gewählte Ursache keinen festen Platz, bleibt die Ansicht beim ersten Teil stehen
  const shown = cause.spot ?? symptom.causes.find((c) => c.spot)?.spot
  const zone = zones.find((z) => z.hotspots.some((h) => h.id === shown))
  const wanted = new Set(symptom.causes.map((c) => c.spot))
  const spots = zone?.hotspots.filter((h) => wanted.has(h.id)) ?? []
  const marks = Object.fromEntries(
    spots.map((h) => [h.id, String((cause.spot === h.id ? picked : symptom.causes.findIndex((c) => c.spot === h.id)) + 1)]),
  )

  const priced = symptom.causes.some((c) => c.jobId)
  return (
    <Page>
      <ScreenHead
        title={symptom.title}
        subtitle={`${vehicle.make} ${vehicle.model}`}
        backTo={`/mechanic?bereich=${symptom.group}`}
      />
      <div className="anim-fade-up space-y-5">
        <div className={cn('flex items-center gap-3.5 rounded-[20px] p-4', urgency.glow)} data-urgency={symptom.urgency}>
          <Symbol3D name={urgency.symbol} size={58} />
          <div className="min-w-0">
            <p className="text-[18px] leading-tight font-bold">{urgency.label}</p>
            <p className="mt-1 text-[13.5px] leading-relaxed">{symptom.advice}</p>
          </div>
        </div>

        <section>
          <SectionTitle title="Woran es liegen kann" />
          {zone && (
            <Card padded={false} className="mb-3 overflow-hidden">
              <div className="relative aspect-[4/3] w-full" data-stage>
                <PartStage
                  zone={zone}
                  kind={vehicle.kind}
                  spots={spots}
                  marks={marks}
                  selectedId={cause.spot}
                  onSelect={(id) => setPicked(symptom.causes.findIndex((c) => c.spot === id))}
                />
              </div>
              <p className="border-t border-white/8 px-4 py-2.5 text-[12.5px] text-ink-muted">
                {cause.spot
                  ? `Hier sitzt es: ${spots.find((s) => s.id === cause.spot)?.label ?? ''}. Mit dem Finger drehen.`
                  : 'Diese Ursache hat keinen festen Platz im Modell.'}
              </p>
            </Card>
          )}
          <div className="space-y-2.5">
            {symptom.causes.map((c, i) => {
              const open = i === picked
              const job = jobs.find((j) => j.id === c.jobId)
              const labor = job ? job.laborHours * rate : 0
              return (
                <div key={c.label} className={cn('rounded-[18px]', open ? 'glow-teal' : 'glass')}>
                  <button type="button" aria-expanded={open} onClick={() => setPicked(i)} className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left">
                    <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full text-[14px] font-bold', open ? 'bg-brand-teal text-[#04211d]' : 'bg-white/10')}>
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 text-[15px] leading-snug font-semibold">{c.label}</span>
                    {!open && <ChevronRight size={18} className="shrink-0 text-ink-faint" />}
                  </button>
                  {open && (
                    <div className="space-y-3 px-4 pb-4">
                      <p className="text-[13.5px] leading-relaxed">{c.sign}</p>
                      {job && (
                        <div className="flex items-end justify-between gap-3 border-t border-white/12 pt-3">
                          <span className="min-w-0 text-[12.5px] leading-snug text-ink-muted">{job.name}, in der Werkstatt etwa</span>
                          <span className="tnum shrink-0 text-[18px] font-bold">
                            {job.partsMinEur === job.partsMaxEur ? formatEur(labor) : formatRange(job.partsMinEur + labor, job.partsMaxEur + labor)}
                          </span>
                        </div>
                      )}
                      {(c.guideId || c.spot) && (
                        <div className="flex flex-wrap gap-x-5">
                          {c.guideId && (
                            <Link to={`/guides/${c.guideId}`} className="flex h-11 items-center gap-1.5 text-[13.5px] font-medium text-brand-teal">
                              <BookOpen size={16} />
                              So geht’s Schritt für Schritt
                            </Link>
                          )}
                          {c.spot && (
                            <Link to={`/manual?teil=${c.spot}`} className="flex h-11 items-center gap-1 text-[13.5px] font-medium text-brand-teal">
                              Mehr zum Teil
                              <ChevronRight size={16} />
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        <section>
          <SectionTitle title="Das kannst Du selbst prüfen" />
          <Card>
            <ul className="space-y-2.5">
              {symptom.checks.map((c) => (
                <li key={c} className="flex gap-2.5 text-[14px] leading-relaxed">
                  <Check size={17} className="mt-[3px] shrink-0 text-brand-teal" />
                  {c}
                </li>
              ))}
            </ul>
          </Card>
        </section>

        <div className="space-y-2.5">
          <Link to="/workshops" className="block">
            <Button full size="lg" tabIndex={-1} icon={<MapPin size={18} />}>
              Werkstatt finden
            </Button>
          </Link>
          <Link to="/assistant" state={{ question: questionFor(symptom, cause.label) }} className="block">
            <Button full variant="outline" size="lg" tabIndex={-1} icon={<Sparkles size={17} />}>
              KI genauer fragen
            </Button>
          </Link>
        </div>

        <EstimateNote>
          {symptom.safety && 'Das betrifft Deine Sicherheit: Reparaturen daran gehören in die Werkstatt. '}
          Allgemeine Erfahrungswerte, keine Diagnose an Deinem Fahrzeug.
          {priced && ` Kosten geschätzt: Teile plus Arbeitszeit mal ${formatEur(rate)} Stundensatz. Den Satz änderst Du unter Reparaturkosten.`}
        </EstimateNote>
      </div>
    </Page>
  )
}

const questionFor = (s: FittingSymptom, cause: string) =>
  `Ich habe dieses Problem: „${s.title}“. Kann es an „${cause}“ liegen, und wie finde ich das heraus?`
