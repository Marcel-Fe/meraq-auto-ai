import type { ReactNode } from 'react'
import { Page } from '../../app/AppShell'
import { InfinityMark } from '../../components/Brand'
import { Symbol3D } from '../../components/Symbol'
import { ScreenHead } from '../../components/ScreenHead'
import { Badge, Row, RowGroup, SectionTitle, cn } from '../../components/ui'

/**
 * Zeigt, was zu MERAQ gehört. Eine Verbindung zwischen den Apps gibt es noch nicht –
 * das steht hier offen, statt „Verbunden" zu behaupten.
 */
export default function EcosystemScreen() {
  return (
    <Page>
      <ScreenHead backTo="/more" title="MERAQ Welt" subtitle="Auto, Familie und Tiere" />
      <div className="anim-fade-up space-y-6">
        <div className="relative mx-auto h-[304px] max-w-[340px]">
          <svg viewBox="0 0 340 304" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id="eco" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#2dd4bf" />
                <stop offset=".5" stopColor="#3b82f6" />
                <stop offset="1" stopColor="#a855f7" />
              </linearGradient>
            </defs>
            <circle cx="170" cy="160" r="104" fill="none" stroke="url(#eco)" strokeOpacity=".22" strokeWidth="26" />
            <circle cx="170" cy="160" r="104" fill="none" stroke="url(#eco)" strokeWidth="2" />
          </svg>
          <span className="absolute top-[144px] left-1/2 -translate-x-1/2">
            <InfinityMark size={34} />
          </span>
          <Node className="top-0 left-1/2 -translate-x-1/2" glow="glow-teal" icon={<Symbol3D name="auto" size={52} />} name="Auto" sub="Diese App" />
          <Node className="bottom-0 left-0" glow="glow-blue" icon={<Symbol3D name="familie" size={52} />} name="Family" sub="In Arbeit" />
          <Node className="right-0 bottom-0" glow="glow-violet" icon={<Symbol3D name="pfote" size={52} />} name="Tiere" sub="In Arbeit" />
        </div>
        <section>
          <SectionTitle title="Geht schon jetzt" />
          <RowGroup>
            <Row icon={<Symbol3D name="glocke" size={32} />} title="Mitteilungen" subtitle="Was beim Auto ansteht" to="/notifications" />
            <Row icon={<Symbol3D name="kalender" size={32} />} title="Termine in Euren Kalender" subtitle="HU und Wartung als Kalender-Datei" to="/reminders" />
            <Row icon={<Symbol3D name="dokumente" size={32} />} title="Dokumente" subtitle="Fahrzeugschein, Rechnungen, HU-Bericht" to="/documents" />
          </RowGroup>
        </section>
        <div className="glow-aura rounded-[20px] p-4">
          <Badge tone="brand">Geplant</Badge>
          <p className="mt-2.5 text-[14px] leading-relaxed">
            Später sollen Auto, Familie und Tiere Termine und Dokumente austauschen können. Noch sind die Apps getrennt,
            und Deine Autodaten bleiben auf diesem Gerät.
          </p>
        </div>
      </div>
    </Page>
  )
}

function Node({ className, glow, icon, name, sub }: { className: string; glow: string; icon: ReactNode; name: string; sub: string }) {
  return (
    <div className={cn('absolute rounded-[28px] bg-bg', className)}>
      <div className={cn('flex h-[106px] w-[124px] flex-col items-center justify-center rounded-[28px]', glow)}>
        {icon}
        <span className="mt-1 text-[16px] font-bold">{name}</span>
        <span className="text-[12px] text-ink-muted">{sub}</span>
      </div>
    </div>
  )
}
