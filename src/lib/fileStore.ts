/**
 * Kleiner IndexedDB-Speicher für Dokumenten-Scans und Fahrzeugfotos.
 * Bilder gehören nicht in localStorage – dort ist bei ~5 MB Schluss.
 */

const DB_NAME = 'meraq-files'
const STORE = 'files'

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE, mode)
        const req = fn(transaction.objectStore(STORE))
        // Erst der Abschluss zählt: Bei vollem Speicher bricht der Browser nach dem Erfolg der Anfrage noch ab
        transaction.oncomplete = () => resolve(req.result)
        transaction.onabort = transaction.onerror = () => reject(transaction.error ?? req.error)
      }),
  )
}

export const putFile = (key: string, dataUrl: string) => tx('readwrite', (s) => s.put(dataUrl, key))
export const getFile = (key: string) => tx<string | undefined>('readonly', (s) => s.get(key))
export const deleteFile = (key: string) => tx('readwrite', (s) => s.delete(key))
export const clearFiles = () => tx('readwrite', (s) => s.clear())

/** Datei einlesen und dabei Bilder verkleinern, damit der Speicher nicht vollläuft */
export async function fileToDataUrl(file: File, maxEdge = 1600): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

  if (!file.type.startsWith('image/')) return raw

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = reject
    el.src = raw
  })

  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height))

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return raw
  // Durchsichtiges würde im JPEG schwarz
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  // Immer neu gespeichert: Der Aufnahmeort im Original geht dabei verloren
  return canvas.toDataURL('image/jpeg', scale === 1 ? 0.92 : 0.85)
}

/** "data:image/jpeg;base64,..." → { mediaType, data } für die Anthropic-API */
export function splitDataUrl(dataUrl: string) {
  const match = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl)
  if (!match) return null
  return { mediaType: match[1], data: match[2] }
}
