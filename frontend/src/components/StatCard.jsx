import { Link } from 'react-router-dom'

const ACCENTS = {
  mint: 'text-mint bg-mint-dim',
  amber: 'text-amber bg-amber-dim',
  coral: 'text-coral bg-coral-dim',
  violet: 'text-violet bg-violet-dim',
  faint: 'text-muted bg-surface',
}

export default function StatCard({ label, value, unit, icon: Icon, accent = 'faint', trend, to }) {
  const Wrapper = to ? Link : 'div'
  const wrapperProps = to ? { to } : {}
  return (
    <Wrapper
      {...wrapperProps}
      className="group flex flex-col gap-3 rounded-xl border border-stroke bg-surface p-4 shadow-panel transition-colors hover:border-stroke-soft"
    >
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-muted">{label}</span>
        {Icon && (
          <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${ACCENTS[accent]}`}>
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-[26px] font-bold tabular leading-none text-ink">{value}</span>
        {unit && <span className="text-[12.5px] font-medium text-faint">{unit}</span>}
      </div>
      {trend && <span className="text-[11.5px] text-faint">{trend}</span>}
    </Wrapper>
  )
}
