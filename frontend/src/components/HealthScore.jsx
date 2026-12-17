function toneFor(score) {
  if (score >= 80) return { color: 'var(--cs-primary)', label: 'Healthy', dim: 'var(--cs-primary-dim)' }
  if (score >= 50) return { color: 'var(--cs-amber)', label: 'Needs attention', dim: 'var(--cs-amber-dim)' }
  return { color: 'var(--cs-coral)', label: 'At risk', dim: 'var(--cs-coral-dim)' }
}

export default function HealthScore({ score, size = 172, strokeWidth = 12 }) {
  const { color, label } = toneFor(score)
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - score / 100)

  return (
    <div className="flex items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--cs-stroke-soft)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="ring-animate"
            style={{ '--dash-start': circumference, '--dash-end': offset }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[34px] font-extrabold tabular leading-none text-ink">{score}</span>
          <span className="mt-1 text-[11px] font-medium text-faint">/ 100</span>
        </div>
      </div>
      <div>
        <div className="text-[13px] font-semibold" style={{ color }}>
          {label}
        </div>
        <p className="mt-1 max-w-[220px] text-[12.5px] leading-relaxed text-muted">
          Based on duplicate storage, potentially unused storage, temporary/backup/build storage, broken references, and large-file findings from the last scan.
        </p>
      </div>
    </div>
  )
}
