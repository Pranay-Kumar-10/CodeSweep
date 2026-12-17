# CodeSweep Backend — Phase 2 + Phase 3 + Phase 4

Node.js + Express API that accepts a project ZIP, validates it, safely
extracts it, creates a project record, and (as of Phase 3) recursively
scans the extracted files to collect metadata. No duplicate detection,
unused-file analysis, health score, or cleanup happens here yet — that's
Phase 4+.

## Running

```bash
npm install
npm start          # node server.js
# or, for auto-restart on change:
npm run dev         # node --watch server.js
```

Listens on `PORT` (default `4000`). Copy `.env.example` to `.env` to
override any config value — see `config/index.js` for the full list and
defaults.

## API

### `POST /api/projects/upload`

Multipart form upload. Field name: **`projectZip`**.

Success (`201`):
```json
{
  "success": true,
  "project": {
    "id": "5b1c...",
    "name": "my-react-project",
    "zipFilename": "my-react-project.zip",
    "uploadedAt": "2026-09-19T10:00:00.000Z",
    "status": "READY_TO_SCAN",
    "extractedFileCount": 126,
    "extractedSizeBytes": 4831201,
    "scan": null
  }
}
```

Failure (`400` / `413` / `500`):
```json
{ "success": false, "error": "Human-readable message" }
```

### `GET /api/projects` — list all uploaded projects, most recent first
### `GET /api/projects/latest` — the most recently uploaded project, or `{ "project": null }`
### `GET /api/projects/:id` — a single project by ID (`404` if not found; now also embeds `scan`, see below)

### `POST /api/projects/:id/scan`

Starts a recursive scan of the project's already-extracted files. Runs
synchronously and resolves once scanning finishes (see "A note on scan
progress" below).

Success (`201`):
```json
{
  "success": true,
  "scan": {
    "id": "9f2a...",
    "projectId": "5b1c...",
    "startedAt": "2026-09-20T10:00:00.000Z",
    "completedAt": "2026-09-20T10:00:01.240Z",
    "duration": 1240,
    "totalFiles": 126,
    "totalSize": 50331648,
    "successfulFiles": 125,
    "unreadableFiles": 1,
    "skippedSymlinks": 0,
    "status": "COMPLETED_WITH_WARNINGS"
  }
}
```

Returns `409` if a scan is already in progress for this project, `404` if
the project doesn't exist, `404` (`MISSING_DIRECTORY`) if the extracted
project directory has gone missing on disk.

### `GET /api/projects/:id/scan` — the project's latest scan (or `{ "scan": null }`)

### `GET /api/projects/:id/files?page=1&pageSize=50` — paginated file metadata for the latest scan

```json
{
  "success": true,
  "files": [
    {
      "id": "...", "scanId": "...", "path": "src/App.jsx", "name": "App.jsx",
      "extension": ".jsx", "size": 4521, "sizeFormatted": "4.41 KB",
      "modifiedAt": "2026-09-19T08:00:00.000Z", "type": "JavaScript/React",
      "hash": "a82f7c...", "status": "SCANNED", "error": null
    }
  ],
  "total": 126, "page": 1, "pageSize": 50, "totalPages": 3,
  "scan": { "...": "same shape as GET /scan" }
}
```

### `GET /api/projects/:id/duplicates`

Duplicate groups for the project's latest completed scan, computed from
already-saved file records (no re-reading files, no re-hashing).

Not scanned yet (`200`, note `success: false` — this is an expected state, not an HTTP error):
```json
{ "success": false, "message": "Project has not been scanned yet." }
```

Scanned, no duplicates found:
```json
{ "success": true, "duplicateGroups": [], "totalDuplicateGroups": 0, "totalDuplicateFiles": 0, "potentialSavings": 0 }
```

Scanned, duplicates found:
```json
{
  "success": true,
  "duplicateGroups": [
    {
      "groupId": "...",
      "hash": "98ec49...",
      "fileSize": 1024,
      "files": [
        { "path": "public/logo.png", "name": "logo.png", "size": 1024 },
        { "path": "public/logo-copy.png", "name": "logo-copy.png", "size": 1024 }
      ],
      "duplicateCount": 2,
      "potentialSaving": 1024
    }
  ],
  "totalDuplicateGroups": 1,
  "totalDuplicateFiles": 2,
  "potentialSavings": 1024
}
```

`GET /api/projects/:id` (and `/latest`, `/`) now also embed a lightweight
`project.duplicates` summary (`{ totalDuplicateGroups, totalDuplicateFiles, potentialSavings }`,
or `null` before a scan exists) — computed the same way, just without the
per-file group detail, so Dashboard/Overview don't need a second request.

## Duplicate detection: what it does

`services/duplicateService.js` is a **pure function** — `findDuplicates(files)` —
that takes a scan's file records and returns duplicate groups. It never
touches the filesystem, never recalculates a hash, and has no dependency on
Express, `projectStore`, or anything else; `duplicateController.js` is what
wires it up to a specific project's latest scan.

Algorithm (never O(n²) — never compares every file to every other file):

1. Filter to files with `status: "SCANNED"` (unreadable files and skipped
   symlinks have no hash and are excluded entirely)
2. Group by **exact byte size**; any size group with only one file is
   dropped immediately — this is what avoids ever hash-comparing
   dissimilarly-sized files
3. Within each remaining size group, group by **SHA-256 hash**; only hash
   groups with 2+ files become duplicate groups
4. `potentialSaving = (duplicateCount - 1) * fileSize` — the bytes you'd
   get back by keeping just one copy of each group

Groups are sorted by potential saving, largest first. Two files are only
ever considered duplicates when size **and** hash both match exactly —
never by filename, extension, or path similarity.

**This is strictly read-only.** No file is ever deleted, moved, renamed, or
quarantined, and no group ever recommends which copy to keep — Phase 4 only
reports "these files have identical content."

## Scanning: what it does

`services/scannerService.js` recursively walks a project's extracted
directory and, for every regular file, collects:

- **Relative path & name** — always relative to the project root; the
  server's actual filesystem path is never included in any API response
- **Extension** — safely parsed (`README` → no extension, `archive.tar.gz` →
  `.gz`, `SCREENSHOT.PNG` → `.png`); dotfiles like `.gitignore` are treated
  as extensionless
- **Size** — raw bytes (`size`) plus a formatted string (`sizeFormatted`,
  e.g. `"4.41 KB"`) via `utils/formatBytes.js`
- **Modified date** — the file's mtime, untouched (nothing is ever written
  back to an uploaded project)
- **Type** — a small, modular extension → category lookup in
  `services/fileTypeClassifier.js` (`Unknown` for anything not listed)
- **SHA-256 hash** — computed by streaming the file through
  `crypto.createHash('sha256')`, so large files are never fully loaded into
  memory. Collected now so Phase 4 can group by hash; **no duplicate
  grouping happens in Phase 3**

**Symbolic links are never followed** — every symlink encountered (whether
it points inside or outside the project) is recorded with
`status: "SKIPPED_SYMLINK"` and skipped, never read. This is stricter than
strictly necessary (a symlink safely inside the project could in principle
be followed) but avoids the entire class of bugs where a "safe-looking"
symlink turns out to point somewhere it shouldn't.

**One unreadable file never stops the scan.** If a file can't be read
(permissions, mid-read I/O error, etc.), it's recorded as
`status: "UNREADABLE"` with a generic `error` message and the walk
continues; the overall scan status becomes `COMPLETED_WITH_WARNINGS`
instead of `COMPLETED`. The same applies to an unreadable subdirectory.

**Nothing from the uploaded project is ever executed** — the scanner only
calls `fs.readdir`, `fs.lstat`, and reads file bytes for hashing. It never
requires, imports, evaluates, or spawns anything from the scanned project.

## Scan statuses

`READY_TO_SCAN` → `SCANNING` → `COMPLETED` / `COMPLETED_WITH_WARNINGS` /
`FAILED`. A project's `status` field (from Phase 2) now also carries these
scan states.

## A note on scan progress

`POST /:id/scan` runs the scan synchronously and the HTTP response doesn't
resolve until it's done — there's no live "126 / 340 files" progress
endpoint in Phase 3. This was a deliberate simplification given the spec's
allowance ("if real-time progress is difficult, implement a reliable
processing state instead of fake progress"): the frontend shows an honest
"Scanning project…" spinner for the duration of the request rather than a
fake percentage. For a project near the `MAX_EXTRACTED_SIZE` limit, hashing
everything synchronously could make that a genuinely long-held request — a
later phase could move this to a background job with real polling instead.

## Re-scanning

Every scan gets its own UUID and its own file records; scanning the same
project again does **not** delete or overwrite the previous scan's data —
`scanStore.js` keeps every scan for a project, and `getLatestScanForProject`
just picks the most recent one. This is what Phase 12's scan history will
read from.

## Security model

- **Real ZIP validation, not just the extension.** `services/zipService.js`
  checks the file's magic bytes, then does a full parse with `yauzl`. A
  `.zip`-named text file or a corrupted archive is rejected before anything
  is extracted.
- **ZIP Slip / path traversal protection.** Every entry path is resolved
  through `utils/pathSecurity.js`'s `safeJoin()`, which rejects (rather than
  silently clamps) absolute paths, Windows drive paths, and any path that
  normalizes to outside the extraction directory. `yauzl` itself also
  rejects some traversal patterns before entries are even emitted; both
  paths are treated as an `UNSAFE_PATH` rejection.
- **ZIP-bomb protection.** File count and total extracted size are enforced
  against **actual bytes written to disk**, not the archive's declared
  (spoofable) uncompressed-size field. Extraction aborts immediately and
  the partial output is deleted the moment any limit is crossed.
- **Isolation.** Every project's files live under
  `uploads/projects/<uuid>/`, entirely separate from the app's own code and
  from every other project.
- **Never executed.** Uploaded files are only ever written to and read from
  disk — nothing in this codebase runs, requires, imports, or evaluates
  anything from an uploaded project.
- **Clean error messages.** All errors returned to the client are
  pre-written, user-facing strings (see `controllers/projectController.js`
  and `routes/projectRoutes.js`) — no stack traces or filesystem paths are
  ever sent to the client; they're only logged server-side.
- **Cleanup on failure.** A failed extraction removes the entire partial
  project directory. A failed upload (bad file, wrong type) removes the
  temp file. Nothing partial is left on disk.

## Configuration (`config/index.js`)

All limits are centralized here and overridable via environment variables —
nothing is hard-coded elsewhere in the codebase:

| Variable | Default | Meaning |
|---|---|---|
| `MAX_UPLOAD_SIZE` | 200 MB | Max size of the uploaded `.zip` itself |
| `MAX_EXTRACTED_FILES` | 5000 | Max entries (files + folders) an archive may contain |
| `MAX_EXTRACTED_SIZE` | 500 MB | Max total decompressed bytes |
| `MAX_SINGLE_FILE_SIZE` | 100 MB | Max decompressed size of any one file |
| `UPLOAD_ROOT` | `./uploads` | Where archives + extracted projects are stored |
| `DATA_DIR` | `./data` | Where the JSON project store lives |
| `PORT` | 4000 | HTTP port |
| `FRONTEND_ORIGIN` | (any) | Set in production to lock down CORS |

## Code structure

```
backend/
  server.js                 Express app setup, mounts routes, global error handler
  config/index.js            All configurable limits/paths, sourced from env vars
  routes/projectRoutes.js     Route definitions + multer error translation
  controllers/
    projectController.js       Orchestrates validate -> extract -> persist (Phase 2)
    scanController.js            Orchestrates scan -> persist scan + files (Phase 3)
    duplicateController.js        Wires duplicateService to a project's latest scan (Phase 4)
  services/
    uploadService.js            Multer config, project-name derivation, on-disk paths
    zipService.js                ZIP validation + safe streaming extraction
    scannerService.js             Recursive walk, hashing, metadata collection (Phase 3)
    fileTypeClassifier.js          Extension -> category lookup (Phase 3)
    duplicateService.js             Pure size+hash grouping, no I/O (Phase 4)
    projectStore.js               JSON-file-backed project store (CRUD)
    scanStore.js                   JSON-file-backed scan store (CRUD, Phase 3)
    fileStore.js                    JSON-file-backed, paginated file-record store (Phase 3)
  utils/
    pathSecurity.js               ZIP Slip protection (safeJoin), filename sanitizing
    formatBytes.js                 Shared byte-count formatting (Phase 3)
  uploads/                    Runtime storage: tmp/ (in-flight) and projects/<id>/
  data/                       Runtime storage: projects.json, scans.json, files/<scanId>.json
```

`projectStore.js` and `scanStore.js` are both intentionally thin CRUD
wrappers around a single JSON file each; `fileStore.js` keeps one JSON file
per scan (`data/files/<scanId>.json`) since a scan's file list can be large
and shouldn't all live in one ever-growing file. All three follow the same
pattern precisely so a later phase can swap their internals for real SQLite
tables (`projects`, `scans`, `files`) without any calling code changing.

## What's deliberately NOT here (Phase 5+)

Unused-file detection, large-file detection, temporary-file / build-artifact
detection, reference analysis, storage analysis, health-score calculation,
cleanup, Safe Trash, restore, and anything AI-related. Phase 4 only
**reports** duplicate groups — it never deletes, moves, renames, or
quarantines a file, and never suggests which copy to keep.

## Testing performed

**Phase 4 (duplicate detection), run directly against
`services/duplicateService.js`** with hand-built file-record sets:

1. The exact spec scenario — two image duplicates, two JSON duplicates, and
   two same-size-but-different-content `.jsx` files — produced exactly 2
   duplicate groups; the different-content pair was correctly excluded
   despite matching size
2. Unreadable files and skipped symlinks (no hash) were excluded from
   duplicate analysis entirely
3. Three identical files produced **one** duplicate group with
   `duplicateCount: 3`, `totalDuplicateFiles: 3` (not 2), and savings of
   `(3-1) * size`
4. An empty file list and a single-file list both correctly produced zero
   duplicate groups
5. Same filename + different content (in different folders) → correctly
   **not** flagged as duplicates
6. Different filenames + different folders + identical content → correctly
   flagged as duplicates
7. Performance: 2,000 file records with all-unique sizes resolved in 3ms,
   confirming the size-grouping filter avoids O(n²) comparison — no file was
   ever hash-compared against a differently-sized file

**Phase 2/3 (ZIP validation/extraction, scanner):** re-verified unchanged —
see the sections below.


original scenarios below.

**Phase 3 (scanner), run directly against `services/scannerService.js`**
with a hand-built test project (nested folders, a no-extension file, a
`.gitignore` dotfile, two files with identical content, one file made
unreadable via a mocked stream error, one symlink pointing outside the
project via `/etc/passwd`, and one symlink pointing inside the project):

1. Recursively finds files at every nesting depth
2. Every returned `path` is relative to the project root — confirmed no
   absolute or leaked host paths appear anywhere in the results
3. Extensions parsed correctly, including no-extension (`README`), dotfiles
   (`.gitignore`), and multi-dot names (last segment only)
4. File type classification matches the spec's table; unknown extensions
   correctly fall back to `"Unknown"`
5. SHA-256 hashes computed for every readable file
6. The two identical-content files produced **identical** hashes; unrelated
   files produced different hashes
7. **Both** symlinks (inside- and outside-pointing) were skipped rather than
   followed — recorded as `SKIPPED_SYMLINK`, never read
8. A file made to fail mid-read was recorded as `UNREADABLE` with a clean
   error message, and the scan continued — final status
   `COMPLETED_WITH_WARNINGS`, correct total/successful/unreadable counts
9. A missing extraction directory throws a clean `MISSING_DIRECTORY` error
   rather than crashing
10. An empty project directory scans successfully with zero files, no error

**Also tested directly:** `scanStore`/`fileStore` — scan creation, latest-scan
lookup, file-record pagination, and that re-scanning a project creates a
second scan record without touching the first (confirmed two distinct scan
IDs, both retained).

**Not independently tested in this environment:** the HTTP layer itself
(`express`/`multer`/`cors`/`yauzl` wiring end-to-end, the actual
`POST /:id/scan` → `GET /:id/files` request/response cycle) and the React
frontend's scan UI, since this sandbox has no network access to install
`npm` dependencies. The scanner logic above — the security- and
correctness-critical part — was exercised directly with real file-system
operations and is what the HTTP layer calls into unchanged. Please run
through Upload → Start Scan → View Files once locally to confirm the full
wiring.

## Public GitHub repository import

CodeSweep can import a **public** GitHub repository without GitHub sign-in, a personal access token, or OAuth.

- API: `POST /api/projects/github`
- JSON body: `{ "repositoryUrl": "https://github.com/owner/repository" }`
- The backend validates the GitHub repository URL, reads repository metadata to determine the default branch, downloads the branch archive from GitHub, validates it as a ZIP, and extracts it using the same file-count, size, and path-traversal protections used for ZIP uploads.
- Imported repositories are saved in the existing project store and storage layout. The existing scanner and analysis routes are reused; after import, open Project Overview and start the scan as with a ZIP-uploaded project.
- Private repositories and GitHub authentication are not supported in this feature.
- Download and extraction limits are controlled by the existing `MAX_UPLOAD_SIZE`, `MAX_EXTRACTED_FILES`, `MAX_EXTRACTED_SIZE`, and `MAX_SINGLE_FILE_SIZE` configuration values.


## Safe Trash permanent deletion (Phase 12)

Safe Trash supports explicit, confirmed permanent deletion without changing the JSON cleanup-history architecture.

- `DELETE /api/projects/:id/trash/:cleanupId` permanently deletes one active Safe Trash file.
- `DELETE /api/projects/:id/trash` empties Safe Trash and returns per-file results (HTTP 207 when some files fail).
- `GET /api/projects/:id/trash/stats` returns active Safe Trash file count and total bytes.

Both DELETE requests require JSON `{ "confirmation": true }`. The backend accepts only active cleanup records, validates the stored path under the project's Safe Trash directory, rejects symlinks and non-regular files, and changes a record to `PERMANENTLY_DELETED` only after the file unlink succeeds. Historical cleanup records are retained in `data/cleanup/<projectId>.json`.

Run the focused filesystem safety tests with:

```bash
npm run test:trash
```

## Export modified project

CodeSweep exports the **current extracted working copy** for both ZIP uploads and public GitHub imports.

- API: `GET /api/projects/:id/export`
- The response is a downloadable ZIP named `<project-name>-modified.zip`.
- Files restored from Safe Trash are included because they are back in the project folder. Files still in Safe Trash are excluded because Safe Trash is stored separately from the extracted project.
- The original uploaded ZIP and the original GitHub repository are never modified. `.git` metadata is omitted from the export.
- Symbolic links and unsupported filesystem entries are rejected during export.
- The backend uses the operating-system `zip` command. On Ubuntu/Debian, install it with `sudo apt install zip` if it is not already available.

Run export safety tests with:

```bash
npm run test:export
```

## Phase 12 — History & Reports

Phase 12 keeps using the existing JSON stores. Project and scan history are read from `projects.json` and `scans.json`; per-scan file/finding/storage records remain in their existing directories; cleanup, restore and permanent-deletion history is derived from the existing per-project cleanup records. Generated report metadata is stored in `data/reports/<projectId>.json`, and report files are stored under `data/reports/<projectId>/`.

### History endpoints

- `GET /api/projects/history/projects` — imported ZIP and GitHub projects.
- `GET /api/projects/:id/history/scans` — scans, newest first.
- `GET /api/projects/:id/history/scans/:scanId` — selected scan summary and saved details (up to 100 file records in the response).
- `GET /api/projects/:id/history/cleanup` — cleanup records and current statuses.
- `GET /api/projects/:id/history/restore` — records with a successful restore timestamp.
- `GET /api/projects/:id/history/permanent-deletions` — successfully permanently deleted records only.

New scan records are written as `RUNNING` before filesystem scanning starts, then updated to `COMPLETED`, `COMPLETED_WITH_WARNINGS`, or `FAILED`. A new scan does not overwrite an earlier scan.

### Report endpoints

- `POST /api/projects/:id/reports/generate` with `{ "scanId": "...", "reportType": "PROJECT_ANALYSIS", "format": "PDF" }`.
- `GET /api/projects/:id/reports` — report history.
- `GET /api/projects/:id/reports/:reportId/download` — download a previously generated report.

PDF types: `PROJECT_ANALYSIS`, `STORAGE`, `CLEANUP`, `COMPLETE_PROJECT`.
CSV types: `SCAN_HISTORY`, `FILE_FINDINGS`, `CLEANUP_HISTORY`, `STORAGE_ANALYSIS`.

Reports require a completed scan and its saved Phase 8 storage analysis. The requested `scanId` is used throughout; reports do not silently switch to the latest scan. Report downloads use generated filenames, and API responses/reports do not expose server filesystem paths. No SQL database or new runtime package is introduced.

Run Phase 12 tests with:

```bash
npm run test:phase12
```
