import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronRight, CircleCheck, Copy, Download, Eye, ImagePlus, Paperclip, Plus, Share2, Star, X } from 'lucide-react'
import { Symbol3D } from '../../components/Symbol'
import { Page } from '../../app/AppShell'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  SectionTitle,
  Sheet,
  cn,
  inputClass,
} from '../../components/ui'
import { ScreenHead } from '../../components/ScreenHead'
import { UndoBar } from '../../components/UndoBar'
import {
  useActiveVehicle,
  useAppStore,
  useSaleFolder,
  useVehicleActivities,
  useVehicleDocuments,
} from '../../store/useAppStore'
import { deleteFile, fileToDataUrl, getFile, putFile } from '../../lib/fileStore'
import { formatDate, uid } from '../../lib/format'
import { parseAmount } from '../../lib/entryForm'
import { toCleanJpeg, toPdfImage } from '../../lib/jpeg'
import { buildSaleContent, listingText, saleEntries, type SaleContent } from '../../lib/saleFolder'
import type { SaleField, VehicleDocument } from '../../types'

const MAX_PHOTOS = 12

const FIELDS: { key: SaleField; title: string; hint: string }[] = [
  { key: 'details', title: 'Einzelheiten zu den Arbeiten', hint: 'Zusatztext und Name der Werkstatt' },
  { key: 'costs', title: 'Kosten der Arbeiten', hint: 'Was Du jeweils bezahlt hast' },
  { key: 'plate', title: 'Kennzeichen', hint: 'Besser erst beim Termin zeigen' },
  { key: 'vin', title: 'Fahrgestellnummer', hint: 'Nur an ernsthafte Käufer geben' },
  { key: 'contact', title: 'Kontakt', hint: 'Der Text aus dem Feld „Kontakt“' },
]

/**
 * Die Verkaufsmappe. Es gibt bewusst keinen Freigabelink: Der bräuchte einen
 * Server, auf dem Fahrzeugdaten fremder Leute lägen. Das PDF entsteht auf dem
 * Gerät und geht nur dorthin, wohin der Nutzer es schickt.
 */
export default function SaleScreen() {
  const vehicle = useActiveVehicle()
  const activities = useVehicleActivities()
  const documents = useVehicleDocuments()
  const folder = useSaleFolder(vehicle?.id)
  const updateSaleFolder = useAppStore((s) => s.updateSaleFolder)

  const photoRef = useRef<HTMLInputElement>(null)
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [removed, setRemoved] = useState<{ key: string; data: string; index: number } | null>(null)
  const [price, setPrice] = useState(folder.priceEur ? String(folder.priceEur) : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'photos' | 'pdf' | null>(null)
  const [preview, setPreview] = useState<{ file: File; content: SaleContent } | null>(null)
  const [copied, setCopied] = useState(false)
  const [picked, setPicked] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all(folder.photoKeys.map(async (key) => [key, await getFile(key)] as const))
      .then((list) => {
        if (active) {
          setPhotos(Object.fromEntries(list.filter((e): e is [string, string] => !!e[1])))
        }
      })
      .catch(() => {
        if (active) setError('Die Fotos konnten nicht geladen werden.')
      })
    return () => {
      active = false
    }
  }, [folder.photoKeys])

  const entries = useMemo(() => saleEntries(activities), [activities])
  const imageDocuments = documents.filter((d) => d.fileKey && d.mimeType?.startsWith('image/'))

  if (!vehicle) {
    return (
      <Page>
        <ScreenHead title="Verkaufsmappe" subtitle="Zeig, was Dein Auto wert ist" backTo="/" />
        <EmptyState
          icon={<Symbol3D name="verkaufen" size={56} />}
          title="Noch kein Fahrzeug angelegt"
          text="Die Verkaufsmappe entsteht aus Deinen Fahrzeugdaten."
          action={
            <Link to="/vehicle/new">
              <Button>Fahrzeug anlegen</Button>
            </Link>
          }
        />
      </Page>
    )
  }

  const update = (patch: Parameters<typeof updateSaleFolder>[1]) => updateSaleFolder(vehicle.id, patch)

  const addPhotos = async (sources: (() => Promise<string>)[]) => {
    setBusy('photos')
    setError('')
    const keys: string[] = []
    let failed = 0
    for (const load of sources.slice(0, MAX_PHOTOS - folder.photoKeys.length)) {
      try {
        const key = `sale-${uid()}`
        await putFile(key, await toCleanJpeg(await load()))
        keys.push(key)
      } catch {
        failed++
      }
    }
    if (keys.length) update({ photoKeys: [...folder.photoKeys, ...keys] })
    if (failed) setError(`${failed} Foto${failed > 1 ? 's' : ''} konnte nicht übernommen werden.`)
    else if (sources.length > MAX_PHOTOS - folder.photoKeys.length) {
      setError(`Es passen höchstens ${MAX_PHOTOS} Fotos in die Mappe.`)
    }
    setBusy(null)
  }

  const removePhoto = async (key: string) => {
    const index = folder.photoKeys.indexOf(key)
    const data = photos[key]
    update({ photoKeys: folder.photoKeys.filter((k) => k !== key) })
    await deleteFile(key).catch(() => undefined)
    setRemoved(data ? { key, data, index } : null)
  }

  const undoRemove = async () => {
    if (!removed) return
    try {
      await putFile(removed.key, removed.data)
      const keys = [...folder.photoKeys]
      keys.splice(removed.index, 0, removed.key)
      update({ photoKeys: keys })
    } catch {
      setError('Das Foto ließ sich nicht zurückholen.')
    }
    setRemoved(null)
  }

  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((i) => i !== id) : [...list, id]

  /**
   * Das PDF entsteht schon für die Vorschau. Erst beim Tippen auf „Teilen" zu
   * rechnen ginge schief: Safari öffnet das Teilen-Menü nur unmittelbar nach dem Tippen.
   */
  const createPdf = async () => {
    setBusy('pdf')
    setError('')
    try {
      const content = buildSaleContent(vehicle, folder, activities, documents)
      const images = []
      for (const key of folder.photoKeys) {
        const data = await getFile(key)
        if (data) images.push(await toPdfImage(data, 1400))
      }
      const receipts = []
      for (const doc of imageDocuments.filter((d) => folder.documentIds.includes(d.id))) {
        const data = doc.fileKey && (await getFile(doc.fileKey))
        if (data) receipts.push({ title: doc.title, image: await toPdfImage(data, 1800) })
      }
      const { buildSalePdf } = await import('../../lib/pdf/salePdf')
      const name = `Verkaufsmappe ${content.title}`.replace(/[\\/:*?"<>|]/g, '-')
      const file = new File([buildSalePdf(content, images, receipts)], `${name}.pdf`, {
        type: 'application/pdf',
      })
      // Hat sich die Freigabe inzwischen geändert, wäre diese Datei schon falsch
      const now = useAppStore.getState().saleFolders[vehicle.id]
      if (now && now !== folder) {
        setError('Du hast gerade etwas geändert. Tippe bitte noch einmal.')
        return
      }
      return { file, content }
    } catch {
      setError('Die Mappe konnte nicht erstellt werden. Entferne das zuletzt hinzugefügte Foto und versuche es noch einmal.')
    } finally {
      setBusy(null)
    }
  }

  const createPreview = async () => {
    const pdf = await createPdf()
    if (pdf) setPreview(pdf)
  }

  const share = async () => {
    if (!preview) return
    try {
      await navigator.share({ files: [preview.file], title: preview.file.name.replace(/\.pdf$/, '') })
    } catch (err) {
      // Abbrechen im Teilen-Menü ist kein Fehler
      if ((err as Error).name !== 'AbortError') setError('Teilen ging nicht. Speichere das PDF und verschicke es von dort.')
    }
  }

  const download = (file: File) => {
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  const copyListing = async () => {
    if (!preview) return
    try {
      await navigator.clipboard.writeText(listingText(preview.content))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Kopieren ging nicht.')
    }
  }

  const current = Math.min(picked, Math.max(0, folder.photoKeys.length - 1))
  const currentKey = folder.photoKeys[current]
  const content = buildSaleContent(vehicle, folder, activities, documents)
  const missing = [
    !folder.photoKeys.length && 'Fotos',
    !folder.priceEur && 'Preis',
    !folder.description.trim() && 'Beschreibung',
    !folder.defects.trim() && 'Angabe zu Mängeln',
  ].filter((m): m is string => !!m)
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  const canShare = !!preview && !!navigator.canShare?.({ files: [preview.file] })
  const errorCard = error && (
    <Card className="border-danger/30">
      <p role="alert" className="text-[13px] text-danger">
        {error}
      </p>
    </Card>
  )

  return (
    <Page>
      <ScreenHead title="Verkaufsmappe" subtitle="Exposé erstellen und besser verkaufen" backTo="/" />

      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        multiple
        aria-label="Fotos wählen"
        className="hidden"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) void addPhotos(files.map((f) => () => fileToDataUrl(f, 1600)))
        }}
      />

      <div className="anim-fade-up space-y-6">
        <section>
          {currentKey ? (
            <div className="relative aspect-[16/11] overflow-hidden rounded-[24px] border border-white/14 bg-white/5">
              {photos[currentKey] && <img src={photos[currentKey]} alt="Ausgewähltes Bild" className="h-full w-full object-cover" />}
              <button
                type="button"
                aria-label={`Foto ${current + 1} entfernen`}
                disabled={busy !== null}
                onClick={() => void removePhoto(currentKey)}
                className="absolute top-1.5 right-1.5 grid h-11 w-11 place-items-center disabled:opacity-40"
              >
                <span className="grid h-9 w-9 place-items-center rounded-full bg-black/65">
                  <X size={18} />
                </span>
              </button>
              {current === 0 ? (
                <span className="absolute bottom-3 left-3 rounded-full bg-black/65 px-3 py-1 text-[12px] font-semibold">Titelbild</span>
              ) : (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    update({ photoKeys: [currentKey, ...folder.photoKeys.filter((k) => k !== currentKey)] })
                    setPicked(0)
                  }}
                  className="absolute bottom-1.5 left-2 flex h-11 items-center disabled:opacity-40"
                >
                  <span className="flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-[12px] font-semibold">
                    <Star size={13} />
                    Als Titelbild
                  </span>
                </button>
              )}
              <span className="tnum absolute right-3 bottom-3 rounded-full bg-black/65 px-3 py-1 text-[12.5px] font-semibold">
                {current + 1}/{folder.photoKeys.length}
              </span>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => photoRef.current?.click()}
              className="glow-blue flex aspect-[16/11] w-full flex-col items-center justify-center gap-2 rounded-[24px] text-[16px] font-semibold disabled:opacity-50"
            >
              <ImagePlus size={34} strokeWidth={1.6} className="text-brand-teal" />
              {busy === 'photos' ? 'Lädt …' : 'Fotos vom Auto hinzufügen'}
              <span className="text-[13px] font-normal text-ink-muted">Außen, innen, Tacho, Kofferraum</span>
            </button>
          )}
          {folder.photoKeys.length > 0 && (
            <div className="-mx-4 mt-3 flex gap-2.5 overflow-x-auto px-4 pb-1">
              {folder.photoKeys.map((key, i) => (
                <button
                  key={key}
                  type="button"
                  aria-label={`Foto ${i + 1} ansehen`}
                  aria-pressed={i === current}
                  onClick={() => setPicked(i)}
                  className={cn('h-[62px] w-[84px] shrink-0 overflow-hidden rounded-[14px] border-2 bg-white/5', i === current ? 'border-brand-teal' : 'border-white/14')}
                >
                  {photos[key] && <img src={photos[key]} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />}
                </button>
              ))}
              {folder.photoKeys.length < MAX_PHOTOS && (
                <button
                  type="button"
                  aria-label="Weitere Fotos hinzufügen"
                  disabled={busy !== null}
                  onClick={() => photoRef.current?.click()}
                  className="glass grid h-[62px] w-[84px] shrink-0 place-items-center rounded-[14px] disabled:opacity-50"
                >
                  <Plus size={24} />
                </button>
              )}
            </div>
          )}
          {vehicle.photo && folder.photoKeys.length === 0 && (
            <Button
              className="mt-2.5"
              full
              variant="outline"
              disabled={busy !== null}
              onClick={() => void addPhotos([async () => vehicle.photo ?? ''])}
            >
              Mein Fahrzeugfoto übernehmen
            </Button>
          )}
          <p className="mt-2 text-[12px] leading-relaxed text-ink-faint">
            Der Aufnahmeort wird aus den Fotos entfernt. Achte selbst darauf, ob Kennzeichen oder
            Hausnummern zu sehen sind.
          </p>
        </section>

        <section className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[21px] leading-tight font-bold">{content.title}</h2>
              <p className="tnum text-[13.5px] text-ink-muted">{content.subtitle}</p>
            </div>
            <Badge tone={missing.length ? 'warn' : 'ok'} className="mt-1 px-3 py-1">
              {missing.length ? `Noch ${missing.length} offen` : 'Verkaufsbereit'}
            </Badge>
          </div>
          {missing.length > 0 && (
            <button
              type="button"
              onClick={() => (folder.photoKeys.length ? jump('angaben') : photoRef.current?.click())}
              className="glow-amber flex w-full items-center gap-3 rounded-[18px] px-4 py-3 text-left"
            >
              <span className="min-w-0 flex-1 text-[13.5px] leading-relaxed">
                Es {missing.length === 1 ? 'fehlt' : 'fehlen'} noch: {missing.join(', ')}.
              </span>
              <ChevronRight size={18} className="shrink-0 text-ink-muted" />
            </button>
          )}
          <div className="glow-teal rounded-[20px] p-4">
            <h3 className="mb-3.5 flex items-center gap-2.5 text-[15.5px] font-semibold">
              <Symbol3D name="anleitung" size={32} />
              Wichtigste Fakten
            </h3>
            <dl className="grid grid-cols-3 gap-x-3 gap-y-3.5">
              {content.facts.slice(0, 6).map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-[11.5px] text-ink-muted">{label}</dt>
                  <dd className="tnum text-[13.5px] font-semibold break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          {content.history.length > 0 && (
            <button type="button" onClick={() => jump('arbeiten')} className="glass flex w-full items-start gap-3 rounded-[20px] p-4 text-left">
              <span className="min-w-0 flex-1">
                <span className="mb-2.5 flex items-center gap-2.5 text-[15.5px] font-semibold">
                  <Symbol3D name="wartung" size={32} />
                  Wartung und Pflege
                </span>
                {content.history.slice(0, 3).map((h, i) => (
                  <span key={i} className="flex items-center gap-2.5 py-1 text-[13.5px]">
                    <CircleCheck size={17} className="shrink-0 text-ok" />
                    <span className="min-w-0 truncate">{h.title}</span>
                    <span className="tnum shrink-0 text-ink-muted">{h.date}</span>
                  </span>
                ))}
              </span>
              <ChevronRight size={18} className="shrink-0 text-ink-muted" />
            </button>
          )}
          <div className="grid grid-cols-3 gap-3">
            <SaleAction icon={<Symbol3D name="formular" size={40} />} label="Angaben ergänzen" onClick={() => jump('angaben')} />
            <SaleAction primary icon={<span className="grid h-10 place-items-center"><Share2 size={28} /></span>} label="Ansehen und teilen" disabled={busy !== null} onClick={() => void createPreview()} />
            <SaleAction
              icon={<Symbol3D name="dokumente" size={40} />}
              label="Als PDF sichern"
              disabled={busy !== null}
              onClick={() => void createPdf().then((pdf) => pdf && download(pdf.file))}
            />
          </div>
          {!preview && errorCard}
        </section>

        <section id="angaben" className="scroll-mt-20 space-y-4">
          <SectionTitle title="Deine Angaben" />
          <Field label="Preis (€)" hint="Leer lassen, wenn kein Preis in der Mappe stehen soll">
            <Input
              inputMode="decimal"
              value={price}
              placeholder="z. B. 12.500"
              onChange={(e) => {
                setPrice(e.target.value)
                update({ priceEur: parseAmount(e.target.value) })
              }}
            />
          </Field>
          <Link to="/value" className="-mt-2 inline-block py-1 text-[13px] font-medium text-brand-blue">
            Was ist mein Auto wert?
          </Link>
          <TextField
            label="Beschreibung"
            value={folder.description}
            placeholder="z. B. Nichtraucher, Garagenwagen, Verkauf wegen Neuwagen"
            onChange={(description) => update({ description })}
          />
          <TextField
            label="Ausstattung"
            value={folder.equipment}
            placeholder="z. B. Navi, Sitzheizung, Anhängerkupplung"
            onChange={(equipment) => update({ equipment })}
          />
          <TextField
            label="Bekannte Mängel und Schäden"
            hint="Nenne alles, was Du weißt. Bleibt das Feld leer, steht in der Mappe „Keine Angabe“."
            value={folder.defects}
            placeholder="z. B. Parkrempler hinten rechts, 2023 instand gesetzt"
            onChange={(defects) => update({ defects })}
          />
          <TextField
            label="Kontakt"
            hint="Erscheint nur, wenn Du es unten einschaltest"
            value={folder.contact}
            placeholder="z. B. Telefonnummer"
            onChange={(contact) => update({ contact })}
          />
        </section>

        <section id="arbeiten" className="scroll-mt-20">
          <SectionTitle title="Wartung und Reparaturen" action="Bearbeiten" to="/history" />
          {entries.length === 0 ? (
            <Card>
              <p className="text-[13px] leading-relaxed text-ink-muted">
                Noch keine Arbeiten in der Historie. Mit Belegen wirkt die Mappe deutlich
                glaubwürdiger.
              </p>
            </Card>
          ) : (
            <div className="space-y-2">
              {entries.map((e) => (
                <CheckRow
                  key={e.id}
                  checked={!folder.hiddenEntryIds.includes(e.id)}
                  onChange={() => update({ hiddenEntryIds: toggle(folder.hiddenEntryIds, e.id) })}
                  title={e.title}
                  hint={formatDate(e.date)}
                  right={
                    documents.some((d) => d.id === e.documentId) && (
                      <Badge tone="ok">
                        <Paperclip size={11} />
                        Beleg
                      </Badge>
                    )
                  }
                />
              ))}
            </div>
          )}
        </section>

        <section>
          <SectionTitle title="Was darf der Käufer sehen?" />
          <div className="space-y-2">
            {FIELDS.map((f) => (
              <CheckRow
                key={f.key}
                checked={folder.show[f.key]}
                onChange={() => update({ show: { ...folder.show, [f.key]: !folder.show[f.key] } })}
                title={f.title}
                hint={f.hint}
              />
            ))}
          </div>
        </section>

        {imageDocuments.length > 0 && (
          <section>
            <SectionTitle title="Originalbelege anhängen" />
            <p className="-mt-1 mb-3 text-[12.5px] leading-relaxed text-warn">
              Auf Rechnungen stehen meist Dein Name und Deine Adresse, oft auch Kennzeichen und
              Fahrgestellnummer. Hänge nur an, was der Käufer wirklich sehen soll.
            </p>
            <div className="space-y-2">
              {imageDocuments.map((d) => (
                <CheckRow
                  key={d.id}
                  checked={folder.documentIds.includes(d.id)}
                  onChange={() => update({ documentIds: toggle(folder.documentIds, d.id) })}
                  title={d.title}
                  hint={`${d.category} · ${formatDate(d.date)}`}
                />
              ))}
            </div>
          </section>
        )}

        <Button
          full
          size="lg"
          loading={busy === 'pdf'}
          disabled={busy !== null}
          icon={<Eye size={18} />}
          onClick={() => void createPreview()}
        >
          Vorschau ansehen
        </Button>
        <p className="text-center text-[11.5px] leading-relaxed text-ink-faint">
          Die Mappe entsteht auf Deinem Gerät. Niemand bekommt sie, bevor Du sie selbst verschickst.
        </p>
      </div>

      <Sheet open={!!preview} onClose={() => setPreview(null)} title="Das sieht der Käufer">
        {preview && (
          <div className="space-y-4">
            <SalePreview
              content={preview.content}
              photos={folder.photoKeys.map((k) => photos[k]).filter(Boolean)}
              receipts={imageDocuments.filter((d) => folder.documentIds.includes(d.id))}
            />
            {errorCard}
            {canShare && (
              <Button full size="lg" icon={<Share2 size={18} />} onClick={() => void share()}>
                PDF teilen
              </Button>
            )}
            <Button
              full
              size={canShare ? 'md' : 'lg'}
              variant={canShare ? 'outline' : 'primary'}
              icon={<Download size={17} />}
              onClick={() => download(preview.file)}
            >
              PDF speichern
            </Button>
            <Button
              full
              variant="outline"
              icon={copied ? <Check size={17} /> : <Copy size={17} />}
              onClick={() => void copyListing()}
            >
              {copied ? 'Kopiert' : 'Text für ein Inserat kopieren'}
            </Button>
            <p className="text-center text-[11.5px] leading-relaxed text-ink-faint">
              Ein verschicktes PDF lässt sich nicht zurückholen.
            </p>
          </div>
        )}
      </Sheet>

      {removed && (
        <UndoBar text="Foto entfernt" onUndo={() => void undoRemove()} onDismiss={() => setRemoved(null)} />
      )}
    </Page>
  )
}

function SaleAction({
  icon,
  label,
  onClick,
  primary = false,
  disabled,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  primary?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onClick()}
      className={cn(
        'flex min-h-[86px] flex-col items-center justify-center gap-1.5 rounded-[18px] p-2 text-center text-[12.5px] leading-tight font-semibold active:scale-[.97] disabled:opacity-50',
        primary ? 'brand-gradient text-white' : 'glass',
      )}
    >
      {icon}
      {label}
    </button>
  )
}

function TextField({
  label,
  hint,
  value,
  placeholder,
  onChange,
}: {
  label: string
  hint?: string
  value: string
  placeholder: string
  onChange: (value: string) => void
}) {
  return (
    <Field label={label} hint={hint}>
      <textarea
        rows={3}
        className={inputClass}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  )
}

function CheckRow({
  checked,
  onChange,
  title,
  hint,
  right,
}: {
  checked: boolean
  onChange: () => void
  title: string
  hint?: string
  right?: ReactNode
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange()}
      className={cn(
        'flex min-h-[52px] w-full items-center gap-3 rounded-[14px] border px-3.5 py-2.5 text-left transition',
        checked ? 'border-brand-blue/50 bg-brand-blue/10' : 'border-white/10 bg-white/4',
      )}
    >
      <span
        className={cn(
          'grid h-5 w-5 shrink-0 place-items-center rounded-md border',
          checked ? 'border-brand-blue bg-brand-blue text-white' : 'border-white/25',
        )}
      >
        {checked && <Check size={13} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-medium">{title}</span>
        {hint && <span className="tnum block text-[12px] text-ink-muted">{hint}</span>}
      </span>
      {right}
    </button>
  )
}

function SalePreview({
  content,
  photos,
  receipts,
}: {
  content: SaleContent
  photos: string[]
  receipts: VehicleDocument[]
}) {
  const block = (title: string, text: string) => (
    <div>
      <p className="mb-1 text-[13px] font-semibold">{title}</p>
      <p className="text-[13px] leading-relaxed break-words whitespace-pre-line text-ink-muted">{text}</p>
    </div>
  )
  return (
    <div className="space-y-4">
      {content.isDemo && <Badge tone="danger">Beispiel – kein echtes Angebot</Badge>}
      {photos[0] && <img src={photos[0]} alt="Titelbild" className="max-h-60 w-full rounded-xl object-contain" />}
      {photos.length > 1 && (
        <div className="grid grid-cols-2 gap-2">
          {photos.slice(1).map((src, i) => (
            <img key={i} src={src} alt={`Foto ${i + 2}`} className="w-full rounded-xl object-contain" />
          ))}
        </div>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[19px] font-bold">{content.title}</p>
          <p className="tnum text-[12.5px] text-ink-muted">{content.subtitle}</p>
        </div>
        {content.price && (
          <p className="tnum shrink-0 text-[19px] font-bold text-brand-teal">{content.price}</p>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {content.facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[11.5px] text-ink-faint">{label}</dt>
            <dd className="tnum text-[13px] font-medium break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {content.description && block('Beschreibung', content.description)}
      {content.equipment && block('Ausstattung', content.equipment)}
      {content.history.length > 0 && (
        <div>
          <p className="mb-1.5 text-[13px] font-semibold">Wartung und Reparaturen</p>
          <ul className="space-y-2">
            {content.history.map((h, i) => (
              <li key={i} className="text-[13px]">
                <span className="font-medium">{h.title}</span>
                <span className="tnum block text-[12px] text-ink-muted">
                  {[h.date, h.mileage, h.detail, h.cost, h.hasReceipt && 'Beleg vorhanden']
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {block('Bekannte Mängel und Schäden', content.defects || 'Keine Angabe')}
      {content.contact && block('Kontakt', content.contact)}
      {receipts.length > 0 && (
        <div className="space-y-2">
          <p className="text-[12.5px] text-warn">
            Angehängt: {receipts.length} Originalbeleg{receipts.length > 1 ? 'e' : ''}. Der Käufer
            sieht alles, was darauf steht:
          </p>
          {receipts.map((d) => (
            <ReceiptImage key={d.id} document={d} />
          ))}
        </div>
      )}
    </div>
  )
}

function ReceiptImage({ document }: { document: VehicleDocument }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!document.fileKey) return
    let active = true
    getFile(document.fileKey)
      .then((data) => {
        if (active && data) setSrc(data)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [document.fileKey])
  if (!src) return <p className="text-[12.5px] text-ink-muted">{document.title}</p>
  return <img src={src} alt={`Beleg: ${document.title}`} className="w-full rounded-xl border border-white/8" />
}
