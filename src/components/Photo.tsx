import { PHOTOS, type PhotoId } from '../data/photos'
import { cn } from './ui'

/** Landschaftsfoto, liegt der App bei. Urheber und Lizenz stehen unter „Entdecken" → Bildnachweise */
export function Photo({ id, className, eager = false }: { id: PhotoId; className?: string; eager?: boolean }) {
  return (
    <img
      src={PHOTOS[id].src}
      alt=""
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className={cn('object-cover', className)}
    />
  )
}
