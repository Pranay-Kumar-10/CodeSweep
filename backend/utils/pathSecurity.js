const path = require('path');

/**
 * Resolve an archive entry's path safely inside `baseDir`.
 *
 * Defends against ZIP Slip / path traversal: entries like `../../etc/passwd`,
 * absolute paths (`/etc/passwd`), Windows drive-qualified paths, and
 * normalized `../` sequences are all rejected rather than silently clamped,
 * because silently rewriting a hostile path can still land it somewhere
 * unintended. Callers should treat a null return as "reject this archive".
 *
 * @param {string} baseDir - absolute path the extraction must stay inside
 * @param {string} entryName - the raw path as recorded in the ZIP entry
 * @returns {string|null} absolute, verified-safe path, or null if unsafe
 */
function safeJoin(baseDir, entryName) {
  if (typeof entryName !== 'string' || entryName.length === 0) return null;

  // Reject NUL bytes outright (can truncate paths in some filesystems/APIs).
  if (entryName.includes('\0')) return null;

  // Normalize Windows-style separators so traversal can't hide behind them.
  const normalizedEntry = entryName.replace(/\\/g, '/');

  // Reject absolute paths (POSIX `/...` or Windows `C:\...`) outright.
  if (path.isAbsolute(normalizedEntry) || /^[a-zA-Z]:/.test(normalizedEntry)) {
    return null;
  }

  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, normalizedEntry);

  // The resolved target must be the base dir itself or strictly inside it.
  const relative = path.relative(resolvedBase, resolvedTarget);
  const isInside = relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));

  if (!isInside) return null;

  return resolvedTarget;
}

/**
 * Sanitize a filename for safe use on disk (e.g. the original ZIP name,
 * or a derived project name). Strips path separators and control characters,
 * keeps it short, and never returns an empty string.
 */
function sanitizeFilename(name, fallback = 'project') {
  if (typeof name !== 'string') return fallback;
  const stripped = name
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/[<>:"|?*]/g, '')
    .trim();

  const truncated = stripped.slice(0, 180);
  return truncated.length > 0 ? truncated : fallback;
}

module.exports = { safeJoin, sanitizeFilename };
