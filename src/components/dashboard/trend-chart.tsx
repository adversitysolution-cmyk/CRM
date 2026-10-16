type Point = { label: string; value: number }
type Series = { name: string; color: string; points: Point[]; area?: boolean }

const W = 640
const H = 220
const PAD = { left: 34, right: 14, top: 14, bottom: 30 }

/** Smooth curve through the points (Catmull-Rom turned into Bezier segments). */
function curve(points: [number, number][]) {
  if (points.length < 2) return ""
  let path = `M ${points[0][0]} ${points[0][1]}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    path += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p2[0]} ${p2[1]}`
  }
  return path
}

/** A small line chart with soft area fill, gridlines and a value on hover. Pure SVG, so it renders on the server. */
export function TrendChart({ series, labelEvery = 3, id, formatValue }: { series: Series[]; labelEvery?: number; id: string; /** How axis numbers are written, e.g. 1.2L for money. */ formatValue?: (value: number) => string }) {
  const count = series[0]?.points.length ?? 0
  const max = Math.max(4, ...series.flatMap((item) => item.points.map((point) => point.value)))
  const niceMax = Math.ceil(max / 4) * 4
  const left = formatValue ? 52 : PAD.left
  const x = (index: number) => left + (count <= 1 ? 0 : (index / (count - 1)) * (W - left - PAD.right))
  const y = (value: number) => PAD.top + (1 - value / niceMax) * (H - PAD.top - PAD.bottom)
  const grid = [0, 1, 2, 3, 4].map((step) => (niceMax / 4) * step)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className="h-auto w-full">
      <defs>
        {series.map((item, index) => (
          <linearGradient key={item.name} id={`${id}-fill-${index}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={item.color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={item.color} stopOpacity="0" />
          </linearGradient>
        ))}
      </defs>
      {grid.map((value) => (
        <g key={value}>
          <line x1={left} x2={W - PAD.right} y1={y(value)} y2={y(value)} stroke="#E5EBFA" strokeDasharray={value === 0 ? undefined : "3 4"} />
          <text x={left - 8} y={y(value) + 3} textAnchor="end" fontSize="10" fill="#8A94B2">{formatValue ? formatValue(value) : Math.round(value)}</text>
        </g>
      ))}
      {series[0]?.points.map((point, index) =>
        index % labelEvery === 0 || index === count - 1 ? (
          <text key={point.label} x={x(index)} y={H - 8} textAnchor="middle" fontSize="10" fill="#8A94B2">{point.label}</text>
        ) : null,
      )}
      {series.map((item, index) => {
        const coords = item.points.map((point, i): [number, number] => [x(i), y(point.value)])
        const line = curve(coords)
        return (
          <g key={item.name}>
            {item.area && coords.length > 1 && <path d={`${line} L ${coords[coords.length - 1][0]} ${y(0)} L ${coords[0][0]} ${y(0)} Z`} fill={`url(#${id}-fill-${index})`} />}
            <path d={line} fill="none" stroke={item.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            {coords.map(([cx, cy], i) => (
              <g key={i}>
                <circle cx={cx} cy={cy} r="10" fill="transparent">
                  <title>{`${item.points[i].label}: ${formatValue ? formatValue(item.points[i].value) : item.points[i].value} ${item.name.toLowerCase()}`}</title>
                </circle>
                <circle cx={cx} cy={cy} r={i === coords.length - 1 ? 4 : 2.5} fill="#fff" stroke={item.color} strokeWidth="2" pointerEvents="none" />
              </g>
            ))}
          </g>
        )
      })}
    </svg>
  )
}
