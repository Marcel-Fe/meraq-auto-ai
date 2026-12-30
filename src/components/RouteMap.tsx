import type { RouteInfo } from '../types'

const TILE = 256
/** Kacheln halb so groß zeigen: Auf Handybildschirmen bleibt die Karte dadurch scharf */
const SHOWN = 128
const W = 358
const H = 300

const project = (lon: number, lat: number, z: number): [number, number] => {
  const size = SHOWN * 2 ** z
  const sin = Math.sin((lat * Math.PI) / 180)
  return [((lon + 180) / 360) * size, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size]
}
const pct = (n: number, of: number) => `${(n / of) * 100}%`

/**
 * Feste Karte mit der Strecke, bewusst ohne Kartenbibliothek: Zum Zoomen und Fahren
 * öffnet sich ohnehin die Karten-App. Geladen werden nur die sichtbaren Kacheln.
 */
export function RouteMap({ route }: { route: RouteInfo }) {
  const line: [number, number][] =
    route.line.length > 1 ? route.line : [[route.from.lon, route.from.lat], [route.to.lon, route.to.lat]]
  const box = (z: number) => {
    const p = line.map(([lon, lat]) => project(lon, lat, z))
    const xs = p.map((q) => q[0])
    const ys = p.map((q) => q[1])
    return { p, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  }
  let zoom = 14
  while (zoom > 3) {
    const b = box(zoom)
    if (b.x1 - b.x0 <= W - 90 && b.y1 - b.y0 <= H - 80) break
    zoom--
  }
  const b = box(zoom)
  const left = (b.x0 + b.x1) / 2 - W / 2
  const top = (b.y0 + b.y1) / 2 - H / 2
  const max = 2 ** zoom
  const tiles: [number, number][] = []
  for (let x = Math.floor(left / SHOWN); x * SHOWN < left + W; x++) {
    for (let y = Math.max(0, Math.floor(top / SHOWN)); y < max && y * SHOWN < top + H; y++) tiles.push([x, y])
  }
  const points = b.p.map(([x, y]) => [x - left, y - top])
  const path = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('')
  const ends = [
    { at: points[0], label: route.from.label.split(',')[0], color: '#ffffff' },
    { at: points[points.length - 1], label: route.to.label.split(',')[0], color: '#fb4d6d' },
  ]

  return (
    <div
      role="img"
      aria-label={`Karte: ${route.from.label} nach ${route.to.label}`}
      className="relative overflow-hidden bg-surface-2"
      style={{ aspectRatio: `${W} / ${H}` }}
    >
      <div className="absolute inset-0" style={{ filter: 'invert(1) hue-rotate(175deg) brightness(.8) contrast(.95) saturate(.8)' }}>
        {tiles.map(([x, y]) => (
          <img
            key={`${x}-${y}`}
            src={`https://tile.openstreetmap.org/${zoom}/${((x % max) + max) % max}/${y}.png`}
            alt=""
            width={TILE}
            height={TILE}
            referrerPolicy="origin"
            className="absolute max-w-none"
            style={{
              left: pct(x * SHOWN - left, W),
              top: pct(y * SHOWN - top, H),
              // Ein Hauch Überlappung, sonst blitzen Fugen durch
              width: pct(SHOWN + 0.5, W),
              height: pct(SHOWN + 0.5, H),
            }}
          />
        ))}
      </div>
      <div className="absolute inset-0 bg-[#1d4a78] opacity-75 mix-blend-color" />
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
        <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d={path} stroke="#22d3ee" strokeOpacity=".28" strokeWidth="13" />
          <path d={path} stroke="#22d3ee" strokeWidth="4.5" />
        </g>
        {ends.map(({ at: [x, y], label, color }, i) => {
          const right = x < W / 2
          return (
            <g key={i}>
              <circle cx={x} cy={y} r="7.5" fill={color} stroke="#05070d" strokeWidth="3" />
              <text
                x={right ? x + 14 : x - 14}
                y={y + 5}
                textAnchor={right ? 'start' : 'end'}
                fill="#fff"
                stroke="#05070d"
                strokeWidth="4"
                paintOrder="stroke"
                fontSize="14"
                fontWeight="700"
              >
                {label}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
