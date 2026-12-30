/** Weiche Verlaufskurve in den Markenfarben. Bei weniger als drei Punkten gibt es keine Kurve, sondern nichts. */
export function AuraLine({ values, height = 74 }: { values: number[]; height?: number }) {
  if (values.length < 3) return null
  const W = 300
  const min = Math.min(...values)
  const span = Math.max(...values) - min || 1
  const points = values.map((v, i) => [(i / (values.length - 1)) * W, 8 + (1 - (v - min) / span) * (height - 22)])
  const line = points
    .map(([x, y], i) => {
      if (!i) return `M${x},${y}`
      const [px, py] = points[i - 1]
      const mid = (px + x) / 2
      return `C${mid},${py} ${mid},${y} ${x},${y}`
    })
    .join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" aria-hidden="true" style={{ width: '100%', height }}>
      <defs>
        <linearGradient id="aura-line">
          <stop offset="0" stopColor="#2dd4bf" />
          <stop offset=".5" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#a855f7" />
        </linearGradient>
        <linearGradient id="aura-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".4" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="aura-mask">
          <rect width={W} height={height} fill="url(#aura-fade)" />
        </mask>
      </defs>
      <path d={`${line} L${W},${height} L0,${height} Z`} fill="url(#aura-line)" mask="url(#aura-mask)" />
      <path d={line} fill="none" stroke="url(#aura-line)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Balken je Zeitraum, der letzte ist der laufende */
export function AuraBars({ values }: { values: number[] }) {
  const max = Math.max(...values)
  if (!(max > 0)) return null
  return (
    <span className="flex h-11 items-end gap-1" aria-hidden="true">
      {values.map((v, i) => (
        <span
          key={i}
          className="w-1.5 rounded-t-[3px] bg-gradient-to-t from-brand-blue/50 to-brand-teal"
          style={{ height: `${Math.max(7, (v / max) * 100)}%`, opacity: i === values.length - 1 ? 1 : 0.55 }}
        />
      ))}
    </span>
  )
}
