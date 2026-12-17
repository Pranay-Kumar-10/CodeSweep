import { useEffect, useState } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import Panel from '../components/Panel.jsx'
import StatCard from '../components/StatCard.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { getReferences, getBrokenReferences, ApiError } from '../lib/api.js'
import { useCurrentProject } from '../hooks/useCurrentProject.js'

function statusTone(status) {
  if (status === 'RESOLVED') return 'clean'
  if (status === 'EXTERNAL') return 'moderate'
  return 'attention'
}

function statusLabel(status) {
  if (status === 'RESOLVED') return 'Resolved'
  if (status === 'EXTERNAL') return 'External'
  return 'Unresolved'
}

export default function References() {
  const { project, loading: projectLoading } = useCurrentProject()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [brokenData, setBrokenData] = useState(null)

  useEffect(() => {
    let cancelled = false
    if (!project?.id) {
      setLoading(false)
      return undefined
    }
    setLoading(true)
    setError('')
    Promise.all([getReferences(project.id), getBrokenReferences(project.id)])
      .then(([result, broken]) => {
        if (cancelled) return
        setData(result)
        setBrokenData(broken)
      })
      .catch((err) => { if (!cancelled) setError(err instanceof ApiError ? err.message : 'Could not load references.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [project?.id])

  const references = Array.isArray(data?.references) ? data.references.filter(Boolean) : []
  const filtered = filter === 'ALL'
    ? references
    : references.filter((r) => r.status === filter)

  if (projectLoading || loading) {
    return <PageHeader title="References" description="Analyzing static code references…" badge="Loading" />
  }

  if (!project) {
    return <EmptyState title="No project available" description="Upload and scan a project before viewing code references." />
  }

  if (error) {
    return (
      <div>
        <PageHeader title="References" description="Static relationships between project files." />
        <div className="rounded-lg border border-coral-dim bg-coral-dim/40 px-4 py-3 text-[13px] text-coral">{error}</div>
      </div>
    )
  }

  if (!data) {
    return <EmptyState title="Scan required" description="Please scan the project before analyzing references." />
  }

  return (
    <div>
      <PageHeader
        title="References"
        description="Static code references detected from imports, requires, includes, scripts, stylesheets, and PHP includes."
        badge={`${data.totalReferences ?? filtered.length} references`}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total References" value={data.totalReferences} accent="violet" />
        <StatCard label="Resolved" value={data.resolvedReferences} accent="mint" />
        <StatCard label="External" value={data.externalReferences} accent="amber" />
        <StatCard label="Unresolved" value={data.unresolvedReferences} accent="coral" />
      </div>

      <Panel title="Reference relationships" description="Unresolved means the static resolver could not find a matching project file. It is not classified as a broken reference in Phase 6." className="mt-5">
        <div className="mb-4 flex flex-wrap gap-2">
          {[
            ['ALL', 'All'],
            ['RESOLVED', 'Resolved'],
            ['EXTERNAL', 'External'],
            ['UNRESOLVED', 'Unresolved'],
          ].map(([value, label]) => (
            <button
              key={value}
              onClick={() => setFilter(value)}
              className={`rounded-lg border px-3 py-1.5 text-[12px] font-medium ${filter === value ? 'border-mint bg-mint-dim text-mint' : 'border-stroke-soft text-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="No references found" description="No references match the selected filter in the latest scan." />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-stroke-soft">
            <table className="min-w-full text-left">
              <thead className="bg-surface-alt/60">
                <tr className="border-b border-stroke-soft text-[11px] uppercase tracking-wide text-faint">
                  <th className="px-4 py-3 font-medium">Source File</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Line</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Resolved To</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stroke-soft">
                {filtered.map((r) => (
                  <tr key={r.id} className="align-top hover:bg-surface-alt/30">
                    <td className="px-4 py-3 font-mono text-[12px] text-ink">{r.sourcePath}</td>
                    <td className="px-4 py-3 font-mono text-[12px] text-muted">{r.referenceText}</td>
                    <td className="px-4 py-3 text-[12px] text-muted">{r.referenceType}</td>
                    <td className="px-4 py-3 text-[12px] tabular text-muted">{r.lineNumber ?? '—'}</td>
                    <td className="px-4 py-3"><StatusBadge tone={statusTone(r.status)}>{statusLabel(r.status)}</StatusBadge></td>
                    <td className="px-4 py-3 font-mono text-[12px] text-muted">{r.resolvedPath || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="Broken References" description="Only unresolved local/project references are shown here. External dependencies are not treated as broken." className="mt-5">
        {Array.isArray(brokenData?.references) && brokenData.references.length ? (
          <div className="overflow-x-auto rounded-lg border border-stroke-soft">
            <table className="min-w-full text-left">
              <thead className="bg-surface-alt/60">
                <tr className="border-b border-stroke-soft text-[11px] uppercase tracking-wide text-faint">
                  <th className="px-4 py-3 font-medium">Source File</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Line</th>
                  <th className="px-4 py-3 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stroke-soft">
                {brokenData.references.map((r) => (
                  <tr key={r.id} className="align-top hover:bg-surface-alt/30">
                    <td className="px-4 py-3 font-mono text-[12px] text-ink">{r.sourcePath}</td>
                    <td className="px-4 py-3 font-mono text-[12px] text-muted">{r.referenceText}</td>
                    <td className="px-4 py-3 text-[12px] tabular text-muted">{r.lineNumber ?? '—'}</td>
                    <td className="px-4 py-3 text-[12px] text-muted">{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No broken references detected" description="No unresolved local/project references were confirmed by the static resolver." />
        )}
      </Panel>
    </div>
  )
}
