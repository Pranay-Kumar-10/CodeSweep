# CodeSweep — Frontend

CodeSweep is a web app that analyzes a coding project ZIP file and surfaces
project-health issues: duplicate files, large files, temporary files, build
artifacts, potentially unused files, and broken references.

This is the React + Vite frontend. As of **Phase 4**, the Duplicates page
shows real duplicate-file groups from the backend in `../backend` (see the
root `README.md`) — files grouped by identical size + SHA-256 hash, with
expandable groups and a potential-savings summary. Dashboard and Project
Overview show real duplicate counts too. Everything else (large files, temp
files, build artifacts, unused files, broken references, health score)
still runs on the static demo data in `src/data/dummyData.js` and falls
back to it automatically if no project has been uploaded/scanned/analyzed
yet or the backend isn't reachable.

**Phase 2 additions:** `src/lib/api.js` (backend API client),
`src/hooks/useCurrentProject.js` (fetches the latest uploaded project), and
updates to `UploadProject.jsx`, `ProjectOverview.jsx`, `Dashboard.jsx`, and
`History.jsx` to display a real uploaded project when one exists.

**Phase 3 additions:** scan-related functions in `src/lib/api.js`
(`startScan`, `getScan`, `getProjectFiles`); a new `src/pages/ProjectFiles.jsx`
page reachable at `/files` via a "View Files" link (deliberately not added
to the sidebar, per the Phase 3 brief); `ProjectOverview.jsx` now has
Start Scan / Scanning / Scan Completed states; `Dashboard.jsx` shows real
Total Files/Project Size once a scan completes.

**Phase 4 additions:** `getDuplicates()` in `src/lib/api.js`;
`Duplicates.jsx` now shows real, expandable duplicate groups (with a
`<details>`-based collapsible card per group) instead of only demo data;
`Dashboard.jsx` and `ProjectOverview.jsx` show real Duplicate Groups /
Duplicate Files / Potential Savings once analysis completes, while every
other finding category still correctly shows "Not analyzed".

Set `VITE_API_BASE_URL` in a `.env` file if your backend isn't at the
default `http://localhost:4000` (see `.env.example`).

## Getting started

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually `http://localhost:5173`).

```bash
npm run build     # production build to dist/
npm run preview   # preview the production build locally
```

Styling is Tailwind CSS, compiled at build time via PostCSS (`tailwind.config.js`,
`postcss.config.js`) — it's an `npm install` dependency, not a CDN script, so
the app works fully offline / behind restrictive networks once installed.

## Project structure

```
src/
  main.jsx              Entry point, router setup
  App.jsx                Route definitions
  index.css              @tailwind directives + small global animations/utilities
  components/
    AppLayout.jsx         Sidebar + header shell shared by every page
    Sidebar.jsx            Left navigation
    Header.jsx              Top header (search, demo badge, account)
    PageHeader.jsx           Page title + description + actions
    Panel.jsx                 Generic card/section container
    StatCard.jsx               Small metric card
    HealthScore.jsx             Circular health score gauge (pure SVG)
    Chart.jsx                    Sparkline + horizontal bar chart (pure SVG)
    DataTable.jsx                 Generic sortable-ready table
    StatusBadge.jsx                Color-coded status pill
    EmptyState.jsx                  Empty-state block (used by Safe Trash)
    icons.jsx                        Hand-drawn inline icon set (zero icon-library dependency)
  data/
    dummyData.js            All demo/sample data for every page, in one place
  lib/
    api.js                   Backend API client (upload with progress, project reads, Phase 3 scan calls)
  hooks/
    useCurrentProject.js      Fetches the latest uploaded/scanned project, if any
  pages/
    ProjectFiles.jsx           Phase 3: paginated real scanned-file table, at /files (not in the sidebar)
    Dashboard.jsx, UploadProject.jsx, ProjectOverview.jsx,
    Duplicates.jsx, PotentiallyUnused.jsx, LargeFiles.jsx,
    TemporaryFiles.jsx, BuildArtifacts.jsx, References.jsx,
    Storage.jsx, SafeTrash.jsx, History.jsx, NotFound.jsx
```

Every page composes the same handful of reusable components
(`Panel`, `StatCard`, `DataTable`, `StatusBadge`, `PageHeader`, `EmptyState`),
so a future phase can swap `src/data/dummyData.js` for real API responses
without touching page layout or component code.

## What's here

**Phase 1:**
- Sidebar navigation with all 12 sections and working routes
- Dashboard with health score, storage summary, findings summary, and a recent-scans list
- A findings page per category (Duplicates, Potentially Unused, Large Files, Temporary Files, Build Artifacts, References) backed by a reusable table
- Storage breakdown page, Safe Trash UI (empty state by default), Scan History table
- Fully responsive layout, down to mobile, with a collapsible sidebar

**Phase 2:**
- Upload Project page is functional: real drag-and-drop, real upload progress, a
  "processing" state while the server validates/extracts, and success/error states
- Dashboard, Project Overview, and History display the real uploaded project (name,
  ZIP filename, upload date, ID, status) once one exists, alongside the Phase 1 demo data
- All file-count/health-score/finding numbers for an uploaded-but-unscanned project are
  shown as "Not scanned yet" — nothing is calculated client-side

**Phase 3:**
- Project Overview has a working "Start Scan" button (when a project is
  Ready to Scan), a "Scanning…" state, and a real scan summary (total files,
  total size, duration, unreadable-file count) once complete
- A new "Project Files" page (`/files`, linked from Overview, not added to
  the sidebar) shows the real, paginated scanned file list: path, type,
  extension, size, modified date, SHA-256 hash, and status
- Dashboard shows real Total Files / Project Size once a scan completes;
  duplicate/unused/large-file/etc. cards show "Not analyzed" rather than
  demo numbers, and health score shows "Not calculated" — nothing is invented

**Phase 4:**
- Duplicates page shows real duplicate groups once a project has been
  scanned and analyzed — files grouped by identical size + SHA-256 hash,
  shown as expandable/collapsible group cards with individual file paths,
  sizes, and a truncated hash. A summary row shows Duplicate Groups,
  Duplicate Files, and Potential Savings
- Dashboard and Project Overview show real Duplicate Groups / Duplicate
  Files / Potential Savings numbers once analysis completes; every other
  finding category (unused, large, temp, build artifacts, broken
  references) still correctly shows "Not analyzed" — nothing invented
- Fully read-only: no delete/move/restore action exists anywhere in the UI

## What's not here (Phase 5+)

- Unused-file, large-file, temporary-file, or build-artifact detection
- Broken-reference detection
- Storage analysis or health-score calculation for real projects
- Cleanup, permanent deletion, Safe Trash, or restore functionality
- AI-assisted analysis

All of the above will read from real scan results once the backend exists —
the frontend is intentionally structured so that swapping in real data is a
data-layer change, not a rewrite.
