import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <span className="text-[13px] font-semibold text-faint">404</span>
      <h1 className="mt-2 text-[20px] font-bold text-ink">Page not found</h1>
      <p className="mt-1.5 text-[13px] text-muted">The page you're looking for doesn't exist.</p>
      <Link to="/" className="mt-5 rounded-lg bg-mint px-4 py-2 text-[13px] font-semibold text-[var(--cs-primary-contrast)] hover:opacity-90">
        Back to Dashboard
      </Link>
    </div>
  )
}
