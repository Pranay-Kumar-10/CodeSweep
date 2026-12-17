// Minimal API client for the CodeSweep backend added in Phase 2.
// Kept dependency-free (no axios) — XHR is used only for the upload call,
// since it's the only request that needs real upload-progress events.

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function parseJsonSafely(response) {
  try {
    return await response.json()
  } catch {
    return null
  }
}

/**
 * Upload a ZIP file for a new project.
 * @param {File} file
 * @param {(percent: number) => void} onProgress - called with 0-100 while the
 *   browser is sending bytes. Once the browser finishes sending, upload is at
 *   100% but the server may still be validating/extracting — see `onProcessing`.
 * @param {() => void} onProcessing - called once the request body has fully
 *   left the browser and we're waiting on the server's response.
 * @returns {Promise<object>} the created project (see backend's `project` shape)
 */
export function uploadProject(file, { onProgress, onProcessing } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const formData = new FormData()
    formData.append('projectZip', file)

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100))
      }
    })

    xhr.upload.addEventListener('load', () => {
      onProcessing?.()
    })

    xhr.addEventListener('load', () => {
      let body = null
      try {
        body = JSON.parse(xhr.responseText)
      } catch {
        // fall through to generic error below
      }

      if (xhr.status >= 200 && xhr.status < 300 && body?.success) {
        resolve(body.project)
        return
      }

      reject(new ApiError(body?.error || 'Something went wrong while processing the project. Please try again.', xhr.status))
    })

    xhr.addEventListener('error', () => {
      reject(new ApiError('Could not reach the server. Is the backend running?', 0))
    })

    xhr.addEventListener('abort', () => {
      reject(new ApiError('Upload cancelled.', 0))
    })

    xhr.open('POST', `${API_BASE_URL}/api/projects/upload`)
    xhr.send(formData)
  })
}


/** Import a public GitHub repository as a CodeSweep project. */
export async function importGitHubProject(repositoryUrl) {
  const response = await fetch(`${API_BASE_URL}/api/projects/github`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repositoryUrl }),
  })
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) {
    throw new ApiError(body?.error || 'Could not import this GitHub repository.', response.status)
  }
  return body.project
}

export async function getLatestProject() {
  const response = await fetch(`${API_BASE_URL}/api/projects/latest`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) {
    throw new ApiError(body?.error || 'Could not load the current project.', response.status)
  }
  return body.project
}

export async function listProjects() {
  const response = await fetch(`${API_BASE_URL}/api/projects`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) {
    throw new ApiError(body?.error || 'Could not load projects.', response.status)
  }
  return body.projects
}

export async function getProject(id) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${id}`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) {
    throw new ApiError(body?.error || 'Could not load that project.', response.status)
  }
  return body.project
}

// --- Phase 3: scanning -------------------------------------------------

/** Start (or re-start) a recursive scan for a project. Resolves once the scan is complete. */
export async function startScan(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/scan`, { method: 'POST' })
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) {
    throw new ApiError(body?.error || 'Something went wrong while scanning the project. Please try again.', response.status)
  }
  return body.scan
}

export async function getScan(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/scan`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) {
    throw new ApiError(body?.error || 'Could not load scan status.', response.status)
  }
  return body.scan
}

export async function getProjectFiles(projectId, { page = 1, pageSize = 50 } = {}) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/files?${params}`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) {
    throw new ApiError(body?.error || 'Could not load the file list.', response.status)
  }
  return body
}

// --- Phase 4: duplicate detection --------------------------------------

/**
 * Fetch duplicate groups for a project's latest completed scan.
 * Resolves to `null` (not a thrown error) when the project hasn't been
 * scanned yet — the backend reports that as `success: false` with a plain
 * message rather than an HTTP error, since "not scanned yet" is an
 * expected state, not a failure.
 */
export async function getDuplicates(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/duplicates`)
  const body = await parseJsonSafely(response)

  if (!response.ok) {
    throw new ApiError(body?.error || 'Could not load duplicate results.', response.status)
  }
  if (!body?.success) {
    return null // Not scanned yet — not an error condition.
  }
  return body
}


// --- Phase 5: basic findings --------------------------------------------

export async function getFindings(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/findings`)
  const body = await parseJsonSafely(response)
  if (!response.ok) {
    throw new ApiError(body?.error || 'Could not load basic findings.', response.status)
  }
  if (!body?.success) return null
  return body
}

export async function getFindingCategory(projectId, category) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/findings/${category}`)
  const body = await parseJsonSafely(response)
  if (!response.ok) {
    throw new ApiError(body?.error || 'Could not load finding results.', response.status)
  }
  if (!body?.success) return null
  return body
}

// --- Phase 6: static code reference analysis ----------------------------

export async function getReferences(projectId, { status = '', type = '' } = {}) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (type) params.set('type', type)
  const query = params.toString() ? `?${params.toString()}` : ''
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/references${query}`)
  const body = await parseJsonSafely(response)
  if (!response.ok) {
    throw new ApiError(body?.error || 'Could not load reference analysis.', response.status)
  }
  if (!body?.success) return null
  return body
}


// --- Phase 7: potentially unused + broken references -------------------

export async function getUnused(projectId, { type = '' } = {}) {
  const params = new URLSearchParams()
  if (type) params.set('type', type)
  const query = params.toString() ? `?${params.toString()}` : ''
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/unused${query}`)
  const body = await parseJsonSafely(response)
  if (!response.ok) throw new ApiError(body?.error || 'Could not load potentially unused files.', response.status)
  if (!body?.success) return null
  return body
}

export async function getBrokenReferences(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/broken-references`)
  const body = await parseJsonSafely(response)
  if (!response.ok) throw new ApiError(body?.error || 'Could not load broken references.', response.status)
  if (!body?.success) return null
  return body
}


// --- Phase 8: storage analysis + health score ---------------------------

export async function getStorage(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/storage`)
  const body = await parseJsonSafely(response)
  if (!response.ok) throw new ApiError(body?.error || 'Could not load storage analysis.', response.status)
  if (!body?.success) return null
  return body
}

export async function getHealth(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/health`)
  const body = await parseJsonSafely(response)
  if (!response.ok) throw new ApiError(body?.error || 'Could not load the health score.', response.status)
  if (!body?.success) return null
  return body
}

export async function getPhase8(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/phase8`)
  const body = await parseJsonSafely(response)
  if (!response.ok) throw new ApiError(body?.error || 'Could not load Phase 8 analysis.', response.status)
  if (!body?.success) return null
  return body
}


// --- Phase 10: safe cleanup ---------------------------------------------

export async function previewCleanup(projectId, fileIds) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/cleanup/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileIds }),
  })
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) {
    throw new ApiError(body?.error || 'Could not prepare the cleanup preview.', response.status)
  }
  return body
}

export async function executeCleanup(projectId, fileIds, confirmation = false) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/cleanup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileIds, confirmation }),
  })
  const body = await parseJsonSafely(response)
  if (!response.ok) {
    throw new ApiError(body?.error || 'Could not complete cleanup.', response.status)
  }
  return body
}

export async function getSafeTrash(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/safe-trash`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) {
    throw new ApiError(body?.error || 'Could not load Safe Trash.', response.status)
  }
  return body
}

export async function getSafeTrashStats(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/trash/stats`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) throw new ApiError(body?.error || 'Could not load Safe Trash statistics.', response.status)
  return body
}

export async function permanentlyDeleteTrashFile(projectId, cleanupId, confirmation = false) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/trash/${encodeURIComponent(cleanupId)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirmation }),
  })
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) throw new ApiError(body?.error || body?.result?.error || 'Could not permanently delete this file.', response.status)
  return body
}

export async function emptySafeTrash(projectId, confirmation = false) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/trash`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirmation }),
  })
  const body = await parseJsonSafely(response)
  if (!response.ok && response.status !== 207 || !body?.results) throw new ApiError(body?.error || 'Could not empty Safe Trash.', response.status)
  return body
}

// --- Phase 11: restore from Safe Trash ----------------------------------

export async function previewRestore(projectId, cleanupIds) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/restore/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cleanupIds }),
  })
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) {
    throw new ApiError(body?.error || 'Could not prepare the restore preview.', response.status)
  }
  return body
}

export async function executeRestore(projectId, cleanupIds, confirmation = false) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/restore`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cleanupIds, confirmation }),
  })
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success && !Array.isArray(body?.results)) {
    throw new ApiError(body?.error || 'Could not complete restoration.', response.status)
  }
  return body
}

/** Download the current working copy of a ZIP-uploaded or GitHub-imported project. */
export async function exportProject(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/export`)
  if (!response.ok) {
    const body = await parseJsonSafely(response)
    throw new ApiError(body?.error || 'Could not export this project.', response.status)
  }
  const blob = await response.blob()
  const disposition = response.headers.get('content-disposition') || ''
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)
  const plain = disposition.match(/filename="?([^";]+)"?/i)
  const filename = encoded ? decodeURIComponent(encoded[1]) : plain?.[1] || 'modified-project.zip'
  return { blob, filename }
}

// --- Phase 12: history and reports -------------------------------------
export async function getProjectHistory() {
  const response = await fetch(`${API_BASE_URL}/api/projects/history/projects`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) throw new ApiError(body?.error || 'Could not load project history.', response.status)
  return body.projects || []
}

export async function getScanHistory(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/history/scans`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) throw new ApiError(body?.error || 'Could not load scan history.', response.status)
  return body.scans || []
}

export async function getScanHistoryDetail(projectId, scanId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/history/scans/${encodeURIComponent(scanId)}`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) throw new ApiError(body?.error || 'Could not load scan details.', response.status)
  return body.scan
}

export async function getProjectActivityHistory(projectId, kind = 'cleanup') {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/history/${kind}`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) throw new ApiError(body?.error || 'Could not load project activity history.', response.status)
  return body.records || []
}

export async function getProjectReports(projectId) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/reports`)
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) throw new ApiError(body?.error || 'Could not load reports.', response.status)
  return body.reports || []
}

export async function generateProjectReport(projectId, options) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/reports/generate`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options),
  })
  const body = await parseJsonSafely(response)
  if (!response.ok || !body?.success) throw new ApiError(body?.error || 'Could not generate report.', response.status)
  return body.report
}

export async function downloadProjectReport(projectId, report) {
  const response = await fetch(`${API_BASE_URL}/api/projects/${projectId}/reports/${encodeURIComponent(report.id)}/download`)
  if (!response.ok) {
    const body = await parseJsonSafely(response)
    throw new ApiError(body?.error || 'Could not download report.', response.status)
  }
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = report.filename || 'codesweep-report'
  document.body.appendChild(anchor); anchor.click(); anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
