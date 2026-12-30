/**
 * Kleiner PDF-Schreiber für Text, Flächen und JPEG-Bilder auf A4.
 *
 * Selbst geschrieben, weil die Verkaufsmappe nicht mehr braucht und die üblichen
 * Bibliotheken mehrere hundert Kilobyte mitbringen. Der Drucken-Dialog des
 * Browsers ist keine Alternative: In der installierten App auf dem iPhone ist er
 * nicht verlässlich, und eine Datei zum Teilen entsteht dabei nicht.
 *
 * Koordinaten in Punkt ab der linken oberen Ecke; `y` ist bei Text die Grundlinie.
 */

export const A4 = { width: 595.28, height: 841.89 }

export interface PdfImage {
  bytes: Uint8Array
  width: number
  height: number
}

export type Rgb = readonly [number, number, number]

interface TextStyle {
  size: number
  bold?: boolean
  color?: Rgb
}

// Zeichenbreiten der Standardschriften (Adobe AFM), Zeichen 32 bis 126
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778,
  722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
]
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778,
  722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333,
  278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
]

/** Zeichen, die in WinAnsi woanders liegen als in Unicode */
const WIN_ANSI: Record<string, number> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c,
  'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99,
  'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
}
const LOOKALIKE: Record<string, string> = { ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ı: 'i', '\u202f': ' ', '−': '-' }

const codeOf = (ch: string): number | undefined => {
  const code = ch.codePointAt(0) ?? 0
  if ((code >= 32 && code <= 126) || (code >= 0xa0 && code <= 0xff)) return code
  return WIN_ANSI[ch]
}

/**
 * Bringt Text in den Zeichenvorrat der Standardschrift. „Dvořák" wird zu
 * „Dvorák", Emojis fallen weg. Fremde Schriften werden zu „?", damit ein fehlender
 * Text auffällt, statt still zu verschwinden.
 */
export function toPrintable(text: string): string {
  let out = ''
  for (const ch of text.normalize('NFC')) {
    if (codeOf(ch) != null) out += ch
    else if (LOOKALIKE[ch]) out += LOOKALIKE[ch]
    else {
      const base = ch.normalize('NFD')[0]
      if (base !== ch && codeOf(base) != null) out += base
      else if (/\s/.test(ch)) out += ' '
      else if (/\p{L}/u.test(ch)) out += '?'
    }
  }
  return out
}

function charWidth(ch: string, bold: boolean): number {
  const table = bold ? BOLD : REGULAR
  if (ch === '\u00a0' || ch === '·') return 278
  const base = ch.normalize('NFD')[0]
  const code = base.charCodeAt(0)
  if (code >= 32 && code <= 126) return table[code - 32]
  if (ch === '—' || ch === '…' || ch === '™') return 1000
  if (ch === 'ß') return 611
  if (ch === '•') return 350
  return 556
}

export function textWidth(text: string, size: number, bold = false): number {
  let sum = 0
  for (const ch of toPrintable(text)) sum += charWidth(ch, bold)
  return (sum * size) / 1000
}

/** Bricht an Wortgrenzen um; ein zu langes Wort wird notfalls zerteilt */
export function wrapText(text: string, maxWidth: number, size: number, bold = false): string[] {
  const lines: string[] = []
  for (const paragraph of text.split(/\r?\n/)) {
    let line = ''
    for (let word of toPrintable(paragraph).split(' ').filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word
      if (textWidth(candidate, size, bold) <= maxWidth) {
        line = candidate
        continue
      }
      if (line) lines.push(line)
      while (textWidth(word, size, bold) > maxWidth && word.length > 1) {
        let cut = word.length - 1
        while (cut > 1 && textWidth(word.slice(0, cut), size, bold) > maxWidth) cut--
        lines.push(word.slice(0, cut))
        word = word.slice(cut)
      }
      line = word
    }
    lines.push(line)
  }
  return lines
}

const hex = (n: number, digits = 2) => n.toString(16).padStart(digits, '0')
const num = (n: number) => n.toFixed(2)
const rgb = (c: Rgb) => c.map((v) => (v / 255).toFixed(3)).join(' ')

export class PdfWriter {
  private pages: { ops: string[]; images: Set<number> }[] = []
  private images: PdfImage[] = []
  private title: string

  constructor(title: string) {
    this.title = title
  }

  get pageCount() {
    return this.pages.length
  }

  addPage() {
    this.pages.push({ ops: [], images: new Set() })
  }

  /** `page` ab 0; ohne Angabe die letzte Seite */
  text(value: string, x: number, y: number, style: TextStyle, page = this.pages.length - 1) {
    const encoded = [...toPrintable(value)].map((ch) => hex(codeOf(ch) ?? 32)).join('')
    if (!encoded) return
    this.pages[page].ops.push(
      `BT /${style.bold ? 'F2' : 'F1'} ${num(style.size)} Tf ${rgb(style.color ?? [20, 26, 40])} rg ` +
        `${num(x)} ${num(A4.height - y)} Td <${encoded}> Tj ET`,
    )
  }

  rect(x: number, y: number, width: number, height: number, color: Rgb) {
    this.pages[this.pages.length - 1].ops.push(
      `${rgb(color)} rg ${num(x)} ${num(A4.height - y - height)} ${num(width)} ${num(height)} re f`,
    )
  }

  /** Passt das Bild unverzerrt und mittig in den Rahmen ein */
  image(image: PdfImage, x: number, y: number, width: number, height: number) {
    let index = this.images.indexOf(image)
    if (index < 0) index = this.images.push(image) - 1
    const page = this.pages[this.pages.length - 1]
    page.images.add(index)
    const scale = Math.min(width / image.width, height / image.height)
    const w = image.width * scale
    const h = image.height * scale
    const left = x + (width - w) / 2
    const bottom = A4.height - y - (height + h) / 2
    page.ops.push(`q ${num(w)} 0 0 ${num(h)} ${num(left)} ${num(bottom)} cm /Im${index} Do Q`)
  }

  build(): Uint8Array<ArrayBuffer> {
    const chunks: Uint8Array[] = []
    const offsets: number[] = []
    let length = 0
    const push = (data: string | Uint8Array) => {
      const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
      chunks.push(bytes)
      length += bytes.length
    }
    const object = (id: number, dict: string, stream?: Uint8Array) => {
      offsets[id] = length
      push(`${id} 0 obj\n${dict}\n`)
      if (stream) {
        push('stream\n')
        push(stream)
        push('\nendstream\n')
      }
      push('endobj\n')
    }

    const firstImage = 6
    const firstPage = firstImage + this.images.length
    const pageId = (i: number) => firstPage + i * 2
    const total = firstPage + this.pages.length * 2

    push('%PDF-1.4\n')
    object(1, '<< /Type /Catalog /Pages 2 0 R /Lang (de-DE) >>')
    object(
      2,
      `<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.map((_, i) => `${pageId(i)} 0 R`).join(' ')}] >>`,
    )
    object(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
    object(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
    const utf16 = this.title.split('').map((ch) => hex(ch.charCodeAt(0), 4)).join('')
    object(5, `<< /Title <feff${utf16}> /Creator (MERAQ AUTO AI) >>`)

    this.images.forEach((img, i) =>
      object(
        firstImage + i,
        `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>`,
        img.bytes,
      ),
    )
    this.pages.forEach((page, i) => {
      const content = new TextEncoder().encode(page.ops.join('\n'))
      const images = [...page.images].map((n) => `/Im${n} ${firstImage + n} 0 R`).join(' ')
      object(
        pageId(i),
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] ` +
          `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${images} >> >> ` +
          `/Contents ${pageId(i) + 1} 0 R >>`,
      )
      object(pageId(i) + 1, `<< /Length ${content.length} >>`, content)
    })

    const xref = length
    push(`xref\n0 ${total}\n0000000000 65535 f \n`)
    for (let id = 1; id < total; id++) push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`)
    push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`)

    const out = new Uint8Array(length)
    let at = 0
    for (const c of chunks) {
      out.set(c, at)
      at += c.length
    }
    return out
  }
}
