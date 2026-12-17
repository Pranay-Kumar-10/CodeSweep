import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { previewCleanup, executeCleanup, ApiError } from '../lib/api.js'

function formatBytes(bytes = 0) {
  const value = Number(bytes) || 0
  if (value < 1024) return `${value} B`
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 ** 3) return `${(value / (1024 ** 2)).toFixed(1)} MB`
  return `${(value / (1024 ** 3)).toFixed(2)} GB`
}

export function CleanupSelectionBar({ selectedIds = new Set(), candidates = [], onReview, onSelectAll, onClear }) {
  const safeCandidates = Array.isArray(candidates) ? candidates.filter(Boolean) : []
  const safeSelectedIds = selectedIds instanceof Set ? selectedIds : new Set()
  const selected = safeCandidates.filter((item) => safeSelectedIds.has(item.fileId))
  const totalSize = selected.reduce((sum, item) => sum + (Number(item.size) || 0), 0)

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-xl border border-mint-dim bg-mint-dim/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="text-[13px] font-semibold text-ink">Cleanup selection</div>
        <div className="mt-0.5 text-[12px] text-muted">Selected: {selected.length} files · {formatBytes(totalSize)}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={onSelectAll} className="rounded-lg border border-stroke-soft px-3 py-1.5 text-[12px] font-medium text-muted hover:text-ink">
          Select All
        </button>
        <button onClick={onClear} disabled={!selected.length} className="rounded-lg border border-stroke-soft px-3 py-1.5 text-[12px] font-medium text-muted disabled:cursor-not-allowed disabled:opacity-40 hover:text-ink">
          Clear
        </button>
        <button
          onClick={() => onReview(selected)}
          disabled={!selected.length}
          className="rounded-lg bg-mint px-3.5 py-1.5 text-[12px] font-semibold text-[var(--cs-primary-contrast)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Review Cleanup
        </button>
      </div>
    </div>
  )
}

export function CleanupPreviewModal({ projectId, fileIds = [], open, onClose, onComplete }) {
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!open) {
      setPreview(null)
      setError('')
      setResult(null)
      setLoading(false)
      setConfirming(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError('')
    setResult(null)
    previewCleanup(projectId, fileIds)
      .then((data) => { if (!cancelled) setPreview(data) })
      .catch((err) => { if (!cancelled) setError(err instanceof ApiError ? err.message : 'Could not prepare the cleanup preview.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [open, projectId, JSON.stringify(fileIds)])

  if (!open) return null

  const previewFiles = Array.isArray(preview?.files) ? preview.files.filter(Boolean) : []
  const eligible = previewFiles.filter((file) => file && file.eligible)
  const ineligible = previewFiles.filter((file) => file && !file.eligible)

  async function confirm() {
    setConfirming(true)
    setError('')
    try {
      const data = await executeCleanup(projectId, fileIds, true)
      setResult(data)
      onComplete?.(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cleanup could not be completed.')
    } finally {
      setConfirming(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-stroke bg-surface shadow-2xl">
        <div className="border-b border-stroke px-5 py-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-[18px] font-bold text-ink">Cleanup Preview</h2>
              <p className="mt-1 text-[12.5px] text-muted">Nothing is moved during preview. Review the selection before confirming.</p>
            </div>
            <button onClick={onClose} className="rounded-lg border border-stroke-soft px-3 py-1.5 text-[12px] font-medium text-muted hover:text-ink">Cancel</button>
          </div>
        </div>

        <div className="px-5 py-5">
          {loading && <div className="rounded-lg border border-stroke-soft bg-surface-alt/30 px-4 py-5 text-[13px] text-muted">Preparing cleanup preview…</div>}
          {error && <div className="mb-4 rounded-lg border border-coral-dim bg-coral-dim/40 px-4 py-3 text-[13px] text-coral">{error}</div>}

          {result ? (
            <div className="space-y-4">
              <div className={`rounded-lg border px-4 py-4 ${result.failed?.length ? 'border-amber-dim bg-amber-dim/20' : 'border-mint-dim bg-mint-dim/20'}`}>
                <div className="text-[14px] font-semibold text-ink">{result.failed?.length ? 'Cleanup Completed With Warnings' : 'Cleanup Complete'}</div>
                <p className="mt-1 text-[12.5px] text-muted">
                  {result.totalFiles} file{result.totalFiles === 1 ? '' : 's'} moved to Safe Trash · {formatBytes(result.totalSize)} moved. Nothing was permanently deleted.
                </p>
              </div>
              {result.failed?.length > 0 && (
                <div className="space-y-2">
                  {result.failed.map((item) => <div key={item.fileId} className="rounded-lg border border-coral-dim bg-coral-dim/30 px-3 py-2 text-[12px] text-coral">{item.originalPath}: {item.error}</div>)}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Link to="/safe-trash" onClick={onClose} className="rounded-lg bg-mint px-4 py-2 text-[12.5px] font-semibold text-[var(--cs-primary-contrast)]">Open Safe Trash</Link>
                <Link to="/overview" onClick={onClose} className="rounded-lg border border-stroke-soft px-4 py-2 text-[12.5px] font-medium text-muted hover:text-ink">Run a new scan</Link>
              </div>
              <p className="text-[11.5px] text-faint">Analysis is now marked outdated because the project filesystem changed. Run a new scan to refresh findings.</p>
            </div>
          ) : preview ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-4 py-3"><div className="text-[18px] font-bold tabular text-ink">{eligible.length}</div><div className="text-[11px] text-muted">Files selected</div></div>
                <div className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-4 py-3"><div className="text-[18px] font-bold tabular text-ink">{formatBytes(eligible.reduce((sum, f) => sum + (Number(f.size) || 0), 0))}</div><div className="text-[11px] text-muted">Potential storage moved</div></div>
              </div>

              <div className="mt-4 space-y-2">
                {previewFiles.map((file) => (
                  <div key={file.fileId} className={`rounded-lg border px-3.5 py-3 ${file.eligible ? 'border-stroke-soft bg-surface-alt/30' : 'border-coral-dim bg-coral-dim/20'}`}>
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="font-mono text-[12.5px] text-ink">{file.name}</div>
                        <div className="font-mono text-[11.5px] text-muted">{file.path}</div>
                        <div className="mt-1 text-[11.5px] text-muted">{file.reason} · {formatBytes(file.size)}</div>
                      </div>
                      <div className="text-[11px] font-medium text-muted">{file.eligible ? 'Eligible' : 'Skipped'}</div>
                    </div>
                    {file.warnings?.length > 0 && <div className="mt-2 text-[11.5px] leading-relaxed text-amber">{file.warnings.join(' ')}</div>}
                    {!file.eligible && <div className="mt-2 text-[11.5px] text-coral">{file.error}</div>}
                  </div>
                ))}
              </div>

              {preview.warnings?.length > 0 && (
                <div className="mt-4 rounded-lg border border-amber-dim bg-amber-dim/20 px-4 py-3">
                  <div className="text-[12px] font-semibold text-ink">Review warnings</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-muted">{preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                </div>
              )}

              {ineligible.length > 0 && <div className="mt-3 text-[11.5px] text-coral">Some selected files are no longer eligible. Refresh the finding page and review the selection again.</div>}

              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button onClick={onClose} className="rounded-lg border border-stroke-soft px-4 py-2 text-[12.5px] font-medium text-muted hover:text-ink">Cancel</button>
                <button onClick={confirm} disabled={confirming || eligible.length === 0 || ineligible.length > 0} className="rounded-lg bg-mint px-4 py-2 text-[12.5px] font-semibold text-[var(--cs-primary-contrast)] disabled:cursor-not-allowed disabled:opacity-40">
                  {confirming ? 'Moving…' : 'Move to Safe Trash'}
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
