import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { Page, PageHeader } from '../../app/AppShell'
import { Button, Card, EmptyState, Field, Input, Row, RowGroup, SectionTitle, Segmented, Sheet, cn } from '../../components/ui'
import { Symbol3D } from '../../components/Symbol'
import { UndoBar } from '../../components/UndoBar'
import { useActiveVehicle, useAppStore, useVehicleFuel } from '../../store/useAppStore'
import { UNIT_NAME, averageConsumption, consumptionLegs, fuelProblem, unitsFor } from '../../lib/fuel'
import { formatDate, formatEurCents, formatKm, todayIso, uid } from '../../lib/format'
import { fromDayInput, isoDay, parseAmount, parseMileage } from '../../lib/entryForm'
import type { FuelEntry, FuelUnit, Vehicle } from '../../types'

const decimal = (n: number, digits = 1) =>
  n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export default function FuelScreen() {
  const vehicle = useActiveVehicle()
  const entries = useVehicleFuel()
  const { saveFuel, removeFuel, updateVehicle } = useAppStore()
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState<FuelEntry | null>(null)
  const [removed, setRemoved] = useState<FuelEntry | null>(null)
  const adding = params.get('neu') === '1'

  const stats = useMemo(
    () =>
      vehicle
        ? unitsFor(vehicle).map((unit) => {
            const legs = consumptionLegs(entries, unit)
            return { unit, legs, average: averageConsumption(legs) }
          })
        : [],
    [vehicle, entries],
  )

  if (!vehicle) return null
  const electric = vehicle.fuel === 'Elektro'
  const measured = stats[0]?.average
  const rounded = measured && Math.round(measured.per100 * 10) / 10
  const perEntry = new Map(stats.flatMap((s) => s.legs.map((l) => [l.entryId, l.per100] as const)))
  const close = () => {
    setOpen(null)
    if (adding) setParams({}, { replace: true })
  }

  return (
    <Page>
      <PageHeader
        title={electric ? 'Ladebuch' : 'Tankbuch'}
        subtitle={`${vehicle.make} ${vehicle.model}`}
        backTo="/"
      />
      <div className="anim-fade-up space-y-5">
        <Button full size="lg" icon={<Plus size={18} />} onClick={() => setParams({ neu: '1' }, { replace: true })}>
          {electric ? 'Laden eintragen' : 'Tanken eintragen'}
        </Button>
        <Link to="/scan" className="glow-blue flex items-center gap-3 rounded-[18px] p-3.5 active:scale-[.99]">
          <Symbol3D name="kamera" size={46} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Beleg fotografieren</span>
            <span className="block text-[12.5px] leading-snug text-ink-muted">Menge, Betrag und Datum trägt die App ein</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-ink-faint" />
        </Link>
        <Link to="/refuel" className="glow-teal flex items-center gap-3 rounded-[18px] p-3.5 active:scale-[.99]">
          <Symbol3D name="waage" size={46} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{electric ? 'Wo laden?' : 'Wo tanken?'}</span>
            <span className="block text-[12.5px] leading-snug text-ink-muted">Lohnt sich der Umweg, und reicht es noch bis dahin?</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-ink-faint" />
        </Link>

        {entries.length === 0 ? (
          <EmptyState
            icon={<Symbol3D name={electric ? 'laden' : 'tanken'} size={56} />}
            title="Noch nichts eingetragen"
            text="Trage Menge und Kilometerstand ein. Ab der zweiten vollen Füllung siehst Du, was Dein Auto wirklich verbraucht."
          />
        ) : (
          <>
            {stats.map(({ unit, average }) => (
              <Card key={unit}>
                <p className="text-[12.5px] text-ink-muted">Gemessener Verbrauch</p>
                {average ? (
                  <>
                    <p className="tnum mt-1 text-[28px] leading-tight font-bold">
                      {decimal(average.per100)} {unit}/100 km
                    </p>
                    <p className="tnum text-[12.5px] text-ink-muted">über {formatKm(average.km)}</p>
                  </>
                ) : (
                  <p className="mt-1 text-[13.5px] leading-relaxed">
                    Noch nicht messbar. Dafür braucht es zwei volle Füllungen mit Kilometerstand.
                  </p>
                )}
              </Card>
            ))}
            {rounded != null && rounded !== vehicle.consumption && (
              <Button
                full
                variant="outline"
                icon={<Check size={17} />}
                onClick={() => updateVehicle(vehicle.id, { consumption: rounded })}
              >
                Mit {decimal(rounded)} {stats[0].unit} weiterrechnen
              </Button>
            )}
            <section>
              <SectionTitle title="Alle Einträge" action={`${entries.length}`} />
              <RowGroup>
                {entries.map((e) => (
                  <Row
                    key={e.id}
                    icon={<Symbol3D name={e.unit === 'kWh' ? 'laden' : 'tanken'} size={32} />}
                    title={`${decimal(e.amount)} ${e.unit}${e.full ? ' · voll' : ''}`}
                    subtitle={[
                      formatDate(e.date),
                      e.mileage != null && formatKm(e.mileage),
                      perEntry.has(e.id) && `${decimal(perEntry.get(e.id) ?? 0)} ${e.unit}/100 km`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    right={
                      e.totalEur != null ? (
                        <span className="tnum shrink-0 text-[13.5px] font-medium">
                          {formatEurCents(e.totalEur)}
                        </span>
                      ) : undefined
                    }
                    onClick={() => setOpen(e)}
                  />
                ))}
              </RowGroup>
            </section>
          </>
        )}
      </div>

      {(open || adding) && (
        <FuelSheet
          key={open?.id ?? 'new'}
          vehicle={vehicle}
          entry={open}
          onClose={close}
          onSave={(entry) => {
            saveFuel(entry)
            close()
          }}
          onDelete={(entry) => {
            removeFuel(entry.id)
            setRemoved(entry)
            close()
          }}
        />
      )}
      {removed && (
        <UndoBar
          text="Eintrag gelöscht"
          onUndo={() => {
            saveFuel(removed)
            setRemoved(null)
          }}
          onDismiss={() => setRemoved(null)}
        />
      )}
    </Page>
  )
}

function FuelSheet({
  vehicle,
  entry,
  onClose,
  onSave,
  onDelete,
}: {
  vehicle: Vehicle
  entry: FuelEntry | null
  onClose: () => void
  onSave: (entry: FuelEntry) => void
  onDelete: (entry: FuelEntry) => void
}) {
  const units = unitsFor(vehicle)
  const text = (n?: number) => (n == null ? '' : String(n).replace('.', ','))
  const [unit, setUnit] = useState<FuelUnit>(entry?.unit ?? units[0])
  const [day, setDay] = useState(isoDay(entry?.date ?? todayIso()))
  const [amount, setAmount] = useState(text(entry?.amount))
  const [total, setTotal] = useState(text(entry?.totalEur))
  const [mileage, setMileage] = useState(text(entry?.mileage))
  const [full, setFull] = useState(entry?.full ?? true)
  const [error, setError] = useState('')
  const km = parseMileage(mileage)

  const save = () => {
    const parsed = parseAmount(amount)
    const problem = fuelProblem({ day, amount: parsed, full, mileage: km })
    if (problem || !parsed) {
      setError(problem ?? '')
      return
    }
    onSave({
      id: entry?.id ?? uid(),
      vehicleId: vehicle.id,
      date: entry && isoDay(entry.date) === day ? entry.date : fromDayInput(day),
      unit,
      amount: parsed,
      full,
      mileage: km,
      totalEur: parseAmount(total),
    })
  }

  return (
    <Sheet open onClose={onClose} title={entry ? 'Eintrag ändern' : unit === 'kWh' ? 'Laden' : 'Tanken'}>
      <div className="space-y-4">
        {units.length > 1 && (
          <Segmented
            options={units.map((u) => ({ value: u, label: u === 'kWh' ? 'Strom' : 'Kraftstoff' }))}
            value={unit}
            onChange={setUnit}
          />
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Menge (${UNIT_NAME[unit]})`}>
            <Input inputMode="decimal" value={amount} placeholder="z. B. 42,5" onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Bezahlt (€)">
            <Input inputMode="decimal" value={total} placeholder="z. B. 73,10" onChange={(e) => setTotal(e.target.value)} />
          </Field>
          <Field label="Kilometerstand">
            <Input inputMode="numeric" value={mileage} placeholder={`zuletzt ${vehicle.mileage.toLocaleString('de-DE')}`} onChange={(e) => setMileage(e.target.value)} />
          </Field>
          <Field label="Datum">
            <Input type="date" max={isoDay(todayIso())} value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
        </div>
        {km != null && km > vehicle.mileage + 3000 && (
          <p className="text-[12px] leading-relaxed text-warn">
            Das sind über 3.000 km mehr als zuletzt ({formatKm(vehicle.mileage)}). Bitte kurz prüfen, denn
            der Kilometerstand Deines Fahrzeugs wird übernommen.
          </p>
        )}
        <button
          type="button"
          role="checkbox"
          aria-checked={full}
          onClick={() => setFull((f) => !f)}
          className={cn(
            'flex min-h-[52px] w-full items-center gap-3 rounded-[14px] border px-3.5 py-2.5 text-left',
            full ? 'border-brand-blue/50 bg-brand-blue/10' : 'border-white/10 bg-white/4',
          )}
        >
          <span
            className={cn(
              'grid h-5 w-5 shrink-0 place-items-center rounded-md border',
              full ? 'border-brand-blue bg-brand-blue text-white' : 'border-white/25',
            )}
          >
            {full && <Check size={13} />}
          </span>
          <span>
            <span className="block text-[13.5px] font-medium">
              {unit === 'kWh' ? 'Bis zum üblichen Ladestand geladen' : 'Voll getankt'}
            </span>
            <span className="block text-[12px] text-ink-muted">
              {unit === 'kWh'
                ? 'Lade immer bis zum selben Stand, z. B. 80 %. Nur so stimmt der Verbrauch.'
                : 'Nur zwischen zwei vollen Tanks lässt sich der Verbrauch messen'}
            </span>
          </span>
        </button>
        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}
        <Button full size="lg" icon={<Check size={18} />} onClick={() => save()}>
          Speichern
        </Button>
        {entry && (
          <Button full variant="ghost" icon={<Trash2 size={16} />} onClick={() => onDelete(entry)}>
            Eintrag löschen
          </Button>
        )}
      </div>
    </Sheet>
  )
}
