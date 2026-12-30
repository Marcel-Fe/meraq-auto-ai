import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight, Paperclip, Plus, ScanLine, Search } from 'lucide-react'
import { Page } from '../../app/AppShell'
import { Button, Card, EmptyState, Input, Row, RowGroup, Segmented, cn } from '../../components/ui'
import { ScreenHead } from '../../components/ScreenHead'
import { VehicleCard } from '../../components/VehicleCard'
import { Symbol3D } from '../../components/Symbol'
import { EventIcon } from '../../components/EventIcon'
import { UndoBar } from '../../components/UndoBar'
import {
  useActiveVehicle,
  useAppStore,
  useVehicleActivities,
  useVehicleDocuments,
} from '../../store/useAppStore'
import { formatDate, formatEur, formatKm } from '../../lib/format'
import {
  FILTERS,
  eventKindOf,
  filterHistory,
  groupByYear,
  latestByKind,
  receiptOf,
  type HistoryFilter,
} from '../../lib/history'
import type { ActivityEntry } from '../../types'
import { EntrySheet } from './EntrySheet'

/** Das Langzeitgedächtnis des Fahrzeugs: alles, was je gemacht wurde, auf einem Zeitstrahl */
export default function HistoryScreen() {
  const vehicle = useActiveVehicle()
  const activities = useVehicleActivities()
  const documents = useVehicleDocuments()
  const removeActivity = useAppStore((s) => s.removeActivity)
  const restoreActivity = useAppStore((s) => s.restoreActivity)

  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<HistoryFilter>('all')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [tab, setTab] = useState<'timeline' | 'overview' | 'documents'>('timeline')
  const [open, setOpen] = useState<ActivityEntry | null>(null)
  const [removed, setRemoved] = useState<ActivityEntry | null>(null)
  const adding = params.get('neu') === '1'

  const groups = useMemo(
    () => groupByYear(filterHistory(activities, filter, query)),
    [activities, filter, query],
  )

  if (!vehicle) {
    return (
      <Page>
        <ScreenHead title="Fahrzeughistorie" icon={<Symbol3D name="historie" size={46} />} subtitle="Das Gedächtnis Deines Fahrzeugs" backTo="/" />
        <EmptyState
          icon={<Symbol3D name="historie" size={56} />}
          title="Noch kein Fahrzeug angelegt"
          text="Die Historie gehört zu einem Fahrzeug. Lege es zuerst an."
          action={
            <Link to="/vehicle/new">
              <Button>Fahrzeug anlegen</Button>
            </Link>
          }
        />
      </Page>
    )
  }

  const close = () => {
    setOpen(null)
    if (adding) setParams({}, { replace: true })
  }

  return (
    <Page>
      <ScreenHead title="Fahrzeughistorie" icon={<Symbol3D name="historie" size={46} />} subtitle="Das Gedächtnis Deines Fahrzeugs" backTo="/" />

      <div className="anim-fade-up space-y-4">
        <VehicleCard vehicle={vehicle} />
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            to="/invoice"
            className="brand-gradient flex h-11 items-center justify-center gap-2 rounded-[14px] text-[15px] font-semibold text-white active:scale-[.97]"
          >
            <ScanLine size={17} />
            Beleg scannen
          </Link>
          <Button
            variant="outline"
            icon={<Plus size={17} />}
            onClick={() => setParams({ neu: '1' }, { replace: true })}
          >
            Eintragen
          </Button>
        </div>

        <div className="flex gap-2">
        <Segmented
          className="flex-1"
          options={[
            { value: 'timeline', label: 'Verlauf' },
            { value: 'overview', label: 'Übersicht' },
            { value: 'documents', label: 'Dokumente' },
          ]}
          value={tab}
          onChange={setTab}
        />
        <button
          type="button"
          aria-label="Suchen und filtern"
          aria-expanded={searching}
          onClick={() => {
            setTab('timeline')
            setSearching((v) => !v)
            // Ein unsichtbarer Filter würde Einträge verschwinden lassen
            setQuery('')
            setFilter('all')
          }}
          className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-[14px]', searching ? 'glow-aura' : 'glass')}
        >
          <Search size={18} />
        </button>
        </div>

        {tab === 'overview' && <Overview activities={activities} onOpen={setOpen} />}
        {tab === 'documents' && (
          <RowGroup>
            {documents.map((d) => (
              <Row key={d.id} icon={<Symbol3D name="formular" size={32} />} title={d.title} subtitle={`${d.category} · ${formatDate(d.date)}`} to="/documents" />
            ))}
            <Row icon={<Symbol3D name="dokumente" size={32} />} title={documents.length ? 'Alle Dokumente öffnen' : 'Erstes Dokument ablegen'} to="/documents" />
          </RowGroup>
        )}
        {tab === 'timeline' && (
        <>
        {searching && activities.length > 0 && (
          <>
            <div className="relative">
              <Search
                size={17}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-faint"
              />
              <Input
                type="search"
                aria-label="Historie durchsuchen"
                placeholder="Suchen, z. B. Bremsen 2024"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={filter === f.value}
                  onClick={() => setFilter(f.value)}
                  className={cn(
                    'h-11 shrink-0 rounded-full border px-4 text-[13px] font-medium transition',
                    filter === f.value
                      ? 'border-brand-teal/60 bg-brand-teal/15 text-brand-teal'
                      : 'border-white/10 bg-white/4 text-ink-muted',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </>
        )}

        {activities.length === 0 ? (
          <EmptyState
            icon={<Symbol3D name="historie" size={56} />}
            title="Noch nichts eingetragen"
            text="Scanne die letzte Werkstattrechnung oder trage ein, was Du noch weißt. Unbekanntes darf leer bleiben."
          />
        ) : groups.length === 0 ? (
          <Card className="text-center">
            <p className="py-2 text-[13.5px] text-ink-muted">Dazu gibt es keinen Eintrag.</p>
            <Button
              variant="ghost"
              onClick={() => {
                setFilter('all')
                setQuery('')
              }}
            >
              Alle anzeigen
            </Button>
          </Card>
        ) : (
          groups.map((g) => (
            <section key={g.year} aria-label={`Jahr ${g.year}`}>
              <h2 className="tnum mb-2 text-[13px] font-semibold text-ink-faint">{g.year}</h2>
              <ol className="relative space-y-2.5 before:absolute before:top-4 before:bottom-4 before:left-[5px] before:w-[2px] before:bg-gradient-to-b before:from-brand-teal before:via-brand-blue before:to-brand-violet">
                {g.entries.map((e) => (
                  <TimelineItem
                    key={e.id}
                    entry={e}
                    hasReceipt={!!receiptOf(e, documents)}
                    onOpen={() => setOpen(e)}
                  />
                ))}
              </ol>
            </section>
          ))
        )}
        </>
        )}

        {documents.length > 0 && tab === 'timeline' && (
          <button type="button" onClick={() => setTab('documents')} className="glass flex w-full items-center gap-3 rounded-[16px] px-3.5 py-3 text-left active:scale-[.99]">
            <Symbol3D name="dokumente" size={46} />
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">Rechnungen und Dokumente</span>
              <span className="tnum block text-[12.5px] text-ink-muted">Alle Belege ({documents.length})</span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-ink-muted" />
          </button>
        )}

        {activities.length > 0 && (
          <Link to="/sale" className="block">
            <Card className="glow-violet flex items-center gap-3 transition active:scale-[.99]">
              <Symbol3D name="verkaufen" size={48} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold">Verkaufsmappe erstellen</span>
                <span className="block text-[12px] text-ink-muted">
                  Aus dieser Historie, mit Fotos als PDF
                </span>
              </span>
              <ChevronRight size={17} className="shrink-0 text-ink-faint" />
            </Card>
          </Link>
        )}
      </div>

      {(open || adding) && (
        <EntrySheet
          key={open?.id ?? 'new'}
          vehicle={vehicle}
          entry={open}
          onClose={close}
          onDelete={(entry) => {
            removeActivity(entry.id)
            setRemoved(entry)
            close()
          }}
        />
      )}

      {removed && (
        <UndoBar
          text={`„${removed.title}“ gelöscht`}
          onUndo={() => {
            restoreActivity(removed)
            setRemoved(null)
          }}
          onDismiss={() => setRemoved(null)}
        />
      )}
    </Page>
  )
}

function TimelineItem({
  entry,
  hasReceipt,
  onOpen,
}: {
  entry: ActivityEntry
  hasReceipt: boolean
  onOpen: () => void
}) {
  const kind = eventKindOf(entry)
  const isNote = kind === 'note'
  return (
    <li className="relative pl-6">
      <span
        aria-hidden
        className={cn(
          'absolute top-1/2 left-0 h-[11px] w-[11px] -translate-y-1/2 rounded-full border-2 border-bg',
          isNote ? 'bg-ink-faint' : 'bg-brand-teal',
        )}
      />
      <button
        type="button"
        onClick={() => onOpen()}
        className="glass flex w-full items-center gap-3 rounded-[16px] px-3.5 py-3 text-left transition active:scale-[.99]"
      >
        <span
          className="icon-well grid h-[54px] w-[54px] shrink-0 place-items-center rounded-[16px]"
        >
          <EventIcon kind={kind} size={42} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="tnum flex justify-between gap-2 text-[12px] text-ink-muted">
            <span>{formatDate(entry.date)}</span>
            {entry.mileage != null && <span>{formatKm(entry.mileage)}</span>}
          </span>
          <span className="block text-[15px] leading-snug font-semibold">{entry.title}</span>
          {(entry.detail || entry.workshop) && (
            <span className="block truncate text-[12.5px] text-ink-muted">
              {[entry.detail, entry.workshop].filter(Boolean).join(' · ')}
            </span>
          )}
          {(hasReceipt || entry.costEur != null) && (
            <span className="tnum mt-0.5 flex items-center gap-2 text-[12.5px]">
              {entry.costEur != null && <span className="font-medium">{formatEur(entry.costEur)}</span>}
              {hasReceipt && (
                <span className="flex items-center gap-1 text-ok">
                  <Paperclip size={12} />
                  Beleg
                </span>
              )}
            </span>
          )}
        </span>
        <ChevronRight size={16} className="shrink-0 text-ink-faint" />
      </button>
    </li>
  )
}

/** Wann wurde was zuletzt gemacht? Fehlendes steht als Lücke da, statt still zu fehlen */
function Overview({ activities, onOpen }: { activities: ActivityEntry[]; onOpen: (e: ActivityEntry) => void }) {
  const works = activities.filter((a) => eventKindOf(a) !== 'note')
  const total = works.reduce((sum, a) => sum + (a.costEur ?? 0), 0)
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="glow-teal rounded-[20px] p-4">
          <p className="text-[13px] text-ink-muted">Arbeiten</p>
          <p className="tnum text-[26px] leading-tight font-bold">{works.length}</p>
        </div>
        <div className="glow-violet rounded-[20px] p-4">
          <p className="text-[13px] text-ink-muted">Kosten</p>
          <p className="tnum text-[26px] leading-tight font-bold">{formatEur(total)}</p>
        </div>
      </div>
      <RowGroup>
        {latestByKind(activities).map(({ kind, label, entry }) => (
          <Row
            key={kind}
            icon={<EventIcon kind={kind} size={32} />}
            title={label}
            subtitle={
              entry
                ? [`zuletzt ${formatDate(entry.date)}`, entry.mileage != null && formatKm(entry.mileage)].filter(Boolean).join(' · ')
                : 'noch nichts eingetragen'
            }
            onClick={entry && (() => onOpen(entry))}
          />
        ))}
      </RowGroup>
    </div>
  )
}
