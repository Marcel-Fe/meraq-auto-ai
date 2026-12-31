import { Suspense, lazy, useState } from 'react'
import type { ManualHotspot, ManualZone, VehicleKind } from '../../types'
import { hasWebgl } from '../../lib/webgl'
import { ZoneScene } from '../manual/ZoneScene'
import { cn } from '../../components/ui'

// Three.js erst laden, wenn wirklich ein Bauteil gezeigt wird
const CarScene3D = lazy(() => import('../manual/CarScene3D'))

/** Zeigt am Fahrzeug, wo die möglichen Ursachen sitzen; die gewählte leuchtet */
export function PartStage({
  zone,
  kind,
  spots,
  marks,
  selectedId,
  onSelect,
}: {
  zone: ManualZone
  kind: VehicleKind
  spots: ManualHotspot[]
  marks: Record<string, string>
  selectedId?: string
  onSelect: (spotId: string) => void
}) {
  const [webgl] = useState(hasWebgl)
  if (webgl && spots.some((s) => s.pos3d)) {
    return (
      <Suspense fallback={<div className="skeleton h-full w-full" />}>
        <CarScene3D zone={zone.scene} kind={kind} hotspots={spots} marks={marks} selectedId={selectedId} onSelect={(h) => onSelect(h.id)} />
      </Suspense>
    )
  }
  return (
    <>
      <ZoneScene scene={zone.scene} />
      {spots.map((s) => (
        <button
          key={s.id}
          type="button"
          aria-label={s.label}
          onClick={() => onSelect(s.id)}
          className="absolute grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center"
          style={{ left: `${s.x}%`, top: `${s.y}%` }}
        >
          <span className={cn('grid h-7 w-7 place-items-center rounded-full border text-[12px] font-bold', selectedId === s.id ? 'border-white bg-brand-teal text-[#04121a]' : 'border-white/60 bg-brand-blue text-white')}>
            {marks[s.id]}
          </span>
        </button>
      ))}
    </>
  )
}
