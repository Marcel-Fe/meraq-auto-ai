import { useEffect } from 'react'
import { useAppStore } from '../../store/useAppStore'
import { WEATHER_MAX_AGE_MS, findWeather } from '../../lib/live'

/** Holt das Wetter für den selbst eingetragenen Ort nach, höchstens einmal je Stunde */
export function useHomeWeather() {
  const home = useAppStore((s) => s.everyday.home)
  const at = useAppStore((s) => s.everyday.weather?.at)
  const updateEveryday = useAppStore((s) => s.updateEveryday)
  useEffect(() => {
    if (!home || (at && Date.now() - +new Date(at) < WEATHER_MAX_AGE_MS)) return
    const controller = new AbortController()
    findWeather(home, controller.signal)
      .then((weather) => weather && !controller.signal.aborted && updateEveryday({ weather }))
      // Ohne Netz bleibt die Kachel weg, sobald der letzte Stand zu alt ist
      .catch(() => undefined)
    return () => controller.abort()
  }, [home, at, updateEveryday])
}
