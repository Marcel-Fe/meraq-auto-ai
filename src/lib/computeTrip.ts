import { useAppStore } from '../store/useAppStore'
import { currentPlace, findPlace, findRoute, findWeather } from './live'
import { MY_LOCATION, emptyTravelPlan } from './travel'

/**
 * Holt Strecke, Zeit und Wetter zum gespeicherten Reiseplan. Ein String ist eine Meldung
 * für den Nutzer, `undefined` heißt fertig, `null`: Der Plan wurde inzwischen geändert.
 */
export async function computeTrip(vehicleId: string): Promise<string | undefined | null> {
  const { travelPlans, everyday, updateTravelPlan } = useAppStore.getState()
  const plan = travelPlans[vehicleId] ?? emptyTravelPlan()
  const start = plan.from.trim()
  if (!plan.to.trim()) return 'Trage zuerst ein Ziel ein.'
  if (!start && !everyday.home) return 'Trage ein, wo Du losfährst.'

  let from = start ? null : (everyday.home ?? null)
  if (start === MY_LOCATION) {
    try {
      from = await currentPlace()
    } catch (err) {
      return (err as Error).message
    }
  }
  try {
    // Zuhause und Arbeit sind schon bekannt, eine neue Suche könnte woanders landen
    const known = (label: string) => [everyday.home, everyday.work].find((p) => p?.label === label.trim())
    from ??= known(start) ?? (await findPlace(start))
    const to = known(plan.to) ?? (await findPlace(plan.to))
    if (!from || !to) return `„${from ? plan.to.trim() : start}“ wurde nicht gefunden. Schreib das Land dazu.`
    const route = await findRoute(from, to)
    if (!route) return 'Dorthin gibt es keine Strecke mit dem Auto.'
    const weather = (await findWeather(to).catch(() => null)) ?? undefined
    // Inzwischen anderes Ziel? Dann gehört diese Strecke nicht mehr dazu
    const now = useAppStore.getState()
    const current = now.travelPlans[vehicleId]
    if (current?.from !== plan.from || current?.to !== plan.to) return null
    // Zuhause in der Zwischenzeit gelöscht: Die Strecke würde es wieder speichern
    if (!start && !now.everyday.home) return null
    updateTravelPlan(vehicleId, { route: { ...route, weather }, km: route.km })
    return undefined
  } catch {
    return 'Der Kartendienst antwortet gerade nicht. Versuch es gleich noch einmal oder trage die Kilometer selbst ein.'
  }
}
