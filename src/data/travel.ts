import type { PhotoId } from './photos'
import type { Vehicle } from '../types'
import { vehicleTraits } from '../lib/vehicleProfile'

export interface CheckItem {
  id: string
  label: string
  group: 'Fahrzeug' | 'Papiere' | 'An Bord'
}

type Traits = ReturnType<typeof vehicleTraits>

const ITEMS: (CheckItem & { requires?: (t: Traits, v: Vehicle) => boolean })[] = [
  { id: 'tires', group: 'Fahrzeug', label: 'Reifendruck für die Beladung angepasst' },
  { id: 'tread', group: 'Fahrzeug', label: 'Reifen auf Profil und Schäden geprüft' },
  { id: 'oil', group: 'Fahrzeug', label: 'Ölstand geprüft', requires: (t) => t.hasEngineOil },
  { id: 'chain', group: 'Fahrzeug', label: 'Kette gespannt und geschmiert', requires: (t) => t.hasChainDrive },
  { id: 'cable', group: 'Fahrzeug', label: 'Ladekabel und Ladekarte eingepackt', requires: (_, v) => v.fuel === 'Elektro' || v.fuel === 'Plug-in-Hybrid' },
  { id: 'lights', group: 'Fahrzeug', label: 'Beleuchtung rundum geprüft' },
  { id: 'wipers', group: 'Fahrzeug', label: 'Scheibenwischer und Wischwasser geprüft', requires: (_, v) => v.kind !== 'motorcycle' },
  { id: 'gas', group: 'Fahrzeug', label: 'Gasanlage geprüft und Flaschen gesichert', requires: (_, v) => v.kind === 'camper' },
  { id: 'water', group: 'Fahrzeug', label: 'Frischwasser voll, Abwasser leer', requires: (_, v) => v.kind === 'camper' },
  { id: 'licence', group: 'Papiere', label: 'Führerschein und Fahrzeugschein' },
  { id: 'id', group: 'Papiere', label: 'Ausweise auf Gültigkeit geprüft' },
  { id: 'insurance', group: 'Papiere', label: 'Versicherungskarte und Notrufnummer' },
  { id: 'toll', group: 'Papiere', label: 'Maut und Vignetten für jedes Land der Strecke geklärt' },
  { id: 'rules', group: 'Papiere', label: 'Umweltzonen und Pflichtausrüstung am Ziel geklärt' },
  { id: 'vest', group: 'An Bord', label: 'Warnwesten griffbereit' },
  { id: 'triangle', group: 'An Bord', label: 'Warndreieck und Verbandkasten', requires: (_, v) => v.kind !== 'motorcycle' },
  { id: 'phone', group: 'An Bord', label: 'Handyhalterung und Ladekabel' },
  { id: 'drinks', group: 'An Bord', label: 'Getränke und Verpflegung' },
]

export const checklistFor = (vehicle: Vehicle): CheckItem[] => {
  const traits = vehicleTraits(vehicle)
  return ITEMS.filter((i) => !i.requires || i.requires(traits, vehicle))
}

/** Bekannte Ferienstraßen. Feste Auswahl ohne Live-Angaben zu Sperrungen oder Öffnungszeiten. */
export interface TripIdea {
  id: string
  photo: PhotoId
  name: string
  from: string
  to: string
  text: string
}

export const TRIP_IDEAS: TripIdea[] = [
  { id: 'alpen', photo: 'alpen', name: 'Deutsche Alpenstraße', from: 'Lindau', to: 'Schönau am Königssee', text: 'Vom Bodensee am Alpenrand entlang bis ins Berchtesgadener Land.' },
  { id: 'romantisch', photo: 'romantisch', name: 'Romantische Straße', from: 'Würzburg', to: 'Füssen', text: 'Vom Main über alte Städte bis zu den Königsschlössern.' },
  { id: 'schwarzwald', photo: 'schwarzwald', name: 'Schwarzwaldhochstraße', from: 'Baden-Baden', to: 'Freudenstadt', text: 'Kurze Höhenstraße mit weitem Blick, gut für einen Tag.' },
  { id: 'mosel', photo: 'mosel', name: 'Moselweinstraße', from: 'Perl', to: 'Koblenz', text: 'Immer am Fluss entlang, vorbei an Weinbergen und Burgen.' },
  { id: 'wein', photo: 'wein', name: 'Deutsche Weinstraße', from: 'Schweigen-Rechtenbach', to: 'Bockenheim an der Weinstraße', text: 'Durch die Pfalz, von Winzerort zu Winzerort.' },
  { id: 'maerchen', photo: 'maerchen', name: 'Deutsche Märchenstraße', from: 'Hanau', to: 'Bremen', text: 'Auf den Spuren der Brüder Grimm, schön mit Kindern.' },
]
