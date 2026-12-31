import { cn } from './ui'

const FILES = import.meta.glob<string>('../assets/symbols/*.webp', { eager: true, import: 'default', query: '?url' })

export type SymbolName =
  | 'anleitung' | 'arbeitsweg' | 'auto' | 'batterie' | 'beleg' | 'berge' | 'bremse' | 'camping' | 'diagnose'
  | 'dokumente' | 'einstellungen' | 'erste-hilfe' | 'euro' | 'familie' | 'formular' | 'gewitter' | 'glocke'
  | 'handbuch' | 'haus' | 'historie' | 'kalender' | 'kamera' | 'ki' | 'koffer' | 'kompass' | 'laden' | 'lupe'
  | 'marktwert' | 'motor' | 'nacht' | 'nebel' | 'notiz' | 'oel' | 'pfote' | 'rechner' | 'regen' | 'reifen'
  | 'route' | 'schild' | 'schnee' | 'schulranzen' | 'sonne' | 'sparschwein' | 'strom' | 'tacho' | 'tanken'
  | 'verkaufen' | 'waage' | 'warndreieck' | 'wartung' | 'werkstatt' | 'werkzeug' | 'autobahn' | 'auspuff' | 'bremsfluessigkeit' | 'druckmesser' | 'kanister' | 'medaille' | 'pokal' | 'turbolader' | 'typenschild'
  | 'wolke' | 'wolke-sonne' | 'zahnriemen' | 'getriebe' | 'farbe' | 'fahrzeug-neu' | 'schluessel' | 'luftfilter' | 'zuendkerze' | 'kette' | 'kuehlmittel' | 'klima'
  | 'partikelfilter' | 'innenraumfilter' | 'telefon' | 'standort' | 'stift' | 'modell-3d' | 'paket' | 'wertverlust'

/** Glänzendes 3D-Symbol im MERAQ-Stil. Reiner Schmuck, die Bedeutung steht immer als Text daneben */
export function Symbol3D({ name, size = 44, glow = false, className }: { name: SymbolName; size?: number; glow?: boolean; className?: string }) {
  return (
    <span className={cn('grid shrink-0 place-items-center', glow && 'symbol-glow', className)} style={{ width: size, height: size }}>
      <img src={FILES[`../assets/symbols/${name}.webp`]} alt="" width={size} height={size} decoding="async" draggable={false} />
    </span>
  )
}
