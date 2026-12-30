import { Symbol3D } from '../../components/Symbol'
import { useState } from 'react'
import { Page } from '../../app/AppShell'
import { NoticeCard } from '../../components/NoticeCard'
import { ScreenHead } from '../../components/ScreenHead'
import { Row, RowGroup, SectionTitle, cn } from '../../components/ui'
import type { NoticeGroup } from '../../lib/notices'
import { useNotices } from './useNotices'

const FILTERS: { value: NoticeGroup | 'all'; label: string }[] = [
  { value: 'all', label: 'Alle' },
  { value: 'fuel', label: 'Kraftstoff' },
  { value: 'maintenance', label: 'Wartung' },
  { value: 'deadline', label: 'Termine' },
  { value: 'trip', label: 'Reise' },
]

export default function NoticesScreen() {
  const all = useNotices()
  const [filter, setFilter] = useState<NoticeGroup | 'all'>('all')
  const shown = all.filter((n) => filter === 'all' || n.group === filter)
  const urgent = shown.filter((n) => n.tone === 'danger' || n.tone === 'amber')
  const other = shown.filter((n) => !urgent.includes(n))

  return (
    <Page>
      <ScreenHead
        backTo="/"
        icon={<Symbol3D name="glocke" size={50} />}
        title="Mitteilungen"
        subtitle="Wichtiges für Dich und Dein Fahrzeug"
      />
      <div className="anim-fade-up space-y-6">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cn(
                'h-11 shrink-0 rounded-full px-5 text-[13.5px] font-medium',
                filter === f.value ? 'glow-aura' : 'glass text-ink-muted',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        {shown.length === 0 && (
          <div className="glow-teal flex items-center gap-3 rounded-[20px] p-4">
            <Symbol3D name="schild" size={44} />
            <p className="text-[14.5px] font-medium">Hier steht gerade nichts an.</p>
          </div>
        )}
        {[
          { title: 'Aktuell', list: urgent },
          { title: 'Weitere', list: other },
        ].map(
          ({ title, list }) =>
            list.length > 0 && (
              <section key={title}>
                <SectionTitle title={title} />
                <div className="space-y-3">
                  {list.map((n) => (
                    <NoticeCard key={n.id} notice={n} />
                  ))}
                </div>
              </section>
            ),
        )}
        <RowGroup>
          <Row
            icon={<Symbol3D name="kalender" size={32} />}
            title="Termine in den Kalender legen"
            subtitle="Dann meldet sich Dein Handy von selbst"
            to="/reminders"
          />
        </RowGroup>
      </div>
    </Page>
  )
}
