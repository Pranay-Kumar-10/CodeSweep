import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import DataTable from '../components/DataTable.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import StatCard from '../components/StatCard.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { CopyIcon, CheckCircleIcon } from '../components/icons.jsx'
import { useCurrentProject } from '../hooks/useCurrentProject.js'
import { getDuplicates, ApiError } from '../lib/api.js'
import { CleanupSelectionBar, CleanupPreviewModal } from '../components/CleanupSelection.jsx'
import { duplicates, project } from '../data/dummyData.js'

function formatBytes(bytes) {
  if (bytes == null) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

const columns = [
  { key: 'file', header: 'File', render: (r) => <span className="font-mono text-[12.5px]">{r.file}</span> },
  { key: 'group', header: 'Duplicate Group', className: 'text-muted' },
  { key: 'size', header: 'Size', className: 'tabular' },
  { key: 'location', header: 'Location', render: (r) => <span className="font-mono text-[12px] text-muted">{r.location}</span> },
  { key: 'saving', header: 'Potential Saving', className: 'tabular text-mint font-medium' },
  { key: 'status', header: 'Status', render: (r) => <StatusBadge>{r.status}</StatusBadge> },
]

export default function Duplicates() {
  const { project: liveProject, loading: loadingProject } = useCurrentProject()

  if (loadingProject) {
    return (
      <div>
        <PageHeader title="Duplicates" description="Loading…" />
      </div>
    )
  }

  if (liveProject) {
    return <LiveDuplicates project={liveProject} />
  }

  return <DemoDuplicates />
}

function LiveDuplicates({ project: p }) {
  const [data, setData] = useState(null)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [previewOpen, setPreviewOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true)
    getDuplicates(p.id)
      .then((result) => {
        setData(result) // null means "not scanned yet" — not an error
        setError('')
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load duplicate results.'))
      .finally(() => setLoading(false))
  }, [p.id, p.scan])

  if (loading) {
    return (
      <div>
        <PageHeader title="Duplicates" description={`Files with identical content in ${p.name}.`} />
      </div>
    )
  }

  if (error) {
    return (
      <div>
        <PageHeader title="Duplicates" description={`Files with identical content in ${p.name}.`} />
        <div className="rounded-lg border border-coral-dim bg-coral-dim/40 px-4 py-3 text-[13px] text-coral">{error}</div>
      </div>
    )
  }

  if (!data) {
    return (
      <div>
        <PageHeader title="Duplicates" description={`Files with identical content in ${p.name}.`} />
        <EmptyState
          icon={CopyIcon}
          title="This project hasn't been scanned yet"
          description="Run a scan from Project Overview first — duplicate detection compares the file hashes collected during scanning."
          action={
            <Link to="/overview" className="rounded-lg bg-mint px-4 py-2 text-[13px] font-semibold text-[var(--cs-primary-contrast)] hover:opacity-90">
              Go to Project Overview
            </Link>
          }
        />
      </div>
    )
  }

  const duplicateGroups = Array.isArray(data?.duplicateGroups) ? data.duplicateGroups : []
  const totalDuplicateGroups = Number(data?.totalDuplicateGroups) || duplicateGroups.length
  const totalDuplicateFiles = Number(data?.totalDuplicateFiles) || duplicateGroups.reduce((sum, group) => sum + (Array.isArray(group.files) ? group.files.length : 0), 0)
  const potentialSavings = Number(data?.potentialSavings) || 0
  const candidates = duplicateGroups.flatMap((group) => (Array.isArray(group.files) ? group.files : []).map((file) => ({ fileId: file.fileId, name: file.name, path: file.path, size: file.size })))
  const toggleDuplicate = (group, fileId) => setSelectedIds((prev) => {
    const next = new Set(prev)
    if (next.has(fileId)) {
      next.delete(fileId)
      return next
    }
    const files = Array.isArray(group.files) ? group.files : []
    const selectedInGroup = files.filter((file) => next.has(file.fileId)).length
    if (selectedInGroup >= files.length - 1) return next
    next.add(fileId)
    return next
  })
  const selectAllRemovable = () => {
    const next = new Set()
    for (const group of duplicateGroups) {
      const files = Array.isArray(group.files) ? group.files : []
      files.slice(0, -1).forEach((file) => next.add(file.fileId))
    }
    setSelectedIds(next)
  }
  const clearSelection = () => setSelectedIds(new Set())

  return (
    <div>
      <PageHeader
        title="Duplicates"
        description={`Files with byte-for-byte identical content in ${p.name}, grouped by SHA-256 hash.`}
        badge={`${totalDuplicateGroups} group${totalDuplicateGroups === 1 ? '' : 's'} found`}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Duplicate Groups" value={totalDuplicateGroups} accent="coral" icon={CopyIcon} />
        <StatCard label="Duplicate Files" value={totalDuplicateFiles} accent="amber" />
        <StatCard label="Potential Savings" value={formatBytes(potentialSavings)} accent="mint" />
      </div>

      {totalDuplicateGroups === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={CheckCircleIcon}
            title="No duplicate files found"
            description="Every scanned file in this project has unique content — nothing to report here."
          />
        </div>
      ) : (
        <div className="mt-5">
          <CleanupSelectionBar selectedIds={selectedIds} candidates={candidates} onReview={() => setPreviewOpen(true)} onSelectAll={selectAllRemovable} onClear={clearSelection} />
          <div className="mb-3 text-[11.5px] text-faint">Duplicate cleanup always retains at least one copy from every group.</div>
          <div className="space-y-3">
            {duplicateGroups.map((group, i) => (
              <DuplicateGroupCard key={group.groupId} group={group} index={i + 1} selectedIds={selectedIds} onToggle={toggleDuplicate} />
            ))}
          </div>
          <CleanupPreviewModal projectId={p.id} fileIds={[...selectedIds]} open={previewOpen} onClose={() => setPreviewOpen(false)} onComplete={() => setSelectedIds(new Set())} />
        </div>
      )}
    </div>
  )
}

function DuplicateGroupCard({ group, index, selectedIds, onToggle }) {
  const files = Array.isArray(group.files) ? group.files : []

  return (
    <details className="group overflow-hidden rounded-xl border border-stroke bg-surface shadow-panel" open={index === 1}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-coral-dim text-[12px] font-bold text-coral">
            #{index}
          </span>
          <div>
            <div className="text-[13.5px] font-semibold text-ink">
              Duplicate Group #{index} · {group.duplicateCount} files
            </div>
            <div className="text-[11.5px] text-muted">{formatBytes(group.fileSize)} each</div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-[12.5px] font-semibold text-mint">{formatBytes(group.potentialSaving)}</div>
            <div className="text-[11px] text-faint">potential saving</div>
          </div>
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-faint transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </div>
      </summary>

      <div className="border-t border-stroke-soft px-5 py-4">
        <div className="mb-3 flex items-center justify-between text-[11.5px] text-faint">
          <span>These files have identical content.</span>
          <span className="font-mono">
            Hash: {group.hash ? `${group.hash.slice(0, 16)}…` : '—'}
          </span>
        </div>
        <div className="space-y-2">
          {files.map((f, fileIndex) => {
            const selectedInGroup = files.filter((item) => selectedIds.has(item.fileId)).length
            const wouldRemoveLast = !selectedIds.has(f.fileId) && selectedInGroup >= files.length - 1
            return (
              <label key={f.path} className="flex cursor-pointer items-center justify-between rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-2.5 hover:bg-surface-alt">
                <div className="flex items-center gap-3">
                  <input type="checkbox" checked={selectedIds.has(f.fileId)} disabled={wouldRemoveLast} onChange={() => onToggle(group, f.fileId)} />
                  <div>
                    <div className="font-mono text-[12.5px] text-ink">{f.name}</div>
                    <div className="font-mono text-[11.5px] text-muted">{f.path}</div>
                    {fileIndex === files.length - 1 && <div className="mt-1 text-[10.5px] text-faint">Retained by Select All</div>}
                  </div>
                </div>
                <span className="tabular text-[12px] text-muted">{formatBytes(f.size)}</span>
              </label>
            )
          })}
        </div>
      </div>
    </details>
  )
}

function DemoDuplicates() {
  return (
    <div>
      <PageHeader
        title="Duplicates"
        description="Files that appear to be exact or near-exact copies of one another, grouped together."
        badge={`${project.duplicateFiles} found · Sample data`}
      />
      <DataTable columns={columns} rows={duplicates} keyField="file" />
    </div>
  )
}
