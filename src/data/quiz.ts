import type { SymbolName } from '../components/Symbol'

export interface QuizQuestion {
  id: string
  /** Motiv über der Frage. Darf die Antwort nicht verraten */
  symbol: SymbolName
  question: string
  answers: [string, string, string]
  /** Index der richtigen Antwort */
  correct: 0 | 1 | 2
  why: string
}

/** Nur Fragen mit eindeutiger, dauerhaft gültiger Antwort. Rechtliches bezieht sich auf Deutschland. */
export const QUIZ: QuizQuestion[] = [
  { id: 'tread', symbol: 'reifen', question: 'Wie viel Profil müssen Autoreifen mindestens haben?', answers: ['1,0 mm', '1,6 mm', '2,6 mm'], correct: 1, why: 'Vorgeschrieben sind 1,6 mm. Bei Nässe lässt der Halt schon deutlich früher nach.' },
  { id: 'oil-light', symbol: 'oel', question: 'Die rote Ölkanne leuchtet während der Fahrt. Was tust Du?', answers: ['Bis zur Werkstatt weiterfahren', 'Beim nächsten Tanken Öl kaufen', 'Sicher anhalten und den Motor abstellen'], correct: 2, why: 'Rot heißt: zu wenig Öldruck. Schon kurze Weiterfahrt kann den Motor zerstören.' },
  { id: 'abs', symbol: 'bremse', question: 'Was ist der wichtigste Vorteil von ABS?', answers: ['Das Auto bleibt beim Vollbremsen lenkbar', 'Die Bremsen halten länger', 'Der Motor bremst mit'], correct: 0, why: 'ABS verhindert, dass die Räder blockieren. Nur rollende Räder lassen sich lenken.' },
  { id: 'diesel', symbol: 'motor', question: 'Welches Teil hat ein Dieselmotor nicht?', answers: ['Einspritzdüsen', 'Zündkerzen', 'Kolben'], correct: 1, why: 'Diesel entzündet sich durch die heiße, verdichtete Luft. Glühkerzen helfen nur beim Kaltstart.' },
  { id: 'adblue', symbol: 'kanister', question: 'Wozu dient AdBlue?', answers: ['Es macht den Diesel sparsamer', 'Es reinigt den Tank', 'Es verringert Stickoxide im Abgas'], correct: 2, why: 'AdBlue wird in die Abgasanlage gespritzt und wandelt Stickoxide um. In den Dieseltank darf es nie.' },
  { id: 'kw', symbol: 'tacho', question: 'Wie viel PS sind 100 kW ungefähr?', answers: ['74 PS', '136 PS', '180 PS'], correct: 1, why: 'Ein Kilowatt entspricht rund 1,36 PS.' },
  { id: 'first-hu', symbol: 'schild', question: 'Wann muss ein neuer Pkw zum ersten Mal zur Hauptuntersuchung?', answers: ['Nach einem Jahr', 'Nach zwei Jahren', 'Nach drei Jahren'], correct: 2, why: 'Die erste HU ist nach 36 Monaten fällig, danach alle 24 Monate.' },
  { id: 'dot', symbol: 'lupe', question: 'Am Reifen steht am Ende der DOT-Nummer „2323“. Was heißt das?', answers: ['Hergestellt in Woche 23 des Jahres 2023', 'Haltbar bis 23.2023', 'Höchstlast 2.323 kg'], correct: 0, why: 'Die ersten zwei Ziffern sind die Woche, die letzten zwei das Jahr.' },
  { id: 'pressure', symbol: 'druckmesser', question: 'Wann misst man den Reifendruck richtig?', answers: ['Nach langer Autobahnfahrt', 'Bei kalten Reifen', 'Das ist egal'], correct: 1, why: 'Beim Fahren erwärmt sich die Luft und der Druck steigt. Die Herstellerangaben gelten für kalte Reifen.' },
  { id: 'belt', symbol: 'zahnriemen', question: 'Was droht bei vielen Motoren, wenn der Zahnriemen reißt?', answers: ['Ein schwerer Motorschaden', 'Nur ein lautes Quietschen', 'Die Klimaanlage fällt aus'], correct: 0, why: 'Ventile und Kolben laufen dann nicht mehr im Takt und können zusammenstoßen.' },
  { id: 'recup', symbol: 'laden', question: 'Was bedeutet Rekuperation beim E-Auto?', answers: ['Schnelles Laden', 'Energie beim Bremsen zurückgewinnen', 'Die Batterie vorwärmen'], correct: 1, why: 'Der Motor arbeitet beim Verzögern als Generator und lädt die Batterie.' },
  { id: 'brake-fluid', symbol: 'bremsfluessigkeit', question: 'Warum muss Bremsflüssigkeit regelmäßig gewechselt werden?', answers: ['Sie nimmt mit der Zeit Wasser auf', 'Sie wird zu dickflüssig', 'Sie verbrennt'], correct: 0, why: 'Wasser senkt den Siedepunkt. Bei starkem Bremsen können sich Dampfblasen bilden und das Pedal geht ins Leere.' },
  { id: 'aqua', symbol: 'regen', question: 'Das Auto schwimmt auf nasser Straße auf. Was ist richtig?', answers: ['Kräftig bremsen und gegenlenken', 'Gas geben', 'Vom Gas gehen und das Lenkrad ruhig halten'], correct: 2, why: 'Ohne Bodenkontakt wirkt keine Lenkbewegung. Greifen die Reifen wieder, wäre ein Einschlag gefährlich.' },
  { id: 'vin', symbol: 'typenschild', question: 'Wie viele Stellen hat eine Fahrgestellnummer bei heutigen Autos?', answers: ['11', '17', '21'], correct: 1, why: 'Es sind 17 Stellen. Die Buchstaben I, O und Q fehlen, weil man sie mit 1 und 0 verwechselt.' },
  { id: 'lane', symbol: 'autobahn', question: 'Wo bildet man auf einer dreispurigen Autobahn die Rettungsgasse?', answers: ['Zwischen der linken und der mittleren Spur', 'Zwischen der mittleren und der rechten Spur', 'Auf dem Standstreifen'], correct: 0, why: 'Immer zwischen dem äußerst linken und dem Streifen direkt rechts daneben.' },
  { id: 'turbo', symbol: 'turbolader', question: 'Was treibt einen Abgasturbolader an?', answers: ['Der Keilriemen', 'Der Abgasstrom', 'Die Lichtmaschine'], correct: 1, why: 'Das Abgas dreht eine Turbine, die auf der anderen Seite Luft in den Motor drückt.' },
  { id: 'dpf', symbol: 'auspuff', question: 'Was setzt einem Diesel-Partikelfilter besonders zu?', answers: ['Viele Kurzstrecken', 'Lange Autobahnfahrten', 'Regen'], correct: 0, why: 'Um den Ruß zu verbrennen, muss der Filter heiß werden. Auf kurzen Wegen gelingt das kaum.' },
  { id: 'winter', symbol: 'reifen', question: 'Woran erkennt man einen vollwertigen Winterreifen?', answers: ['Am Schriftzug „Winter“', 'Am Bergsymbol mit Schneeflocke', 'An der blauen Ventilkappe'], correct: 1, why: 'Das Symbol zeigt einen Berg mit Schneeflocke. Nur „M+S“ genügt in Deutschland nicht mehr.' },
  { id: 'speed', symbol: 'tacho', question: 'Der Buchstabe „H“ am Ende der Reifengröße steht für …', answers: ['Hochdruck', 'Hinterachse', 'höchstens 210 km/h'], correct: 2, why: 'Der letzte Buchstabe ist der Geschwindigkeitsindex. V steht zum Beispiel für 240 km/h.' },
  { id: 'esp', symbol: 'autobahn', question: 'Was macht ESP, wenn das Auto ins Schleudern gerät?', answers: ['Es bremst einzelne Räder gezielt ab', 'Es lenkt selbstständig um', 'Es schaltet den Motor aus'], correct: 0, why: 'Das Abbremsen einzelner Räder dreht das Auto zurück in die gewünschte Richtung.' },
]

export const ROUND_SIZE = 5

/** Jeden Tag eine andere, für alle gleiche Runde; nach vier Tagen beginnt sie von vorn */
export function roundFor(date: Date): QuizQuestion[] {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
  const start = ((day * ROUND_SIZE) % QUIZ.length)
  return Array.from({ length: ROUND_SIZE }, (_, i) => QUIZ[(start + i) % QUIZ.length])
}
