import { useCallback, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader.jsx'
import Panel from '../components/Panel.jsx'
import { UploadIcon, CheckCircleIcon } from '../components/icons.jsx'
import { uploadProject, importGitHubProject, ApiError } from '../lib/api.js'

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// A quick client-side check so obviously-wrong files are rejected instantly
// without a round trip. This is a UX nicety only — the backend re-validates
// the actual file bytes (not just the extension) before doing anything with it.
function looksLikeZipByName(name) {
  return /\.zip$/i.test(name)
}

const PHASES = {
  IDLE: 'idle',
  SELECTED: 'selected',
  UPLOADING: 'uploading',
  PROCESSING: 'processing',
  SUCCESS: 'success',
  ERROR: 'error',
}

export default function UploadProject() {
  const [phase, setPhase] = useState(PHASES.IDLE)
  const [file, setFile] = useState(null) // { raw, name, size }
  const [progress, setProgress] = useState(0)
  const [errorMessage, setErrorMessage] = useState('')
  const [project, setProject] = useState(null)
  const [dragActive, setDragActive] = useState(false)
  const [repositoryUrl, setRepositoryUrl] = useState('')
  const [githubBusy, setGithubBusy] = useState(false)
  const [githubError, setGithubError] = useState('')
  const [githubProject, setGithubProject] = useState(null)
  const inputRef = useRef(null)

  const reset = () => {
    setPhase(PHASES.IDLE)
    setFile(null)
    setProgress(0)
    setErrorMessage('')
    setProject(null)
    setGithubError('')
    setGithubProject(null)
  }

  const handleFiles = useCallback((fileList) => {
    const picked = fileList?.[0]
    if (!picked) return

    if (!looksLikeZipByName(picked.name)) {
      setFile(null)
      setPhase(PHASES.ERROR)
      setErrorMessage('Please upload a valid ZIP file.')
      return
    }

    setFile({ raw: picked, name: picked.name, size: formatSize(picked.size) })
    setPhase(PHASES.SELECTED)
    setErrorMessage('')
  }, [])

  const startUpload = async () => {
    if (!file) return
    setPhase(PHASES.UPLOADING)
    setProgress(0)
    setErrorMessage('')

    try {
      const uploaded = await uploadProject(file.raw, {
        onProgress: (pct) => setProgress(pct),
        onProcessing: () => setPhase(PHASES.PROCESSING),
      })
      localStorage.setItem('codesweep.currentProjectId', uploaded.id)
      setProject(uploaded)
      setPhase(PHASES.SUCCESS)
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Something went wrong while processing the project. Please try again.'
      setErrorMessage(message)
      setPhase(PHASES.ERROR)
    }
  }

  const startGitHubImport = async () => {
    setGithubBusy(true)
    setGithubError('')
    try {
      const imported = await importGitHubProject(repositoryUrl)
      localStorage.setItem('codesweep.currentProjectId', imported.id)
      setGithubProject(imported)
    } catch (err) {
      setGithubError(err instanceof ApiError ? err.message : 'Could not import this GitHub repository.')
    } finally {
      setGithubBusy(false)
    }
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragActive(false)
    handleFiles(e.dataTransfer.files)
  }

  const isBusy = phase === PHASES.UPLOADING || phase === PHASES.PROCESSING

  return (
    <div>
      <PageHeader
        title="Upload Your Project"
        description="Upload a project ZIP or import a public GitHub repository to prepare it for CodeSweep analysis."
      />

      {githubProject ? (
        <Panel className="mb-5">
          <SuccessState project={githubProject} onUploadAnother={() => { setGithubProject(null); setRepositoryUrl(''); setGithubError('') }} />
        </Panel>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          {phase === PHASES.SUCCESS ? (
            <SuccessState project={project} onUploadAnother={reset} />
          ) : (
            <>
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  if (!isBusy) setDragActive(true)
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  if (isBusy) {
                    e.preventDefault()
                    return
                  }
                  onDrop(e)
                }}
                className={[
                  'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-16 text-center transition-colors',
                  dragActive ? 'border-mint bg-mint-dim/20' : 'border-stroke-soft bg-surface-alt/30',
                ].join(' ')}
              >
                <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-surface-raised text-mint">
                  <UploadIcon className="h-6 w-6" />
                </span>
                <h3 className="text-[16px] font-semibold text-ink">
                  {file ? 'Drop a different ZIP to replace it' : 'Drag and drop your ZIP file here'}
                </h3>
                <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted">
                  Or browse your computer to select a file. Only .zip archives are accepted.
                </p>

                <input
                  ref={inputRef}
                  type="file"
                  accept=".zip"
                  className="hidden"
                  onChange={(e) => handleFiles(e.target.files)}
                  disabled={isBusy}
                />
                <button
                  onClick={() => inputRef.current?.click()}
                  disabled={isBusy}
                  className="mt-6 rounded-lg border border-stroke-soft bg-surface px-4 py-2 text-[13px] font-semibold text-ink transition-colors hover:border-mint hover:text-mint focus-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Browse Files
                </button>

                <p className="mt-4 text-[11.5px] text-faint">
                  Accepted format: .zip only · rejected: .rar, .7z, .tar, .gz, .exe, and other non-ZIP files
                </p>
              </div>

              {file && (
                <div className="mt-4 flex items-center justify-between rounded-lg border border-stroke-soft bg-surface-alt/50 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-mint-dim text-mint text-[11px] font-bold">
                      ZIP
                    </span>
                    <div>
                      <div className="text-[13px] font-medium text-ink">{file.name}</div>
                      <div className="text-[11.5px] text-faint">{file.size}</div>
                    </div>
                  </div>
                  {!isBusy && (
                    <button onClick={reset} className="text-[12px] font-medium text-faint hover:text-coral">
                      Remove
                    </button>
                  )}
                </div>
              )}

              {phase === PHASES.UPLOADING && (
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-[12px] text-muted">
                    <span>Uploading project…</span>
                    <span className="tabular">{progress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-raised">
                    <div className="h-full rounded-full bg-mint transition-all" style={{ width: `${progress}%` }} />
                  </div>
                </div>
              )}

              {phase === PHASES.PROCESSING && (
                <div className="mt-4 flex items-center gap-3 rounded-lg border border-stroke-soft bg-surface-alt/50 px-4 py-3">
                  <span className="relative flex h-4 w-4 shrink-0">
                    <span className="absolute inset-0 animate-spin rounded-full border-2 border-mint-dim border-t-mint" />
                  </span>
                  <div>
                    <div className="text-[13px] font-medium text-ink">Processing project…</div>
                    <div className="text-[11.5px] text-faint">Validating and safely extracting your ZIP</div>
                  </div>
                </div>
              )}

              {phase === PHASES.ERROR && errorMessage && (
                <div className="mt-4 rounded-lg border border-coral-dim bg-coral-dim/40 px-4 py-3 text-[13px] text-coral">
                  {errorMessage}
                </div>
              )}

              <button
                onClick={startUpload}
                disabled={!file || isBusy}
                className="mt-5 w-full rounded-lg bg-mint px-4 py-3 text-[13.5px] font-semibold text-[var(--cs-primary-contrast)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-surface-raised disabled:text-faint disabled:opacity-100"
              >
                {isBusy ? 'Uploading…' : 'Analyze Project'}
              </button>
            </>
          )}
        </Panel>

        <Panel title="Import from GitHub" description="Analyze a public GitHub repository without uploading a ZIP.">
          <label className="mb-2 block text-[12.5px] font-medium text-ink" htmlFor="github-repository-url">Public repository URL</label>
          <input
            id="github-repository-url"
            type="url"
            value={repositoryUrl}
            onChange={(e) => setRepositoryUrl(e.target.value)}
            placeholder="https://github.com/owner/repository"
            disabled={githubBusy}
            className="w-full rounded-lg border border-stroke-soft bg-surface px-3 py-2.5 text-[12.5px] text-ink outline-none placeholder:text-faint focus:border-mint"
          />
          <p className="mt-2 text-[11.5px] leading-relaxed text-faint">Public repositories only. No GitHub login or access token required.</p>
          {githubError && <div className="mt-3 rounded-lg border border-coral-dim bg-coral-dim/40 px-3 py-2.5 text-[12px] text-coral">{githubError}</div>}
          <button
            onClick={startGitHubImport}
            disabled={!repositoryUrl.trim() || githubBusy}
            className="mt-4 w-full rounded-lg bg-mint px-4 py-3 text-[13px] font-semibold text-[var(--cs-primary-contrast)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-surface-raised disabled:text-faint disabled:opacity-100"
          >
            {githubBusy ? 'Downloading repository…' : 'Import & Prepare for Analysis'}
          </button>
        </Panel>

        <Panel title="How it works" description="What happens when you upload a project">
          <ol className="space-y-4">
            {[
              ['Compress your project', 'Zip your project folder, ideally excluding node_modules and build output.'],
              ['Upload the archive', 'CodeSweep validates the file is really a ZIP and safely extracts it on the server.'],
              ['Ready to scan', 'Your project lands in Project Overview as "Ready to Scan" — the analysis itself arrives in Phase 3.'],
            ].map(([title, body], i) => (
              <li key={title} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-raised text-[11px] font-semibold text-muted">
                  {i + 1}
                </span>
                <div>
                  <div className="text-[13px] font-medium text-ink">{title}</div>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </div>
  )
}

function SuccessState({ project, onUploadAnother }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-mint-dim text-mint">
        <CheckCircleIcon className="h-7 w-7" />
      </span>
      <h3 className="text-[17px] font-semibold text-ink">Project imported successfully</h3>
      <p className="mt-1.5 text-[13px] text-muted">
        <span className="font-mono text-ink">{project?.name}</span> is ready to scan.
      </p>

      <div className="mt-5 w-full max-w-sm space-y-2.5 rounded-lg border border-stroke-soft bg-surface-alt/40 p-4 text-left">
        <Row label="Import method" value={project?.importType || 'ZIP'} />
        {project?.sourceReference && <Row label="GitHub repository" value={project.sourceReference} mono />}
        {project?.defaultBranch && <Row label="Default branch" value={project.defaultBranch} />}
        <Row label="Archive" value={project?.zipFilename} mono />
        <Row label="Project ID" value={project?.id} mono />
        <Row label="Files extracted" value={project?.extractedFileCount} />
        <Row label="Status" value="Ready to Scan" />
      </div>

      <div className="mt-6 flex items-center gap-3">
        <Link
          to="/overview"
          className="rounded-lg bg-mint px-4 py-2 text-[13px] font-semibold text-[var(--cs-primary-contrast)] hover:opacity-90"
        >
          View Project Overview
        </Link>
        <button
          onClick={onUploadAnother}
          className="rounded-lg border border-stroke-soft px-4 py-2 text-[13px] font-medium text-muted hover:text-ink"
        >
          Upload another
        </button>
      </div>
    </div>
  )
}

function Row({ label, value, mono }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[12.5px]">
      <span className="text-faint">{label}</span>
      <span className={`truncate text-right ${mono ? 'font-mono' : 'font-medium'} text-ink`}>{value ?? '—'}</span>
    </div>
  )
}
