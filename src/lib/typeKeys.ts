/**
 * Vom Fahrzeugschein zum Modell: HSN und TSN in der freien Liste des Kraftfahrt-Bundesamts nachschlagen.
 *
 * Die Liste liegt in public/kba/, geteilt nach den ersten zwei Ziffern der HSN
 * (erzeugt von scripts/build-type-keys.py). Leistung und Kraftstoff stehen nicht darin
 * und werden deshalb auch nicht behauptet.
 */
import { cleanHsn, cleanTsn } from './partRequest'

export interface TypeMatch {
  /** Fehlt, wenn die Liste nur einen Konzern nennt und das Modell die Marke nicht verrät */
  make?: string
  /** Handelsnamen, der erste ist der übliche. Kann leer sein */
  models: string[]
  /** Motorrad, wenn der Name es eindeutig sagt */
  kind?: 'motorcycle'
  /** So viele sind davon in Deutschland gemeldet */
  registered: number
}

export type TypeLookup = { state: 'found'; match: TypeMatch } | { state: 'unknown' } | { state: 'offline' }

/** Steht die Marke im Handelsnamen, gilt sie: „CHEVROLET MATIZ“ von GM Daewoo ist ein Chevrolet */
const NAMED: [string, string][] = [
  ['ALFA ROMEO', 'Alfa Romeo'], ['ALFA', 'Alfa Romeo'], ['ABARTH', 'Abarth'], ['FIAT', 'Fiat'], ['LANCIA', 'Lancia'],
  ['JEEP', 'Jeep'], ['CHRYSLER', 'Chrysler'], ['DODGE', 'Dodge'], ['CHEVROLET', 'Chevrolet'], ['DAEWOO', 'Daewoo'],
  ['CUPRA', 'Cupra'], ['MINI', 'Mini'], ['SMART', 'Smart'], ['JAGUAR', 'Jaguar'], ['LAND ROVER', 'Land Rover'],
  ['LEXUS', 'Lexus'], ['TOYOTA', 'Toyota'], ['INFINITI', 'Infiniti'], ['NISSAN', 'Nissan'], ['DACIA', 'Dacia'],
  ['RENAULT', 'Renault'], ['OPEL', 'Opel'], ['PEUGEOT', 'Peugeot'], ['CITROEN', 'Citroën'], ['DS', 'DS'], ['MG', 'MG'],
  ['AUDI', 'Audi'], ['BMW', 'BMW'], ['VW', 'Volkswagen'], ['VOLKSWAGEN', 'Volkswagen'], ['SEAT', 'Seat'], ['SKODA', 'Škoda'],
  ['FORD', 'Ford'], ['HYUNDAI', 'Hyundai'], ['KIA', 'Kia'], ['MAZDA', 'Mazda'], ['HONDA', 'Honda'], ['SUZUKI', 'Suzuki'],
  ['MITSUBISHI', 'Mitsubishi'], ['SUBARU', 'Subaru'], ['VOLVO', 'Volvo'], ['PORSCHE', 'Porsche'], ['TESLA', 'Tesla'],
  ['POLESTAR', 'Polestar'], ['VESPA', 'Vespa'],
]

/** Modelle, die es nur von einer Marke gibt – nötig, wo ein Werk für mehrere Marken baut */
const BY_MODEL: [RegExp, string][] = [
  [/^(CORSA|MOKKA|ASTRA|GRANDLAND|CROSSLAND|INSIGNIA|ZAFIRA|VIVARO|MOVANO|COMBO|MERIVA|ADAM|KARL)\b/, 'Opel'],
  [/^(E-)?(PARTNER|RIFTER|TRAVELLER|BOXER|[2-5]008|[1-5]0[78])\b/, 'Peugeot'],
  [/^(E-)?(BERLINGO|SPACETOURER|JUMPER|JUMPY|C[1-6X])\b/, 'Citroën'],
  [/^DS ?[3-9]\b/, 'DS'],
  [/^(500[CELX]?|PANDA|TIPO|DUCATO|PUNTO|DOBLO|QUBO|FIORINO|TALENTO|FREEMONT|FULLBACK)\b/, 'Fiat'],
  [/^(COMPASS|RENEGADE|AVENGER|WRANGLER|GLADIATOR|CHEROKEE|GRAND CHEROKEE|COMMANDER|PATRIOT)\b/, 'Jeep'],
  [/^(GIULIA|GIULIETTA|STELVIO|TONALE|MITO)\b/, 'Alfa Romeo'],
  [/^YPSILON\b/, 'Lancia'],
  [/^(PT CRUISER|300C|CROSSFIRE|SEBRING|VOYAGER|GRAND VOYAGER)\b/, 'Chrysler'],
  [/^(CALIBER|NITRO|JOURNEY)\b/, 'Dodge'],
  [/^(RANGE ROVER|DEFENDER|DISCOVERY|FREELANDER)\b/, 'Land Rover'],
  [/^PROACE\b/, 'Toyota'],
]

/** Nur innerhalb eines Herstellers eindeutig: „ONE“ von BMW ist ein Mini */
const BY_MAKER: [RegExp, RegExp, string][] = [
  [/BMW/, /^(COOPER|ONE|JOHN COOPER WORKS|CLUBMAN|COUNTRYMAN|PACEMAN)\b/, 'Mini'],
  [/^(DAIMLER|MERCEDES)/, /^(EQ )?(FORTWO|FORFOUR)\b/, 'Smart'],
  [/^RENAULT/, /^(DUSTER|SANDERO|LOGAN|DOKKER|LODGY|JOGGER|SPRING)\b/, 'Dacia'],
  [/^SEAT/, /^(FORMENTOR|BORN|TAVASCAN|TERRAMAR)\b/, 'Cupra'],
]

/** Hersteller, bei denen der Name allein genügt. Konzerne (PSA, FCA, GM …) fehlen mit Absicht */
const MAKERS: [RegExp, string][] = [
  [/^VOLKSWAGEN/, 'Volkswagen'], [/^(BAYER\.MOT\.WERKE|BMW)/, 'BMW'], [/^FORD\b/, 'Ford'], [/^AUDI/, 'Audi'],
  [/^(DAIMLER|MERCEDES)/, 'Mercedes-Benz'], [/^OPEL/, 'Opel'], [/^SKODA/, 'Škoda'], [/^RENAULT TRUCKS/, 'Renault Trucks'],
  [/^RENAULT/, 'Renault'], [/^SEAT/, 'Seat'], [/^TOYOTA/, 'Toyota'], [/^PEUGEOT/, 'Peugeot'], [/^MAZDA/, 'Mazda'],
  [/^CITROEN/, 'Citroën'], [/^FIAT/, 'Fiat'], [/^HYUNDAI/, 'Hyundai'], [/^DACIA/, 'Dacia'], [/^NISSAN/, 'Nissan'],
  [/^VOLVO/, 'Volvo'], [/^(MAGYAR )?SUZUKI/, 'Suzuki'], [/^(THAI |MONTESA )?HONDA/, 'Honda'], [/^PORSCHE/, 'Porsche'],
  [/^KIA/, 'Kia'], [/^YAMAHA/, 'Yamaha'], [/^KAWASAKI/, 'Kawasaki'], [/^MITSUBISHI/, 'Mitsubishi'], [/^KTM/, 'KTM'],
  [/^HARLEY/, 'Harley-Davidson'], [/^TESLA/, 'Tesla'], [/^TRIUMPH/, 'Triumph'], [/^DUCATI/, 'Ducati'], [/^FUJI HEAVY/, 'Subaru'],
  [/^(MCC )?SMART/, 'Smart'], [/^SAAB/, 'Saab'], [/^JAGUAR(?! LAND)/, 'Jaguar'], [/^LAND ROVER/, 'Land Rover'],
  [/^DAIHATSU/, 'Daihatsu'], [/^MAN\b/, 'MAN'], [/^IVECO/, 'Iveco'], [/^SCANIA/, 'Scania'], [/^DAF\b/, 'DAF'], [/^SUBARU/, 'Subaru'],
  [/^APRILIA/, 'Aprilia'], [/^PIAGGIO/, 'Piaggio'], [/^MBK/, 'MBK'], [/^HOBBY/, 'Hobby'], [/^KNAUS/, 'Knaus'], [/^LEXUS/, 'Lexus'], [/^POLESTAR/, 'Polestar'], [/^ALFA/, 'Alfa Romeo'], [/^LANCIA/, 'Lancia'],
]

/** BMW-Motorräder heißen Buchstabe plus drei oder vier Ziffern („R 1250 GS“), Autos nie */
const BMW_BIKE = /^([RKFGSC] ?\d{3,4}|HP ?[24])\b/

const NICE: Record<string, string> = {
  ONE: 'One', KA: 'Ka', FOX: 'Fox', RIO: 'Rio', MII: 'Mii', ZOE: 'Zoe', 'UP!': 'up!', 'T-ROC': 'T-Roc', XSARA: 'Xsara', DOBLO: 'Doblò',
}

/** „GOLF PLUS“ → „Golf Plus“, aber „C 220 CDI“ und „XC60“ bleiben, wie sie sind */
function readable(name: string): string {
  return name
    .split(' ')
    .map((word) => NICE[word] ?? (/^[A-ZÄÖÜ-]+$/.test(word) ? word.replace(/[A-ZÄÖÜ]{4,}/g, (w) => w[0] + w.slice(1).toLowerCase()) : word))
    .join(' ')
}

/** BMW schreibt „118i“ und „xDrive20d“ */
function bmwName(name: string): string {
  return name.replace(/([XS])DRIVE/g, (_, l: string) => `${l.toLowerCase()}Drive`).replace(/(\d)(I|D|E|CI|TI|TD|TDS)\b/g, (_, n: string, s: string) => n + s.toLowerCase())
}

function namesFrom(raw: string): string[] {
  const parts = raw.split(/[,;]/)
  // Die Liste schneidet nach 25 Zeichen ab, der letzte Name ist dann nur ein Bruchstück
  if (parts.length > 1 && raw.length >= 24) parts.pop()
  const names = parts
    .map((p) => p.replace(/['´`]/g, '').replace(/\s+/g, ' ').trim())
    .filter((p) => /[A-Z0-9].*[A-Z0-9]/.test(p) && !/^X+$|^U\.W|\.\.|\/|^-/.test(p))
  return [...new Set(names)]
}

function withoutMake(name: string): { make?: string; rest: string } {
  for (const [word, make] of NAMED) {
    if (name.startsWith(`${word} `)) return { make, rest: name.slice(word.length + 1).trim() }
  }
  return { rest: name }
}

/** Macht aus Herstellertext und Handelsnamen der Liste das, was im Formular stehen soll */
export function describeType(maker: string, rawNames: string, registered: number): TypeMatch {
  const names = namesFrom(rawNames)
  const isBmw = /^(BAYER\.MOT\.WERKE|BMW)/.test(maker)
  const bike = isBmw && names.some((n) => BMW_BIKE.test(n))

  const byMaker = MAKERS.find(([m]) => m.test(maker))?.[1]

  let make: string | undefined
  for (const name of names) {
    make =
      withoutMake(name).make ??
      BY_MAKER.find(([m, n]) => m.test(maker) && n.test(name))?.[2] ??
      (byMaker ? undefined : BY_MODEL.find(([n]) => n.test(name))?.[1])
    if (make) break
  }
  make ??= byMaker
  if (bike) make = 'BMW Motorrad'

  // Baut ein Werk denselben Typ für mehrere Marken, wäre jede einzelne geraten
  const makes = new Set(names.map((n) => BY_MODEL.find(([m]) => m.test(n))?.[1]).filter(Boolean))
  if (makes.size > 1 && !byMaker) make = undefined

  const models = [...new Set(names.map((n) => readable(n.startsWith('DS ') ? n : withoutMake(n).rest)))].map((n) => (isBmw ? bmwName(n) : n))
  const onlyBikes = make === 'Harley-Davidson' || make === 'Ducati' || make === 'Kawasaki'
  return { make, models, registered, ...(bike || onlyBikes ? { kind: 'motorcycle' as const } : {}) }
}

/** Eine Anmeldeseite im Hotel-WLAN antwortet auch mit „in Ordnung“, ist aber nicht die Liste */
export const isTypeFile = (text: string) => /^#\d{4}\|/.test(text)

export function searchTypeFile(text: string, hsn: string, tsn: string): TypeLookup {
  let maker = ''
  for (const line of text.split('\n')) {
    if (line.startsWith('#')) {
      if (maker) break
      if (line.startsWith(`#${hsn}|`)) maker = line.slice(6).trim()
    } else if (maker && line.startsWith(`${tsn}|`)) {
      const [, names = '', count = ''] = line.split('|')
      return { state: 'found', match: describeType(maker, names, Number(count) || 0) }
    }
  }
  return { state: 'unknown' }
}

/** Je Datei nur ein Abruf, auch wenn beim Tippen mehrere Nummern hintereinander vollständig sind */
const files = new Map<string, Promise<string | null>>()

/** null heißt: Diese Datei gibt es nicht. Störungen werden geworfen und nicht gemerkt */
function loadFile(url: string): Promise<string | null> {
  const known = files.get(url)
  if (known) return known
  const loading = (async () => {
    const res = await fetch(url)
    if (res.status === 404) return null
    const text = res.ok ? await res.text() : ''
    if (!isTypeFile(text)) throw new Error('Typliste nicht erreichbar')
    return text
  })()
  files.set(url, loading)
  loading.catch(() => files.delete(url))
  return loading
}

export async function findType(hsnInput: string, tsnInput: string, base: string): Promise<TypeLookup> {
  const hsn = cleanHsn(hsnInput)
  const tsn = cleanTsn(tsnInput)
  if (hsn.length !== 4 || tsn.length !== 3) return { state: 'unknown' }
  try {
    const text = await loadFile(`${base}kba/${hsn.slice(0, 2)}.txt`)
    return text === null ? { state: 'unknown' } : searchTypeFile(text, hsn, tsn)
  } catch {
    return { state: 'offline' }
  }
}
