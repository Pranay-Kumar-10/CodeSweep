import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import Panel from '../components/Panel.jsx'
import StatCard from '../components/StatCard.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { getUnused, ApiError } from '../lib/api.js'
import { useCurrentProject } from '../hooks/useCurrentProject.js'
import { CleanupSelectionBar, CleanupPreviewModal } from '../components/CleanupSelection.jsx'

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function PotentiallyUnused() {
  const { project, loading: projectLoading } = useCurrentProject()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [previewOpen, setPreviewOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!project?.id || !project.scan) {
      setLoading(false)
      setData(null)
      return undefined
    }
    setLoading(true)
    getUnused(project.id)
      .then((result) => { if (!cancelled) setData(result) })
      .catch((err) => { if (!cancelled) setError(err instanceof ApiError ? err.message : 'Could not load potentially unused findings.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [project?.id, project?.scan?.id])

  const allFindings = Array.isArray(data?.findings) ? data.findings : []
  const findings = filter === 'SOURCE'
    ? allFindings.filter((f) => f.type === 'POTENTIALLY_UNUSED_SOURCE')
    : filter === 'ASSET'
      ? allFindings.filter((f) => f.type === 'POTENTIALLY_UNUSED_ASSET')
      : allFindings

  if (projectLoading || loading) {
    return <PageHeader title="Potentially Unused" description="Analyzing static references from the latest scan…" />
  }

  const selectedCandidates = findings.map((finding) => ({ fileId: finding.fileId, name: finding.name, path: finding.relativePath, size: finding.size || 0 }))
  const toggle = (fileId) => setSelectedIds((prev) => { const next = new Set(prev); if (next.has(fileId)) next.delete(fileId); else next.add(fileId); return next })
  const clearSelection = () => setSelectedIds(new Set())
  const selectAll = () => setSelectedIds(new Set(selectedCandidates.map((row) => row.fileId)))

  if (!project?.scan) {
    return (
      <div>
        <PageHeader title="Potentially Unused" description="Static analysis identifies files with no detected incoming references. It is a signal, not a guarantee." badge="Not scanned" />
        <EmptyState title="Scan the project first" description="Potentially unused analysis uses the existing Phase 3 file list and Phase 6 reference relationships." />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Potentially Unused"
        description="Files with no detected incoming static reference. Dynamic/runtime usage may not be detected."
        badge={`${data?.totalPotentiallyUnused ?? 0} flagged`}
      />

      {error && <div className="mb-5 rounded-lg border border-coral-dim bg-coral-dim/40 px-4 py-3 text-[13px] text-coral">{error}</div>}
      {project.analysisStale && <div className="mb-5 rounded-lg border border-amber-dim bg-amber-dim/20 px-4 py-3 text-[12px] text-muted">Analysis is outdated because files were moved to Safe Trash. Run a new scan to refresh these findings.</div>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Source Files" value={data?.potentiallyUnusedSourceFiles ?? 0} />
        <StatCard label="Assets" value={data?.potentiallyUnusedAssets ?? 0} accent="violet" />
        <StatCard label="Potentially Unused Size" value={formatBytes(data?.potentiallyUnusedSize)} accent="amber" />
      </div>

      <Panel title="Potentially unused candidates" description="These are candidates only. Review before removing anything." className="mt-5">
        <div className="mb-4 flex flex-wrap gap-2">
          {[['ALL', 'All'], ['SOURCE', 'Source Files'], ['ASSET', 'Assets']].map(([value, label]) => (
            <button key={value} onClick={() => setFilter(value)} className={`rounded-lg border px-3 py-1.5 text-[12px] font-medium ${filter === value ? 'border-mint bg-mint-dim text-mint' : 'border-stroke-soft text-muted hover:text-ink'}`}>
              {label}
            </button>
          ))}
        </div>

        {findings.length === 0 ? (
          <EmptyState title="No potentially unused files detected" description="Every eligible scanned file has a detected incoming reference, or it is an excluded entry point, configuration, documentation, metadata, dependency, or build artifact." />
        ) : (
          <>
            <CleanupSelectionBar selectedIds={selectedIds} candidates={selectedCandidates} onReview={() => setPreviewOpen(true)} onSelectAll={selectAll} onClear={clearSelection} />
            <div className="overflow-x-auto rounded-lg border border-stroke-soft">
              <table className="min-w-full text-left">
                <thead className="bg-surface-alt/60"><tr className="border-b border-stroke-soft text-[11px] uppercase tracking-wide text-faint"><th className="px-4 py-3"></th><th className="px-4 py-3 font-medium">File</th><th className="px-4 py-3 font-medium">Type</th><th className="px-4 py-3 font-medium">Size</th><th className="px-4 py-3 font-medium">Reason</th><th className="px-4 py-3 font-medium">Confidence</th></tr></thead>
                <tbody className="divide-y divide-stroke-soft">
                  {findings.map((finding) => (
                    <tr key={finding.id} className="align-top hover:bg-surface-alt/30">
                      <td className="px-4 py-3"><input type="checkbox" checked={selectedIds.has(finding.fileId)} onChange={() => toggle(finding.fileId)} /></td>
                      <td className="px-4 py-3"><div className="font-mono text-[12px] text-ink">{finding.relativePath}</div>{finding.type === 'POTENTIALLY_UNUSED_ASSET' && <div className="mt-1 text-[11px] text-faint">Asset</div>}</td>
                      <td className="px-4 py-3 text-[12px] text-muted">{finding.type === 'POTENTIALLY_UNUSED_ASSET' ? 'Asset' : 'Source'}</td>
                      <td className="px-4 py-3 text-[12px] tabular text-muted">{formatBytes(finding.size)}</td>
                      <td className="max-w-[360px] px-4 py-3 text-[12px] leading-relaxed text-muted">{finding.reason}</td>
                      <td className="px-4 py-3"><StatusBadge tone="attention">{finding.confidence}</StatusBadge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <CleanupPreviewModal projectId={project.id} fileIds={[...selectedIds]} open={previewOpen} onClose={() => setPreviewOpen(false)} onComplete={() => setSelectedIds(new Set())} />
          </>
        )}
      </Panel>

      <div className="mt-4 text-[12px] text-faint">
        <Link to="/references" className="text-mint hover:opacity-80">Review detected references</Link> to understand why a file may or may not be connected statically.
      </div>
    </div>
  )
}
