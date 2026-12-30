import type { EventKind } from '../types'
import { Symbol3D, type SymbolName } from './Symbol'

const SYMBOLS: Record<EventKind, SymbolName> = {
  hu: 'schild',
  oil: 'oel',
  inspection: 'anleitung',
  'timing-belt': 'zahnriemen',
  brakes: 'bremse',
  tires: 'reifen',
  battery: 'batterie',
  service: 'wartung',
  repair: 'werkzeug',
  other: 'formular',
  note: 'notiz',
}

export function EventIcon({ kind, size = 30 }: { kind: EventKind; size?: number }) {
  return <Symbol3D name={SYMBOLS[kind]} size={size} />
}
