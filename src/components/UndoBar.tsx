import { Undo2, X } from 'lucide-react'
import { cn } from './ui'

/** Meldung über der Navigation, mit der sich ein Löschen zurücknehmen lässt */
export function UndoBar({
  text,
  onUndo,
  onDismiss,
  raised = false,
}: {
  text: string
  onUndo: () => void
  onDismiss: () => void
  /** Höher setzen, wo unten schon eine Eingabeleiste steht */
  raised?: boolean
}) {
  return (
    <div
      role="status"
      className={cn(
        'anim-fade-up pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[520px] px-4',
        raised ? 'pb-[208px]' : 'pb-[calc(env(safe-area-inset-bottom)+96px)]',
      )}
    >
      <div className="pointer-events-auto flex items-center gap-1 rounded-[16px] border border-white/14 bg-surface-2 py-1 pr-1 pl-4 shadow-[0_12px_32px_-8px_rgba(0,0,0,.9)]">
        <span className="min-w-0 flex-1 truncate text-[13.5px]">{text}</span>
        <button
          type="button"
          onClick={() => onUndo()}
          className="flex h-11 shrink-0 items-center gap-1.5 px-3 text-[13.5px] font-semibold text-brand-teal"
        >
          <Undo2 size={16} />
          Rückgängig
        </button>
        <button
          type="button"
          aria-label="Meldung schließen"
          onClick={() => onDismiss()}
          className="grid h-11 w-11 shrink-0 place-items-center text-ink-muted"
        >
          <X size={17} />
        </button>
      </div>
    </div>
  )
}
