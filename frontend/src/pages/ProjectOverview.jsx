import { useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import Panel from '../components/Panel.jsx'
import HealthScore from '../components/HealthScore.jsx'
import DataTable from '../components/DataTable.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import ExportProjectButton from '../components/ExportProjectButton.jsx'
import { useCurrentProject } from '../hooks/useCurrentProject.js'
import { startScan, ApiError } from '../lib/api.js'
import { project, structureSummary, findingsSummary } from '../data/dummyData.js'

function formatBytes(bytes) {
  if (bytes == null) return '—'
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

function formatDuration(ms) {
  if (ms == null) return '—'
  return `${(ms / 1000).toFixed(2)} seconds`
}

const SCAN_STATUS_LABEL = {
  COMPLETED: 'Scan Completed',
  COMPLETED_WITH_WARNINGS: 'Scan Completed (with warnings)',
  FAILED: 'Scan Failed',
}

export default function ProjectOverview() {
  const { project: liveProject, loading, refetch } = useCurrentProject()

  if (loading) {
    return (
      <div>
        <PageHeader title="Project Overview" description="Loading the current project…" />
      </div>
    )
  }

  if (liveProject) {
    return <LiveProjectOverview project={liveProject} onScanned={refetch} />
  }

  return <DemoProjectOverview />
}

function LiveProjectOverview({ project: p, onScanned }) {
  const [scanning, setScanning] = useState(false)
  const [scanError, setScanError] = useState('')

  const hasScan = Boolean(p.scan)
  const hasDuplicates = Boolean(p.duplicates)
  const hasFindings = Boolean(p.findings)
  const scanFailed = p.status === 'FAILED'

  const handleScan = async () => {
    setScanning(true)
    setScanError('')
    try {
      await startScan(p.id)
      onScanned()
    } catch (err) {
      setScanError(err instanceof ApiError ? err.message : 'Something went wrong while scanning the project. Please try again.')
    } finally {
      setScanning(false)
    }
  }

  const badge = scanning
    ? 'Scanning…'
    : scanFailed
      ? 'Scan Failed'
      : hasScan
        ? SCAN_STATUS_LABEL[p.scan.status] || 'Scanned'
        : 'Ready to Scan'

  return (
    <div>
      <PageHeader
        title="Project Overview"
        description="Your most recently uploaded project."
        badge={badge}
        actions={
          <div className="flex items-center gap-2.5">
            <ExportProjectButton projectId={p.id} />
            {hasScan && (
              <Link to="/files" className="rounded-lg border border-stroke-soft px-4 py-2 text-[13px] font-medium text-muted hover:text-ink">
                View Files
              </Link>
            )}
            <Link to="/upload" className="rounded-lg border border-stroke-soft px-4 py-2 text-[13px] font-medium text-muted hover:text-ink">
              Upload a different project
            </Link>
          </div>
        }
      />

      {scanError && (
        <div className="mb-5 rounded-lg border border-coral-dim bg-coral-dim/40 px-4 py-3 text-[13px] text-coral">
          {scanError}
        </div>
      )}

      {p.analysisStale && (
        <div role="status" className="mb-5 rounded-lg border border-amber-dim bg-amber-dim/20 px-4 py-3 text-[13px] text-muted">
          <span className="font-semibold text-ink">Project files have changed.</span> Run a new scan to refresh CodeSweep analysis and dashboard statistics.
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel title="Project details" className="lg:col-span-1">
          <dl className="space-y-3.5">
            {[
              ['Project name', p.name],
              ['ZIP filename', p.zipFilename],
              ['Upload date', formatDate(p.uploadedAt)],
              ['Project ID', p.id],
              ['Extraction status', 'Extracted'],
              ['Upload status', 'Uploaded'],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 border-b border-stroke-soft pb-3 last:border-0 last:pb-0">
                <dt className="shrink-0 text-[12.5px] text-muted">{label}</dt>
                <dd className="truncate text-right text-[13px] font-semibold text-ink" title={String(value ?? '')}>
                  {value ?? '—'}
                </dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel title="Scan status" className="lg:col-span-2">
          {scanning ? (
            <ScanningState />
          ) : hasScan ? (
            <ScanSummary scan={p.scan} phase8={p.phase8} onRescan={handleScan} />
          ) : (
            <NotScannedState onScan={handleScan} failed={scanFailed} />
          )}
        </Panel>
      </div>

      <Panel
        title="Finding counts"
        description={hasFindings || hasDuplicates ? 'Basic findings from the latest scan' : 'Available once analysis is implemented'}
        className="mt-5"
        actions={
          hasDuplicates && (
            <Link to="/duplicates" className="text-[12.5px] font-medium text-mint hover:opacity-80">
              View duplicates
            </Link>
          )
        }
      >
        {hasDuplicates && p.duplicates.totalDuplicateGroups > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg border border-stroke-soft bg-surface-alt/30 px-4 py-2.5 text-[12.5px]">
            <span className="text-muted">
              Duplicate Files: <span className="font-semibold text-ink">{p.duplicates.totalDuplicateFiles}</span>
            </span>
            <span className="text-muted">
              Potential Savings: <span className="font-semibold text-mint">{formatBytes(p.duplicates.potentialSavings)}</span>
            </span>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
          {findingsSummary.filter((f) => !['unused', 'broken'].includes(f.key)).map((f) => {
            const isDuplicatesRow = f.key === 'duplicates'
            const findingCounts = {
              large: p.findings?.largeFiles,
              temp: p.findings?.temporaryFiles,
              artifacts: p.findings?.buildArtifacts,
            }
            const findingLinks = {
              duplicates: '/duplicates',
              large: '/large-files',
              temp: '/temporary-files',
              artifacts: '/build-artifacts',
            }
            const showReal = isDuplicatesRow && hasDuplicates
            const count = isDuplicatesRow ? p.duplicates?.totalDuplicateGroups : findingCounts[f.key]
            const hasRealCount = Number.isFinite(count)
            const canView = hasScan && hasRealCount && Boolean(findingLinks[f.key])
            return (
              <div key={f.key} className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-3 text-center">
                {showReal || hasRealCount ? (
                  <div className="text-[20px] font-bold tabular text-ink">{count}</div>
                ) : (
                  <div className="text-[13px] font-semibold text-faint">{hasScan ? 'Not analyzed' : 'Not scanned'}</div>
                )}
                <div className="mt-0.5 text-[11px] leading-tight text-muted">{f.label}</div>
                {canView && (
                  <Link to={findingLinks[f.key]} className="mt-2 inline-flex rounded-md border border-stroke-soft px-2 py-1 text-[11px] font-medium text-mint hover:text-ink">
                    View {isDuplicatesRow ? 'Duplicates' : 'Files'}
                  </Link>
                )}
              </div>
            )
          })}
          <div className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-3 text-center">
            {Number.isFinite(p.references?.totalReferences) ? (
              <div className="text-[20px] font-bold tabular text-ink">{p.references.totalReferences}</div>
            ) : (
              <div className="text-[13px] font-semibold text-faint">{hasScan ? 'Not analyzed' : 'Not scanned'}</div>
            )}
            <div className="mt-0.5 text-[11px] leading-tight text-muted">References</div>
            {hasScan && Number.isFinite(p.references?.totalReferences) && (
              <Link to="/references" className="mt-2 inline-flex rounded-md border border-stroke-soft px-2 py-1 text-[11px] font-medium text-mint hover:text-ink">
                View References
              </Link>
            )}
          </div>
          <div className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-3 text-center">
            {Number.isFinite(p.findings?.backupFiles) ? (
              <div className="text-[20px] font-bold tabular text-ink">{p.findings.backupFiles}</div>
            ) : (
              <div className="text-[13px] font-semibold text-faint">{hasScan ? 'Not analyzed' : 'Not scanned'}</div>
            )}
            <div className="mt-0.5 text-[11px] leading-tight text-muted">Backup Files</div>
            {hasScan && Number.isFinite(p.findings?.backupFiles) && (
              <Link to="/backup-files" className="mt-2 inline-flex rounded-md border border-stroke-soft px-2 py-1 text-[11px] font-medium text-mint hover:text-ink">
                View Files
              </Link>
            )}
          </div>
          <div className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-3 text-center">
            {Number.isFinite(p.phase7?.potentiallyUnusedSourceFiles) ? <div className="text-[20px] font-bold tabular text-ink">{p.phase7.potentiallyUnusedSourceFiles}</div> : <div className="text-[13px] font-semibold text-faint">{hasScan ? 'Not analyzed' : 'Not scanned'}</div>}
            <div className="mt-0.5 text-[11px] leading-tight text-muted">Potentially Unused Source</div>
            {hasScan && Number.isFinite(p.phase7?.potentiallyUnusedSourceFiles) && <Link to="/unused" className="mt-2 inline-flex rounded-md border border-stroke-soft px-2 py-1 text-[11px] font-medium text-mint hover:text-ink">View Files</Link>}
          </div>
          <div className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-3 text-center">
            {Number.isFinite(p.phase7?.potentiallyUnusedAssets) ? <div className="text-[20px] font-bold tabular text-ink">{p.phase7.potentiallyUnusedAssets}</div> : <div className="text-[13px] font-semibold text-faint">{hasScan ? 'Not analyzed' : 'Not scanned'}</div>}
            <div className="mt-0.5 text-[11px] leading-tight text-muted">Potentially Unused Assets</div>
            {hasScan && Number.isFinite(p.phase7?.potentiallyUnusedAssets) && <Link to="/unused" className="mt-2 inline-flex rounded-md border border-stroke-soft px-2 py-1 text-[11px] font-medium text-mint hover:text-ink">View Assets</Link>}
          </div>
          <div className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-3 text-center">
            {Number.isFinite(p.phase7?.totalBrokenReferences) ? <div className="text-[20px] font-bold tabular text-ink">{p.phase7.totalBrokenReferences}</div> : <div className="text-[13px] font-semibold text-faint">{hasScan ? 'Not analyzed' : 'Not scanned'}</div>}
            <div className="mt-0.5 text-[11px] leading-tight text-muted">Broken References</div>
            {hasScan && Number.isFinite(p.phase7?.totalBrokenReferences) && <Link to="/references" className="mt-2 inline-flex rounded-md border border-stroke-soft px-2 py-1 text-[11px] font-medium text-mint hover:text-ink">View References</Link>}
          </div>
        </div>
      </Panel>

      {p.analysisStale && (
        <div className="mb-5 rounded-xl border border-amber-dim bg-amber-dim/20 px-5 py-4">
          <div className="text-[13px] font-semibold text-ink">Analysis outdated</div>
          <p className="mt-1 text-[12.5px] text-muted">Files were moved to Safe Trash after the last scan. Run a new scan to refresh the stored findings, storage analysis, and health score.</p>
        </div>
      )}

      {hasScan && p.phase8 && (
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Panel title="Health score" description="Calculated from the latest Phase 4–7 findings.">
            {p.phase8.health ? (
              <>
                <HealthScore score={p.phase8.health.score} />
                <Link to="/" className="mt-4 inline-flex text-[12.5px] font-medium text-mint hover:opacity-80">View health score on Dashboard →</Link>
              </>
            ) : (
              <div className="text-[12.5px] text-muted">Health score is not available yet because prerequisite Phase 7 analysis is incomplete.</div>
            )}
          </Panel>
          <Panel title="Storage analysis" description={p.phase8.storage?.totalFormatted ? `${p.phase8.storage.totalFormatted} total storage` : 'Calculated from scanned files.'}>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-3">
                <div className="text-[18px] font-bold tabular text-ink">{p.phase8.storage?.potentialSavingsFormatted || '—'}</div>
                <div className="mt-0.5 text-[11px] text-muted">Potential savings</div>
              </div>
              <div className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-3">
                <div className="text-[18px] font-bold tabular text-ink">{p.phase8.storage?.largestFiles?.[0]?.formattedSize || '—'}</div>
                <div className="mt-0.5 text-[11px] text-muted">Largest file</div>
              </div>
            </div>
            <Link to="/storage" className="mt-4 flex items-center justify-center rounded-lg border border-stroke-soft py-2 text-[12.5px] font-medium text-muted hover:text-ink">View Storage Analysis</Link>
          </Panel>
        </div>
      )}

      <Panel title="Project structure summary" description="A full folder-by-folder breakdown arrives in a later phase" className="mt-5">
        <div className="flex items-center justify-between rounded-lg border border-dashed border-stroke-soft bg-surface-alt/30 px-4 py-3">
          <div>
            <div className="text-[13px] font-medium text-ink">
              {hasScan
                ? `${p.scan.totalFiles} files scanned · ${formatBytes(p.scan.totalSize)}`
                : `${p.extractedFileCount ?? '—'} files extracted · ${formatBytes(p.extractedSizeBytes)}`}
            </div>
            <div className="mt-0.5 text-[12px] text-muted">
              {hasScan ? 'Phase 7 adds potentially unused source/assets and broken-reference analysis without modifying the project.' : 'Run a scan to collect file-level metadata.'}
            </div>
          </div>
          <StatusBadge>{hasScan ? (p.scan.status === 'COMPLETED' ? 'Clean' : 'Attention') : 'Ready to Scan'}</StatusBadge>
        </div>
      </Panel>
    </div>
  )
}

function NotScannedState({ onScan, failed }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-6 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-surface-raised text-[13px] font-semibold text-faint">
        {failed ? '!' : 'N/A'}
      </span>
      <div>
        <div className="text-[14px] font-semibold text-ink">{failed ? 'Last scan failed' : 'Not scanned yet'}</div>
        <p className="mt-1 max-w-xs text-[12.5px] leading-relaxed text-muted">
          {failed
            ? 'Something went wrong during the last scan attempt. You can try again below.'
            : "This project has been uploaded and extracted, but hasn't been scanned. File metadata will appear here once scanning finishes."}
        </p>
      </div>
      <button
        onClick={onScan}
        className="rounded-lg bg-mint px-4 py-2 text-[13px] font-semibold text-[var(--cs-primary-contrast)] hover:opacity-90"
      >
        {failed ? 'Retry Scan' : 'Start Scan'}
      </button>
    </div>
  )
}

function ScanningState() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-6 text-center">
      <span className="relative flex h-10 w-10 shrink-0">
        <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-mint-dim border-t-mint" />
      </span>
      <div>
        <div className="text-[14px] font-semibold text-ink">Scanning project…</div>
        <p className="mt-1 max-w-xs text-[12.5px] leading-relaxed text-muted">
          Walking every file, reading metadata, and computing checksums. This can take a moment for larger projects.
        </p>
      </div>
    </div>
  )
}

function ScanSummary({ scan, phase8, onRescan }) {
  const isClean = scan.status === 'COMPLETED'
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className={`flex h-11 w-11 items-center justify-center rounded-full ${isClean ? 'bg-mint-dim text-mint' : 'bg-amber-dim text-amber'}`}>
          {isClean ? '✓' : '!'}
        </span>
        <div>
          <div className="text-[14.5px] font-semibold text-ink">
            {isClean ? 'Scan completed' : 'Scan completed with warnings'}
          </div>
          <div className="text-[12px] text-muted">Finished {formatDate(scan.completedAt)}</div>
        </div>
        <button
          onClick={onRescan}
          className="ml-auto rounded-lg border border-stroke-soft px-3.5 py-1.5 text-[12.5px] font-medium text-muted hover:text-ink"
        >
          Scan Again
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <ScanStat label="Total Files" value={scan.totalFiles} />
        <ScanStat label="Total Size" value={formatBytes(scan.totalSize)} />
        <ScanStat label="Scan Duration" value={formatDuration(scan.duration)} />
        <ScanStat label="Unreadable Files" value={scan.unreadableFiles} accent={scan.unreadableFiles > 0 ? 'amber' : undefined} />
      </div>

      <div className="mt-4 flex items-center justify-between rounded-lg border border-stroke-soft bg-surface-alt/40 px-4 py-3">
        <span className="text-[12.5px] text-muted">Health Score</span>
        {phase8?.health ? <span className="text-[12.5px] font-bold tabular text-ink">{phase8.health.score}/100</span> : <span className="text-[12.5px] font-semibold text-faint">Not available yet</span>}
      </div>
    </div>
  )
}

function ScanStat({ label, value, accent }) {
  return (
    <div className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-3">
      <div className={`text-[18px] font-bold tabular ${accent === 'amber' ? 'text-amber' : 'text-ink'}`}>{value}</div>
      <div className="mt-0.5 text-[11px] text-muted">{label}</div>
    </div>
  )
}

function DemoProjectOverview() {
  const columns = [
    { key: 'folder', header: 'Folder', render: (r) => <span className="font-mono text-[12.5px]">{r.folder}</span> },
    { key: 'files', header: 'Files', className: 'tabular' },
    { key: 'sizeMB', header: 'Size', className: 'tabular', render: (r) => `${r.sizeMB} MB` },
  ]

  return (
    <div>
      <PageHeader title="Project Overview" description="Summary of the most recently scanned project." badge="Sample data" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel title="Project details" className="lg:col-span-1">
          <dl className="space-y-3.5">
            {[
              ['Project name', project.name],
              ['Scan date', project.scanDate],
              ['Total files', project.totalFiles],
              ['Total size', `${project.totalSizeMB} MB`],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between border-b border-stroke-soft pb-3 last:border-0 last:pb-0">
                <dt className="text-[12.5px] text-muted">{label}</dt>
                <dd className="text-[13px] font-semibold tabular text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel title="Health score" className="lg:col-span-2">
          <HealthScore score={project.healthScore} />
        </Panel>
      </div>

      <Panel title="Finding counts" description="Issues detected in the last scan" className="mt-5">
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
          {findingsSummary.map((f) => (
            <div key={f.key} className="rounded-lg border border-stroke-soft bg-surface-alt/40 px-3.5 py-3 text-center">
              <div className="text-[20px] font-bold tabular text-ink">{f.count}</div>
              <div className="mt-0.5 text-[11px] leading-tight text-muted">{f.label}</div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Project structure summary" description="Top-level folders by file count and size" className="mt-5">
        <DataTable columns={columns} rows={structureSummary} keyField="folder" />
      </Panel>
    </div>
  )
}
