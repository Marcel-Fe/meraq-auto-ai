/**
 * Bringt neue Versionen aufs Handy, ohne dass jemand die App ganz schließen muss.
 *
 * Auf dem iPhone bleibt die App vom Home-Bildschirm oft tagelang im Hintergrund liegen und
 * lädt nie neu. Deshalb fragt sie bei jedem Zurückkehren nach und tauscht sich selbst aus,
 * solange noch nichts angetippt wurde. Danach entscheidet der Nutzer, sonst wären Eingaben weg.
 */
const CHECK_EVERY_MS = 60_000

let ready = false
let touched = false
const listeners = new Set<() => void>()

export const isUpdateReady = () => ready
export const applyUpdate = () => window.location.reload()

export function onUpdateReady(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function watchForUpdates() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const markTouched = () => (touched = true)
  window.addEventListener('pointerdown', markTouched, { once: true, capture: true })
  window.addEventListener('keydown', markTouched, { once: true, capture: true })

  // Beim allerersten Besuch übernimmt der Service Worker auch, das ist aber kein Update
  let hadVersion = navigator.serviceWorker.controller !== null
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadVersion) {
      hadVersion = true
      return
    }
    if (!touched) return applyUpdate()
    ready = true
    listeners.forEach((notify) => notify())
  })

  // Die alte Seite findet ihre nachzuladenden Teile nach dem Tausch nicht mehr
  window.addEventListener('vite:preloadError', (event) => {
    if (!ready) return
    event.preventDefault()
    applyUpdate()
  })

  window.addEventListener('load', async () => {
    const base = import.meta.env.BASE_URL
    const registration = await navigator.serviceWorker.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' }).catch(() => null)
    if (!registration) return
    let last = Date.now()
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < CHECK_EVERY_MS) return
      last = Date.now()
      registration.update().catch(() => {})
    })
  })
}
