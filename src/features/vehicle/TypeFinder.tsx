import { useEffect, useState } from 'react'
import { AlertTriangle, Check } from 'lucide-react'
import { Symbol3D } from '../../components/Symbol'
import { Button, Card, Field, Input, cn } from '../../components/ui'
import { cleanHsn, cleanTsn } from '../../lib/partRequest'
import { findType, type TypeLookup, type TypeMatch } from '../../lib/typeKeys'

interface Props {
  hsn: string
  tsn: string
  make: string
  model: string
  unsure: { hsn?: boolean; tsn?: boolean }
  onHsn: (value: string) => void
  onTsn: (value: string) => void
  /** Ohne force wird nur Leeres gefüllt, nie etwas Getipptes ersetzt */
  onApply: (match: TypeMatch, model?: string, force?: boolean) => void
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Zwei Nummern aus dem Fahrzeugschein genügen für Marke und Modell */
export function TypeFinder({ hsn, tsn, make, model, unsure, onHsn, onTsn, onApply }: Props) {
  const [result, setResult] = useState<TypeLookup | null>(null)
  const [attempt, setAttempt] = useState(0)
  const complete = hsn.length === 4 && tsn.length === 3
  const noNumber = hsn === '0000' || (complete && tsn === '000')

  useEffect(() => {
    setResult(null)
    if (!complete || noNumber) return
    let current = true
    findType(hsn, tsn, import.meta.env.BASE_URL).then((res) => {
      if (!current) return
      setResult(res)
      if (res.state === 'found') onApply(res.match)
    })
    return () => {
      current = false
    }
    // onApply schreibt über den vorigen Formularstand, eine ältere Fassung davon ist unschädlich
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hsn, tsn, complete, noNumber, attempt])

  const match = result?.state === 'found' ? result.match : null
  const makeFits = !match?.make || same(match.make, make)
  const modelFits = !match || match.models.length === 0 || match.models.some((m) => same(m, model))
  const fits = makeFits && modelFits
  const unsureText = ' · unsicher gelesen – bitte prüfen'

  return (
    <Card data-type-finder>
      <div className="flex items-start gap-3">
        <Symbol3D name="typenschild" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">Zwei Nummern genügen</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
            Tippe sie aus dem Fahrzeugschein ab, die App erkennt Marke und Modell. Ganz ohne Konto und KI.
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field label="HSN (Hersteller)" hint={`Feld 2.1, vier Ziffern (alter Schein: zu 2)${unsure.hsn ? unsureText : ''}`}>
          <Input inputMode="numeric" value={hsn} onChange={(e) => onHsn(cleanHsn(e.target.value))} placeholder="0603" className="font-mono" />
        </Field>
        <Field label="TSN (Typ)" hint={`Feld 2.2, erste drei Stellen (alter Schein: zu 3)${unsure.tsn ? unsureText : ''}`}>
          <Input
            value={tsn}
            onChange={(e) => onTsn(cleanTsn(e.target.value))}
            placeholder="ABC"
            autoCapitalize="characters"
            autoComplete="off"
            className="font-mono"
          />
        </Field>
      </div>

      <div aria-live="polite">
        {complete && !noNumber && !result && <p className="mt-3 text-[12.5px] text-ink-muted">Wird nachgeschlagen…</p>}

        {noNumber && (
          <p className="mt-3 text-[12.5px] leading-relaxed text-ink-muted">
            Nullen heißen: Das Fahrzeug wurde einzeln zugelassen und hat keine eigene Nummer. Trage Marke und Modell unten selbst ein.
          </p>
        )}

        {result?.state === 'unknown' && (
          <p className="mt-3 flex gap-2 text-[12.5px] leading-relaxed text-warn">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            Diese Nummer steht nicht in der Liste. Prüfe sie noch einmal (0 und O sehen sich ähnlich). Sehr neue und sehr seltene
            Fahrzeuge fehlen, dann trage Marke und Modell unten selbst ein.
          </p>
        )}

        {result?.state === 'offline' && (
          <div className="mt-3">
            <p className="text-[12.5px] leading-relaxed text-warn">Die Liste war gerade nicht erreichbar. Bist Du online?</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => setAttempt((n) => n + 1)}>
              Nochmal versuchen
            </Button>
          </div>
        )}

        {match && (
          <div className="mt-3 rounded-[14px] border border-brand-blue/25 bg-brand-blue/8 px-3.5 py-3">
            <p className="text-[17px] font-semibold">
              {[match.make, match.models.find((m) => same(m, model)) ?? match.models[0]].filter(Boolean).join(' ') || 'Gefunden, aber ohne Modellnamen'}
            </p>
            {match.registered > 0 && (
              <p className="mt-0.5 text-[12.5px] text-ink-muted">
                {match.registered.toLocaleString('de-DE')} davon {match.registered === 1 ? 'war' : 'waren'} am 1. Januar 2024 in Deutschland angemeldet
              </p>
            )}

            {match.models.length > 1 && (
              <div className="mt-3">
                <p className="text-[12.5px] text-ink-muted">Die Nummer gilt für mehrere. Welcher ist Deiner?</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {match.models.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={same(m, model)}
                      onClick={() => onApply(match, m, true)}
                      className={cn(
                        'min-h-11 rounded-xl border px-3.5 text-[13px]',
                        same(m, model) ? 'border-brand-blue/60 bg-brand-blue/20 font-semibold text-ink' : 'border-white/12 text-ink-muted',
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {fits ? (
              <p className="mt-2.5 flex items-center gap-1.5 text-[12.5px] text-ok">
                <Check size={14} className="shrink-0" />
                {match.make || match.models.length > 0 ? 'Steht so im Formular' : 'Bitte Marke und Modell unten eintragen'}
              </p>
            ) : (
              match.models.length <= 1 && (
                <>
                  <p className="mt-2.5 text-[12.5px] leading-relaxed text-ink-muted">
                    Im Formular steht <strong className="text-ink">{[make, model].filter(Boolean).join(' ') || 'noch nichts'}</strong>.
                  </p>
                  <Button size="sm" variant="outline" className="mt-2" onClick={() => onApply(match, undefined, true)}>
                    Aus der Liste übernehmen
                  </Button>
                </>
              )
            )}
            {!match.make && match.models.length > 0 && !make && (
              <p className="mt-2 text-[12.5px] leading-relaxed text-ink-muted">
                Diesen Typ gibt es von mehreren Marken. Trage Deine unten ein.
              </p>
            )}
            <p className="mt-2.5 text-[12.5px] leading-relaxed text-ink-muted">
              Kraftstoff, Leistung und Baujahr stehen nicht in der Liste. Bitte unten prüfen.
            </p>
          </div>
        )}
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
        Quelle:{' '}
        <a className="underline underline-offset-2" href="https://www.kba.de/" target="_blank" rel="noreferrer">
          Kraftfahrt-Bundesamt
        </a>
        , FZ 6, 1. Januar 2024,{' '}
        <a className="underline underline-offset-2" href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noreferrer">
          dl-de/by-2-0
        </a>
        , für die App gekürzt
      </p>
    </Card>
  )
}
