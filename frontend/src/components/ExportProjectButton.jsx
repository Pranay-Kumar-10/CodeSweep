import { useState } from 'react'
import { exportProject, ApiError } from '../lib/api.js'
import { UploadIcon } from './icons.jsx'

export default function ExportProjectButton({ projectId }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleExport = async () => {
    if (!projectId || busy) return
    setBusy(true)
    setError('')
    try {
      const { blob, filename } = await exportProject(projectId)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not export this project. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleExport}
        disabled={!projectId || busy}
        className="inline-flex items-center rounded-lg bg-mint px-4 py-2 text-[13px] font-semibold text-[var(--cs-primary-contrast)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <UploadIcon className="mr-2 h-4 w-4 rotate-180" />
        {busy ? 'Preparing ZIP…' : 'Export Modified Project'}
      </button>
      {error && <span role="alert" className="max-w-xs text-right text-[11px] text-coral">{error}</span>}
    </div>
  )
}
