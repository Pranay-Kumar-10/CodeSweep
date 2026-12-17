import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import Panel from '../components/Panel.jsx'
import StatCard from '../components/StatCard.jsx'
import { HorizontalBarChart } from '../components/Chart.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { useCurrentProject } from '../hooks/useCurrentProject.js'
import { getStorage, ApiError } from '../lib/api.js'

const COLOR_DOT = {
  'Source Code': 'bg-mint',
  'Images / Assets': 'bg-violet',
  Dependencies: 'bg-faint',
  'Build Artifacts': 'bg-amber',
  'Temporary / Logs': 'bg-coral',
  Other: 'bg-faint',
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export default function Storage() {
  const { project, loading } = useCurrentProject()
  const [storage, setStorage] = useState(project?.phase8?.storage || null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (!project?.scan) {
      setStorage(null)
      return () => { active = false }
    }

    if (project.phase8?.storage?.breakdown) {
      setStorage(project.phase8.storage)
      return () => { active = false }
    }

    getStorage(project.id)
      .then((body) => {
        if (active) setStorage(body?.storage || null)
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Could not load storage analysis.')
      })

    return () => { active = false }
  }, [project?.id, project?.scan?.id])

  if (loading) {
    return <PageHeader title="Storage" description="Loading storage analysis…" />
  }

  if (!project) {
    return (
      <div>
        <PageHeader title="Storage" description="Storage analysis for the latest scanned project." />
        <EmptyState title="No project available" description="Upload and scan a project to calculate real storage usage." />
      </div>
    )
  }

  if (!project.scan) {
    return (
      <div>
        <PageHeader title="Storage" description="Storage analysis for the latest scanned project." badge="Awaiting scan" />
        <EmptyState title="Project has not been scanned" description="Run a project scan first. Phase 8 uses the existing scanner data and does not perform a second scan." />
      </div>
    )
  }

  if (error) {
    return (
      <div>
        <PageHeader title="Storage" description={`Storage analysis for ${project.name}.`} />
        <div className="rounded-lg border border-coral-dim bg-coral-dim/40 px-4 py-3 text-[13px] text-coral">{error}</div>
      </div>
    )
  }

  if (!storage) {
    return <PageHeader title="Storage" description="Calculating storage analysis…" badge="Analyzing" />
  }

  const total = Number(storage.totalBytes) || 0
  const breakdown = Array.isArray(storage.breakdown) ? storage.breakdown : []
  const savingsBreakdown = Array.isArray(storage.savingsBreakdown) ? storage.savingsBreakdown : []
  const largestFiles = Array.isArray(storage.largestFiles) ? storage.largestFiles : []
  const chartData = breakdown.map((row) => ({ label: row.label, mb: (Number(row.bytes) || 0) / (1024 * 1024) }))

  return (
    <div>
      <PageHeader title="Storage" description={`How ${project.name}'s storage is distributed across file categories.`} badge="Phase 8 · Live data" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Total Project Size" value={formatBytes(total)} />
        <StatCard label="Potential Savings" value={formatBytes(storage.potentialSavingsBytes)} accent="mint" />
        <StatCard label="Largest File" value={largestFiles[0] ? formatBytes(largestFiles[0].size) : '—'} accent="coral" />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-5">
        <Panel title="Storage by category" description="Calculated from Phase 3 scanned file metadata." className="lg:col-span-3">
          <HorizontalBarChart data={chartData} />
        </Panel>

        <Panel title="Category breakdown" className="lg:col-span-2">
          <ul className="space-y-3">
            {breakdown.map((row) => (
              <li key={row.label} className="flex items-center justify-between text-[12.5px]">
                <span className="flex items-center gap-2 text-muted">
                  <span className={`h-2 w-2 rounded-full ${COLOR_DOT[row.label] || 'bg-faint'}`} />
                  {row.label}
                </span>
                <span className="tabular font-medium text-ink">{row.formattedSize} · {row.percentage}%</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Potential storage savings" description="Unique files are counted once; duplicate groups count only removable copies." className="mt-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {savingsBreakdown.map((row) => (
            <div key={row.label} className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-3">
              <div className="text-[16px] font-bold tabular text-ink">{row.formattedSize}</div>
              <div className="mt-1 text-[11.5px] leading-tight text-muted">{row.label}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-lg bg-mint-dim/40 px-3.5 py-3 text-[12px] leading-relaxed text-muted">
          Potential savings are estimates based on existing findings. CodeSweep does not delete, move, or modify any files in Phase 8.
        </div>
      </Panel>

      <Panel title="Largest files" description="Top 10 files by size from the existing scan." className="mt-5">
        <div className="divide-y divide-stroke-soft">
          {largestFiles.map((file) => (
            <div key={file.fileId} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-ink" title={file.relativePath}>{file.name}</div>
                <div className="truncate text-[11.5px] text-faint" title={file.relativePath}>{file.relativePath}</div>
              </div>
              <div className="flex items-center gap-3 text-[12px] text-muted">
                <span>{file.category}</span>
                <span className="tabular font-semibold text-ink">{file.formattedSize}</span>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <div className="mt-4 text-[11.5px] leading-relaxed text-faint">
        Potential savings do not mean confirmed savings. Files may be required at runtime or by project conventions. Review findings before any future cleanup phase.
      </div>

      <Link to="/overview" className="mt-4 inline-flex text-[12.5px] font-medium text-mint hover:opacity-80">← Back to Project Overview</Link>
    </div>
  )
}
