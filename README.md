# CodeSweep

A web app that analyzes a coding project ZIP and surfaces project-health
issues: duplicate files, large files, temporary files, build artifacts,
potentially unused files, and broken references.

```
codesweep-project/
  frontend/   React + Vite UI (Phase 1, extended in Phase 2 + 3 + 4)
  backend/    Node.js + Express API (added in Phase 2, extended in Phase 3 + 4)
```

## Current status

- **Phase 1 — UI Foundation:** done. All 12 pages, routing, and reusable
  components, running on static demo data.
- **Phase 2 — ZIP Upload + Safe Extraction:** done. The Upload Project page
  sends a ZIP to the backend, which validates it's a real ZIP (not just by
  extension), safely extracts it (ZIP Slip protected, with file-count/size
  limits), and creates a project record.
- **Phase 3 — Project Scanner:** done. From Project Overview, "Start Scan"
  triggers a recursive scan of the extracted project: every file's path,
  name, extension, size, modified date, type, and SHA-256 hash are
  collected and saved. A new "Project Files" page shows the real results.
  Duplicate detection, unused-file analysis, health score, and cleanup are
  **not implemented yet** — Phase 3 only collects metadata (including the
  hash Phase 4 will need), it does no comparison or grouping.
- **Phase 4 — Duplicate Detection:** done. Files from the latest completed
  scan are grouped by exact size, then by SHA-256 hash — files with
  identical content (regardless of name or location) become a duplicate
  group with a calculated potential storage saving. The Duplicates page,
  Dashboard, and Project Overview all show real numbers. This is entirely
  **read-only** — nothing is deleted, moved, or flagged for deletion.
- Large-file/temp-file/build-artifact detection, unused-file detection,
  reference analysis, health score, and cleanup are **not implemented
  yet** — Phase 5+.
- Across all phases, every page falls back to Phase 1's demo data whenever
  nothing has been uploaded/scanned yet or the backend isn't running.

- **Phase 12 — History & Reports:** added project, scan, cleanup, restore and permanent-deletion history; scan records are retained independently, including failed scans. Reports can be generated for a selected completed scan as PDF (project analysis, storage, cleanup, complete project) or CSV (scan history, file findings, cleanup history, storage analysis). Existing JSON storage is reused; no new database or authentication is added.

## Running it

You need two terminals — the backend and frontend run as separate processes.

```bash
# Terminal 1 — backend (defaults to http://localhost:4000)
cd backend
npm install
npm start

# Terminal 2 — frontend (defaults to http://localhost:5173)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. If your backend runs somewhere other than
`localhost:4000`, copy `frontend/.env.example` to `frontend/.env` and set
`VITE_API_BASE_URL`.

Try the full flow: Upload Project → drop a ZIP → Project Overview → Start
Scan → View Files → Duplicates (or the Dashboard).

The frontend works fine with no backend running — every page falls back to
Phase 1's demo data — but Upload Project and scanning need the backend
running to do anything real.

See `frontend/README.md` and `backend/README.md` for details on each half.
