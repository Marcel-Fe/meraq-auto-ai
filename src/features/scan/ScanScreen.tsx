import { useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Camera, Check, Images, ShieldAlert, Undo2 } from 'lucide-react'
import { Page } from '../../app/AppShell'
import { ScreenHead } from '../../components/ScreenHead'
import { Symbol3D, type SymbolName } from '../../components/Symbol'
import { Button, Card, Field, Input, Select, Skeleton, cn } from '../../components/ui'
import { useActiveVehicle, useAppStore } from '../../store/useAppStore'
import { describeAiError, hasApiKey } from '../../lib/ai/client'
import { deleteFile, fileToDataUrl, putFile } from '../../lib/fileStore'
import { unitsFor } from '../../lib/fuel'
import { formatEurCents, uid } from '../../lib/format'
import {
  KIND_TEXT,
  RECEIPT_KINDS,
  alreadyFiled,
  draftFrom,
  fileAs,
  fuelMismatch,
  scanReceipt,
  vehicleFor,
  vehicleGaps,
  type Receipt,
  type ReceiptDraft,
  type ReceiptKind,
} from '../../lib/receiptScan'

const LOOK: Record<ReceiptKind, { symbol: SymbolName; to: string }> = {
  fuel: { symbol: 'tanken', to: '/fuel' },
  workshop: { symbol: 'beleg', to: '/history' },
  inspection: { symbol: 'schild', to: '/history' },
  registration: { symbol: 'typenschild', to: '/vehicle' },
  insurance: { symbol: 'dokumente', to: '/documents' },
  other: { symbol: 'euro', to: '/documents' },
}

const GAP_NAMES: Record<string, string> = {
  vin: 'Fahrgestellnummer', hsn: 'HSN', tsn: 'TSN', plate: 'Kennzeichen', firstRegistration: 'Erstzulassung', displacementCcm: 'Hubraum', co2GramPerKm: 'CO₂',
}

interface Done {
  id: string
  kind: ReceiptKind
  title: string
  undo: () => Promise<void>
}

/** Ein Einstieg für jeden Beleg: fotografieren, prüfen, fertig. Mehrere Bilder laufen nacheinander durch */
export default function ScanScreen() {
  const active = useActiveVehicle()
  const { vehicles, maintenance, everyday, settings } = useAppStore()
  const fileReceipt = useAppStore((s) => s.fileReceipt)
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const [queue, setQueue] = useState<File[]>([])
  const [image, setImage] = useState('')
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [draft, setDraft] = useState<ReceiptDraft | null>(null)
  const [vehicleId, setVehicleId] = useState('')
  const [busy, setBusy] = useState<'read' | 'save' | null>(null)
  const [error, setError] = useState('')
  const [twice, setTwice] = useState(false)
  const [done, setDone] = useState<Done[]>([])
  const keySet = hasApiKey()

  if (!active) return null
  const vehicle = vehicles.find((v) => v.id === vehicleId) ?? active
  const mine = maintenance.filter((m) => m.vehicleId === vehicle.id)

  const read = async (files: File[]) => {
    const [file, ...rest] = files
    setQueue(rest)
    setReceipt(null)
    setDraft(null)
    setError('')
    setTwice(false)
    setImage('')
    if (!file) return
    setBusy('read')
    try {
      const url = await fileToDataUrl(file, 1800)
      if (!url.startsWith('data:image')) return setError('Das war kein Bild. Fotografiere den Beleg oder wähle ein Foto.')
      setImage(url)
      const result = await scanReceipt(url)
      if (typeof result === 'string') return setError(result)
      const target = vehicleFor(result, vehicles, active)
      setVehicleId(target.id)
      setReceipt(result)
      setDraft(draftFrom(result, target, maintenance.filter((m) => m.vehicleId === target.id), everyday.tankLiters))
    } catch (err) {
      setError(describeAiError(err))
    } finally {
      setBusy(null)
    }
  }

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])].slice(0, 20)
    e.target.value = ''
    if (files.length) void read(files)
  }

  const save = async () => {
    if (!receipt || !draft) return
    // Ein Tankbeleg steckt vollständig im Tankbuch, sein Foto braucht keinen Platz
    const fileKey = draft.kind === 'fuel' ? undefined : `doc-${uid()}`
    const filing = fileAs(draft, receipt, vehicle, fileKey)
    if (typeof filing === 'string') return setError(filing)
    const { fuelEntries, activities } = useAppStore.getState()
    if (!twice && alreadyFiled(filing, fuelEntries, activities)) {
      setTwice(true)
      return setError('Diesen Beleg gibt es schon mit gleichem Datum und Betrag. Tippe noch einmal, wenn er trotzdem dazu soll.')
    }
    setBusy('save')
    try {
      if (fileKey) await putFile(fileKey, image)
    } catch {
      setBusy(null)
      return setError('Das Foto ließ sich nicht speichern, der Speicher ist voll. Lösche alte Dokumente und versuch es noch einmal.')
    }
    let back: () => void
    try {
      back = fileReceipt(filing)
    } catch {
      // Ohne Eintrag wäre das Foto unauffindbar
      if (fileKey) await deleteFile(fileKey).catch(() => undefined)
      setBusy(null)
      return setError('Der Speicher ist voll. Lösche alte Dokumente und versuch es noch einmal.')
    }
    const entry: Done = {
      id: uid(),
      kind: draft.kind,
      title: [draft.kind === 'fuel' ? `${draft.amount} ${draft.unit}` : draft.title, filing.fuel?.totalEur ?? filing.activity?.costEur].map((x) => (typeof x === 'number' ? formatEurCents(x) : x)).filter(Boolean).join(' · '),
      undo: async () => {
        if (fileKey) await deleteFile(fileKey)
        back()
      },
    }
    setDone((all) => [entry, ...all])
    setBusy(null)
    void read(queue)
  }

  const undo = async (entry: Done) => {
    try {
      await entry.undo()
    } catch {
      return setError('Das Foto ließ sich nicht löschen. Versuch es noch einmal.')
    }
    setDone((all) => all.filter((d) => d.id !== entry.id))
  }

  return (
    <Page>
      <ScreenHead title="Beleg scannen" subtitle="Foto machen, die App sortiert ein" icon={<Symbol3D name="kamera" size={50} />} backTo="/" />
      <input ref={camera} type="file" accept="image/*" capture="environment" onChange={onPick} className="hidden" aria-label="Beleg fotografieren" />
      <input ref={gallery} type="file" accept="image/*" multiple onChange={onPick} className="hidden" aria-label="Fotos wählen" />

      <div className="anim-fade-up space-y-4">
        {!draft && !busy && (
          <>
            {!keySet && (
              <Link to="/settings" className="glow-amber flex items-center gap-3.5 rounded-[20px] p-4">
                <Symbol3D name="ki" size={48} />
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold">Einmal einrichten</span>
                  <span className="block text-[13px] leading-snug text-ink-muted">Zum Lesen braucht die App einen KI-Schlüssel. Bei Google ist er kostenlos.</span>
                </span>
              </Link>
            )}
            <p className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-ink-muted">
              <ShieldAlert size={17} className="mt-0.5 shrink-0 text-warn" />
              <span>
                Decke Name, Anschrift und Kartennummer ab. Jedes Foto geht ganz an{' '}
                {settings.provider === 'google' ? 'Google, und Google darf es im kostenlosen Kontingent auswerten, auch durch Menschen' : 'Anthropic'}.
                Gespeichert wird erst, wenn Du „Stimmt“ tippst.
              </span>
            </p>
            <Button full size="lg" disabled={!keySet} icon={<Camera size={19} />} onClick={() => camera.current?.click()}>
              Beleg fotografieren
            </Button>
            <Button full variant="outline" disabled={!keySet} icon={<Images size={18} />} onClick={() => gallery.current?.click()}>
              Fotos wählen, auch mehrere
            </Button>
          </>
        )}

        {image && <img src={image} alt="Dein Beleg" className="max-h-36 w-full rounded-[18px] border border-white/10 object-contain" />}

        {busy === 'read' && (
          <div role="status" className="space-y-3">
            <p className="text-[14px]">Ich lese den Beleg …{queue.length > 0 && ` Danach ${queue.length === 1 ? 'kommt noch einer' : `kommen noch ${queue.length}`}.`}</p>
            <Skeleton className="h-24 w-full" />
          </div>
        )}

        {draft && receipt && (
          <DraftForm
            draft={draft}
            receipt={receipt}
            onChange={(patch) => {
              const kind = patch.kind
              // Andere Belegart, andere Wartungspunkte
              const ids = kind && draftFrom({ ...receipt, kind }, vehicle, mine).maintenanceIds
              setDraft({ ...draft, ...patch, ...(ids && { maintenanceIds: ids }) })
              setTwice(false)
              setError('')
            }}
            vehicles={vehicles.map((v) => ({ id: v.id, name: `${v.make} ${v.model}` }))}
            vehicleId={vehicle.id}
            onVehicle={(id) => {
              const next = vehicles.find((v) => v.id === id)
              if (!next) return
              setVehicleId(id)
              setTwice(false)
              setError('')
              const fresh = draftFrom({ ...receipt, kind: draft.kind }, next, maintenance.filter((m) => m.vehicleId === id), everyday.tankLiters)
              setDraft({ ...draft, unit: fresh.unit, maintenanceIds: fresh.maintenanceIds })
            }}
            units={unitsFor(vehicle)}
            services={mine.filter((m) => draftFrom({ ...receipt, kind: draft.kind }, vehicle, mine).maintenanceIds.includes(m.id)).map((m) => ({ id: m.id, label: m.label }))}
            mismatch={fuelMismatch(receipt, vehicle)}
            gaps={Object.keys(vehicleGaps(receipt, vehicle)).map((k) => GAP_NAMES[k])}
            mileageHint={vehicle.mileage}
          />
        )}

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-[14px] border border-warn/30 bg-warn/8 px-3.5 py-3 text-[13px] leading-relaxed text-warn">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            {error}
          </p>
        )}

        {draft && (
          <div className="space-y-2.5">
            <Button full size="lg" loading={busy === 'save'} icon={<Check size={19} />} onClick={() => void save()}>
              {twice ? 'Trotzdem einsortieren' : 'Stimmt, einsortieren'}
            </Button>
            <Button full variant="ghost" disabled={busy === 'save'} onClick={() => void read(queue)}>
              {queue.length ? 'Diesen überspringen' : 'Verwerfen'}
            </Button>
          </div>
        )}
        {!draft && !busy && queue.length > 0 && (
          <Button full variant="outline" onClick={() => void read(queue)}>
            Weiter mit dem nächsten Foto
          </Button>
        )}

        {done.length > 0 && (
          <section aria-label="Einsortiert" className="space-y-2.5">
            {done.map((d, i) => (
              <div key={d.id} data-filed={d.kind} className="glow-ok flex items-center gap-3 rounded-[18px] p-3">
                <Symbol3D name={LOOK[d.kind].symbol} size={42} />
                <Link to={LOOK[d.kind].to} className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{d.title}</span>
                  <span className="block text-[12.5px] text-ink-muted">Liegt jetzt in: {KIND_TEXT[d.kind].target}</span>
                </Link>
                {/* Immer nur der letzte: Kilometer und Wartung bauen aufeinander auf */}
                {i === 0 && (
                  <button type="button" aria-label="Rückgängig" disabled={busy === 'save'} onClick={() => void undo(d)} className="grid h-11 w-11 shrink-0 place-items-center text-brand-teal">
                    <Undo2 size={19} />
                  </button>
                )}
              </div>
            ))}
          </section>
        )}

        {!draft && !busy && (
          <Card>
            <p className="mb-2.5 text-[14px] font-semibold">Das erkennt die App</p>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-2.5">
              {RECEIPT_KINDS.map((k) => (
                <li key={k} className="flex items-center gap-2 text-[13px]">
                  <Symbol3D name={LOOK[k].symbol} size={30} />
                  {KIND_TEXT[k].name}
                </li>
              ))}
            </ul>
            <Link to="/invoice" className="mt-1 flex min-h-11 items-center text-[13px] font-medium text-brand-blue">
              Rechnung Zeile für Zeile erklären lassen
            </Link>
          </Card>
        )}
      </div>
    </Page>
  )
}

function DraftForm({
  draft,
  receipt,
  onChange,
  vehicles,
  vehicleId,
  onVehicle,
  units,
  services,
  mismatch,
  gaps,
  mileageHint,
}: {
  draft: ReceiptDraft
  receipt: Receipt
  onChange: (patch: Partial<ReceiptDraft>) => void
  vehicles: { id: string; name: string }[]
  vehicleId: string
  onVehicle: (id: string) => void
  units: ReceiptDraft['unit'][]
  services: { id: string; label: string }[]
  mismatch?: string
  gaps: string[]
  mileageHint: number
}) {
  const fuel = draft.kind === 'fuel'
  const paid = fuel || draft.kind === 'workshop' || draft.kind === 'inspection' || draft.kind === 'other'
  const toggle = (id: string) =>
    onChange({ maintenanceIds: draft.maintenanceIds.includes(id) ? draft.maintenanceIds.filter((x) => x !== id) : [...draft.maintenanceIds, id] })

  return (
    <div data-draft={draft.kind} className="glass space-y-4 rounded-[22px] p-4">
      <div className="flex items-center gap-3.5">
        <Symbol3D name={LOOK[draft.kind].symbol} size={58} glow />
        <div className="min-w-0">
          <p className="text-[20px] leading-tight font-bold">{KIND_TEXT[draft.kind].name} erkannt</p>
          <p className="text-[13px] text-ink-muted">Kommt in: {KIND_TEXT[draft.kind].target}</p>
        </div>
      </div>
      {mismatch && <p className="rounded-[14px] bg-warn/10 px-3 py-2.5 text-[13px] leading-relaxed text-warn">{mismatch}</p>}
      {receipt.note && <p className="text-[12.5px] leading-relaxed text-warn">{receipt.note}</p>}

      {fuel ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Menge (${draft.unit})`}>
            <Input inputMode="decimal" value={draft.amount} onChange={(e) => onChange({ amount: e.target.value })} />
          </Field>
          <Field label="Betrag (€)">
            <Input inputMode="decimal" value={draft.total} onChange={(e) => onChange({ total: e.target.value })} />
          </Field>
          <Field label="Datum">
            <Input type="date" value={draft.day} onChange={(e) => onChange({ day: e.target.value })} />
          </Field>
          <Field label="Kilometerstand">
            <Input inputMode="numeric" value={draft.mileage} placeholder={`über ${mileageHint.toLocaleString('de-DE')}`} onChange={(e) => onChange({ mileage: e.target.value })} />
          </Field>
          {units.length > 1 && (
            <Field label="Getankt oder geladen?">
              <Select value={draft.unit} onChange={(e) => onChange({ unit: e.target.value as ReceiptDraft['unit'] })}>
                {units.map((u) => (
                  <option key={u} value={u}>{u === 'kWh' ? 'Strom' : 'Kraftstoff'}</option>
                ))}
              </Select>
            </Field>
          )}
          <Tick className="col-span-2" checked={draft.full} onToggle={() => onChange({ full: !draft.full })} label="Vollgetankt" />
          {!draft.mileage && (
            <p className="col-span-2 text-[12.5px] leading-relaxed text-ink-muted">
              Der Kilometerstand steht selten auf dem Beleg. Mit ihm misst die App Deinen Verbrauch, ohne geht es auch.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <Field label="Was ist es?">
            <Input value={draft.title} maxLength={60} onChange={(e) => onChange({ title: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Datum">
              <Input type="date" value={draft.day} onChange={(e) => onChange({ day: e.target.value })} />
            </Field>
            {paid && (
              <Field label="Betrag (€)">
                <Input inputMode="decimal" value={draft.total} onChange={(e) => onChange({ total: e.target.value })} />
              </Field>
            )}
            {(draft.kind === 'workshop' || draft.kind === 'inspection') && (
              <Field label="Kilometerstand">
                <Input inputMode="numeric" value={draft.mileage} onChange={(e) => onChange({ mileage: e.target.value })} />
              </Field>
            )}
            {(draft.kind === 'inspection' || draft.kind === 'insurance') && (
              <Field label={draft.kind === 'inspection' ? 'Nächste HU' : 'Läuft bis'}>
                <Input type="date" value={draft.validUntil} onChange={(e) => onChange({ validUntil: e.target.value })} />
              </Field>
            )}
          </div>
          {paid && (
            <Field label="Bei wem?">
              <Input value={draft.vendor} maxLength={80} onChange={(e) => onChange({ vendor: e.target.value })} />
            </Field>
          )}
          {(draft.kind === 'workshop' || draft.kind === 'inspection') && services.length > 0 && (
            <div>
              <p className="text-[12.5px] font-medium text-ink-muted">Im Wartungsplan als erledigt eintragen</p>
              {services.map((s) => (
                <Tick key={s.id} checked={draft.maintenanceIds.includes(s.id)} onToggle={() => toggle(s.id)} label={s.label} />
              ))}
            </div>
          )}
          {draft.kind === 'registration' && (
            <p className="text-[13px] leading-relaxed text-ink-muted">
              {gaps.length ? `Ergänzt am Fahrzeug: ${gaps.join(', ')}. Was schon eingetragen ist, bleibt.` : 'Am Fahrzeug ist schon alles eingetragen, abgelegt wird nur das Foto.'}
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 border-t border-white/8 pt-3">
        <Field label="Falsch erkannt?">
          <Select value={draft.kind} onChange={(e) => onChange({ kind: e.target.value as ReceiptKind })}>
            {RECEIPT_KINDS.map((k) => (
              <option key={k} value={k}>{KIND_TEXT[k].name}</option>
            ))}
          </Select>
        </Field>
        {vehicles.length > 1 && (
          <Field label="Fahrzeug">
            <Select value={vehicleId} onChange={(e) => onVehicle(e.target.value)}>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </Select>
          </Field>
        )}
      </div>
    </div>
  )
}

function Tick({ checked, onToggle, label, className }: { checked: boolean; onToggle: () => void; label: string; className?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} onClick={() => onToggle()} className={cn('flex min-h-11 w-full items-center gap-3 text-left text-[14px]', className)}>
      <span className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-md border', checked ? 'border-brand-teal bg-brand-teal/20 text-brand-teal' : 'border-white/20')}>
        {checked && <Check size={15} />}
      </span>
      {label}
    </button>
  )
}
