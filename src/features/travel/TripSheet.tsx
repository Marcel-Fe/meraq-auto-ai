import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Route as RouteIcon } from 'lucide-react'
import { Button, Field, Input, Sheet } from '../../components/ui'
import { useAppStore, useTravelPlan } from '../../store/useAppStore'
import { findPlace, findRoute, findWeather } from '../../lib/live'
import { parseMileage } from '../../lib/entryForm'
import { formatEur, formatEurCents } from '../../lib/format'
import { tripCost } from '../../lib/travel'
import type { TravelPlan, Vehicle } from '../../types'

/** Alles zur Reise an einer Stelle. Jede Eingabe gilt sofort, der Knopf holt Strecke und Zeit dazu */
export function TripSheet({ vehicle, onClose }: { vehicle: Vehicle; onClose: () => void }) {
  const plan = useTravelPlan(vehicle.id)
  const home = useAppStore((s) => s.everyday.home)
  const updateTravelPlan = useAppStore((s) => s.updateTravelPlan)
  const [km, setKm] = useState(plan.km ? String(plan.km) : '')
  const [price, setPrice] = useState(plan.price ? String(plan.price).replace('.', ',') : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const update = (patch: Partial<TravelPlan>) => updateTravelPlan(vehicle.id, patch)
  const electric = vehicle.fuel === 'Elektro'
  const cost = tripCost(vehicle, plan.km, plan.price)

  /** Ein geändertes Ziel macht die alte Strecke falsch; selbst eingetragene Kilometer bleiben */
  const movePlace = (patch: Partial<TravelPlan>) => {
    const wasComputed = plan.route && plan.km === plan.route.km
    if (wasComputed) setKm('')
    update({ ...patch, route: undefined, ...(wasComputed && { km: undefined }) })
  }

  const compute = async () => {
    setError('')
    if (!plan.to.trim()) return setError('Trage zuerst ein Ziel ein.')
    if (!plan.from.trim() && !home) return setError('Trage ein, wo Du losfährst.')
    setBusy(true)
    try {
      const from = plan.from.trim() ? await findPlace(plan.from) : (home ?? null)
      const to = await findPlace(plan.to)
      if (!from || !to) return setError(`„${(from ? plan.to : plan.from).trim()}“ wurde nicht gefunden. Schreib das Land dazu.`)
      const route = await findRoute(from, to)
      if (!route) return setError('Dorthin gibt es keine Strecke mit dem Auto.')
      const weather = (await findWeather(to).catch(() => null)) ?? undefined
      // Inzwischen anderes Ziel? Dann gehört diese Strecke nicht mehr dazu
      const now = useAppStore.getState().travelPlans[vehicle.id]
      if (now?.from !== plan.from || now?.to !== plan.to) return
      // Zuhause in der Zwischenzeit gelöscht: Die Strecke würde es wieder speichern
      if (!plan.from.trim() && !useAppStore.getState().everyday.home) return
      update({ route: { ...route, weather }, km: route.km })
      onClose()
    } catch {
      setError('Der Kartendienst antwortet gerade nicht. Versuch es gleich noch einmal oder trage die Kilometer selbst ein.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title="Deine Reise">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void compute()
        }}
      >
        <Field label="Wohin?">
          <Input value={plan.to} placeholder="z. B. Riva del Garda" onChange={(e) => movePlace({ to: e.target.value })} />
        </Field>
        <Field label="Von wo?" hint={home ? `Leer lassen für Dein Zuhause (${home.label})` : 'Stadt oder Adresse'}>
          <Input value={plan.from} placeholder="z. B. München" onChange={(e) => movePlace({ from: e.target.value })} />
        </Field>
        <Field label="Wann geht es los?" hint="Dann erinnert Dich die App rechtzeitig an den Urlaubscheck">
          <Input type="date" value={plan.day ?? ''} onChange={(e) => update({ day: e.target.value || undefined })} />
        </Field>
        {error && (
          <p role="alert" className="text-[13px] leading-relaxed text-danger">
            {error}
          </p>
        )}
        <Button type="submit" full size="lg" loading={busy} icon={<RouteIcon size={18} />}>
          Strecke berechnen
        </Button>
        <p className="text-[12px] leading-relaxed text-ink-muted">
          Dafür gehen Start und Ziel an Photon (Suche) und FOSSGIS (Strecke), das Ziel auch an Bright Sky (Wetter). Das
          Wetter fragt die App bis zum Reisetag beim Öffnen von „Reisen“ neu ab, höchstens einmal je Stunde. Leerst Du
          das Ziel, hört das auf. Die Karte lädt Bilder von OpenStreetMap. Dein Name und Dein Fahrzeug gehen nicht mit.
        </p>
        <div className="grid grid-cols-2 gap-3 border-t border-white/8 pt-4">
          <Field label="Strecke (km)">
            <Input
              inputMode="numeric"
              value={km}
              placeholder="z. B. 390"
              onChange={(e) => {
                setKm(e.target.value)
                update({ km: parseMileage(e.target.value) })
              }}
            />
          </Field>
          <Field label={`Preis je ${electric ? 'kWh' : vehicle.fuel === 'CNG' ? 'kg' : 'Liter'} (€)`}>
            <Input
              inputMode="decimal"
              value={price}
              placeholder="z. B. 1,75"
              onChange={(e) => {
                setPrice(e.target.value)
                // Säulenpreise haben drei Stellen – parseAmount rundet auf Cent
                const n = Number(e.target.value.replace(',', '.'))
                update({ price: Number.isFinite(n) && n > 0 ? n : undefined })
              }}
            />
          </Field>
        </div>
        {cost ? (
          <div>
            <p className="tnum text-[24px] leading-tight font-bold">ca. {formatEur(cost.eur)}</p>
            <p className="tnum mt-1 text-[12px] leading-relaxed text-ink-muted">
              {cost.amount.toLocaleString('de-DE', { maximumFractionDigits: 0 })} {cost.unit} bei{' '}
              {cost.consumption.toLocaleString('de-DE')} {cost.unit}/100 km und{' '}
              {plan.price ? `${cost.price.toLocaleString('de-DE')} €` : `angenommenen ${formatEurCents(cost.price)}`},
              einfache Fahrt ohne Maut
            </p>
          </div>
        ) : !vehicle.consumption ? (
          <Link to="/fuel" className="block text-[13px] leading-relaxed text-brand-blue">
            Für die Kosten fehlt der Verbrauch Deines Fahrzeugs. Miss ihn mit dem {electric ? 'Ladebuch' : 'Tankbuch'}.
          </Link>
        ) : null}
      </form>
    </Sheet>
  )
}
