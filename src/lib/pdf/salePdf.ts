import type { SaleContent } from '../saleFolder'
import { A4, PdfWriter, textWidth, wrapText, type PdfImage, type Rgb } from './pdfWriter'

const M = 44
const W = A4.width - 2 * M
const BOTTOM = A4.height - 58

const INK: Rgb = [20, 26, 40]
const MUTED: Rgb = [92, 104, 124]
const LINE: Rgb = [222, 228, 236]
const PANEL: Rgb = [244, 247, 250]
const TEAL: Rgb = [15, 140, 126]
const RED: Rgb = [190, 40, 40]
const BRAND: Rgb[] = [
  [45, 212, 191],
  [59, 130, 246],
  [139, 92, 246],
]

/** Setzt die Verkaufsmappe. Hell statt im App-Look, weil sie oft ausgedruckt wird. */
export function buildSalePdf(
  content: SaleContent,
  photos: PdfImage[],
  receipts: { title: string; image: PdfImage }[] = [],
): Uint8Array<ArrayBuffer> {
  const pdf = new PdfWriter(`Verkaufsmappe ${content.title}`)
  let y = 0

  const newPage = () => {
    pdf.addPage()
    BRAND.forEach((c, i) => pdf.rect((A4.width / 3) * i, 0, A4.width / 3 + 0.5, 6, c))
    y = 46
    if (content.isDemo) {
      pdf.text('BEISPIEL – kein echtes Angebot', M, 26, { size: 10, bold: true, color: RED })
    }
  }
  const ensure = (height: number) => {
    if (y + height > BOTTOM) newPage()
  }
  const heading = (title: string, keepWith = 30) => {
    ensure(34 + keepWith)
    y += 20
    pdf.text(title, M, y, { size: 13, bold: true })
    y += 7
    pdf.rect(M, y, W, 0.8, LINE)
    y += 15
  }
  const paragraph = (text: string, color: Rgb = INK) => {
    for (const line of wrapText(text, W, 10.5)) {
      ensure(15)
      pdf.text(line, M, y, { size: 10.5, color })
      y += 15
    }
  }

  newPage()
  const priceWidth = content.price ? textWidth(content.price, 20, true) : 0
  if (content.price) {
    pdf.text(content.price, M + W - priceWidth, y + 18, { size: 20, bold: true, color: TEAL })
  }
  for (const line of wrapText(content.title, W - priceWidth - 20, 24, true)) {
    y += 20
    pdf.text(line, M, y, { size: 24, bold: true })
    y += 8
  }
  y += 10
  pdf.text(content.subtitle, M, y, { size: 11, color: MUTED })
  y += 14

  if (photos.length) {
    pdf.rect(M, y, W, 250, PANEL)
    pdf.image(photos[0], M, y, W, 250)
    y += 258
    const gap = 8
    const w = (W - 2 * gap) / 3
    const h = w * 0.7
    for (let i = 1; i < photos.length; i += 3) {
      ensure(h + gap)
      photos.slice(i, i + 3).forEach((p, col) => {
        const x = M + col * (w + gap)
        pdf.rect(x, y, w, h, PANEL)
        pdf.image(p, x, y, w, h)
      })
      y += h + gap
    }
  }

  heading('Fahrzeugdaten')
  const col = W / 2
  for (let i = 0; i < content.facts.length; i += 2) {
    const pair = content.facts.slice(i, i + 2).map(([label, value]) => ({
      label,
      lines: wrapText(value, col - 118, 10.5, true),
    }))
    const height = Math.max(...pair.map((p) => p.lines.length)) * 14 + 4
    ensure(height)
    pair.forEach((p, c) => {
      pdf.text(p.label, M + c * col, y, { size: 10, color: MUTED })
      p.lines.forEach((line, n) =>
        pdf.text(line, M + c * col + 105, y + n * 14, { size: 10.5, bold: true }),
      )
    })
    y += height
  }

  if (content.description) {
    heading('Beschreibung')
    paragraph(content.description)
  }
  if (content.equipment) {
    heading('Ausstattung')
    paragraph(content.equipment)
  }

  if (content.history.length) {
    heading('Wartung und Reparaturen', 40)
    for (const h of content.history) {
      const titleLines = wrapText(h.title, W - 200, 10.5, true)
      const detailLines = h.detail ? wrapText(h.detail, W - 200, 9.5) : []
      const height = titleLines.length * 14 + detailLines.length * 12.5 + 10
      ensure(height)
      pdf.text(h.date, M, y, { size: 10, color: MUTED })
      titleLines.forEach((l, i) => pdf.text(l, M + 72, y + i * 14, { size: 10.5, bold: true }))
      const side = [h.mileage, h.cost].filter(Boolean).join(' · ')
      pdf.text(side, M + W - textWidth(side, 10), y, { size: 10 })
      const proof = h.hasReceipt ? 'Beleg vorhanden' : ''
      pdf.text(proof, M + W - textWidth(proof, 9), y + 12, { size: 9, color: TEAL })
      detailLines.forEach((l, i) =>
        pdf.text(l, M + 72, y + titleLines.length * 14 + i * 12.5 - 1, { size: 9.5, color: MUTED }),
      )
      y += Math.max(height, proof ? 26 : 0)
    }
  }

  heading('Bekannte Mängel und Schäden')
  paragraph(content.defects || 'Keine Angabe', content.defects ? INK : MUTED)

  if (content.contact) {
    heading('Kontakt')
    paragraph(content.contact)
  }

  for (const r of receipts) {
    newPage()
    y += 6
    const [title] = wrapText(`Beleg: ${r.title}`, W, 13, true)
    pdf.text(title, M, y, { size: 13, bold: true })
    pdf.image(r.image, M, y + 14, W, BOTTOM - y - 20)
  }

  const note = 'Zusammengestellt aus den Angaben des Verkäufers. MERAQ hat sie nicht geprüft.'
  for (let i = 0; i < pdf.pageCount; i++) {
    const pageLabel = `Seite ${i + 1} von ${pdf.pageCount}`
    pdf.text(note, M, A4.height - 28, { size: 8.5, color: MUTED }, i)
    pdf.text(pageLabel, M + W - textWidth(pageLabel, 8.5), A4.height - 28, { size: 8.5, color: MUTED }, i)
  }
  return pdf.build()
}
