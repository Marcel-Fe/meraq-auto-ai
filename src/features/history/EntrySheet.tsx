import { useEffect, useRef, useState } from 'react'
import { Camera, Check, Trash2 } from 'lucide-react'
import { Badge, Button, Field, Input, Select, Sheet, inputClass } from '../../components/ui'
import { useAppStore, useVehicleDocuments } from '../../store/useAppStore'
import { fileToDataUrl, getFile, putFile } from '../../lib/fileStore'
import { formatDate, formatKm, todayIso, uid } from '../../lib/format'
import { fromDayInput, isoDay, parseAmount, parseMileage } from '../../lib/entryForm'
import {
  EVENT_LABELS,
  SELECTABLE_KINDS,
  entryProblem,
  eventKindOf,
  iconForKind,
  sourceLabel,
} from '../../lib/history'
import type { ActivityEntry, EventKind, Vehicle } from '../../types'

const draftOf = (entry: ActivityEntry | null) => ({
  title: entry?.title ?? '',
  kind: (entry ? eventKindOf(entry) : 'service') as EventKind,
  day: isoDay(entry?.date ?? todayIso()),
  mileage: entry?.mileage != null ? String(entry.mileage) : '',
  amount: entry?.costEur != null ? String(entry.costEur).replace('.', ',') : '',
  workshop: entry?.workshop ?? '',
  detail: entry?.detail ?? '',
  documentId: entry?.documentId ?? '',
})

/**
 * Eintragen, ansehen und ändern in einem Formular. Der Aufrufer gibt je Eintrag
 * einen eigenen `key` mit, damit das Formular mit dessen Werten startet.
 */
export function EntrySheet({
  vehicle,
  entry,
  onClose,
  onDelete,
}: {
  vehicle: Vehicle
  /** null = neuer Eintrag */
  entry: ActivityEntry | null
  onClose: () => void
  onDelete: (entry: ActivityEntry) => void
}) {
  const documents = useVehicleDocuments()
  const addActivity = useAppStore((s) => s.addActivity)
  const updateActivity = useAppStore((s) => s.updateActivity)
  const addDocument = useAppStore((s) => s.addDocument)
  const fileRef = useRef<HTMLInputElement>(null)

  const [draft, setDraft] = useState(() => draftOf(entry))
  const [error, setError] = useState('')
  /** Neu gewähltes Belegfoto – gespeichert wird es erst zusammen mit dem Eintrag */
  const [newReceipt, setNewReceipt] = useState('')
  const [receiptImage, setReceiptImage] = useState<string>()
  const [saving, setSaving] = useState(false)

  const isNote = entry != null && eventKindOf(entry) === 'note'
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }))

  const fileKey = documents.find((d) => d.id === draft.documentId)?.fileKey
  useEffect(() => {
    let active = true
    setReceiptImage(undefined)
    if (fileKey) {
      getFile(fileKey)
        .then((data) => {
          if (active) setReceiptImage(data)
        })
        .catch(() => undefined)
    }
    return () => {
      active = false
    }
  }, [fileKey])

  const pick = async (file?: File) => {
    if (!file) return
    setError('')
    try {
      setNewReceipt(await fileToDataUrl(file, 1800))
      set({ documentId: '' })
    } catch {
      setError('Dieses Bild ließ sich nicht öffnen. Versuche es mit einem anderen Foto.')
    }
  }

  const save = async () => {
    const problem = entryProblem(draft)
    if (problem) {
      setError(problem)
      return
    }
    setSaving(true)
    setError('')
    // Unverändertes Datum behalten – sonst verschöbe jedes Speichern die Uhrzeit
    // und damit die Reihenfolge innerhalb eines Tages
    const date = entry && isoDay(entry.date) === draft.day ? entry.date : fromDayInput(draft.day)
    let documentId = draft.documentId || undefined
    if (newReceipt) {
      const key = `doc-${uid()}`
      try {
        await putFile(key, newReceipt)
      } catch {
        setError('Der Beleg konnte nicht gespeichert werden – der Speicher des Geräts ist wohl voll.')
        setSaving(false)
        return
      }
      documentId = addDocument(
        {
          vehicleId: vehicle.id,
          title: draft.title.trim(),
          category: draft.kind === 'hu' ? 'HU-Bericht' : 'Rechnung',
          date,
          fileKey: key,
          mimeType: newReceipt.slice(5, newReceipt.indexOf(';')),
        },
        { log: false },
      )
    }

    const values = {
      title: draft.title.trim(),
      kind: draft.kind,
      icon: isNote && entry ? entry.icon : iconForKind(draft.kind),
      date,
      mileage: parseMileage(draft.mileage),
      costEur: parseAmount(draft.amount),
      workshop: draft.workshop.trim() || undefined,
      detail: draft.detail.trim() || undefined,
      documentId,
    }
    if (entry) updateActivity(entry.id, values)
    else addActivity({ ...values, vehicleId: vehicle.id, source: 'user' })
    onClose()
  }

  const mileage = parseMileage(draft.mileage)
  const shownImage = newReceipt || receiptImage

  return (
    <Sheet open onClose={onClose} title={entry ? 'Eintrag ansehen und ändern' : 'Neuer Eintrag'}>
      <div className="space-y-4">
        {entry && (
          <div className="flex flex-wrap gap-2">
            <Badge tone="brand">{sourceLabel(entry)}</Badge>
          </div>
        )}

        <Field label="Was wurde gemacht?">
          <Input
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="z. B. Zahnriemen und Wasserpumpe erneuert"
          />
        </Field>

        {!isNote && (
          <Field label="Art">
            <Select value={draft.kind} onChange={(e) => set({ kind: e.target.value as EventKind })}>
              {SELECTABLE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {EVENT_LABELS[k]}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Datum">
            <Input
              type="date"
              max={isoDay(todayIso())}
              value={draft.day}
              onChange={(e) => set({ day: e.target.value })}
            />
          </Field>
          <Field label="Kilometerstand">
            <Input
              inputMode="numeric"
              value={draft.mileage}
              onChange={(e) => set({ mileage: e.target.value })}
              placeholder="unbekannt"
            />
          </Field>
        </div>
        {mileage != null && mileage > vehicle.mileage && (
          <p className="text-[12px] leading-relaxed text-warn">
            Das ist mehr als der aktuelle Stand Deines Fahrzeugs ({formatKm(vehicle.mileage)}). Bitte
            kurz prüfen.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Kosten (€)">
            <Input
              inputMode="decimal"
              value={draft.amount}
              onChange={(e) => set({ amount: e.target.value })}
              placeholder="unbekannt"
            />
          </Field>
          <Field label="Werkstatt">
            <Input
              value={draft.workshop}
              onChange={(e) => set({ workshop: e.target.value })}
              placeholder="unbekannt"
            />
          </Field>
        </div>

        <Field label="Einzelheiten">
          <textarea
            rows={3}
            className={inputClass}
            value={draft.detail}
            onChange={(e) => set({ detail: e.target.value })}
            placeholder="z. B. verbaute Teile"
          />
        </Field>

        <div className="space-y-2.5">
          {documents.length > 0 && (
            <Field label="Beleg">
              <Select
                value={newReceipt ? 'new' : draft.documentId}
                onChange={(e) => {
                  setNewReceipt('')
                  set({ documentId: e.target.value })
                }}
              >
                <option value="">Kein Beleg</option>
                {newReceipt && <option value="new">Neues Foto</option>}
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({formatDate(d.date)})
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {shownImage?.startsWith('data:image') && (
            <img
              src={shownImage}
              alt="Beleg zu diesem Eintrag"
              className="max-h-72 w-full rounded-xl border border-white/8 object-contain"
            />
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            aria-label="Belegfoto wählen"
            className="hidden"
            onChange={(e) => {
              void pick(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <Button
            variant="outline"
            full
            icon={<Camera size={17} />}
            onClick={() => fileRef.current?.click()}
          >
            {shownImage ? 'Anderes Belegfoto' : 'Foto vom Beleg hinzufügen'}
          </Button>
        </div>

        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}

        <Button size="lg" full loading={saving} icon={<Check size={18} />} onClick={() => void save()}>
          Speichern
        </Button>
        {entry && (
          <>
            <Button variant="ghost" full icon={<Trash2 size={16} />} onClick={() => onDelete(entry)}>
              Eintrag löschen
            </Button>
            <p className="text-center text-[11.5px] leading-relaxed text-ink-faint">
              Beleg und Wartungsplan bleiben beim Löschen unverändert.
            </p>
          </>
        )}
      </div>
    </Sheet>
  )
}
