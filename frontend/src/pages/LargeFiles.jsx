import { useEffect, useState } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import DataTable from '../components/DataTable.jsx'
import EmptyState from '../components/EmptyState.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { useCurrentProject } from '../hooks/useCurrentProject.js'
import { getFindingCategory } from '../lib/api.js'
import { largeFiles as demoLargeFiles, project as demoProject } from '../data/dummyData.js'

function formatSize(bytes) {
  if (bytes == null) return '—'
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const columns = [
  { key: 'name', header: 'File', render: (r) => <span className="font-mono text-[12.5px]">{r.name}</span> },
  { key: 'relativePath', header: 'Relative path', render: (r) => <span className="font-mono text-[12px] text-muted">{r.relativePath}</span> },
  { key: 'size', header: 'Size', className: 'tabular font-medium', render: (r) => r.formattedSize || formatSize(r.size) },
  { key: 'extension', header: 'Type', render: (r) => <span className="font-mono text-[12px] text-violet">{r.extension || '—'}</span> },
  { key: 'reason', header: 'Reason', render: (r) => <span className="text-[12px] text-muted">{r.reason}</span> },
  { key: 'status', header: 'Status', render: () => <StatusBadge>Review</StatusBadge> },
]

export default function LargeFiles() {
  const { project: liveProject, loading: projectLoading } = useCurrentProject()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!liveProject?.scan) {
      setData(null)
      return
    }
    setError('')
    getFindingCategory(liveProject.id, 'large-files')
      .then(setData)
      .catch((err) => setError(err.message || 'Could not load large files.'))
  }, [liveProject?.id, liveProject?.scan?.id])

  if (projectLoading) return <PageHeader title="Large Files" description="Loading the current project…" />

  if (!liveProject) {
    return (
      <div>
        <PageHeader title="Large Files" description="Files at or above the configured 50 MB threshold." badge={`${demoProject.largeFiles} found · Sample data`} />
        <DataTable columns={columns} rows={demoLargeFiles.map((r) => ({ ...r, name: r.file, relativePath: `${r.location}${r.file}`, extension: '', formattedSize: r.size, reason: 'Sample data' }))} keyField="file" />
      </div>
    )
  }

  if (!liveProject.scan) {
    return <EmptyState title="Project not scanned" description="Run a project scan from Project Overview to detect large files." />
  }

  const rows = Array.isArray(data?.files) ? data.files.filter(Boolean) : []
  return (
    <div>
      <PageHeader
        title="Large Files"
        description="Files at or above the configured 50 MB threshold. Large does not mean unnecessary or safe to delete."
        badge={`${data?.count ?? '…'} found`}
      />
      {error && <div className="mb-4 rounded-lg border border-coral-dim bg-coral-dim/40 px-4 py-3 text-[13px] text-coral">{error}</div>}
      {rows.length > 0 ? <DataTable columns={columns} rows={rows} keyField="id" /> : <EmptyState title="No large files detected" description="No scanned file meets the configured large-file threshold." />}
    </div>
  )
}
