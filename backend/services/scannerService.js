const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { classifyExtension } = require('./fileTypeClassifier');
const { formatBytes } = require('../utils/formatBytes');

class ScannerError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ScannerError';
    this.code = code;
  }
}

/**
 * Safely extract a file's extension.
 * - "App.jsx"      -> ".jsx"
 * - "style.css"     -> ".css"
 * - "package.json"   -> ".json"
 * - "README"           -> ""   (no extension)
 * - ".gitignore"        -> ""  (dotfile, not treated as an extension)
 * - "archive.tar.gz"     -> ".gz"  (last segment only)
 * - "SCREENSHOT.PNG"      -> ".png" (normalized to lowercase)
 */
function getExtension(filename) {
  const lastDot = filename.lastIndexOf('.');
  // No dot, or the only dot is a leading one (dotfile like ".gitignore") -> no extension.
  if (lastDot <= 0) return '';
  return filename.slice(lastDot).toLowerCase();
}

/** Stream-hash a file with SHA-256 so large files are never fully loaded into memory. */
function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

/**
 * Recursively walk `currentDir`, appending file records to `results` and
 * updating `counters` in place. Never follows symbolic links (a symlink
 * could point outside the project directory, or at a device/special file) —
 * every symlink encountered is skipped, not read.
 */
async function walk(currentDir, rootDir, results, counters) {
  let entries;
  try {
    entries = await fsp.readdir(currentDir, { withFileTypes: true });
  } catch {
    // An unreadable directory (permissions, etc.) shouldn't abort the whole
    // scan — just skip its contents, same policy as an unreadable file.
    counters.unreadableDirectories += 1;
    return;
  }

  for (const entry of entries) {
    const entryPath = path.join(currentDir, entry.name);
    // Always relative to the project root, using forward slashes regardless
    // of host OS — the frontend must never see an absolute server path.
    const relPath = path.relative(rootDir, entryPath).split(path.sep).join('/');

    let lst;
    try {
      lst = await fsp.lstat(entryPath);
    } catch {
      continue; // Vanished between readdir and lstat — nothing to record.
    }

    if (lst.isSymbolicLink()) {
      // Security requirement: never follow symlinks outside (or inside)
      // the project directory. Record that it was skipped, don't read it.
      counters.skippedSymlinks += 1;
      results.push({
        path: relPath,
        name: entry.name,
        extension: getExtension(entry.name) || null,
        size: null,
        sizeFormatted: null,
        modifiedAt: null,
        type: 'Unknown',
        hash: null,
        status: 'SKIPPED_SYMLINK',
        error: null,
      });
      continue;
    }

    if (lst.isDirectory()) {
      await walk(entryPath, rootDir, results, counters);
      continue;
    }

    if (!lst.isFile()) {
      // Sockets, FIFOs, devices, etc. — not meaningful to a code project scan.
      continue;
    }

    counters.discovered += 1;
    const extension = getExtension(entry.name);
    const type = classifyExtension(extension);

    try {
      const hash = await hashFile(entryPath);
      results.push({
        path: relPath,
        name: entry.name,
        extension: extension || null,
        size: lst.size,
        sizeFormatted: formatBytes(lst.size),
        modifiedAt: lst.mtime.toISOString(),
        type,
        hash,
        status: 'SCANNED',
        error: null,
      });
      counters.successful += 1;
      counters.totalSize += lst.size;
    } catch {
      // One unreadable file must never stop the whole scan.
      results.push({
        path: relPath,
        name: entry.name,
        extension: extension || null,
        size: lst.size ?? null,
        sizeFormatted: lst.size != null ? formatBytes(lst.size) : null,
        modifiedAt: lst.mtime ? lst.mtime.toISOString() : null,
        type,
        hash: null,
        status: 'UNREADABLE',
        error: 'Unable to read file',
      });
      counters.unreadable += 1;
    }
  }
}

/**
 * Recursively scan an already-extracted project directory.
 *
 * Reads file bytes only to compute their SHA-256 hash — nothing is ever
 * executed, required, imported, or evaluated. Never follows symbolic links.
 * A single unreadable file (or unreadable subdirectory) is recorded and
 * skipped rather than aborting the scan.
 *
 * @param {{ extractionPath: string }} project
 * @returns {Promise<{ files: object[], summary: object }>}
 */
async function scanProject(project) {
  const rootDir = project.extractionPath;

  try {
    const rootStat = await fsp.stat(rootDir);
    if (!rootStat.isDirectory()) {
      throw new ScannerError('MISSING_DIRECTORY', 'The extracted project could not be found.');
    }
  } catch (err) {
    if (err instanceof ScannerError) throw err;
    throw new ScannerError('MISSING_DIRECTORY', 'The extracted project could not be found.');
  }

  const startedAt = Date.now();
  const results = [];
  const counters = {
    discovered: 0,
    successful: 0,
    unreadable: 0,
    skippedSymlinks: 0,
    unreadableDirectories: 0,
    totalSize: 0,
  };

  try {
    await walk(rootDir, rootDir, results, counters);
  } catch (err) {
    throw new ScannerError('SERVER_ERROR', 'Something went wrong while scanning the project.');
  }

  const durationMs = Date.now() - startedAt;
  const status = counters.unreadable > 0 || counters.unreadableDirectories > 0 ? 'COMPLETED_WITH_WARNINGS' : 'COMPLETED';

  return {
    files: results,
    summary: {
      totalFiles: counters.discovered,
      totalSize: counters.totalSize,
      successfulFiles: counters.successful,
      unreadableFiles: counters.unreadable,
      unreadableDirectories: counters.unreadableDirectories,
      skippedSymlinks: counters.skippedSymlinks,
      durationMs,
      status,
    },
  };
}

module.exports = { scanProject, getExtension, ScannerError };
