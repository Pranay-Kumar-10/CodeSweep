import { useEffect, useState } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import DataTable from '../components/DataTable.jsx'
import EmptyState from '../components/EmptyState.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { useCurrentProject } from '../hooks/useCurrentProject.js'
import { getFindingCategory } from '../lib/api.js'
import { CleanupSelectionBar, CleanupPreviewModal } from '../components/CleanupSelection.jsx'
import { temporaryFiles as demoFiles, project as demoProject } from '../data/dummyData.js'

const columns = [
  { key: 'name', header: 'File', render: (r) => <span className="font-mono text-[12.5px]">{r.name}</span> },
  { key: 'relativePath', header: 'Relative path', render: (r) => <span className="font-mono text-[12px] text-muted">{r.relativePath}</span> },
  { key: 'extension', header: 'Extension', render: (r) => <span className="font-mono text-[12px] text-violet">{r.extension || '—'}</span> },
  { key: 'size', header: 'Size', className: 'tabular', render: (r) => r.formattedSize || '—' },
  { key: 'reason', header: 'Reason', render: (r) => <span className="text-[12px] text-muted">{r.reason}</span> },
  { key: 'status', header: 'Status', render: () => <StatusBadge>Review</StatusBadge> },
]

export default function TemporaryFiles() {
  const { project, loading: projectLoading } = useCurrentProject()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [previewOpen, setPreviewOpen] = useState(false)

  useEffect(() => {
    if (!project?.scan) { setData(null); return }
    setError('')
    getFindingCategory(project.id, 'temporary-files')
      .then(setData)
      .catch((err) => setError(err.message || 'Could not load temporary files.'))
  }, [project?.id, project?.scan?.id])

  if (projectLoading) return <PageHeader title="Temporary Files" description="Loading the current project…" />
  if (!project) {
    const rows = demoFiles.map((r) => ({ ...r, name: r.file, relativePath: `${r.location}${r.file}`, formattedSize: r.size, reason: 'Sample data' }))
    return <><PageHeader title="Temporary Files" description="Temporary and log files detected by static filename, extension, and path rules." badge={`${demoProject.temporaryFiles} found · Sample data`} /><DataTable columns={columns} rows={rows} keyField="file" /></>
  }
  if (!project.scan) return <EmptyState title="Project not scanned" description="Run a project scan from Project Overview to detect temporary and log files." />

  const rows = Array.isArray(data?.files) ? data.files.filter(Boolean) : []
  const selectedCandidates = rows.map((row) => ({ fileId: row.fileId, name: row.name, path: row.relativePath, size: row.size || 0 }))
  const toggle = (fileId) => setSelectedIds((prev) => { const next = new Set(prev); if (next.has(fileId)) next.delete(fileId); else next.add(fileId); return next })
  const clearSelection = () => setSelectedIds(new Set())
  const selectAll = () => setSelectedIds(new Set(selectedCandidates.map((row) => row.fileId)))
  return (
    <div>
      <PageHeader title="Temporary Files" description="Temporary and log files detected from clear extension, filename, or directory patterns. No cleanup is performed." badge={`${data?.count ?? '…'} found`} />
      {error && <div className="mb-4 rounded-lg border border-coral-dim bg-coral-dim/40 px-4 py-3 text-[13px] text-coral">{error}</div>}
      {project.analysisStale && <div className="mb-4 rounded-lg border border-amber-dim bg-amber-dim/20 px-4 py-3 text-[12px] text-muted">Analysis is outdated because files were moved to Safe Trash. Run a new scan to refresh these findings.</div>}
      {rows.length ? <>
        <CleanupSelectionBar selectedIds={selectedIds} candidates={selectedCandidates} onReview={() => setPreviewOpen(true)} onSelectAll={selectAll} onClear={clearSelection} />
        <div className="overflow-hidden rounded-xl border border-stroke bg-surface shadow-panel"><div className="overflow-x-auto"><table className="w-full min-w-[760px] border-collapse text-left"><thead><tr className="border-b border-stroke bg-surface-alt/60"><th className="px-4 py-3"></th><th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-faint">File</th><th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-faint">Relative path</th><th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-faint">Size</th><th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wide text-faint">Reason</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id} className="border-b border-stroke-soft last:border-0 hover:bg-surface-alt/30"><td className="px-4 py-3"><input type="checkbox" checked={selectedIds.has(row.fileId)} onChange={() => toggle(row.fileId)} /></td><td className="px-4 py-3 font-mono text-[12.5px] text-ink">{row.name}</td><td className="px-4 py-3 font-mono text-[12px] text-muted">{row.relativePath}</td><td className="px-4 py-3 text-[12px] tabular text-muted">{row.formattedSize || '—'}</td><td className="px-4 py-3 text-[12px] text-muted">{row.reason}</td></tr>)}</tbody></table></div></div>
        <CleanupPreviewModal projectId={project.id} fileIds={[...selectedIds]} open={previewOpen} onClose={() => setPreviewOpen(false)} onComplete={() => { setSelectedIds(new Set()) }} />
      </> : <EmptyState title="No temporary or log files detected" description="No scanned file matched the configured temporary/log patterns." />}
    </div>
  )
}
