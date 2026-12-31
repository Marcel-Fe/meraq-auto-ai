import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, Share2 } from 'lucide-react'
import { Button, Card, cn } from '../../components/ui'
import { Symbol3D } from '../../components/Symbol'
import { buildPartRequest, typeKey } from '../../lib/partRequest'
import type { Vehicle } from '../../types'

/** Die App verkauft nichts und kennt keine Händler: Sie schreibt die Anfrage, verschickt wird sie vom Nutzer. */
export function PartRequest({ vehicle, partName }: { vehicle: Vehicle; partName: string }) {
  const [withVin, setWithVin] = useState(false)
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const text = buildPartRequest(vehicle, partName, { vin: withVin })
  const canShare = typeof navigator.share === 'function'

  const share = async () => {
    try {
      await navigator.share({ text })
    } catch (err) {
      // Abbrechen im Teilen-Fenster ist kein Fehler
      if (!(err instanceof DOMException && err.name === 'AbortError')) setFailed(true)
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setFailed(false)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setFailed(true)
    }
  }

  return (
    <Card data-part-request>
      <div className="flex items-center gap-3">
        <Symbol3D name="typenschild" size={40} />
        <div className="min-w-0">
          <p className="text-[14px] font-semibold">Beim Händler anfragen</p>
          <p className="text-[12px] text-ink-muted">Der Text ist fertig, Du schickst ihn nur ab.</p>
        </div>
      </div>

      <p className="mt-3 rounded-[14px] border border-white/8 bg-white/3 p-3 text-[12.5px] leading-relaxed break-words whitespace-pre-line text-ink-muted select-text">
        {text}
      </p>

      {vehicle.vin && (
        <button
          type="button"
          role="checkbox"
          aria-checked={withVin}
          onClick={() => setWithVin((v) => !v)}
          className="mt-2 flex min-h-11 w-full items-center gap-3 text-left"
        >
          <span
            className={cn(
              'grid h-6 w-6 shrink-0 place-items-center rounded-md border',
              withVin ? 'border-brand-teal bg-brand-teal/20 text-brand-teal' : 'border-white/20',
            )}
          >
            {withVin && <Check size={15} />}
          </span>
          <span className="text-[12.5px] leading-snug text-ink-muted">
            Fahrgestellnummer mitschicken. Damit findet der Händler das Teil am sichersten.
          </span>
        </button>
      )}

      {!typeKey(vehicle) && vehicle.hsn !== '0000' && (
        <Link
          to={`/vehicle/${vehicle.id}/edit?feld=hsn`}
          className="mt-1 flex min-h-11 items-center text-[12.5px] leading-snug font-medium text-brand-blue"
        >
          HSN und TSN aus dem Fahrzeugschein ergänzen: Danach fragt fast jeder Händler
        </Link>
      )}

      <div className="mt-2 flex gap-2">
        {canShare && (
          <Button full icon={<Share2 size={16} />} onClick={() => share()}>
            Senden
          </Button>
        )}
        <Button
          full
          variant={canShare ? 'outline' : 'primary'}
          icon={copied ? <Check size={16} /> : <Copy size={16} />}
          onClick={() => copy()}
        >
          {copied ? 'Kopiert' : 'Kopieren'}
        </Button>
      </div>
      {failed && (
        <p role="alert" className="mt-2 text-[12px] text-warn">
          Das hat nicht geklappt. Halte den Text oben gedrückt und kopiere ihn von Hand.
        </p>
      )}
    </Card>
  )
}
