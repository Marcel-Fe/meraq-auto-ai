import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, Sparkles } from 'lucide-react'
import { HomeHeader } from '../app/AppShell'

/** Logo oben, darunter die große Überschrift. `backTo` nur, wo man eine Ebene tiefer ist */
export function ScreenHead({
  title,
  subtitle,
  backTo,
  icon,
}: {
  title: ReactNode
  subtitle: string
  backTo?: string
  icon?: ReactNode
}) {
  return (
    <>
      <HomeHeader
        right={
          <Link
            to="/assistant"
            aria-label="KI-Assistent"
            className="grid h-11 w-11 place-items-center rounded-full text-ink-muted active:bg-white/6"
          >
            <Sparkles size={20} />
          </Link>
        }
      />
      <div className="mb-5 flex items-start gap-1">
        {backTo && (
          <Link
            to={backTo}
            aria-label="Zurück"
            className="-ml-3 grid h-11 w-11 shrink-0 place-items-center rounded-full active:bg-white/6"
          >
            <ChevronLeft size={26} />
          </Link>
        )}
        {icon && <span className="mt-1.5 mr-2 shrink-0">{icon}</span>}
        <div className="min-w-0 pt-1">
          <h1 className="text-[27px] leading-tight font-bold break-words">{title}</h1>
          <p className="mt-0.5 text-[14px] text-ink-muted">{subtitle}</p>
        </div>
      </div>
    </>
  )
}
