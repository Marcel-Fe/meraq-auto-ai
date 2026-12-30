import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import type { Notice } from '../lib/notices'
import { Symbol3D, type SymbolName } from './Symbol'
import { cn } from './ui'

const SYMBOL: Record<Notice['group'], SymbolName> = { fuel: 'tanken', maintenance: 'wartung', deadline: 'kalender', trip: 'koffer' }
const TONE = {
  danger: 'glow-danger',
  amber: 'glow-amber',
  teal: 'glow-teal',
  violet: 'glow-violet',
  blue: 'glow-blue',
}

export function NoticeCard({ notice }: { notice: Notice }) {
  return (
    <Link to={notice.to} className={cn('flex items-center gap-3.5 rounded-[20px] p-4 active:scale-[.99]', TONE[notice.tone])}>
      <Symbol3D name={SYMBOL[notice.group]} size={48} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{notice.title}</span>
        <span className="tnum mt-0.5 block text-[13px] leading-relaxed text-ink-muted">{notice.text}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-ink-muted" />
    </Link>
  )
}
