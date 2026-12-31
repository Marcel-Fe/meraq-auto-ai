import { useSyncExternalStore } from 'react'
import { applyUpdate, isUpdateReady, onUpdateReady } from '../lib/appUpdate'

/** Erscheint nur, wenn eine neue Version bereitliegt und schon etwas angetippt wurde */
export function UpdateBar() {
  const ready = useSyncExternalStore(onUpdateReady, isUpdateReady)
  if (!ready) return null
  return (
    <div role="status" className="anim-fade-up fixed inset-x-0 top-0 z-50 mx-auto max-w-[520px] px-4 pt-[calc(env(safe-area-inset-top)+8px)]">
      <div className="flex items-center gap-2 rounded-[16px] border border-white/14 bg-surface-2 py-1 pr-1 pl-4 shadow-[0_12px_32px_-8px_rgba(0,0,0,.9)]">
        <span className="min-w-0 flex-1 text-[13.5px]">Neue Version ist da</span>
        <button type="button" onClick={() => applyUpdate()} className="h-11 shrink-0 px-3 text-[13.5px] font-semibold text-brand-teal">
          Jetzt laden
        </button>
      </div>
    </div>
  )
}
