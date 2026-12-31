import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ExternalLink, KeyRound } from 'lucide-react'
import { Symbol3D } from '../../components/Symbol'
import { Button, Card, Field, Input, SectionTitle, Segmented, cn } from '../../components/ui'
import { useAppStore } from '../../store/useAppStore'
import { findPrices } from '../../lib/fuelPrices'

/** Ein fester Ort zum Prüfen, damit dafür kein Standort nötig ist */
const BERLIN = { lat: 52.52, lon: 13.405 }

export function FuelPriceSettings() {
  const { settings, updateSettings } = useAppStore()
  const [params] = useSearchParams()
  const section = useRef<HTMLElement>(null)
  const [key, setKey] = useState(settings.fuelKey ?? '')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  // „Alles zurücksetzen“ auf derselben Seite soll auch dieses Feld leeren
  const [known, setKnown] = useState(settings.fuelKey)
  if (known !== settings.fuelKey) {
    setKnown(settings.fuelKey)
    setKey(settings.fuelKey ?? '')
  }
  const wanted = params.get('feld') === 'preise'

  useEffect(() => {
    if (!wanted) return
    const timer = setTimeout(() => section.current?.scrollIntoView({ block: 'start' }), 60)
    return () => clearTimeout(timer)
  }, [wanted])

  const save = async () => {
    const trimmed = key.trim()
    if (!trimmed) {
      updateSettings({ fuelKey: undefined })
      return setResult({ ok: true, text: 'Schlüssel entfernt. Echte Preise sind aus.' })
    }
    setBusy(true)
    try {
      await findPrices(BERLIN, 2, 'e5', trimmed)
      updateSettings({ fuelKey: trimmed })
      setResult({ ok: true, text: 'Klappt. Echte Preise sind eingeschaltet.' })
    } catch (err) {
      setResult({ ok: false, text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section ref={section} className="scroll-mt-20">
      <SectionTitle title="Echte Spritpreise" />
      <Card className="space-y-4">
        <div className="flex items-center gap-3">
          <Symbol3D name="tanken" size={44} />
          <p className="text-[12.5px] leading-relaxed text-ink-muted">
            Aktuelle Preise deutscher Tankstellen, wie sie der amtlichen Meldestelle gemeldet werden. Dafür brauchst Du einen
            eigenen kostenlosen Schlüssel von Tankerkönig.
          </p>
        </div>
        <Field label="Schlüssel für Spritpreise" hint="Bleibt auf diesem Gerät und geht nur an Tankerkönig">
          <Input
            type="password"
            autoComplete="off"
            spellCheck={false}
            className="font-mono text-[13px]"
            value={key}
            onChange={(e) => {
              setKey(e.target.value)
              setResult(null)
            }}
          />
        </Field>
        <Button full loading={busy} icon={<KeyRound size={16} />} onClick={() => void save()}>
          Prüfen und einschalten
        </Button>
        {result && (
          <p role="status" className={cn('rounded-xl px-3 py-2.5 text-[12.5px]', result.ok ? 'bg-ok/12 text-ok' : 'bg-danger/12 text-danger')}>
            {result.text}
          </p>
        )}
        <div>
          <a href="https://onboarding.tankerkoenig.de" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-brand-blue">
            Schlüssel bei Tankerkönig beantragen
            <ExternalLink size={14} />
          </a>
          <p className="text-[12px] leading-relaxed text-ink-muted">
            Tankerkönig fragt nach Name und E-Mail, prüft von Hand und schickt den Schlüssel per E-Mail.
          </p>
        </div>
        <div role="group" aria-label="Benzinsorte">
          <span className="mb-1.5 block text-[12.5px] font-medium text-ink-muted">Bei Benzinern suchen nach</span>
          <Segmented
            options={[{ value: 'e5', label: 'Super E5' }, { value: 'e10', label: 'Super E10' }] as const}
            value={settings.e10 ? 'e10' : 'e5'}
            onChange={(v) => updateSettings({ e10: v === 'e10' })}
          />
          <p className="mt-1.5 text-[12px] leading-relaxed text-ink-muted">Ob Dein Auto E10 verträgt, steht im Tankdeckel oder im Handbuch.</p>
        </div>
      </Card>
    </section>
  )
}
