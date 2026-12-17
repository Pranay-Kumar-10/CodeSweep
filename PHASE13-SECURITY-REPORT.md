# CodeSweep Phase 13 — Testing & Security Audit Report

Audit target: `codesweep-black-theme-action-buttons.zip` (the latest project archive available in this conversation)
Audit date: 2026-11-20

## Scope inspected

- React/Vite frontend source and package manifest.
- Express backend routes, controllers, configuration and error handling.
- ZIP upload/extraction and public GitHub import services.
- Project/scan/history/report JSON stores.
- Cleanup, Safe Trash, restore, permanent deletion and project export services.
- Existing backend automated tests and environment ignore files.

The project uses JSON file storage in this archive. No MySQL migration or authentication system was introduced.

## Changes applied

1. **Restrict API origins:** CORS now uses exact allowed origins from comma-separated `FRONTEND_ORIGIN`. When unset, only the standard local Vite origins are allowed. Requests with a disallowed browser Origin receive HTTP 403.
2. **Add baseline response headers:** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy` are set. Express `X-Powered-By` is disabled.
3. **Limit JSON request bodies:** JSON parsing is capped at 1 MB; malformed and oversized JSON receive clean 400/413 responses.
4. **Forward async route errors:** async Express 4 route handlers are wrapped so rejected promises reach the centralized error handler rather than becoming unhandled rejections.
5. **Reduce network exposure:** the backend binds to `127.0.0.1` by default. Set `HOST=0.0.0.0` only when LAN access is deliberately required.
6. **Reject conflicting ZIP paths:** duplicate archive entries and file/directory path collisions are rejected instead of allowing later archive entries to overwrite earlier extracted content.
7. **Add path-security tests:** added automated tests for normal paths, POSIX/Windows traversal, absolute paths, NUL bytes and filename sanitization.

## Tests actually executed

Command: `cd backend && node --test tests/*.test.js`

| Category | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Existing export tests | 2 | 0 | 0 |
| Existing Safe Trash/permanent-delete tests | 12 | 0 | 0 |
| Existing Phase 12 history/report tests | 3 | 0 | 0 |
| New path-security tests | 4 | 0 | 0 |
| **Total** | **21** | **0** | **0** |

All backend JavaScript files also passed `node --check` syntax validation.

## Findings and remaining risks

- **High — no authentication/authorization:** this archive has no login or user authorization. The backend is now loopback-only by default, but anyone with local access to the machine can still call the API. Do not expose it to a LAN or the public internet without adding an authentication and authorization design.
- **Medium — dependency audit not completed:** the archive does not include `node_modules` or package lock files. `npm audit` and a reproducible dependency vulnerability assessment were therefore not run. Generate and review lock files and run `npm audit` in the target environment.
- **Medium — full frontend/integration tests not completed:** `npm run build` was attempted but could not start because Vite is not installed (`vite: not found`). Frontend dependencies are not installed in this archive, so browser interaction tests and live API integration tests were not run.
- **Medium — ZIP extraction regression test not executed:** ZIP extraction depends on `yauzl`, which is not installed in this audit environment. Duplicate-entry rejection was code-reviewed and syntax-checked but needs runtime tests after installing dependencies.
- **Medium — JSON store concurrency/durability:** several JSON stores use synchronous writes. Concurrent requests or process interruption can still risk lost updates or partial persistence. Backups and serialized/atomic writes are recommended before production use.
- **Informational — single-user/local application:** no multi-user isolation is claimed. GitHub import remains public-read-only; no automatic push functionality was added.

## Not tested / not claimed

- No live malicious ZIP corpus, zip-bomb stress test, browser XSS/CSRF penetration test, load test or memory profiling was performed.
- No real project was cleaned, restored or permanently deleted during this audit. Existing automated tests use temporary test directories.
- No claim is made that CodeSweep is completely secure.

## Commands to run in the project

Backend tests:

```bash
cd backend
npm install
npm test
```

Frontend production build:

```bash
cd frontend
npm install
npm run build
```

Start CodeSweep in separate terminals:

```bash
cd backend
npm start
```

```bash
cd frontend
npm run dev
```

For deployment, set `FRONTEND_ORIGIN` to the exact frontend origin(s). Keep `HOST=127.0.0.1` unless network access is explicitly needed.
