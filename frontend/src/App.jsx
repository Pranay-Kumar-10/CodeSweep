import { Routes, Route } from 'react-router-dom'
import AppLayout from './components/AppLayout.jsx'

import Dashboard from './pages/Dashboard.jsx'
import UploadProject from './pages/UploadProject.jsx'
import ProjectOverview from './pages/ProjectOverview.jsx'
import ProjectFiles from './pages/ProjectFiles.jsx'
import Duplicates from './pages/Duplicates.jsx'
import PotentiallyUnused from './pages/PotentiallyUnused.jsx'
import LargeFiles from './pages/LargeFiles.jsx'
import TemporaryFiles from './pages/TemporaryFiles.jsx'
import BuildArtifacts from './pages/BuildArtifacts.jsx'
import BackupFiles from './pages/BackupFiles.jsx'
import References from './pages/References.jsx'
import Storage from './pages/Storage.jsx'
import SafeTrash from './pages/SafeTrash.jsx'
import History from './pages/History.jsx'
import Reports from './pages/Reports.jsx'
import NotFound from './pages/NotFound.jsx'
import RouteErrorBoundary from './components/RouteErrorBoundary.jsx'

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route element={<RouteErrorBoundary />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/upload" element={<UploadProject />} />
        <Route path="/overview" element={<ProjectOverview />} />
        <Route path="/files" element={<ProjectFiles />} />
        <Route path="/duplicates" element={<Duplicates />} />
        <Route path="/unused" element={<PotentiallyUnused />} />
        <Route path="/large-files" element={<LargeFiles />} />
        <Route path="/temporary-files" element={<TemporaryFiles />} />
        <Route path="/build-artifacts" element={<BuildArtifacts />} />
        <Route path="/backup-files" element={<BackupFiles />} />
        <Route path="/references" element={<References />} />
        <Route path="/storage" element={<Storage />} />
        <Route path="/safe-trash" element={<SafeTrash />} />
        <Route path="/history" element={<History />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  )
}
