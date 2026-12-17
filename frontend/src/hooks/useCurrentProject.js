import { useCallback, useEffect, useState } from 'react'
import { getLatestProject, getProject } from '../lib/api.js'

/**
 * Fetches the most recently uploaded project from the backend.
 *
 * Resolves to `null` (not an error) both when nothing has been uploaded yet
 * and when the backend can't be reached — either way, pages should fall back
 * to their Phase 1 demo view rather than showing a scary error, since Phase 2
 * is additive: CodeSweep must still work as a UI-only demo with no backend running.
 */
export function useCurrentProject() {
  const [project, setProject] = useState(null)
  const [loading, setLoading] = useState(true)
  const [backendReachable, setBackendReachable] = useState(true)

  const refetch = useCallback(() => {
    setLoading(true)
    const selectedId = localStorage.getItem('codesweep.currentProjectId')
    const request = selectedId ? getProject(selectedId).catch(() => getLatestProject()) : getLatestProject()
    request
      .then((p) => {
        setProject(p)
        setBackendReachable(true)
      })
      .catch(() => {
        setProject(null)
        setBackendReachable(false)
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { project, loading, backendReachable, refetch }
}
