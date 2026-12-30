import { useMemo } from 'react'
import {
  useActiveVehicle,
  useAppStore,
  useTravelPlan,
  useVehicleActivities,
  useVehicleDocuments,
  useVehicleFuel,
  useVehicleMaintenance,
} from '../../store/useAppStore'
import { checklistFor } from '../../data/travel'
import { notices } from '../../lib/notices'

export function useNotices() {
  const vehicle = useActiveVehicle()
  const maintenance = useVehicleMaintenance()
  const documents = useVehicleDocuments()
  const fuel = useVehicleFuel()
  const activities = useVehicleActivities()
  const plan = useTravelPlan(vehicle?.id)
  const everyday = useAppStore((s) => s.everyday)
  return useMemo(() => {
    if (!vehicle) return []
    const all = [...checklistFor(vehicle), ...plan.own].map((i) => i.id)
    return notices({
      vehicle,
      maintenance,
      documents,
      fuel,
      activities,
      plan,
      everyday,
      tripTotal: all.length,
      tripDone: all.filter((id) => plan.done.includes(id)).length,
    })
  }, [vehicle, maintenance, documents, fuel, activities, plan, everyday])
}
