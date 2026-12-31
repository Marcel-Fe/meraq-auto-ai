import type { SymbolName } from '../components/Symbol'

/** Reihenfolge zählt: „Bremsflüssigkeit“ steht vor „Bremse“, „Luftfilter“ vor allem mit „Luft“ */
const RULES: [RegExp, SymbolName][] = [
  [/bremsfl/i, 'bremsfluessigkeit'],
  [/brems|\babs\b/i, 'bremse'],
  [/innenraumfilter|pollenfilter/i, 'innenraumfilter'],
  [/partikelfilter/i, 'partikelfilter'],
  [/luftfilter/i, 'luftfilter'],
  [/zündkerze|glühkerze/i, 'zuendkerze'],
  [/zahnriemen|steuerkette|keilr/i, 'zahnriemen'],
  [/kette/i, 'kette'],
  [/kühlmittel|kühler|thermostat/i, 'kuehlmittel'],
  [/klima/i, 'klima'],
  [/hochvolt/i, 'laden'],
  [/batterie|starthilfe/i, 'batterie'],
  [/scheibenwischer|wischer/i, 'regen'],
  [/reifen|räder|\brad\b/i, 'reifen'],
  [/getriebe|kupplung/i, 'getriebe'],
  [/auspuff|abgas/i, 'auspuff'],
  [/turbo/i, 'turbolader'],
  // \b kennt keine Umlaute, deshalb der Wortanfang von Hand
  [/(^|[\s/-])öl|motoröl/i, 'oel'],
  [/airbag/i, 'schild'],
  [/elektr|bordnetz/i, 'strom'],
  [/motor|ventilspiel/i, 'motor'],
]

/** Das passende 3D-Symbol zu einer Arbeit oder einem Bauteil, gesucht im Namen */
export function workSymbol(name: string, fallback: SymbolName): SymbolName {
  return RULES.find(([pattern]) => pattern.test(name))?.[1] ?? fallback
}
