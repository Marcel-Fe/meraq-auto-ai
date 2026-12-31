import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Symbol3D } from '../../components/Symbol'
import { Button, Input, Segmented } from '../../components/ui'
import { useAppStore, useTravelPlan } from '../../store/useAppStore'
import { computeTrip } from '../../lib/computeTrip'
import { MY_LOCATION } from '../../lib/travel'
import { rememberTrip } from '../../lib/tripUndo'

/** Ziel eintippen, den Rest rechnet die App. Überschreibt den Reiseplan, lässt sich dort zurücknehmen */
export function DestinationCard({ vehicleId }: { vehicleId: string }) {
  const navigate = useNavigate()
  const plan = useTravelPlan(vehicleId)
  const { home, work } = useAppStore((s) => s.everyday)
  const updateTravelPlan = useAppStore((s) => s.updateTravelPlan)
  const [to, setTo] = useState('')
  const [start, setStart] = useState<'home' | 'here'>(home ? 'home' : 'here')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const from = home && start === 'home' ? '' : MY_LOCATION

  const go = async (target: string, begin: string) => {
    if (busy) return
    if (!target.trim()) return setError('Trage ein, wohin Du möchtest.')
    setError('')
    setBusy(true)
    const before = { from: plan.from, to: plan.to, route: plan.route, km: plan.km, day: plan.day, rangeKm: plan.rangeKm }
    updateTravelPlan(vehicleId, { from: begin, to: target.trim(), route: undefined, km: undefined, day: undefined, rangeKm: undefined })
    const problem = await computeTrip(vehicleId)
    setBusy(false)
    if (problem === undefined) {
      rememberTrip(vehicleId, target.trim(), before)
      return navigate('/route')
    }
    // Der alte Plan soll einen Tippfehler überleben; hat ihn jemand geändert, gilt die Änderung
    if (problem) {
      const now = useAppStore.getState().travelPlans[vehicleId]
      if (now?.from === begin && now.to === target.trim()) updateTravelPlan(vehicleId, before)
      setError(problem)
    }
  }

  return (
    <form
      aria-label="Fahrt planen"
      className="glow-blue space-y-3 rounded-[22px] p-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        void go(to, from)
      }}
    >
      <div className="flex items-center gap-3">
        <Symbol3D name="route" size={48} />
        <div className="min-w-0">
          <h2 className="text-[17px] leading-tight font-semibold">Wohin möchtest Du?</h2>
          <p className="text-[12.5px] leading-snug text-ink-muted">Strecke, Kosten, Pausen, Tanken und Essen</p>
        </div>
      </div>
      <div className="flex gap-2">
        <Input aria-label="Ziel" enterKeyHint="go" maxLength={120} placeholder="Ort oder Adresse" value={to} onChange={(e) => setTo(e.target.value)} />
        <Button type="submit" loading={busy} aria-label="Fahrt berechnen" className="h-auto min-w-14">
          {!busy && <ArrowRight size={20} />}
        </Button>
      </div>
      {home ? (
        <Segmented options={[{ value: 'home', label: 'Ab Zuhause' }, { value: 'here', label: 'Ab hier' }] as const} value={start} onChange={setStart} />
      ) : (
        <p className="text-[12.5px] text-ink-muted">Start ist Dein Standort, der Browser fragt Dich danach.</p>
      )}
      {home && work && (
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void go(work.label, '')}>
            Zur Arbeit
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void go(home.label, MY_LOCATION)}>
            Nach Hause
          </Button>
        </div>
      )}
      <p className="text-[11.5px] leading-relaxed text-ink-muted">Was Du eintippst, geht so an freie Kartendienste. Dein Name und Dein Fahrzeug nicht.</p>
      {error && <p role="alert" className="text-[13px] leading-relaxed text-warn">{error}</p>}
    </form>
  )
}
