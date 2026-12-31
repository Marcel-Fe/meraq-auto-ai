import { Component, type ReactNode } from 'react'
import { Button } from '../components/ui'
import { useAppStore } from '../store/useAppStore'

/**
 * Letzte Auffangstelle: Statt einer weißen Seite gibt es einen Weg zurück. Verworfen wird
 * nur, was aus dem Netz kam (Wetter, Strecken) – Fahrzeuge und Belege bleiben unberührt.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  restart = () => {
    useAppStore.setState((s) => ({
      everyday: { ...s.everyday, weather: undefined },
      travelPlans: Object.fromEntries(Object.entries(s.travelPlans).map(([id, p]) => [id, { ...p, route: undefined }])),
    }))
    window.location.hash = '#/'
    window.location.reload()
  }

  open = (hash: string) => {
    window.location.hash = hash
    window.location.reload()
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center gap-4 px-6 text-center">
        <h1 className="text-[22px] font-bold">Da ist etwas schiefgelaufen</h1>
        <p className="text-[14.5px] leading-relaxed text-ink-muted">Deine Fahrzeuge und Belege sind noch da.</p>
        <Button full size="lg" onClick={() => this.restart()}>
          Neu starten
        </Button>
        <Button full variant="outline" onClick={() => this.open('#/backup')}>
          Sicherung speichern oder einspielen
        </Button>
      </div>
    )
  }
}
