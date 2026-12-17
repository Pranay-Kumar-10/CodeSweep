export default function Panel({ title, description, actions, children, className = '' }) {
  return (
    <section className={`rounded-xl border border-stroke bg-surface p-5 shadow-panel ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            {title && <h2 className="text-[14.5px] font-semibold text-ink">{title}</h2>}
            {description && <p className="mt-1 text-[12.5px] text-muted">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}
