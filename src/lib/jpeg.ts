import type { PdfImage } from './pdf/pdfWriter'

/**
 * Zeichnet ein Bild neu und gibt es als JPEG zurück.
 *
 * Immer neu gezeichnet, auch wenn es klein genug wäre: Handyfotos tragen den
 * Aufnahmeort in den Metadaten. Beim Neuzeichnen fällt er weg – sonst stünde die
 * Heimatadresse in jeder weitergegebenen Verkaufsmappe.
 */
export async function toCleanJpeg(dataUrl: string, maxEdge = 1600): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Bild nicht lesbar'))
    el.src = dataUrl
  })
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Kein Zeichenbereich verfügbar')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}

export async function toPdfImage(dataUrl: string, maxEdge?: number): Promise<PdfImage> {
  const jpeg = await toCleanJpeg(dataUrl, maxEdge)
  const binary = atob(jpeg.slice(jpeg.indexOf(',') + 1))
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0))
  return { bytes, ...jpegSize(bytes) }
}

/** Maße aus dem JPEG-Kopf (SOF-Segment) */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } {
  let i = 2
  while (i + 9 < bytes.length) {
    const marker = bytes[i + 1]
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
    if (isFrame) {
      return {
        height: (bytes[i + 5] << 8) | bytes[i + 6],
        width: (bytes[i + 7] << 8) | bytes[i + 8],
      }
    }
    i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3])
  }
  throw new Error('Kein gültiges JPEG')
}
