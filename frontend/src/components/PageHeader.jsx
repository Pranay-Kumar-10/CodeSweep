export default function PageHeader({ title, description, badge, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="text-[22px] font-bold tracking-tight text-ink">{title}</h1>
          {badge && (
            <span className="rounded-full border border-stroke-soft bg-surface px-2 py-0.5 text-[11px] font-medium text-muted">
              {badge}
            </span>
          )}
        </div>
        {description && <p className="mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2.5">{actions}</div>}
    </div>
  )
}
