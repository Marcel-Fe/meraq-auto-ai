import { useEffect, useRef, useState } from 'react'
import { Button, Field, Input, Sheet } from '../../components/ui'
import { useAppStore } from '../../store/useAppStore'
import { findPlace, findRoute, findWeather } from '../../lib/live'
import { parseAmount } from '../../lib/entryForm'
import type { Everyday, Place } from '../../types'

/** Einmal ausfüllen, danach füllen sich Arbeitsweg, Wetter und Tank von selbst */
export function EverydaySheet({ electric, onClose }: { electric: boolean; onClose: () => void }) {
  const everyday = useAppStore((s) => s.everyday)
  const updateEveryday = useAppStore((s) => s.updateEveryday)
  const [home, setHome] = useState(everyday.home?.label ?? '')
  const [work, setWork] = useState(everyday.work?.label ?? '')
  const [tank, setTank] = useState(everyday.tankLiters?.toLocaleString('de-DE') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Wer das Blatt schließt, bricht ab: Eine späte Antwort darf Gelöschtes nicht zurückbringen
  const closed = useRef(false)
  useEffect(() => {
    closed.current = false
    return () => {
      closed.current = true
    }
  }, [])

  const resolve = async (text: string, known?: Place): Promise<Place> => {
    if (known?.label === text.trim()) return known
    const place = await findPlace(text)
    if (!place) throw new Error(`„${text.trim()}“ wurde nicht gefunden. Schreib die Stadt dazu.`, { cause: 'input' })
    return place
  }

  const save = async () => {
    setBusy(true)
    setError('')
    const next: Everyday = {
      tankLiters: parseAmount(tank),
      home: undefined,
      work: undefined,
      commute: undefined,
      weather: undefined,
    }
    try {
      if (work.trim() && !home.trim()) throw new Error('Für den Arbeitsweg fehlt noch Dein Zuhause.', { cause: 'input' })
      if (home.trim()) {
        next.home = await resolve(home, everyday.home)
        next.weather = (await findWeather(next.home).catch(() => null)) ?? undefined
      }
      if (next.home && work.trim()) {
        next.work = await resolve(work, everyday.work)
        const unchanged = next.home === everyday.home && next.work === everyday.work
        const route = unchanged && everyday.commute ? everyday.commute : await findRoute(next.home, next.work)
        if (route) next.commute = { km: route.km, minutes: route.minutes }
      }
      if (closed.current) return
      updateEveryday(next)
      onClose()
    } catch (err) {
      setError(
        err instanceof Error && err.cause === 'input'
          ? err.message
          : 'Der Kartendienst antwortet gerade nicht. Versuch es gleich noch einmal.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title="Dein Alltag">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <p className="text-[13.5px] leading-relaxed text-ink-muted">
          Einmal eintragen, danach rechnet die App selbst. Jedes Feld ist freiwillig.
        </p>
        <Field label="Zuhause" hint="Für das Wetter. Ort oder Postleitzahl reicht.">
          <Input value={home} placeholder="z. B. 80331 München" onChange={(e) => setHome(e.target.value)} />
        </Field>
        <Field label="Arbeit" hint="Für Strecke, Fahrzeit und Kosten. Auch hier reicht der Ort.">
          <Input value={work} placeholder="z. B. Garching bei München" onChange={(e) => setWork(e.target.value)} />
        </Field>
        <Field
          label={electric ? 'Nutzbarer Akku (kWh)' : 'Tankgröße (Liter)'}
          hint="Steht in der Betriebsanleitung. Zusammen mit dem Tankbuch schätzt die App, wie voll er noch ist."
        >
          <Input
            inputMode="decimal"
            value={tank}
            placeholder={electric ? 'z. B. 58' : 'z. B. 55'}
            onChange={(e) => setTank(e.target.value)}
          />
        </Field>
        {error && (
          <p role="alert" className="text-[13px] leading-relaxed text-danger">
            {error}
          </p>
        )}
        <Button type="submit" full size="lg" loading={busy}>
          Übernehmen
        </Button>
        <p className="text-[12px] leading-relaxed text-ink-muted">
          Die Orte gehen dafür an freie Dienste: Photon sucht den Ort, FOSSGIS berechnet die Strecke, Bright Sky
          liefert das Wetter des Deutschen Wetterdienstes. Das Wetter fragt die App beim Öffnen neu ab, höchstens
          einmal je Stunde. Dein Name und Dein Fahrzeug gehen nicht mit. Wie bei jeder Internetseite
          sehen sie Deine IP-Adresse. Leere die Felder und tippe auf „Übernehmen“, dann hört das auf.
        </p>
      </form>
    </Sheet>
  )
}
