import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import { getProjectHistory, getScanHistory, getProjectActivityHistory, getScanHistoryDetail } from '../lib/api.js'

const TABS = ['Projects', 'Scans', 'Cleanup', 'Restore', 'Permanent Deletion']
const fmtDate = (value) => value ? new Date(value).toLocaleString() : '—'
const fmtSize = (value) => `${(Number(value || 0) / 1048576).toFixed(2)} MB`
const cell = 'px-4 py-3 text-sm text-muted whitespace-nowrap'

export default function History() {
  const [tab, setTab] = useState('Projects')
  const [projects, setProjects] = useState([])
  const [scans, setScans] = useState([])
  const [cleanup, setCleanup] = useState([])
  const [restore, setRestore] = useState([])
  const [deleted, setDeleted] = useState([])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [projectFilter, setProjectFilter] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true); setError('')
      try {
        const projectRows = await getProjectHistory()
const historyGroups = await Promise.all(
  projectRows.map(async (p) => {
    const [s, c, r, d] = await Promise.all([
      getScanHistory(p.id),
      getProjectActivityHistory(p.id, 'cleanup'),
      getProjectActivityHistory(p.id, 'restore'),
      getProjectActivityHistory(p.id, 'permanent-deletions'),
    ])

    return {
      project: p,
      scans: Array.isArray(s) ? s : [],
      cleanup: Array.isArray(c) ? c : [],
      restore: Array.isArray(r) ? r : [],
      deleted: Array.isArray(d) ? d : [],
    }
  })
)

if (!active) return

setProjects(Array.isArray(projectRows) ? projectRows : [])

setScans(
  historyGroups.flatMap(({ project, scans }) =>
    scans.map((x) => ({
      ...x,
      projectId: x.projectId || project.id,
      projectName: project.name || 'Unknown',
    }))
  )
)

setCleanup(
  historyGroups.flatMap(({ cleanup }) => cleanup)
)

setRestore(
  historyGroups.flatMap(({ restore }) => restore)
)

setDeleted(
  historyGroups.flatMap(({ deleted }) => deleted)
)
      } catch (e) { if (active) setError(e.message || 'Could not load history.') }
      finally { if (active) setLoading(false) }
    }
    load(); return () => { active = false }
  }, [])

  const allRows = tab === 'Projects' ? projects : tab === 'Scans' ? scans : tab === 'Cleanup' ? cleanup : tab === 'Restore' ? restore : deleted
  const filtered = useMemo(() => allRows.filter((row) => {
    const text = `${row.name || ''} ${row.projectName || ''} ${row.id || ''} ${row.fileName || ''} ${row.originalPath || ''} ${row.reason || ''}`.toLowerCase()
    const date = row.importedAt || row.startedAt || row.createdAt || row.restoredAt || row.permanentlyDeletedAt
    return (!query || text.includes(query.toLowerCase())) && (!status || row.status === status) && (!projectFilter || row.id === projectFilter || row.projectId === projectFilter) && (!fromDate || (date && new Date(date) >= new Date(`${fromDate}T00:00:00`))) && (!toDate || (date && new Date(date) <= new Date(`${toDate}T23:59:59`)))
  }), [allRows, query, status, projectFilter, fromDate, toDate])
  const pageSize = 10; const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize)); const visible = filtered.slice((page - 1) * pageSize, page * pageSize)
  useEffect(() => setPage(1), [tab, query, status, projectFilter, fromDate, toDate])

  const openProject = (id) => { localStorage.setItem('codesweep.currentProjectId', id); navigate('/overview') }
  const openScan = async (row) => { try { setDetail(await getScanHistoryDetail(row.projectId, row.scanId)) } catch (e) { setError(e.message) } }
  const th = 'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-faint'

  return <div>
    <PageHeader title="History" description="Explore imported projects, previous scans, cleanup, restoration and permanent deletion records." />
    <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
      {[['Total Projects', projects.length], ['Total Scans', scans.length], ['Cleanup Operations', new Set(cleanup.map((r) => r.cleanupId).filter(Boolean)).size], ['Restored Files', restore.length], ['Permanently Deleted', deleted.length]].map(([label, value]) => <div key={label} className="rounded-xl border border-stroke bg-surface p-4"><p className="text-xs text-muted">{label}</p><p className="mt-2 text-2xl font-bold text-ink">{value}</p></div>)}
    </div>
    <div className="mb-4 flex flex-wrap gap-2">{TABS.map((item) => <button key={item} onClick={() => { setTab(item); setDetail(null) }} className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === item ? 'bg-mint text-slate-950' : 'border border-stroke bg-surface text-muted hover:text-ink'}`}>{item}</button>)}</div>
    <div className="mb-4 flex flex-wrap gap-2 rounded-xl border border-stroke bg-surface p-3">
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search history..." className="min-w-[200px] flex-1 rounded-lg border border-stroke bg-canvas px-3 py-2 text-sm text-ink" />
      <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="rounded-lg border border-stroke bg-canvas px-3 py-2 text-sm text-ink"><option value="">All projects</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-stroke bg-canvas px-3 py-2 text-sm text-ink"><option value="">All statuses</option>{[...new Set(allRows.map((r) => r.status).filter(Boolean))].map((s) => <option key={s}>{s}</option>)}</select>
      <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="rounded-lg border border-stroke bg-canvas px-3 py-2 text-sm text-ink" aria-label="From date" />
      <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="rounded-lg border border-stroke bg-canvas px-3 py-2 text-sm text-ink" aria-label="To date" />
    </div>
    {error && <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</div>}
    {loading ? <div className="rounded-xl border border-stroke bg-surface p-10 text-center text-sm text-muted">Loading history...</div> : filtered.length === 0 ? <div className="rounded-xl border border-stroke bg-surface p-10 text-center text-sm text-muted">No {tab.toLowerCase()} records found.</div> : <div className="overflow-x-auto rounded-xl border border-stroke bg-surface"><table className="w-full border-collapse"><thead className="border-b border-stroke bg-surface-alt"><tr>{(tab === 'Projects' ? ['Project', 'Project ID', 'Import', 'Imported', 'Size', 'Files', 'Last Scan', 'Status', ''] : tab === 'Scans' ? ['Project', 'Scan Date', 'Files', 'Size', 'Duplicates', 'Large', 'Temporary', 'Unused', 'Broken refs', 'Health', 'Status', ''] : (tab === 'Permanent Deletion' ? ['Project', 'File', 'Original Path', 'Size', 'Deletion Method', 'Date', 'Status'] : ['Project', 'File', 'Original Path', 'Size', 'Reason', 'Date', 'Status'])).map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead><tbody className="divide-y divide-stroke-soft">
      {visible.map((r) => tab === 'Projects' ? <tr key={r.id}><td className={`${cell} font-semibold text-ink`}>{r.name}</td><td className={`${cell} font-mono text-xs`}>{r.id.slice(0, 8)}…</td><td className={cell}>{r.importType}</td><td className={cell}>{fmtDate(r.importedAt)}</td><td className={cell}>{fmtSize(r.projectSize)}</td><td className={cell}>{r.totalFiles}</td><td className={cell}>{fmtDate(r.lastScanAt)}</td><td className={cell}>{r.status}</td><td className={cell}><div className="flex gap-1.5"><button onClick={() => openProject(r.id)} className="rounded-md border border-stroke px-2.5 py-1.5 text-xs text-ink">View</button><button onClick={() => { setTab('Scans'); setQuery(r.name); setProjectFilter(r.id) }} className="rounded-md border border-stroke px-2.5 py-1.5 text-xs text-ink">Scans</button><button onClick={() => { localStorage.setItem('codesweep.currentProjectId', r.id); navigate('/reports') }} className="rounded-md border border-stroke px-2.5 py-1.5 text-xs text-ink">Report</button></div></td></tr>
      : tab === 'Scans' ? <tr key={r.scanId}><td className={`${cell} font-medium text-ink`}>{r.projectName}</td><td className={cell}>{fmtDate(r.startedAt)}</td><td className={cell}>{r.totalFiles}</td><td className={cell}>{fmtSize(r.totalSize)}</td><td className={cell}>{r.duplicateFiles}</td><td className={cell}>{r.largeFiles}</td><td className={cell}>{r.temporaryFiles}</td><td className={cell}>{r.potentiallyUnused}</td><td className={cell}>{r.brokenReferences}</td><td className={cell}>{r.healthScore ?? '—'}</td><td className={cell}>{r.status}</td><td className={cell}><button onClick={() => openScan(r)} className="rounded-md border border-stroke px-3 py-1.5 text-xs text-ink">Details</button></td></tr>
      : <tr key={r.id}><td className={`${cell} font-medium text-ink`}>{r.projectName}</td><td className={cell}>{r.fileName}</td><td className={`${cell} max-w-[240px] truncate`}>{r.originalPath}</td><td className={cell}>{fmtSize(r.fileSize)}</td><td className={cell}>{tab === 'Permanent Deletion' ? (r.deletionMethod || '—') : (r.reason || '—')}</td><td className={cell}>{fmtDate(tab === 'Restore' ? r.restoredAt : tab === 'Permanent Deletion' ? r.permanentlyDeletedAt : r.createdAt)}</td><td className={cell}>{r.status}</td></tr>)}
      </tbody></table><div className="flex items-center justify-between border-t border-stroke px-4 py-3 text-xs text-muted"><span>{filtered.length} records</span><div className="flex items-center gap-2"><button disabled={page <= 1} onClick={() => setPage((v) => v - 1)} className="rounded border border-stroke px-3 py-1 disabled:opacity-40">Previous</button><span>Page {page} / {totalPages}</span><button disabled={page >= totalPages} onClick={() => setPage((v) => v + 1)} className="rounded border border-stroke px-3 py-1 disabled:opacity-40">Next</button></div></div></div>}
    {detail && <div className="mt-5 rounded-xl border border-stroke bg-surface p-5">
      <div className="flex items-center justify-between"><h2 className="font-semibold text-ink">Scan details — {detail.scanId.slice(0, 8)}</h2><button onClick={() => setDetail(null)} className="text-sm text-muted">Close</button></div>
      <p className="mt-2 text-sm text-muted">{detail.status} · {detail.totalFiles} files · {fmtSize(detail.totalSize)} · Health {detail.health?.score ?? '—'}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[['Large files', detail.largeFiles], ['Temporary files', detail.temporaryFiles], ['Backup files', detail.backupFiles], ['Build artifacts', detail.buildArtifacts], ['Potentially unused', detail.potentiallyUnused], ['Broken references', detail.brokenReferences]].map(([label, value]) => <div key={label} className="rounded-lg bg-canvas p-3"><p className="text-xs text-muted">{label}</p><p className="mt-1 text-lg font-semibold text-ink">{value}</p></div>)}</div>
      {detail.storage?.breakdown && <div className="mt-4"><h3 className="mb-2 text-sm font-semibold text-ink">Storage breakdown</h3><div className="grid gap-2 sm:grid-cols-2">{detail.storage.breakdown.map((r) => <div key={r.label} className="rounded-lg bg-canvas px-3 py-2 text-xs text-muted">{r.label}<span className="float-right">{fmtSize(r.bytes)} · {r.percentage}%</span></div>)}</div></div>}
      <div className="mt-4"><h3 className="mb-2 text-sm font-semibold text-ink">Saved file records</h3><div className="grid gap-2 sm:grid-cols-2">{(detail.fileRecords || []).slice(0, 20).map((f) => <div key={f.path} className="rounded-lg bg-canvas px-3 py-2 text-xs text-muted">{f.path}<span className="float-right">{fmtSize(f.size)}</span></div>)}</div><p className="mt-2 text-xs text-faint">Showing up to 20 of {detail.fileRecordCount || 0} saved file records in this preview.</p></div>
    </div>}
  </div>
}
