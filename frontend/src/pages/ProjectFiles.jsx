import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import DataTable from '../components/DataTable.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { GhostIcon } from '../components/icons.jsx'
import { useCurrentProject } from '../hooks/useCurrentProject.js'
import { getProjectFiles, ApiError } from '../lib/api.js'

function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

const STATUS_TONE = {
  SCANNED: 'clean',
  UNREADABLE: 'attention',
  SKIPPED_SYMLINK: 'moderate',
}

const STATUS_LABEL = {
  SCANNED: 'Scanned',
  UNREADABLE: 'Unreadable',
  SKIPPED_SYMLINK: 'Symlink (skipped)',
}

const PAGE_SIZE = 25

export default function ProjectFiles() {
  const { project, loading: loadingProject } = useCurrentProject()
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!project?.id || !project.scan) {
      setLoading(false)
      return
    }
    setLoading(true)
    getProjectFiles(project.id, { page, pageSize: PAGE_SIZE })
      .then((result) => {
        setData(result)
        setError('')
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load the file list.'))
      .finally(() => setLoading(false))
  }, [project?.id, project?.scan, page])

  if (loadingProject || loading) {
    return (
      <div>
        <PageHeader title="Project Files" description="Loading scanned files…" />
      </div>
    )
  }

  if (!project || !project.scan) {
    return (
      <div>
        <PageHeader title="Project Files" description="File metadata collected during the last scan." />
        <EmptyState
          icon={GhostIcon}
          title="No scanned files yet"
          description="Upload a project and run a scan from Project Overview to see its file list here."
          action={
            <Link to="/overview" className="rounded-lg bg-mint px-4 py-2 text-[13px] font-semibold text-[var(--cs-primary-contrast)] hover:opacity-90">
              Go to Project Overview
            </Link>
          }
        />
      </div>
    )
  }

  const columns = [
    { key: 'name', header: 'File', render: (r) => <span className="font-mono text-[12.5px]">{r.name}</span> },
    { key: 'path', header: 'Path', render: (r) => <span className="font-mono text-[12px] text-muted">{r.path}</span> },
    { key: 'type', header: 'Type', className: 'text-muted' },
    { key: 'extension', header: 'Extension', render: (r) => <span className="font-mono text-[12px]">{r.extension || '—'}</span> },
    { key: 'size', header: 'Size', className: 'tabular', render: (r) => r.sizeFormatted || '—' },
    { key: 'modifiedAt', header: 'Modified', render: (r) => formatDate(r.modifiedAt) },
    { key: 'hash', header: 'Hash', render: (r) => <span className="font-mono text-[11.5px] text-muted">{r.hash ? `${r.hash.slice(0, 10)}…` : '—'}</span> },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status] || r.status}</StatusBadge>,
    },
  ]

  return (
    <div>
      <PageHeader
        title="Project Files"
        description={`${project.name} · scanned ${formatDate(project.scan.completedAt)}`}
        badge={`${data?.total ?? 0} files`}
        actions={
          <Link to="/overview" className="rounded-lg border border-stroke-soft px-4 py-2 text-[13px] font-medium text-muted hover:text-ink">
            Back to Overview
          </Link>
        }
      />

      {error && (
        <div className="mb-4 rounded-lg border border-coral-dim bg-coral-dim/40 px-4 py-3 text-[13px] text-coral">{error}</div>
      )}

      <DataTable columns={columns} rows={Array.isArray(data?.files) ? data.files.filter(Boolean) : []} keyField="id" />

      {data && data.totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <span className="text-[12px] text-muted">
            Page {data.page} of {data.totalPages} · {data.total} files total
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={data.page <= 1}
              className="rounded-lg border border-stroke-soft px-3 py-1.5 text-[12.5px] font-medium text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
              disabled={data.page >= data.totalPages}
              className="rounded-lg border border-stroke-soft px-3 py-1.5 text-[12.5px] font-medium text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
