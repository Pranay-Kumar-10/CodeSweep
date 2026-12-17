import { useEffect, useMemo, useState } from 'react'
import PageHeader from '../components/PageHeader.jsx'
import { getProjectHistory, getScanHistory, getProjectReports, generateProjectReport, downloadProjectReport } from '../lib/api.js'

const PDF_OPTIONS = [
  ['PROJECT_ANALYSIS', 'Project Analysis Report'], ['STORAGE', 'Storage Report'],
  ['CLEANUP', 'Cleanup Report'], ['COMPLETE_PROJECT', 'Complete Project Report'],
]
const CSV_OPTIONS = [
  ['SCAN_HISTORY', 'Scan History CSV'], ['FILE_FINDINGS', 'File Findings CSV'],
  ['CLEANUP_HISTORY', 'Cleanup History CSV'], ['STORAGE_ANALYSIS', 'Storage Analysis CSV'],
]
const dateText = (v) => v ? new Date(v).toLocaleString() : '—'

export default function Reports() {
  const [projects, setProjects] = useState([])
  const [projectId, setProjectId] = useState(() => localStorage.getItem('codesweep.currentProjectId') || '')
  const [scans, setScans] = useState([])
  const [scanId, setScanId] = useState('')
  const [format, setFormat] = useState('PDF')
  const [reportType, setReportType] = useState('PROJECT_ANALYSIS')
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const types = format === 'PDF' ? PDF_OPTIONS : CSV_OPTIONS

  useEffect(() => {
    getProjectHistory().then((rows) => { setProjects(rows); if (!projectId && rows[0]) setProjectId(rows[0].id); else if (projectId && !rows.some((p) => p.id === projectId) && rows[0]) setProjectId(rows[0].id) }).catch((e) => setError(e.message)).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (projectId) localStorage.setItem('codesweep.currentProjectId', projectId)
    if (!projectId) { setScans([]); setReports([]); return }
    let active = true
    Promise.all([getScanHistory(projectId), getProjectReports(projectId)]).then(([scanRows, reportRows]) => {
      if (!active) return
      setScans(scanRows); setReports(reportRows); setScanId(scanRows.find((s) => ['COMPLETED', 'COMPLETED_WITH_WARNINGS'].includes(s.status))?.scanId || '')
    }).catch((e) => { if (active) setError(e.message) })
    return () => { active = false }
  }, [projectId])

  useEffect(() => { setReportType(types[0][0]) }, [format])
  const completedScans = useMemo(() => scans.filter((s) => ['COMPLETED', 'COMPLETED_WITH_WARNINGS'].includes(s.status)), [scans])

  async function onGenerate() {
    setError(''); setSuccess('')
    if (!projectId) return setError('Import a project before generating a report.')
    if (!scanId) return setError('This project has no completed scan. Scan it before generating a report.')
    setGenerating(true)
    try {
      const report = await generateProjectReport(projectId, { scanId, reportType, format })
      setReports((old) => [report, ...old])
      setSuccess(`${report.filename} generated successfully.`)
    } catch (e) { setError(e.message) }
    finally { setGenerating(false) }
  }

  return <div>
    <PageHeader title="Reports" description="Generate and download project analysis, storage, cleanup and history reports." />
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
      <section className="rounded-xl border border-stroke bg-surface p-5">
        <h2 className="text-base font-semibold text-ink">Generate a report</h2>
        <p className="mt-1 text-sm text-muted">Choose a project, a completed scan and the report format.</p>
        {loading ? <p className="mt-5 text-sm text-muted">Loading projects...</p> : <div className="mt-5 space-y-4">
          <label className="block"><span className="mb-1.5 block text-xs font-medium text-muted">Select Project</span><select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-full rounded-lg border border-stroke bg-canvas px-3 py-2.5 text-sm text-ink"><option value="">Choose a project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.importType})</option>)}</select></label>
          <label className="block"><span className="mb-1.5 block text-xs font-medium text-muted">Select Scan</span><select value={scanId} onChange={(e) => setScanId(e.target.value)} disabled={!completedScans.length} className="w-full rounded-lg border border-stroke bg-canvas px-3 py-2.5 text-sm text-ink"><option value="">{completedScans.length ? 'Choose a completed scan' : 'No completed scans available'}</option>{completedScans.map((s) => <option key={s.scanId} value={s.scanId}>{dateText(s.completedAt || s.startedAt)} · {s.status} · {s.totalFiles} files</option>)}</select></label>
          <div className="grid gap-4 sm:grid-cols-2"><label className="block"><span className="mb-1.5 block text-xs font-medium text-muted">Format</span><select value={format} onChange={(e) => setFormat(e.target.value)} className="w-full rounded-lg border border-stroke bg-canvas px-3 py-2.5 text-sm text-ink"><option>PDF</option><option>CSV</option></select></label><label className="block"><span className="mb-1.5 block text-xs font-medium text-muted">Report Type</span><select value={reportType} onChange={(e) => setReportType(e.target.value)} className="w-full rounded-lg border border-stroke bg-canvas px-3 py-2.5 text-sm text-ink">{types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
          {projectId && completedScans.length === 0 && <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300">This project has not completed a scan. Run a scan before creating reports.</p>}
          <button onClick={onGenerate} disabled={generating || !projectId || !scanId} className="w-full rounded-lg bg-mint px-4 py-2.5 text-sm font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50">{generating ? 'Generating report...' : 'Generate Report'}</button>
        </div>}
        {error && <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}
        {success && <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">{success}</p>}
      </section>
      <section className="rounded-xl border border-stroke bg-surface p-5"><h2 className="text-base font-semibold text-ink">Report formats</h2><div className="mt-4 space-y-3 text-sm text-muted"><div className="rounded-lg bg-canvas p-3"><p className="font-semibold text-ink">PDF reports</p><p className="mt-1">Project analysis, storage, cleanup and complete project reports with CodeSweep branding and page numbers.</p></div><div className="rounded-lg bg-canvas p-3"><p className="font-semibold text-ink">CSV exports</p><p className="mt-1">Scan history, file findings, cleanup history and storage breakdown for spreadsheet analysis.</p></div></div></section>
    </div>
    <section className="mt-6 rounded-xl border border-stroke bg-surface p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-base font-semibold text-ink">Generated report history</h2><p className="mt-1 text-xs text-muted">Previously generated reports for the selected project.</p></div><span className="rounded-full bg-canvas px-3 py-1 text-xs text-muted">{reports.length} reports</span></div>
      {!projectId ? <p className="mt-5 text-sm text-muted">Select a project to view its reports.</p> : reports.length === 0 ? <p className="mt-5 rounded-lg bg-canvas p-5 text-center text-sm text-muted">No reports generated yet.</p> : <div className="mt-4 divide-y divide-stroke-soft">{reports.map((r) => <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-medium text-ink">{r.filename}</p><p className="mt-1 text-xs text-muted">{r.reportType.replace(/_/g, ' ')} · {r.format} · {dateText(r.createdAt)} · {(r.fileSize / 1024).toFixed(1)} KB</p></div><button onClick={() => downloadProjectReport(projectId, r).catch((e) => setError(e.message))} className="rounded-lg border border-stroke px-3 py-2 text-xs font-medium text-ink hover:border-mint">Download</button></div>)}</div>}
    </section>
  </div>
}
