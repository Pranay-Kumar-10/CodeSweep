const STYLES = {
  review: 'bg-amber-dim text-amber',
  ignored: 'bg-surface text-faint',
  referenced: 'bg-mint-dim text-mint',
  'broken reference': 'bg-coral-dim text-coral',
  high: 'bg-coral-dim text-coral',
  medium: 'bg-amber-dim text-amber',
  low: 'bg-surface text-muted',
  clean: 'bg-mint-dim text-mint',
  moderate: 'bg-amber-dim text-amber',
  attention: 'bg-coral-dim text-coral',
}

export default function StatusBadge({ children, tone }) {
  const key = (tone || children || '').toString().toLowerCase()
  const style = STYLES[key] || 'bg-surface text-muted'
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] font-medium ${style}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {children}
    </span>
  )
}
