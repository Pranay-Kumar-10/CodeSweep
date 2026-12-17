// Minimal, dependency-free chart primitives. Intentionally simple — these
// exist to visualize demo data for Phase 1, not to be a full charting library.

export function TrendSparkline({ values, width = 100, height = 40, color = 'var(--cs-primary)' }) {
  if (!values?.length) return null
  const max = Math.max(...values)
  const min = Math.min(...values)
  const range = max - min || 1
  const step = width / (values.length - 1)

  const points = values.map((v, i) => {
    const x = i * step
    const y = height - ((v - min) / range) * height
    return `${x},${y}`
  })

  const areaPoints = `0,${height} ${points.join(' ')} ${width},${height}`

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} preserveAspectRatio="none">
      <polyline points={areaPoints} fill={color} opacity="0.08" />
      <polyline points={points.join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) => {
        const [x, y] = p.split(',')
        const isLast = i === points.length - 1
        return isLast ? <circle key={i} cx={x} cy={y} r="3" fill={color} /> : null
      })}
    </svg>
  )
}

export function HorizontalBarChart({ data, unit = 'MB' }) {
  if (!data?.length) return null
  const max = Math.max(...data.map((d) => d.mb), 1)
  const COLORS = {
    mint: 'var(--cs-primary)',
    amber: 'var(--cs-amber)',
    coral: 'var(--cs-coral)',
    violet: 'var(--cs-violet)',
    faint: 'var(--cs-faint)',
  }

  return (
    <div className="space-y-3.5">
      {data.map((row) => (
        <div key={row.label}>
          <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
            <span className="text-muted">{row.label}</span>
            <span className="font-medium tabular text-ink">
              {row.mb} {unit}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-raised">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max((row.mb / max) * 100, 3)}%`,
                backgroundColor: COLORS[row.color] || COLORS.faint,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
