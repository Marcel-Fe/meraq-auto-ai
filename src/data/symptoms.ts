import type { Vehicle } from '../types'
import { vehicleTraits, type VehicleTraits } from '../lib/vehicleProfile'
import { manualZonesFor } from './manual'
import { guidesFor } from './guides'
import { repairJobsFor } from './parts'

/**
 * Vom Bemerkten zum Bauteil: allgemeines Werkstattwissen, bewusst fahrzeugübergreifend
 * und ohne Teilenummern. Bei Bremse, Lenkung, Airbag und Reifen steht immer der Rat zur Werkstatt.
 *
 * `spot` verweist auf das Handbuch, `jobId` auf eine Reparatur, `guideId` auf eine Anleitung.
 * Was das Fahrzeug nicht hat, fällt in `symptomsFor()` heraus.
 */

export type SymptomGroup = 'start' | 'light' | 'brake' | 'drive' | 'noise' | 'fluid' | 'smell'
export type Urgency = 'stop' | 'soon' | 'watch'

type Requires = (t: VehicleTraits, v: Vehicle) => boolean

export interface Cause {
  label: string
  /** Woran man genau diese Ursache erkennt */
  sign: string
  spot?: string
  jobId?: string
  guideId?: string
  requires?: Requires
}

export interface Symptom {
  id: string
  group: SymptomGroup
  title: string
  urgency: Urgency
  /** Was jetzt zu tun ist, vor jeder Ursachensuche */
  advice: string
  /** Gefahrlos selbst zu prüfen */
  checks: (string | { text: string; requires: Requires })[]
  /** Die häufigste zuerst */
  causes: Cause[]
  /** Sicherheitsrelevant: Reparatur gehört in die Werkstatt */
  safety?: boolean
  requires?: Requires
}

export const SYMPTOM_GROUPS = [
  { id: 'start', label: 'Startet nicht', symbol: 'batterie' },
  { id: 'light', label: 'Warnleuchte', symbol: 'warndreieck' },
  { id: 'brake', label: 'Bremse', symbol: 'bremse' },
  { id: 'drive', label: 'Fährt komisch', symbol: 'reifen' },
  { id: 'noise', label: 'Geräusch', symbol: 'motor' },
  { id: 'fluid', label: 'Etwas läuft aus', symbol: 'oel' },
  { id: 'smell', label: 'Rauch oder Geruch', symbol: 'auspuff' },
] as const satisfies readonly { id: SymptomGroup; label: string; symbol: string }[]

const engine: Requires = (t) => t.hasCombustionEngine
const fourWheels: Requires = (t) => t.wheelCount > 2
const plugsIn: Requires = (_, v) => v.fuel === 'Elektro' || v.fuel === 'Plug-in-Hybrid'

const SYMPTOMS: Symptom[] = [
  {
    id: 'dead',
    group: 'start',
    title: 'Es klackt nur oder bleibt ganz still',
    urgency: 'watch',
    advice: 'Versuche es höchstens drei Mal kurz. Dauerndes Starten macht eine schwache Batterie ganz leer.',
    checks: [
      'Leuchtet das Innenlicht hell? Ist es dunkel oder flackert es, liegt es fast immer an der Batterie.',
      'Automatik auf P, sonst Kupplung ganz treten und noch einmal starten.',
      'Sitzen beide Klemmen an der Batterie fest? Nur schauen, nichts abziehen.',
    ],
    causes: [
      { label: 'Starterbatterie leer oder alt', sign: 'Licht wird schwach, oft nach Kälte oder langer Standzeit.', spot: 'battery', jobId: 'battery', guideId: 'jump-start' },
      { label: 'Anlasser defekt', sign: 'Licht bleibt hell, aber es klackt nur einmal.', jobId: 'starter', requires: engine },
      { label: 'Schlüssel wird nicht erkannt', sign: 'Eine Schlüssel-Leuchte blinkt. Ersatzschlüssel probieren.' },
    ],
  },
  {
    id: 'cranks',
    group: 'start',
    title: 'Der Anlasser dreht, der Motor springt nicht an',
    urgency: 'watch',
    advice: 'Zwischen den Versuchen eine halbe Minute warten, damit der Anlasser abkühlt.',
    checks: ['Ist wirklich noch Kraftstoff im Tank? Die Anzeige kann sich irren.', 'Leuchtet nach dem Einschalten eine Wegfahrsperre-Leuchte?', 'Riecht es stark nach Kraftstoff? Dann ein paar Minuten warten und nicht weiter starten.'],
    causes: [
      { label: 'Kein Kraftstoff kommt an', sign: 'Der Tank ist fast leer oder die Pumpe summt beim Einschalten nicht.' },
      { label: 'Zündkerzen verschlissen', sign: 'Der Motor lief vorher schon unrund oder schüttelte sich.', jobId: 'spark-plugs', guideId: 'spark-plugs', requires: (t) => t.hasSparkPlugs },
      { label: 'Glühkerzen defekt', sign: 'Vor allem bei Kälte, und beim ersten Start raucht es.', jobId: 'glow-plugs', requires: (t) => t.hasDiesel },
      { label: 'Sicherung durchgebrannt', sign: 'Auch anderes geht nicht, etwa Radio oder Anzeigen.', spot: 'fuse-box' },
    ],
    requires: engine,
  },
  {
    id: 'no-charge',
    group: 'start',
    title: 'Das Auto lädt nicht',
    urgency: 'watch',
    advice: 'Stecker nie mit Gewalt ziehen oder drücken. An orangefarbenen Kabeln nichts anfassen.',
    checks: ['Eine andere Ladestation oder ein anderes Kabel probieren.', 'Ist eine Abfahrtszeit eingestellt? Dann lädt das Auto absichtlich später.', 'Liegt Schmutz oder Eis im Ladeanschluss? Nur anschauen.'],
    causes: [
      { label: 'Ladestation oder Kabel', sign: 'An einer anderen Station lädt es normal.' },
      { label: 'Ladeanschluss am Auto', sign: 'Der Stecker rastet nicht ein oder wird sehr warm.', spot: 'charging-port' },
      { label: 'Hochvoltbatterie meldet einen Fehler', sign: 'Im Display steht eine Warnung zum Antrieb.', spot: 'hv-battery', jobId: 'hv-battery-check' },
    ],
    requires: plugsIn,
  },
  {
    id: 'oil-light',
    group: 'light',
    title: 'Rote Ölkanne',
    urgency: 'stop',
    advice: 'Sicher anhalten und Motor sofort aus. Ohne Öldruck kann er in wenigen Minuten kaputtgehen.',
    checks: ['Zehn Minuten warten, dann auf ebenem Boden den Ölstand prüfen.', 'Zu niedrig? Passendes Öl bis zwischen die beiden Markierungen nachfüllen.', 'Leuchtet sie danach weiter, nicht fahren, sondern abschleppen lassen.'],
    causes: [
      { label: 'Zu wenig Öl', sign: 'Der Stand liegt unter der unteren Markierung.', spot: 'oil-cap', jobId: 'oil-service' },
      { label: 'Undichtigkeit am Ölfilter', sign: 'Dunkle Flecken unter dem Motor.', spot: 'oil-filter-housing', jobId: 'oil-service' },
      { label: 'Ölpumpe oder Druckschalter', sign: 'Der Ölstand stimmt, die Leuchte bleibt an.' },
    ],
    requires: (t) => t.hasEngineOil,
  },
  {
    id: 'hot',
    group: 'light',
    title: 'Motor wird zu heiß',
    urgency: 'stop',
    advice: 'Anhalten, Motor aus und mindestens 30 Minuten warten. Den Kühlerdeckel nie heiß öffnen: Verbrühungsgefahr.',
    checks: [{ text: 'Bis Du halten kannst: Heizung ganz warm stellen, das zieht Wärme aus dem Motor.', requires: fourWheels }, 'Kalt den Stand am Ausgleichsbehälter ablesen.', 'Ist eine Pfütze unter dem Auto?'],
    causes: [
      { label: 'Kühlmittel fehlt', sign: 'Der Stand liegt unter der MIN-Marke.', spot: 'coolant-tank', guideId: 'coolant' },
      { label: 'Riemen oder Wasserpumpe', sign: 'Vorher hat es gequietscht oder gemahlen.', spot: 'belt', jobId: 'timing-belt', requires: fourWheels },
      { label: 'Thermostat oder Lüfter', sign: 'Wird nur im Stau heiß (Lüfter) oder ganz schnell nach dem Start (Thermostat).', spot: 'coolant-tank' },
    ],
    requires: (t) => t.hasCoolant && t.hasCombustionEngine,
  },
  {
    id: 'engine-light',
    group: 'light',
    title: 'Gelbe Motorleuchte',
    urgency: 'soon',
    advice: 'Leuchtet sie dauerhaft, fahr bald in die Werkstatt. Blinkt sie, sofort Gas wegnehmen und möglichst nicht weiterfahren.',
    checks: ['Läuft der Motor ruhig oder schüttelt er sich?', 'Sitzt der Tankdeckel richtig fest?', 'Fehlercode auslesen lassen und in der App unter Diagnose eintragen.'],
    causes: [
      { label: 'Abgasmessung (Lambdasonde)', sign: 'Das Auto fährt fast normal, braucht aber mehr.', spot: 'exhaust', jobId: 'lambda', requires: (t) => t.hasCatalyst },
      { label: 'Zündkerze oder Zündspule', sign: 'Der Motor schüttelt sich, die Leuchte blinkt.', jobId: 'spark-plugs', guideId: 'spark-plugs', requires: (t) => t.hasSparkPlugs },
      { label: 'AGR-Ventil verrußt', sign: 'Ruckeln bei wenig Gas, viel Kurzstrecke.', spot: 'turbo', jobId: 'egr', requires: (t) => t.hasDiesel },
      { label: 'Partikelfilter voll', sign: 'Viel Kurzstrecke, weniger Kraft.', spot: 'exhaust', jobId: 'dpf-clean', requires: (t) => t.hasDiesel && t.hasParticulateFilter },
      { label: 'Motor zieht falsche Luft', sign: 'Der Leerlauf schwankt.', spot: 'air-filter-box', jobId: 'air-filter', guideId: 'air-filter' },
    ],
    requires: engine,
  },
  {
    id: 'charge-light',
    group: 'light',
    title: 'Rotes Batterie-Symbol beim Fahren',
    urgency: 'soon',
    advice: 'Die Batterie wird nicht mehr geladen. Schalte aus, was Du nicht brauchst, und fahr auf dem kürzesten Weg in die Werkstatt, Motor dabei nicht abstellen. Wird der Motor heiß, sofort anhalten.',
    checks: ['Wird das Licht schwächer? Dann bleibt nur noch wenig Zeit.', 'Hat es vorher gequietscht? Das spricht für den Riemen.'],
    causes: [
      { label: 'Lichtmaschine defekt', sign: 'Licht wird beim Gasgeben heller und wieder dunkler.', spot: 'belt', jobId: 'alternator' },
      { label: 'Keilrippenriemen gerissen', sign: 'Oft geht gleichzeitig die Lenkung schwer.', spot: 'belt', requires: fourWheels },
    ],
    requires: engine,
  },
  {
    id: 'brake-light',
    group: 'light',
    title: 'Rote Bremsleuchte',
    urgency: 'stop',
    advice: 'Vorsichtig anhalten. Bleibt die Leuchte an, nicht weiterfahren.',
    checks: [{ text: 'Ist die Handbremse ganz gelöst?', requires: fourWheels }, 'Nur ablesen: Steht die Bremsflüssigkeit unter MIN?', 'Fühlt sich das Pedal weich an? Dann abschleppen lassen.'],
    causes: [
      { label: 'Bremsflüssigkeit zu niedrig', sign: 'Der Stand liegt unter MIN. Oft sind dann die Beläge am Ende.', spot: 'brake-fluid', jobId: 'brake-fluid' },
      { label: 'Bremsbeläge abgefahren', sign: 'Es quietscht oder schleift beim Bremsen.', spot: 'brake-disc', jobId: 'brake-pads-front' },
      { label: 'Leck in der Bremse', sign: 'Feuchte Stellen an einem Rad, das Pedal gibt nach.', spot: 'brake-disc' },
    ],
    safety: true,
  },
  {
    id: 'abs-light',
    group: 'light',
    title: 'Gelbe ABS- oder ESP-Leuchte',
    urgency: 'soon',
    advice: 'Die normale Bremse geht meist noch, aber die Räder können beim starken Bremsen blockieren. Mehr Abstand, bald in die Werkstatt.',
    checks: ['Einmal ausschalten und neu starten: Kommt sie wieder?', 'Leuchtet auch die rote Bremsleuchte? Dann nicht weiterfahren.'],
    causes: [
      { label: 'Raddrehzahlsensor verschmutzt oder defekt', sign: 'Kommt oft nach Regen, Salz oder Radwechsel.', spot: 'wheel-sensor' },
      { label: 'Sicherung oder Steckverbindung', sign: 'Mehrere Leuchten gehen gleichzeitig an.', spot: 'fuse-box' },
    ],
    safety: true,
  },
  {
    id: 'airbag-light',
    group: 'light',
    title: 'Airbag-Leuchte',
    urgency: 'soon',
    advice: 'Airbag und Gurtstraffer lösen bei einem Unfall vielleicht nicht aus. Nichts selbst abstecken, das kann den Airbag zünden.',
    checks: ['Liegt etwas auf dem Beifahrersitz, das ihn verwirren kann?', 'Wurde zuletzt der Sitz verschoben oder ausgebaut? Sag das der Werkstatt.'],
    causes: [
      { label: 'Stecker unter dem Sitz', sign: 'Die Leuchte kam nach dem Verschieben des Sitzes.', spot: 'seatbelt' },
      { label: 'Gurtstraffer oder Airbag', sign: 'Die Leuchte bleibt immer an.', spot: 'seatbelt' },
    ],
    safety: true,
    requires: fourWheels,
  },
  {
    id: 'tire-light',
    group: 'light',
    title: 'Reifendruck-Leuchte',
    urgency: 'soon',
    advice: 'Langsam bis zur nächsten Tankstelle und Druck prüfen. Ist ein Reifen sichtbar platt, nicht weiterfahren.',
    checks: ['Alle Reifen anschauen: Steckt ein Nagel oder eine Schraube drin? Stecken lassen.', 'Druck bei kalten Reifen messen. Der richtige Wert steht im Bordbuch, beim Auto auch in der Tür oder im Tankdeckel.', 'Danach die Anzeige im Auto zurücksetzen.'],
    causes: [
      { label: 'Zu wenig Druck', sign: 'Alle Reifen etwas niedrig, oft beim ersten Frost.', spot: 'tire' },
      { label: 'Schleichender Plattfuß', sign: 'Immer derselbe Reifen verliert Luft.', spot: 'tire' },
    ],
    safety: true,
  },
  {
    id: 'brake-squeal',
    group: 'brake',
    title: 'Quietscht beim Bremsen',
    urgency: 'soon',
    advice: 'Nur nach Regen oder am Morgen? Das ist Flugrost und nach ein paar Bremsungen weg. Bleibt es, bald prüfen lassen.',
    checks: ['Durch die Felge schauen: Ist die Scheibe glatt oder hat sie tiefe Rillen?', 'Quietscht es bei jedem Bremsen oder nur bei den ersten?'],
    causes: [
      { label: 'Bremsbeläge fast abgefahren', sign: 'Quietscht bei jedem Bremsen, erst leise, dann lauter.', spot: 'brake-disc', jobId: 'brake-pads-front', guideId: 'brake-pads-front' },
      { label: 'Schmutz oder Flugrost', sign: 'Nach ein paar kräftigen Bremsungen ist Ruhe.', spot: 'brake-disc' },
    ],
    safety: true,
  },
  {
    id: 'brake-grind',
    group: 'brake',
    title: 'Schleift oder kratzt metallisch',
    urgency: 'stop',
    advice: 'Hier reibt wahrscheinlich Metall auf Metall. Nicht weiterfahren, der Bremsweg wird deutlich länger.',
    checks: ['Durch die Felge schauen: Tiefe Rillen bestätigen den Verdacht.', 'Ist ein Rad viel heißer als die anderen? Nur mit Abstand fühlen, nicht anfassen.'],
    causes: [
      { label: 'Beläge ganz weg, Scheibe beschädigt', sign: 'Kratzt bei jedem Bremsen.', spot: 'brake-disc', jobId: 'brake-full-front' },
      { label: 'Steinchen hinter dem Blech', sign: 'Kratzt auch ohne Bremsen und plötzlich, oft nach Schotter.', spot: 'brake-disc' },
    ],
    safety: true,
  },
  {
    id: 'brake-soft',
    group: 'brake',
    title: 'Bremse ist weich oder lässt sich durchtreten',
    urgency: 'stop',
    advice: 'Nicht weiterfahren. Unterwegs mehrmals schnell pumpen, herunterschalten und ausrollen lassen.',
    checks: ['Nur ablesen: Ist die Bremsflüssigkeit unter MIN?', 'Ist eine Radinnenseite nass?'],
    causes: [
      { label: 'Leck im Bremssystem', sign: 'Der Stand sinkt, ein Rad ist innen nass.', spot: 'brake-fluid' },
      { label: 'Alte Flüssigkeit oder Luft im System', sign: 'Wird nach langem Bergabfahren weich.', spot: 'brake-fluid', jobId: 'brake-fluid' },
    ],
    safety: true,
  },
  {
    id: 'brake-shake',
    group: 'brake',
    title: 'Zittert beim Bremsen',
    urgency: 'soon',
    advice: 'Mehr Abstand halten und in den nächsten Tagen prüfen lassen.',
    checks: ['Zittert es nur beim Bremsen? Dann ist es die Bremse. Auch ohne Bremsen? Dann eher ein Rad.'],
    causes: [
      { label: 'Bremsscheiben ungleichmäßig', sign: 'Zittert vor allem aus hohem Tempo.', spot: 'brake-disc', jobId: 'brake-full-front' },
      { label: 'Fahrwerksgelenk ausgeschlagen', sign: 'Es klappert zusätzlich auf schlechter Straße.', spot: 'shock' },
    ],
    safety: true,
  },
  {
    id: 'pulls',
    group: 'drive',
    title: 'Zieht zu einer Seite',
    urgency: 'soon',
    advice: 'Beide Hände ans Lenkrad, langsam fahren. Zieht es stark oder ganz plötzlich, anhalten.',
    checks: ['Reifendruck links und rechts vergleichen.', 'Bist Du zuletzt gegen einen Bordstein gefahren?', 'Ist ein Rad nach der Fahrt viel wärmer als das andere?'],
    causes: [
      { label: 'Ungleicher Reifendruck', sign: 'Es zieht zur Seite mit weniger Luft.', spot: 'tire' },
      { label: 'Spur verstellt', sign: 'Das Lenkrad steht schief, Reifen sind einseitig abgefahren.', spot: 'tire', jobId: 'wheel-alignment' },
      { label: 'Bremse hängt fest', sign: 'Ein Rad wird heiß und riecht.', spot: 'brake-disc' },
    ],
    safety: true,
    requires: fourWheels,
  },
  {
    id: 'vibrates',
    group: 'drive',
    title: 'Vibriert bei höherem Tempo',
    urgency: 'soon',
    advice: 'Wurden gerade Räder gewechselt? Dann sofort anhalten und die Radschrauben prüfen lassen, sie könnten lose sein.',
    checks: ['Reifen anschauen: Beulen, Risse, etwas Festgeklebtes?', 'Ab welchem Tempo fängt es an? Merken für die Werkstatt.'],
    causes: [
      { label: 'Räder nicht ausgewuchtet', sign: 'Beginnt bei einem bestimmten Tempo, meist um 100 km/h.', spot: 'tire' },
      { label: 'Reifen beschädigt', sign: 'Beule an der Seite oder ungleich abgefahren.', spot: 'tire' },
      { label: 'Stoßdämpfer verschlissen', sign: 'Das Fahrzeug schwingt nach Bodenwellen nach.', spot: 'shock', jobId: 'shocks-rear' },
    ],
    safety: true,
  },
  {
    id: 'weak',
    group: 'drive',
    title: 'Hat keine Kraft mehr',
    urgency: 'soon',
    advice: 'Das kann der Notlauf sein, mit dem sich der Motor selbst schützt. Ruhig fahren, nicht überholen.',
    checks: ['Leuchtet eine Motorleuchte? Dann Fehlercode auslesen lassen.', 'Anhalten, ausschalten, eine Minute warten und neu starten.'],
    causes: [
      { label: 'Luftfilter zugesetzt', sign: 'Wurde langsam immer schwächer.', spot: 'air-filter-box', jobId: 'air-filter', guideId: 'air-filter' },
      { label: 'Ladeschlauch oder Turbolader', sign: 'Plötzlich schwach, es pfeift oder zischt. Nur bei Motoren mit Turbo.', spot: 'turbo', jobId: 'turbo', requires: fourWheels },
      { label: 'Partikelfilter voll', sign: 'Viel Kurzstrecke in letzter Zeit.', spot: 'exhaust', jobId: 'dpf-clean', requires: (t) => t.hasDiesel && t.hasParticulateFilter },
      { label: 'Zündkerzen verschlissen', sign: 'Der Motor ruckelt beim Gasgeben.', jobId: 'spark-plugs', guideId: 'spark-plugs', requires: (t) => t.hasSparkPlugs },
    ],
    requires: engine,
  },
  {
    id: 'clutch',
    group: 'drive',
    title: 'Motor dreht hoch, aber es geht nicht vorwärts',
    urgency: 'soon',
    advice: 'Sanft anfahren und wenig Gas geben. Wer weiterfährt, bis nichts mehr greift, bleibt liegen.',
    checks: ['Riecht es verbrannt, wenn es passiert?', 'Greift die Kupplung erst ganz oben?'],
    causes: [{ label: 'Kupplung verschlissen', sign: 'Vor allem im hohen Gang beim Beschleunigen.', jobId: 'clutch' }],
    requires: (t) => t.hasManualClutch,
  },
  {
    id: 'bumps',
    group: 'noise',
    title: 'Poltert über Bodenwellen',
    urgency: 'soon',
    advice: 'Langsam fahren und bald prüfen lassen. Defekte Dämpfer verlängern den Bremsweg.',
    checks: ['Klappert vielleicht nur Gepäck? Erst ausräumen, dann noch einmal fahren.', 'Ist ein Reifen einseitig abgefahren?'],
    causes: [
      { label: 'Stoßdämpfer oder Lager', sign: 'Das Fahrzeug schaukelt nach.', spot: 'shock', jobId: 'shocks-rear' },
      { label: 'Gelenk oder Stange am Fahrwerk', sign: 'Klackert bei langsamer Fahrt über Kopfsteinpflaster.', spot: 'shock' },
    ],
    safety: true,
  },
  {
    id: 'belt-squeal',
    group: 'noise',
    title: 'Quietscht vorne beim Start',
    urgency: 'soon',
    advice: 'Nicht an den laufenden Motor fassen. Reißt der Riemen, lädt die Batterie nicht mehr und der Motor kann überhitzen.',
    checks: ['Ist es nach einer Minute weg? Dann ist der Riemen oft nur feucht oder alt.', 'Bei ausgeschaltetem Motor schauen: Risse oder Fransen am Riemen?'],
    causes: [{ label: 'Keilrippenriemen alt oder locker', sign: 'Am lautesten bei Kälte und Nässe.', spot: 'belt' }],
    requires: (t) => t.hasCombustionEngine && t.wheelCount > 2,
  },
  {
    id: 'hum',
    group: 'noise',
    title: 'Brummt lauter, je schneller ich fahre',
    urgency: 'soon',
    advice: 'Bald prüfen lassen. Ein defektes Radlager kann im schlimmsten Fall das Rad blockieren.',
    checks: ['Ändert sich der Ton in Kurven? Das spricht für ein Radlager.', 'Sind die Reifen ungleich abgefahren? Auch das brummt.'],
    causes: [
      { label: 'Radlager verschlissen', sign: 'In Kurven auf einer Seite lauter.', spot: 'wheel-sensor' },
      { label: 'Reifen ungleich abgefahren', sign: 'Der Ton ändert sich auf anderem Straßenbelag.', spot: 'tire' },
    ],
    safety: true,
  },
  {
    id: 'loud-exhaust',
    group: 'noise',
    title: 'Auspuff ist plötzlich laut',
    urgency: 'soon',
    advice: 'Fenster auf und nur kurz fahren: Abgase können in den Innenraum ziehen. Hängt etwas herunter, anhalten.',
    checks: ['Von außen schauen: Hängt oder klappert ein Rohr? Nicht anfassen, es ist heiß.'],
    causes: [{ label: 'Loch oder lose Verbindung am Auspuff', sign: 'Dröhnt beim Gasgeben.', spot: 'exhaust' }],
    requires: engine,
  },
  {
    id: 'chain-noise',
    group: 'noise',
    title: 'Kette rasselt',
    urgency: 'soon',
    advice: 'Vor der nächsten Tour Spannung prüfen. Eine abspringende Kette kann das Hinterrad blockieren.',
    checks: ['Motor aus: Lässt sich die Kette mehr bewegen, als im Handbuch steht?', 'Ist sie trocken oder rostig?'],
    causes: [{ label: 'Kette zu locker oder verschlissen', sign: 'Rasselt beim Gaswegnehmen.', spot: 'chain', jobId: 'chain-kit', guideId: 'chain' }],
    safety: true,
    requires: (t) => t.hasChainDrive,
  },
  {
    id: 'puddle',
    group: 'fluid',
    title: 'Pfütze unter dem Fahrzeug',
    urgency: 'soon',
    advice: 'Ein Stück helle Pappe darunterlegen: Die Farbe verrät, was es ist. Ist es in der Nähe eines Rads ölig und fast klar, nicht weiterfahren – das kann Bremsflüssigkeit sein.',
    checks: [{ text: 'Klar und geruchlos im Sommer: Wasser aus der Klimaanlage, alles gut.', requires: fourWheels }, 'Farbig und süßlich: Kühlmittel.', 'Braun bis schwarz und schmierig: Öl.', 'Riecht es nach Kraftstoff: Abstand halten, nicht starten, keine Zigarette.'],
    causes: [
      { label: 'Motoröl', sign: 'Braun bis schwarz, schmierig, unter dem Motor.', spot: 'oil-filter-housing', jobId: 'oil-service', requires: (t) => t.hasEngineOil },
      { label: 'Kühlmittel', sign: 'Grün, rosa oder blau, riecht süßlich.', spot: 'coolant-tank', guideId: 'coolant', requires: (t) => t.hasCoolant },
      { label: 'Bremsflüssigkeit', sign: 'Fast klar bis gelblich, ölig, nahe am Rad.', spot: 'brake-fluid' },
      { label: 'Wasser der Klimaanlage', sign: 'Klar, ohne Geruch, nur bei Wärme.', spot: 'ac-vent', requires: (t) => t.hasAirConditioning },
    ],
    safety: true,
  },
  {
    id: 'coolant-loss',
    group: 'fluid',
    title: 'Muss ständig Kühlmittel nachfüllen',
    urgency: 'soon',
    advice: 'Der Kreislauf ist dicht gebaut, Verlust heißt fast immer Leck. Nur bei kaltem Motor öffnen.',
    checks: ['Weiße Ränder an Schläuchen oder Behälter?', 'Dauerhaft weißer Rauch aus dem Auspuff, auch bei warmem Motor?'],
    causes: [
      { label: 'Behälter, Deckel oder Schlauch undicht', sign: 'Feuchte Stelle oder Ränder zu sehen.', spot: 'coolant-tank', jobId: 'coolant-flush' },
      { label: 'Zylinderkopfdichtung', sign: 'Weißer Rauch und nichts Feuchtes außen.' },
    ],
    requires: (t) => t.hasCoolant && t.hasCombustionEngine,
  },
  {
    id: 'smoke',
    group: 'smell',
    title: 'Farbiger Rauch aus dem Auspuff',
    urgency: 'soon',
    advice: 'Dünner weißer Dampf bei Kälte ist normal. Dicker Rauch, der bleibt: bald in die Werkstatt.',
    checks: ['Welche Farbe hat er bei warmem Motor?', 'Ölstand und Kühlmittelstand prüfen.'],
    causes: [
      { label: 'Blau: Der Motor verbrennt Öl', sign: 'Der Ölstand sinkt.', spot: 'oil-cap' },
      { label: 'Weiß und dick: Kühlmittel', sign: 'Der Kühlmittelstand sinkt, es riecht süßlich.', spot: 'coolant-tank', requires: (t) => t.hasCoolant },
      { label: 'Schwarz: zu wenig Luft', sign: 'Mehr Verbrauch, weniger Kraft.', spot: 'air-filter-box', jobId: 'air-filter', guideId: 'air-filter' },
    ],
    requires: engine,
  },
  {
    id: 'fuel-smell',
    group: 'smell',
    title: 'Es riecht nach Kraftstoff',
    urgency: 'stop',
    advice: 'Anhalten, Motor aus, alle aussteigen und Abstand halten. Nicht rauchen, nicht neu starten, abschleppen lassen.',
    checks: ['Hast Du gerade getankt und etwas verschüttet? Dann ist der Geruch nach kurzer Zeit weg.', 'Ist der Tankdeckel zu?'],
    causes: [{ label: 'Kraftstoffleitung undicht', sign: 'Der Geruch wird bei laufendem Motor stärker.' }],
    requires: engine,
  },
  {
    id: 'burning',
    group: 'smell',
    title: 'Es riecht verbrannt',
    urgency: 'stop',
    advice: 'Anhalten und Motor aus. Siehst Du Rauch oder Flammen: alle raus, Abstand halten, 112 rufen. Motorhaube zulassen.',
    checks: ['Riecht es an einem Rad? Nach einer langen Bergabfahrt kann die Bremse heiß sein.', 'Riecht es nach Plastik? Zündung aus lassen.'],
    causes: [
      { label: 'Bremse überhitzt oder hängt', sign: 'Ein Rad ist viel heißer als die anderen.', spot: 'brake-disc' },
      { label: 'Kabel oder Sicherung', sign: 'Riecht nach Plastik, etwas Elektrisches fällt aus.', spot: 'fuse-box' },
      { label: 'Kupplung', sign: 'Nach dem Anfahren am Berg.', jobId: 'clutch', requires: (t) => t.hasManualClutch },
    ],
    safety: true,
  },
  {
    id: 'ac-smell',
    group: 'smell',
    title: 'Lüftung riecht muffig oder kühlt nicht',
    urgency: 'watch',
    advice: 'Kein Grund zur Eile, aber unangenehm. Fang mit dem Filter an, das ist das Günstigste.',
    checks: ['Klima fünf Minuten vor dem Ziel ausschalten und nur lüften: Das trocknet die Anlage.', 'Wann wurde der Innenraumfilter zuletzt gewechselt?'],
    causes: [
      { label: 'Innenraumfilter alt', sign: 'Muffig, die Scheiben beschlagen leicht.', spot: 'cabin-filter', jobId: 'cabin-filter', guideId: 'cabin-filter' },
      { label: 'Kältemittel fehlt', sign: 'Es kommt nur noch lauwarme Luft.', spot: 'ac-vent', jobId: 'ac-service' },
    ],
    requires: (t) => t.hasAirConditioning,
  },
]

/** Auf ein Fahrzeug zugeschnitten: nur noch passende Prüfschritte als Text */
export type FittingSymptom = Omit<Symptom, 'checks'> & { checks: string[] }

/** Was an diesem Fahrzeug vorkommen kann. Verweise auf Teile, die es nicht hat, fallen weg */
export function symptomsFor(vehicle: Vehicle): FittingSymptom[] {
  const traits = vehicleTraits(vehicle)
  const fits = (r?: Requires) => !r || r(traits, vehicle)
  const spots = new Set(manualZonesFor(vehicle).flatMap((z) => z.hotspots.map((h) => h.id)))
  const jobs = new Set(repairJobsFor(vehicle).map((j) => j.id))
  const guides = new Set(guidesFor(vehicle).map((g) => g.id))
  const known = (id: string | undefined, set: Set<string>) => (id && set.has(id) ? id : undefined)
  return SYMPTOMS.filter((s) => fits(s.requires))
    .map((s) => ({
      ...s,
      checks: s.checks.flatMap((c) => (typeof c === 'string' ? [c] : fits(c.requires) ? [c.text] : [])),
      causes: s.causes
        .filter((c) => fits(c.requires))
        .map((c) => ({ ...c, spot: known(c.spot, spots), jobId: known(c.jobId, jobs), guideId: known(c.guideId, guides) })),
    }))
    .filter((s) => s.causes.length > 0)
}
