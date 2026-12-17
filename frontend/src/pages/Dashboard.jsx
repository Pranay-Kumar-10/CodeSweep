import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import Panel from '../components/Panel.jsx'
import StatCard from '../components/StatCard.jsx'
import HealthScore from '../components/HealthScore.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ExportProjectButton from '../components/ExportProjectButton.jsx'
import { HorizontalBarChart } from '../components/Chart.jsx'
import {
  CopyIcon,
  GhostIcon,
  WeightIcon,
  ClockIcon,
  StackIcon,
  LinkIcon,
  StorageIcon,
  ChevronRightIcon,
  FolderIcon,
} from '../components/icons.jsx'
import { useCurrentProject } from '../hooks/useCurrentProject.js'

const FINDINGS = [
  { key: 'duplicates', label: 'Duplicates', description: 'Duplicate groups', icon: CopyIcon, tone: 'coral', route: '/duplicates' },
  { key: 'large', label: 'Large Files', description: 'Large files', icon: WeightIcon, tone: 'violet', route: '/large-files' },
  { key: 'temp', label: 'Temporary / Logs', description: 'Temporary or log files', icon: ClockIcon, tone: 'amber', route: '/temporary-files' },
  { key: 'backup', label: 'Backup Files', description: 'Backup files', icon: StackIcon, tone: 'amber', route: '/backup-files' },
  { key: 'artifacts', label: 'Build Artifacts', description: 'Build/generated files', icon: StackIcon, tone: 'faint', route: '/build-artifacts' },
  { key: 'unusedSource', label: 'Potentially Unused Source', description: 'Source files', icon: GhostIcon, tone: 'amber', route: '/unused' },
  { key: 'unusedAssets', label: 'Potentially Unused Assets', description: 'Assets', icon: GhostIcon, tone: 'amber', route: '/unused' },
  { key: 'broken', label: 'Broken References', description: 'Unresolved local references', icon: LinkIcon, tone: 'coral', route: '/references' },
]

const TONE_CLASSES = {
  coral: 'bg-coral-dim text-coral',
  amber: 'bg-amber-dim text-amber',
  violet: 'bg-violet-dim text-violet',
  faint: 'bg-surface text-muted',
  mint: 'bg-mint-dim text-mint',
}

const STORAGE_COLORS = ['mint', 'violet', 'faint', 'amber', 'coral', 'faint']

function formatBytes(bytes = 0) {
  const value = Number(bytes) || 0
  if (value < 1024) return `${value} B`
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 ** 3) return `${(value / (1024 ** 2)).toFixed(1)} MB`
  return `${(value / (1024 ** 3)).toFixed(2)} GB`
}

function statusForProject(project) {
  if (!project) return null
  if (project.status === 'SCANNING') return { label: 'Scanning', tone: 'moderate' }
  if (!project.scan) return { label: 'Ready to Scan', tone: 'clean' }
  if (project.status === 'COMPLETED_WITH_WARNINGS') return { label: 'Completed with Warnings', tone: 'moderate' }
  if (project.status === 'FAILED') return { label: 'Failed', tone: 'attention' }
  return { label: 'Completed', tone: 'clean' }
}

export default function Dashboard() {
  const { project: liveProject, loading, backendReachable } = useCurrentProject()

  if (loading) {
    return (
      <div>
        <PageHeader title="Dashboard" description="Loading the current project analysis..." badge="Loading" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="h-28 animate-pulse rounded-xl border border-stroke bg-surface" />
          ))}
        </div>
        <div className="mt-5 h-64 animate-pulse rounded-xl border border-stroke bg-surface" />
      </div>
    )
  }

  if (!backendReachable) {
    return (
      <div>
        <PageHeader title="Dashboard" description="Unable to load the current project analysis." badge="Unavailable" />
        <EmptyState
          icon={LinkIcon}
          title="Unable to load dashboard data"
          description="Please make sure the CodeSweep backend is running, then refresh the page."
        />
      </div>
    )
  }

  if (!liveProject) {
    return (
      <div>
        <PageHeader title="Dashboard" description="A summary of the latest CodeSweep project analysis." badge="No project" />
        <EmptyState
          icon={FolderIcon}
          title="No project uploaded yet"
          description="Upload a ZIP project to create a project, run the scanner, and see storage, findings, and health analysis here."
          action={(
            <Link
              to="/upload"
              className="inline-flex rounded-lg bg-mint px-4 py-2 text-[13px] font-semibold text-[var(--cs-primary-contrast)] transition-opacity hover:opacity-90 focus-ring"
            >
              Upload a project
            </Link>
          )}
        />
      </div>
    )
  }

  const status = statusForProject(liveProject)
  const scan = liveProject.scan
  const analyzed = Boolean(scan && ['COMPLETED', 'COMPLETED_WITH_WARNINGS'].includes(scan.status))
  const storage = liveProject.phase8?.storage
  const health = liveProject.phase8?.health
  const findings = liveProject.findings
  const phase7 = liveProject.phase7
  const hasPhase8 = Boolean(storage && health)

  const totalFiles = analyzed ? scan.totalFiles : null
  const totalBytes = storage?.totalBytes ?? (analyzed ? scan.totalSize : null)
  const potentialSavings = storage?.potentialSavingsBytes
  const healthScore = health?.score

  const findingCounts = {
    duplicates: liveProject.duplicates?.totalDuplicateGroups,
    large: findings?.largeFiles,
    temp: findings?.temporaryFiles,
    backup: findings?.backupFiles,
    artifacts: findings?.buildArtifacts,
    unusedSource: phase7?.potentiallyUnusedSourceFiles,
    unusedAssets: phase7?.potentiallyUnusedAssets,
    broken: phase7?.totalBrokenReferences,
  }

  const storageBreakdown = (Array.isArray(storage?.breakdown) ? storage.breakdown : []).filter(Boolean).map((row, index) => ({
    label: row.label,
    mb: (Number(row.bytes) || 0) / (1024 * 1024),
    color: STORAGE_COLORS[index % STORAGE_COLORS.length],
  }))

  const largestFiles = Array.isArray(storage?.largestFiles) ? storage.largestFiles.filter(Boolean).slice(0, 5) : []
  const deductions = health?.deductions || {}
  const deductionRows = [
    ['Duplicate storage', deductions.duplicateStorage],
    ['Potentially unused storage', deductions.potentiallyUnusedStorage],
    ['Temporary / backup / build storage', deductions.temporaryBackupBuildStorage],
    ['Broken references', deductions.brokenReferences],
    ['Large files', deductions.largeFiles],
  ]

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`Complete analysis overview for ${liveProject.name}. The dashboard uses stored results from Phases 3–8 and does not perform a new scan.`}
        badge={status.label}
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <ExportProjectButton projectId={liveProject.id} />
            <Link
              to="/overview"
              className="rounded-lg border border-stroke-soft bg-surface px-4 py-2 text-[13px] font-semibold text-ink transition-colors hover:border-stroke focus-ring"
            >
              View project overview
            </Link>
          </div>
        )}
      />

      <div className="mb-5 flex flex-col gap-3 rounded-xl border border-mint-dim bg-mint-dim/30 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-[11.5px] font-medium uppercase tracking-wide text-mint">Current project</div>
          <div className="mt-0.5 text-[15px] font-semibold text-ink">{liveProject.name}</div>
          <div className="mt-1 text-[11.5px] text-muted">
            {analyzed && scan.completedAt ? `Last analyzed ${new Date(scan.completedAt).toLocaleString()}` : 'This project has not been analyzed yet.'}
          </div>
        </div>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>

      {liveProject.analysisStale && (
        <div className="mb-5 rounded-xl border border-amber-dim bg-amber-dim/20 px-5 py-4">
          <div className="text-[13px] font-semibold text-ink">Analysis needs refresh</div>
          <p className="mt-1 text-[12.5px] text-muted">Files were moved to Safe Trash after the last analysis. The dashboard is showing the previous scan until you run a new scan.</p>
          <Link to="/overview" className="mt-2 inline-flex text-[12.5px] font-medium text-mint hover:opacity-80">Open Project Overview →</Link>
        </div>
      )}

      {liveProject.status === 'SCANNING' && (
        <div className="mb-5 rounded-xl border border-amber-dim bg-amber-dim/20 px-5 py-4">
          <div className="text-[13px] font-semibold text-ink">Analysis in progress...</div>
          <p className="mt-1 text-[12.5px] text-muted">Please wait while CodeSweep analyzes the project. Dashboard results will update after the scan completes.</p>
        </div>
      )}

      {!scan && (
        <div className="mb-5 rounded-xl border border-stroke-soft bg-surface px-5 py-4">
          <div className="text-[13px] font-semibold text-ink">Project has not been analyzed yet.</div>
          <p className="mt-1 text-[12.5px] text-muted">Open the project overview and start the scan to populate the Dashboard.</p>
          <Link to="/overview" className="mt-3 inline-flex text-[12.5px] font-medium text-mint hover:opacity-80">
            Open project overview <ChevronRightIcon className="ml-1 h-4 w-4" />
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Files"
          value={totalFiles ?? '—'}
          trend={analyzed ? 'From latest scan' : 'Not analyzed yet'}
        />
        <StatCard
          label="Project Size"
          value={totalBytes == null ? '—' : formatBytes(totalBytes)}
          icon={StorageIcon}
          accent="violet"
          trend={analyzed ? 'Total scanned storage' : 'Not analyzed yet'}
        />
        <StatCard
          label="Health Score"
          value={healthScore == null ? '—' : healthScore}
          unit={healthScore == null ? undefined : '/ 100'}
          accent={healthScore == null ? 'faint' : healthScore >= 80 ? 'mint' : healthScore >= 50 ? 'amber' : 'coral'}
          trend={health?.label || (analyzed ? 'Not calculated' : 'Not analyzed yet')}
        />
        <StatCard
          label="Potential Savings"
          value={potentialSavings == null ? '—' : formatBytes(potentialSavings)}
          accent="mint"
          icon={StorageIcon}
          trend={potentialSavings == null ? 'Not analyzed yet' : 'Potential only; no files are deleted'}
        />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Panel
          title="Findings overview"
          description={analyzed ? 'Issues and candidates detected by Phases 4–7' : 'Finding counts appear after the project is analyzed'}
          className="xl:col-span-2"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {FINDINGS.map((finding) => {
              const Icon = finding.icon
              const value = findingCounts[finding.key]
              const available = analyzed && Number.isFinite(Number(value))
              return (
                <Link
                  key={finding.key}
                  to={available ? finding.route : '/overview'}
                  className={`flex items-center justify-between rounded-lg border border-stroke-soft bg-surface-alt/40 px-4 py-3 transition-colors ${available ? 'hover:border-stroke' : 'cursor-default'}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TONE_CLASSES[finding.tone]}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-ink">{finding.label}</div>
                      <div className="mt-0.5 truncate text-[11px] text-faint">{finding.description}</div>
                    </div>
                  </div>
                  <div className="ml-3 flex shrink-0 items-center gap-1.5">
                    <span className={`text-[15px] font-bold tabular ${available ? 'text-ink' : 'text-faint'}`}>
                      {available ? value : 'Not analyzed'}
                    </span>
                    {available && <ChevronRightIcon className="h-4 w-4 text-faint" />}
                  </div>
                </Link>
              )
            })}
          </div>
        </Panel>

        <Panel title="Project status" description="Current analysis state">
          <div className="rounded-lg border border-stroke-soft bg-surface-alt/30 p-4">
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            <div className="mt-4 grid grid-cols-2 gap-3 text-[12px]">
              <div>
                <div className="text-faint">Uploaded</div>
                <div className="mt-1 font-medium text-ink">{new Date(liveProject.uploadedAt).toLocaleDateString()}</div>
              </div>
              <div>
                <div className="text-faint">Scanned files</div>
                <div className="mt-1 font-medium tabular text-ink">{analyzed ? totalFiles : '—'}</div>
              </div>
              <div>
                <div className="text-faint">Unreadable</div>
                <div className="mt-1 font-medium tabular text-ink">{analyzed ? scan.unreadableFiles : '—'}</div>
              </div>
              <div>
                <div className="text-faint">Skipped symlinks</div>
                <div className="mt-1 font-medium tabular text-ink">{analyzed ? scan.skippedSymlinks : '—'}</div>
              </div>
            </div>
          </div>
        </Panel>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel
          title="Storage overview"
          description={storage ? `${storage.totalFormatted} total storage` : 'Storage analysis is available after the latest scan'}
          actions={(
            <Link to="/storage" className="flex items-center gap-1 text-[12px] font-medium text-mint hover:opacity-80">
              Full breakdown <ChevronRightIcon className="h-3.5 w-3.5" />
            </Link>
          )}
        >
          {storage ? (
            <>
              <HorizontalBarChart data={storageBreakdown} unit="MB" />
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-stroke-soft bg-surface-alt/30 px-3.5 py-3">
                  <div className="text-[11.5px] text-faint">Total Storage</div>
                  <div className="mt-1 text-[16px] font-bold tabular text-ink">{storage.totalFormatted}</div>
                </div>
                <div className="rounded-lg border border-stroke-soft bg-surface-alt/30 px-3.5 py-3">
                  <div className="text-[11.5px] text-faint">Potential Savings</div>
                  <div className="mt-1 text-[16px] font-bold tabular text-mint">{storage.potentialSavingsFormatted}</div>
                </div>
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                Potential savings are based on existing findings and unique file paths. They are not confirmed savings and no files are modified by the Dashboard.
              </p>
            </>
          ) : (
            <EmptyState title="Storage not analyzed" description="Run the project scan to calculate storage usage and potential savings." />
          )}
        </Panel>

        <Panel title="Health overview" description={health ? `Current score: ${health.score} / 100` : 'Health score is available after Phase 8 analysis'}>
          {health ? (
            <>
              <HealthScore score={health.score} />
              <div className="mt-5 border-t border-stroke-soft pt-4">
                <div className="mb-3 text-[12px] font-medium text-muted">Why this score?</div>
                <div className="space-y-2">
                  {deductionRows.map(([label, points]) => (
                    <div key={label} className="flex items-center justify-between rounded-lg bg-surface-alt/30 px-3 py-2 text-[12px]">
                      <span className="text-muted">{label}</span>
                      <span className="font-semibold tabular text-ink">-{Number(points || 0).toFixed(1)}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
                  Health Score is calculated from CodeSweep's static analysis findings. It is an informational metric and does not guarantee that a project is completely error-free.
                </p>
              </div>
            </>
          ) : (
            <EmptyState title="Health score not calculated" description="Run a completed scan to calculate the Phase 8 health score." />
          )}
        </Panel>
      </div>

      <Panel
        title="Largest files"
        description={largestFiles.length ? 'Top storage contributors from the latest Phase 8 analysis' : 'Largest-file information is available after the latest scan'}
        className="mt-5"
        actions={(
          <Link to="/large-files" className="flex items-center gap-1 text-[12px] font-medium text-mint hover:opacity-80">
            View large files <ChevronRightIcon className="h-3.5 w-3.5" />
          </Link>
        )}
      >
        {largestFiles.length ? (
          <div className="divide-y divide-stroke-soft">
            {largestFiles.map((file) => (
              <div key={file.fileId || file.relativePath} className="flex flex-col gap-1.5 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-ink">{file.name}</div>
                  <div className="truncate text-[11.5px] text-faint">{file.relativePath}</div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="rounded-md bg-surface-raised px-2 py-1 text-[11px] text-muted">{file.category}</span>
                  <span className="text-[12.5px] font-semibold tabular text-ink">{file.formattedSize || formatBytes(file.size)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title={analyzed ? 'No scanned files' : 'Not analyzed yet'} description={analyzed ? 'No readable files were found in the latest scan.' : 'Run the project scan to populate this section.'} />
        )}
      </Panel>

      {hasPhase8 && Array.isArray(storage?.savingsBreakdown) && storage.savingsBreakdown.length > 0 && (
        <Panel title="Potential savings breakdown" description="Existing findings grouped by unique file paths" className="mt-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {storage.savingsBreakdown.map((row) => (
              <div key={row.label} className="rounded-lg border border-stroke-soft bg-surface-alt/30 px-3.5 py-3">
                <div className="text-[11.5px] leading-snug text-faint">{row.label}</div>
                <div className="mt-1.5 text-[15px] font-bold tabular text-ink">{row.formattedSize}</div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}
