import React from 'react'
import { Outlet } from 'react-router-dom'

export default class RouteErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected page error.' }
  }

  componentDidCatch(error) {
    console.error('CodeSweep page error:', error)
  }

  render() {
    if (!this.state.hasError) return <Outlet />

    return (
      <div className="mx-auto max-w-3xl p-8">
        <div className="rounded-xl border border-coral-dim bg-surface p-6 shadow-panel">
          <h2 className="text-lg font-semibold text-ink">Unable to load this page</h2>
          <p className="mt-2 text-sm text-muted">
            A page error occurred. Refresh the page and make sure the CodeSweep backend is running.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-lg bg-mint px-4 py-2 text-sm font-semibold text-[var(--cs-primary-contrast)]"
          >
            Refresh Page
          </button>
          {this.state.message && (
            <pre className="mt-4 overflow-auto rounded-lg bg-surface-alt p-3 text-xs text-faint">
              {this.state.message}
            </pre>
          )}
        </div>
      </div>
    )
  }
}
