import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import DataTable from '../components/DataTable.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { TrashIcon, RestoreIcon, PermanentDeleteIcon, WarningIcon } from '../components/icons.jsx'
import { useCurrentProject } from '../hooks/useCurrentProject.js'
import { getSafeTrash, previewRestore, executeRestore, permanentlyDeleteTrashFile, emptySafeTrash, ApiError } from '../lib/api.js'

function formatBytes(bytes = 0) {
  const value = Number(bytes) || 0
  if (value < 1024) return `${value} B`
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 ** 3) return `${(value / (1024 ** 2)).toFixed(1)} MB`
  return `${(value / (1024 ** 3)).toFixed(2)} GB`
}

export default function SafeTrash() {
  const { project, loading: projectLoading, refetch: refetchProject } = useCurrentProject()
  const [data, setData] = useState(null)
  const [selected, setSelected] = useState([])
  const [preview, setPreview] = useState(null)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [showEmptyConfirm, setShowEmptyConfirm] = useState(false)
  const [deleteResult, setDeleteResult] = useState(null)

  const refresh = useCallback(async () => {
    if (!project?.id) return
    const next = await getSafeTrash(project.id)
    setData(next)
    const activeIds = new Set((next.files || []).map((file) => file.cleanupRecordId))
    setSelected((current) => current.filter((id) => activeIds.has(id)))
  }, [project?.id])

  useEffect(() => {
    if (!project?.id) { setData(null); return }
    setError('')
    refresh().catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load Safe Trash.'))
  }, [project?.id, project?.lastCleanupAt, refresh])

  const rows = useMemo(() => (Array.isArray(data?.files) ? data.files : []).filter(Boolean).map((item) => ({
    ...item,
    sizeFormatted: formatBytes(item.fileSize),
    movedFormatted: item.createdAt ? new Date(item.createdAt).toLocaleString() : '—',
  })), [data])

  const selectedFiles = rows.filter((row) => selected.includes(row.cleanupRecordId))
  const selectedSize = selectedFiles.reduce((sum, file) => sum + (Number(file.fileSize) || 0), 0)

  const toggle = (id) => setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id])

  const openPreview = async (ids) => {
    if (!ids.length) return
    setBusy(true); setError(''); setResult(null)
    try {
      setPreview(await previewRestore(project.id, ids))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not prepare the restore preview.')
    } finally { setBusy(false) }
  }

  const confirmPermanentDelete = async () => {
    if (!deleteTarget) return
    setBusy(true); setError(''); setDeleteResult(null)
    try {
      const response = await permanentlyDeleteTrashFile(project.id, deleteTarget.cleanupRecordId, true)
      setDeleteResult({ type: 'single', success: true, result: response.result })
      setDeleteTarget(null)
      setSelected((current) => current.filter((id) => id !== deleteTarget.cleanupRecordId))
      await refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not permanently delete this file.')
    } finally { setBusy(false) }
  }

  const confirmEmptyTrash = async () => {
    setBusy(true); setError(''); setDeleteResult(null)
    try {
      const response = await emptySafeTrash(project.id, true)
      setDeleteResult({ type: 'empty', ...response })
      setShowEmptyConfirm(false)
      setSelected([])
      await refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not empty Safe Trash.')
    } finally { setBusy(false) }
  }

  const confirmRestore = async () => {
    if (!preview?.files?.length) return
    setBusy(true); setError('')
    try {
      const response = await executeRestore(project.id, preview.files.map((file) => file.cleanupId), true)
      setResult(response)
      setPreview(null)
      setSelected([])
      await refresh()
      refetchProject()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not complete restoration.')
    } finally { setBusy(false) }
  }

  const columns = [
    { key: 'select', header: '', render: (row) => <input aria-label={`Select ${row.fileName}`} type="checkbox" checked={selected.includes(row.cleanupRecordId)} onChange={() => toggle(row.cleanupRecordId)} className="h-4 w-4 accent-emerald-500" /> },
    { key: 'fileName', header: 'File', render: (r) => <span className="font-mono text-[12.5px]">{r.fileName}</span> },
    { key: 'originalPath', header: 'Original Path', render: (r) => <span className="font-mono text-[12px] text-muted">{r.originalPath}</span> },
    { key: 'fileSize', header: 'Size', className: 'tabular', render: (r) => r.sizeFormatted },
    { key: 'reason', header: 'Reason', render: (r) => <span className="text-[12px] text-muted">{r.reason}</span> },
    { key: 'createdAt', header: 'Moved At', className: 'text-muted', render: (r) => r.movedFormatted },
    { key: 'status', header: 'Status', render: (r) => <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${r.status === 'RESTORE_FAILED' ? 'border-coral-dim bg-coral-dim/30 text-coral' : r.status === 'RESTORE_SKIPPED' ? 'border-amber-dim bg-amber-dim/30 text-amber-700' : 'border-mint-dim bg-mint-dim text-mint'}`}>{r.status === 'RESTORE_FAILED' ? 'Restore Failed' : r.status === 'RESTORE_SKIPPED' ? 'Restore Skipped' : 'In Trash'}</span> },
    { key: 'actions', header: 'Actions', render: (r) => <div className="flex flex-wrap items-center gap-2"><button type="button" disabled={busy} onClick={() => openPreview([r.cleanupRecordId])} className="inline-flex items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-[12px] font-bold text-emerald-400 shadow-sm transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"><RestoreIcon className="mr-1.5 h-3.5 w-3.5" />Restore</button><button type="button" disabled={busy} onClick={() => setDeleteTarget(r)} className="inline-flex items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-[12px] font-bold text-rose-400 shadow-sm transition hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-40"><PermanentDeleteIcon className="mr-1.5 h-3.5 w-3.5" />Delete</button></div> },
  ]

  if (projectLoading) return <PageHeader title="Safe Trash" description="Loading Safe Trash…" />
  if (!project) return <EmptyState icon={TrashIcon} title="No project available" description="Upload a project and run a scan before using Safe Trash." action={<Link to="/upload" className="rounded-lg bg-mint px-4 py-2 text-[13px] font-semibold text-[var(--cs-primary-contrast)]">Upload a project</Link>} />

  return (
    <div>
      <PageHeader title="Safe Trash" description="Review, restore, or permanently delete files moved during cleanup." badge={`${data?.totalFiles ?? 0} files · ${formatBytes(data?.totalSize ?? 0)}`} actions={<button type="button" disabled={!rows.length || busy} onClick={() => setShowEmptyConfirm(true)} className="rounded-lg border border-coral-dim bg-coral-dim/30 px-3 py-2 text-[12px] font-semibold text-coral disabled:cursor-not-allowed disabled:opacity-40"><TrashIcon className="mr-1 inline h-4 w-4" />Empty Safe Trash</button>} />
      {deleteResult && <div className={`mb-5 rounded-lg border px-4 py-3 text-[13px] ${deleteResult.type === 'empty' && deleteResult.totalFailed ? 'border-amber-dim bg-amber-dim/20' : 'border-mint-dim bg-mint-dim/20'} text-ink`}>
        {deleteResult.type === 'single' ? <><div className="font-semibold">File permanently deleted</div><p className="mt-1 text-muted">{deleteResult.result?.fileName || 'File'} was removed from Safe Trash. Its cleanup history was preserved.</p></> : <><div className="font-semibold">{deleteResult.totalFailed ? 'Safe Trash emptied with some failures' : 'Safe Trash emptied'}</div><p className="mt-1 text-muted">{deleteResult.totalDeleted} of {deleteResult.totalAttempted} files deleted · {formatBytes(deleteResult.totalDeletedSize)} freed · {deleteResult.totalFailed} failed.</p><p className="mt-1 text-muted">Remaining: {deleteResult.remainingFiles} file(s) · {formatBytes(deleteResult.remainingSize)}</p><ul className="mt-2 space-y-1 text-[12px]">{(deleteResult.results || []).filter((item) => item.status !== 'PERMANENTLY_DELETED').map((item) => <li key={item.cleanupId}>{item.fileName}: {item.error || item.status}</li>)}</ul></>}
      </div>}
      {error && <div role="alert" className="mb-5 rounded-lg border border-coral-dim bg-coral-dim/40 px-4 py-3 text-[13px] text-coral">{error}</div>}
      {result && <div className="mb-5 rounded-lg border border-mint-dim bg-mint-dim/20 px-4 py-3 text-[13px] text-ink">
        <div className="font-semibold">{result.totalFailed || result.totalSkipped ? 'Restore Completed With Warnings' : 'Restore Completed'}</div>
        <p className="mt-1 text-muted">{result.totalRestored} file(s) restored · {formatBytes(result.totalRestoredSize)} restored. {result.totalSkipped} skipped · {result.totalFailed} failed.</p>
        {result.analysisStale && <p className="mt-2 font-medium text-amber-700">Project files have changed. Run a new scan to refresh CodeSweep analysis.</p>}
        <ul className="mt-2 space-y-1 text-[12px]">{result.results.map((item) => <li key={item.cleanupId}>{item.fileName}: {item.status}{item.error ? ` — ${item.error}` : ''}</li>)}</ul>
      </div>}
      <div className="mb-5 rounded-lg border border-amber-dim bg-amber-dim/20 px-4 py-3 text-[12px] leading-relaxed text-muted">
        <span className="font-semibold text-ink">Safe Trash is reversible storage.</span> Restore preview checks the original destination and file integrity. Existing files are never overwritten.
      </div>
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2"><div className="rounded-xl border border-stroke bg-surface px-4 py-3"><div className="text-[11px] font-semibold uppercase tracking-wide text-faint">Files in Safe Trash</div><div className="mt-1 text-xl font-bold text-ink">{data?.totalFiles ?? 0}</div></div><div className="rounded-xl border border-stroke bg-surface px-4 py-3"><div className="text-[11px] font-semibold uppercase tracking-wide text-faint">Storage occupied</div><div className="mt-1 text-xl font-bold text-ink">{formatBytes(data?.totalSize ?? 0)}</div></div></div>
      {rows.length > 0 && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stroke bg-surface px-4 py-3">
        <div className="text-[12.5px] text-muted">Selected: <span className="font-semibold text-ink">{selected.length}</span> files · <span className="font-semibold text-ink">{formatBytes(selectedSize)}</span></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setSelected(rows.map((row) => row.cleanupRecordId))} className="rounded-lg border border-stroke-soft px-3 py-2 text-[12px] font-medium text-muted">Select All</button>
          <button type="button" onClick={() => setSelected([])} className="rounded-lg border border-stroke-soft px-3 py-2 text-[12px] font-medium text-muted">Clear</button>
          <button type="button" disabled={!selected.length || busy} onClick={() => openPreview(selected)} className="rounded-lg bg-mint px-4 py-2 text-[12px] font-semibold text-[var(--cs-primary-contrast)] disabled:cursor-not-allowed disabled:opacity-40">{busy ? 'Please wait…' : 'Preview Restore'}</button>
        </div>
      </div>}
      {rows.length ? <DataTable columns={columns} rows={rows} keyField="cleanupRecordId" /> : <EmptyState icon={TrashIcon} title="Safe Trash is empty" description="Files moved through Safe Cleanup will appear here and can be restored." action={<Link to="/overview" className="rounded-lg bg-mint px-4 py-2 text-[13px] font-semibold text-[var(--cs-primary-contrast)]">View Project Overview</Link>} />}

      {preview && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation">
        <section role="dialog" aria-modal="true" aria-labelledby="restore-title" className="w-full max-w-2xl rounded-2xl border border-stroke bg-surface p-5 shadow-2xl">
          <h2 id="restore-title" className="text-lg font-semibold text-ink">Restore Preview</h2>
          <p className="mt-1 text-[13px] text-muted">Review the files before confirming. This preview does not change any files.</p>
          <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">{preview.files.map((file) => <div key={file.cleanupId} className="rounded-lg border border-stroke-soft px-3 py-2 text-[12px]">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-mono text-ink">{file.fileName}</span><span className={file.status === 'READY_TO_RESTORE' ? 'font-semibold text-mint' : 'font-semibold text-coral'}>{file.status.replaceAll('_', ' ')}</span></div>
            <div className="mt-1 break-all text-muted">{file.originalPath} · {formatBytes(file.fileSize)}</div>
            {file.error && <div className="mt-1 text-coral">{file.error}</div>}
          </div>)}</div>
          <div className="mt-4 rounded-lg bg-surface-alt px-3 py-3 text-[12.5px] text-muted">Ready to restore: <span className="font-semibold text-ink">{preview.totalFiles}</span> · Total size: <span className="font-semibold text-ink">{formatBytes(preview.totalSize)}</span></div>
          <p className="mt-3 text-[12px] text-muted">Restore selected files? Files will be returned to their original locations. Destination conflicts will be skipped; existing files will not be overwritten.</p>
          <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setPreview(null)} className="rounded-lg border border-stroke-soft px-4 py-2 text-[13px] font-medium text-muted">Cancel</button><button type="button" disabled={busy || preview.files.length === 0} onClick={confirmRestore} className="rounded-lg bg-mint px-4 py-2 text-[13px] font-semibold text-[var(--cs-primary-contrast)] disabled:opacity-40">{busy ? 'Restoring…' : 'Confirm Restore'}</button></div>
        </section>
      </div>}

      {deleteTarget && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="permanent-delete-title" className="w-full max-w-lg rounded-2xl border border-stroke bg-surface p-5 shadow-2xl"><div className="flex items-start gap-3"><WarningIcon className="h-7 w-7 shrink-0 text-coral" aria-hidden="true" /><div><h2 id="permanent-delete-title" className="text-lg font-semibold text-ink">Permanently Delete File?</h2><p className="mt-1 text-[13px] text-muted">This file will be permanently deleted. You will not be able to restore it.</p></div></div><dl className="mt-4 space-y-2 rounded-xl border border-stroke-soft bg-surface-alt p-3 text-[12px]"><div><dt className="text-faint">File name</dt><dd className="break-all font-medium text-ink">{deleteTarget.fileName}</dd></div><div><dt className="text-faint">Original file path</dt><dd className="break-all font-mono text-ink">{deleteTarget.originalPath}</dd></div><div><dt className="text-faint">File size</dt><dd className="text-ink">{formatBytes(deleteTarget.fileSize)}</dd></div><div><dt className="text-faint">Cleanup reason</dt><dd className="text-ink">{deleteTarget.reason || '—'}</dd></div></dl><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setDeleteTarget(null)} className="rounded-lg border border-stroke-soft px-4 py-2 text-[13px] font-medium text-muted">Cancel</button><button type="button" disabled={busy} onClick={confirmPermanentDelete} className="rounded-lg bg-coral px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50">{busy ? 'Deleting…' : 'Permanently Delete'}</button></div></section></div>}

      {showEmptyConfirm && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="empty-trash-title" className="w-full max-w-lg rounded-2xl border border-stroke bg-surface p-5 shadow-2xl"><div className="flex items-start gap-3"><WarningIcon className="h-7 w-7 shrink-0 text-coral" aria-hidden="true" /><div><h2 id="empty-trash-title" className="text-lg font-semibold text-ink">Empty Safe Trash?</h2><p className="mt-1 text-[13px] text-muted">All files currently in Safe Trash will be permanently deleted. This action cannot be undone.</p></div></div><div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-stroke-soft bg-surface-alt p-3"><div><div className="text-[11px] text-faint">Files to be deleted</div><div className="mt-1 text-xl font-bold text-ink">{rows.length}</div></div><div><div className="text-[11px] text-faint">Storage occupied</div><div className="mt-1 text-xl font-bold text-ink">{formatBytes(data?.totalSize ?? 0)}</div></div></div><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setShowEmptyConfirm(false)} className="rounded-lg border border-stroke-soft px-4 py-2 text-[13px] font-medium text-muted">Cancel</button><button type="button" disabled={busy || rows.length === 0} onClick={confirmEmptyTrash} className="rounded-lg bg-coral px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50">{busy ? 'Deleting…' : 'Empty Safe Trash'}</button></div></section></div>}
    </div>
  )
}
