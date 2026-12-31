import { useEffect, useRef, useState } from 'react'
import { Download, FolderOpen, Share2 } from 'lucide-react'
import { Page } from '../../app/AppShell'
import { ScreenHead } from '../../components/ScreenHead'
import { Symbol3D } from '../../components/Symbol'
import { UndoBar } from '../../components/UndoBar'
import { Button, Card, EstimateNote, SectionTitle } from '../../components/ui'
import { STORE_VERSION, sweepFiles, useAppStore } from '../../store/useAppStore'
import { DATA_KEYS, createBackup, fileKeysOf, parseBackup, type Backup, type Profile } from '../../lib/backup'
import { getFile, putFile } from '../../lib/fileStore'
import { formatDate, todayIso } from '../../lib/format'

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const size = (bytes: number) =>
  bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`
const rows = (data: Record<string, unknown>, key: string) => ((data[key] as unknown[] | undefined) ?? []).length

const snapshot = () => {
  const state = useAppStore.getState() as unknown as Record<string, unknown>
  return Object.fromEntries(DATA_KEYS.map((k) => [k, state[k]]))
}

interface Undo {
  data: Record<string, unknown>
  profile: Profile
}

export default function BackupScreen() {
  const settings = useAppStore((s) => s.settings)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const restoreBackup = useAppStore((s) => s.restoreBackup)
  const [busy, setBusy] = useState<'create' | 'read' | 'restore' | null>(null)
  const [made, setMade] = useState<{ file: File; photos: number; missing: number } | null>(null)
  const [found, setFound] = useState<Exclude<ReturnType<typeof parseBackup>, string> | null>(null)
  const [error, setError] = useState('')
  const [undo, setUndo] = useState<Undo | null>(null)
  const picker = useRef<HTMLInputElement>(null)

  const restoring = useRef(false)
  const left = useRef(false)

  // Wer weitergeht, hat sich entschieden: Dann dürfen die alten Fotos weg. Läuft das Einspielen noch,
  // gehört zu den neuen Fotos noch kein Eintrag, aufgeräumt wird deshalb erst danach.
  useEffect(() => {
    left.current = false
    return () => {
      left.current = true
      if (!restoring.current) void sweepFiles()
    }
  }, [])

  const create = async () => {
    setBusy('create')
    setError('')
    try {
      const { userName, hourlyRateEur, webImages } = settings
      const { blob, photos, missing } = await createBackup(useAppStore.getState(), STORE_VERSION, getFile, { userName, hourlyRateEur, webImages })
      const file = new File([blob], `meraq-auto-sicherung-${todayIso().slice(0, 10)}.json`, { type: 'application/json' })
      setMade({ file, photos, missing })
    } catch {
      setError('Die Sicherung ließ sich nicht erstellen. Schließe andere Tabs mit der App und versuche es noch einmal.')
    } finally {
      setBusy(null)
    }
  }

  const saved = () => updateSettings({ lastBackupAt: new Date().toISOString() })

  const download = (file: File) => {
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    saved()
  }

  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file], title: 'MERAQ AUTO AI Sicherung' })
      saved()
    } catch (err) {
      // Abbrechen im Teilen-Menü ist kein Fehler
      if ((err as Error).name !== 'AbortError') setError('Teilen ging nicht. Tippe auf „Auf diesem Gerät speichern“.')
    }
  }

  const read = async (file: File | undefined) => {
    if (!file) return
    setBusy('read')
    setError('')
    setFound(null)
    try {
      const result = parseBackup(await file.text(), STORE_VERSION)
      if (typeof result === 'string') setError(result)
      else setFound(result)
    } catch {
      setError('Die Datei lässt sich nicht öffnen.')
    } finally {
      setBusy(null)
    }
  }

  const restore = async (backup: NonNullable<typeof found>) => {
    restoring.current = true
    setBusy('restore')
    setError('')
    // Eine noch offene erste Einspielung gilt damit als angenommen
    await sweepFiles()
    setUndo(null)
    const before: Undo = { data: snapshot(), profile: { userName: settings.userName, hourlyRateEur: settings.hourlyRateEur, webImages: settings.webImages } }
    try {
      // Erst vormerken, dann schreiben: Bricht das Handy mittendrin ab, räumt der nächste Start auf
      updateSettings({ staleFiles: [...new Set([...fileKeysOf(before.data), ...backup.files.keys()])] })
      for (const [key, content] of backup.files) {
        // Schon vorhandene Dateien bleiben liegen: gleiche Kennung, gleicher Inhalt
        if (!(await getFile(key))) await putFile(key, content)
      }
      restoreBackup(backup.data, backup.version, backup.profile)
    } catch {
      restoring.current = false
      try {
        revert(before)
      } catch {
        // Der alte Bestand steht unverändert im Browser, nur dieses Fenster zeigt noch den neuen
        window.location.reload()
      }
      setError('Der Speicher auf diesem Gerät reicht nicht. Es wurde nichts verändert.')
      setBusy(null)
      return
    }
    restoring.current = false
    if (left.current) return void sweepFiles()
    setUndo(before)
    setFound(null)
    setMade(null)
    setBusy(null)
  }

  const revert = (u: Undo) => {
    restoreBackup(u.data, STORE_VERSION)
    updateSettings(u.profile)
    void sweepFiles()
    setUndo(null)
  }

  const canShare = !!made && !!navigator.canShare?.({ files: [made.file] })

  return (
    <Page>
      <ScreenHead
        title="Sichern und umziehen"
        subtitle="Damit nichts verloren geht"
        icon={<Symbol3D name="schild" size={50} />}
        backTo="/more"
      />
      <div className="anim-fade-up space-y-6">
        {error && (
          <Card className="border-danger/30">
            <p role="alert" className="text-[13.5px] leading-relaxed text-danger">{error}</p>
          </Card>
        )}

        <section>
          <SectionTitle title="Sicherung speichern" />
          <Card className="space-y-3">
            <p className="text-[13.5px] leading-relaxed text-ink-muted">
              Fahrzeuge, Historie, Belege und Fotos kommen zusammen in eine Datei.{' '}
              {settings.lastBackupAt ? `Zuletzt gesichert am ${formatDate(settings.lastBackupAt)}.` : 'Du hast noch keine Sicherung.'}
            </p>
            {made ? (
              <>
                <div className="glow-ok flex items-center gap-3 rounded-[16px] p-3.5" data-backup-ready>
                  <Symbol3D name="dokumente" size={46} />
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold">Sicherung ist bereit</p>
                    <p className="tnum text-[12.5px] text-ink-muted">
                      {count(made.photos, 'Foto', 'Fotos')} · {size(made.file.size)}
                    </p>
                  </div>
                </div>
                {made.missing > 0 && (
                  <p className="text-[12.5px] leading-relaxed text-warn">
                    {count(made.missing, 'Foto fehlt', 'Fotos fehlen')} auf diesem Gerät und {made.missing === 1 ? 'ist' : 'sind'} nicht dabei.
                  </p>
                )}
                <p className="rounded-[14px] border border-warn/30 bg-warn/8 p-3 text-[13px] leading-relaxed">
                  Wer diese Datei hat, kann alles darin lesen: Namen, Kennzeichen, Orte, Belege mit Anschrift und Unterhaltungen. Schick sie nur an
                  Dich selbst.
                </p>
                {canShare && (
                  <Button full size="lg" icon={<Share2 size={18} />} onClick={() => void share(made.file)}>
                    In Dateien sichern oder senden
                  </Button>
                )}
                <Button full size={canShare ? 'md' : 'lg'} variant={canShare ? 'outline' : 'primary'} icon={<Download size={17} />} onClick={() => download(made.file)}>
                  Auf diesem Gerät speichern
                </Button>
              </>
            ) : (
              <Button full size="lg" loading={busy === 'create'} icon={<Download size={18} />} onClick={() => void create()}>
                Sicherung erstellen
              </Button>
            )}
          </Card>
        </section>

        <section>
          <SectionTitle title="Sicherung einspielen" />
          <Card className="space-y-3">
            <input
              ref={picker}
              type="file"
              accept=".json,application/json"
              aria-label="Sicherungsdatei"
              className="hidden"
              onChange={(e) => {
                void read(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            {found ? (
              <Preview backup={found} busy={busy === 'restore'} onCancel={() => setFound(null)} onRestore={() => void restore(found)} />
            ) : (
              <>
                <p className="text-[13.5px] leading-relaxed text-ink-muted">
                  Neues Handy oder Daten weg? Wähle Deine Sicherung aus. Du siehst zuerst, was darin steckt.
                </p>
                <Button full variant="outline" size="lg" loading={busy === 'read'} icon={<FolderOpen size={18} />} onClick={() => picker.current?.click()}>
                  Datei auswählen
                </Button>
              </>
            )}
          </Card>
        </section>

        <EstimateNote>
          Bewahre die Datei dort auf, wo nur Du hinkommst. Dein KI-Schlüssel ist nicht dabei, den trägst Du auf einem neuen Gerät neu ein.
          Beim Zurücksetzen der App bleibt die Datei bestehen.
        </EstimateNote>
      </div>

      {undo && (
        <UndoBar
          text="Sicherung ist eingespielt"
          onUndo={() => revert(undo)}
          onDismiss={() => {
            void sweepFiles()
            setUndo(null)
          }}
        />
      )}
    </Page>
  )
}

function Preview({ backup, busy, onCancel, onRestore }: { backup: Backup; busy: boolean; onCancel: () => void; onRestore: () => void }) {
  const vehicles = backup.data.vehicles as { id: string; make: string; model: string }[]
  return (
    <div data-backup-preview className="space-y-3">
      <p className="text-[15px] font-semibold">
        {backup.exportedAt ? `Sicherung vom ${formatDate(backup.exportedAt)}` : 'Deine Sicherung'}
      </p>
      <ul className="tnum space-y-1 text-[13.5px] leading-relaxed text-ink-muted">
        <li>{vehicles.map((v) => `${v.make} ${v.model}`).join(', ')}</li>
        <li>
          {count(rows(backup.data, 'activities'), 'Eintrag', 'Einträge')} in der Historie, {rows(backup.data, 'fuelEntries')} im Tankbuch
        </li>
        <li>
          {count(rows(backup.data, 'documents'), 'Dokument', 'Dokumente')}, {count(backup.files.size, 'Foto', 'Fotos')}
        </li>
      </ul>
      {(backup.missingFiles > 0 || backup.skipped > 0) && (
        <p className="text-[12.5px] leading-relaxed text-warn">
          {[
            backup.missingFiles > 0 && `${count(backup.missingFiles, 'Foto ist', 'Fotos sind')} nicht in der Datei.`,
            backup.skipped > 0 && `${count(backup.skipped, 'Eintrag ist', 'Einträge sind')} unlesbar und ${backup.skipped === 1 ? 'wird' : 'werden'} ausgelassen.`,
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      )}
      <p className="rounded-[14px] border border-warn/30 bg-warn/8 p-3 text-[13px] leading-relaxed">
        Das ersetzt alles, was gerade in der App steht. Du kannst es direkt danach rückgängig machen, solange Du auf dieser Seite bleibst.
      </p>
      <Button full size="lg" loading={busy} onClick={onRestore}>
        Jetzt einspielen
      </Button>
      <Button full variant="ghost" disabled={busy} onClick={onCancel}>
        Abbrechen
      </Button>
    </div>
  )
}
