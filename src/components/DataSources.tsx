/** Quellenangabe dort, wo die Daten stehen – OpenStreetMap verlangt sie, der Wetterdienst bittet darum */
export function DataSources({ weather, route }: { weather?: boolean; route?: boolean }) {
  if (!weather && !route) return null
  const link = 'underline underline-offset-2'
  return (
    <p className="text-[11px] leading-relaxed text-ink-muted">
      {weather && (
        <>
          Wetter: Deutscher Wetterdienst über{' '}
          <a className={link} href="https://brightsky.dev/" target="_blank" rel="noreferrer">
            Bright Sky
          </a>
        </>
      )}
      {weather && route && ' · '}
      {route && (
        <>
          Strecke: FOSSGIS, ©{' '}
          <a className={link} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap-Mitwirkende
          </a>
        </>
      )}
    </p>
  )
}
