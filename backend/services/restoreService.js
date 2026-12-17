const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const projectStore = require('./projectStore');
const { listRecords, updateRecords } = require('./cleanupStore');
const { safeJoin } = require('../utils/pathSecurity');

function trashRoot(projectId) {
  return path.join(require('../config').UPLOAD_ROOT, 'trash', projectId);
}

function recordId(record) {
  return record.cleanupRecordId || `${record.cleanupId}:${record.fileId}`;
}

function resolveContained(root, relativePath) {
  if (typeof relativePath !== 'string' || !relativePath.trim()) return null;
  const resolved = safeJoin(root, relativePath);
  if (!resolved) return null;
  const base = path.resolve(root);
  const rel = path.relative(base, path.resolve(resolved));
  if (!rel || rel === '.' || rel.startsWith(`..${path.sep}`) || rel === '..' || path.isAbsolute(rel)) return null;
  return resolved;
}

function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function ensureSafeDirectoryTree(root, targetDirectory) {
  const base = path.resolve(root);
  const target = path.resolve(targetDirectory);
  const relative = path.relative(base, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Destination directory is outside the project.');
  const rootStat = await fsp.lstat(base);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error('Project directory is not safe.');
  let current = base;
  for (const part of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try {
      const stat = await fsp.lstat(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('A destination directory is not safe.');
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      await fsp.mkdir(current);
    }
  }
}

async function assertSafeRegularFile(root, filePath) {
  const base = path.resolve(root);
  const target = path.resolve(filePath);
  const relative = path.relative(base, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Stored file path is invalid.');
  let current = base;
  const parts = relative.split(path.sep);
  for (let i = 0; i < parts.length; i += 1) {
    current = path.join(current, parts[i]);
    const stat = await fsp.lstat(current);
    if (stat.isSymbolicLink()) throw new Error('Symbolic links are not allowed in Safe Trash paths.');
    if (i < parts.length - 1 && !stat.isDirectory()) throw new Error('Safe Trash directory is invalid.');
    if (i === parts.length - 1 && !stat.isFile()) throw new Error('Safe Trash entry is not a regular file.');
  }
}

function getSelection(projectId, cleanupIds) {
  const project = projectStore.getProjectById(projectId);
  if (!project) return { error: 'Project not found.', status: 404 };
  if (!Array.isArray(cleanupIds) || cleanupIds.length === 0 || cleanupIds.some((id) => typeof id !== 'string' || !id)) {
    return { error: 'Select at least one file to restore.', status: 400 };
  }
  const all = listRecords(projectId);
  const active = all.filter((record) => ['IN_TRASH', 'MOVED_TO_TRASH', 'RESTORE_FAILED', 'RESTORE_SKIPPED'].includes(record.status));
  const wanted = [...new Set(cleanupIds)];
  const selected = wanted.map((id) => active.find((record) => recordId(record) === id));
  const missing = wanted.filter((id, index) => !selected[index]);
  if (missing.length) return { error: 'One or more cleanup records were not found in this project or are no longer in Safe Trash.', status: 404 };
  return { project, all, selected };
}

async function inspectRecord(project, record) {
  const originalPath = resolveContained(project.extractionPath, record.originalPath);
  const trashPath = resolveContained(trashRoot(project.id), record.trashPath);
  if (!originalPath || !trashPath) return { status: 'INVALID_PATH', error: 'Stored file path failed security validation.' };
  try {
    await assertSafeRegularFile(trashRoot(project.id), trashPath);
  } catch (err) {
    return { status: err.code === 'ENOENT' ? 'MISSING_TRASH_FILE' : 'INVALID_TRASH_FILE', error: err.code === 'ENOENT' ? 'File is missing from Safe Trash.' : err.message };
  }
  try {
    const stat = await fsp.lstat(originalPath);
    if (stat.isSymbolicLink() || !stat.isFile()) return { status: 'DESTINATION_CONFLICT', error: 'A non-regular file already exists at the original location.' };
    return { status: 'DESTINATION_CONFLICT', error: 'A file already exists at the original location.' };
  } catch (err) {
    if (err.code !== 'ENOENT') return { status: 'RESTORE_FAILED', error: 'Could not inspect the original destination.' };
  }
  let hash;
  try {
    hash = await hashFile(trashPath);
  } catch (err) {
    return { status: 'RESTORE_FAILED', error: err.code === 'EACCES' ? 'Permission denied while verifying the Safe Trash file.' : 'Could not verify the Safe Trash file.' };
  }
  if (record.sha256 && hash !== record.sha256) return { status: 'HASH_MISMATCH', error: 'Safe Trash file failed SHA-256 integrity verification.' };
  return { status: 'READY_TO_RESTORE', originalPath, trashPath, verifiedHash: hash };
}

async function previewRestore(projectId, cleanupIds) {
  const state = getSelection(projectId, cleanupIds);
  if (state.error) return state;
  const files = [];
  for (const record of state.selected) {
    const inspection = await inspectRecord(state.project, record);
    files.push({
      cleanupId: recordId(record),
      fileId: record.fileId,
      fileName: record.fileName,
      originalPath: record.originalPath,
      fileSize: record.fileSize,
      reason: record.reason,
      status: inspection.status,
      error: inspection.error || null,
    });
  }
  const ready = files.filter((file) => file.status === 'READY_TO_RESTORE');
  return {
    projectId,
    files,
    totalFiles: ready.length,
    totalSize: ready.reduce((sum, file) => sum + (Number(file.fileSize) || 0), 0),
    warnings: files.filter((file) => file.error).map((file) => `${file.fileName}: ${file.error}`),
  };
}

async function restoreOne(project, record) {
  const inspection = await inspectRecord(project, record);
  if (inspection.status !== 'READY_TO_RESTORE') {
    return { cleanupId: recordId(record), fileName: record.fileName, originalPath: record.originalPath, status: inspection.status === 'DESTINATION_CONFLICT' ? 'RESTORE_SKIPPED' : 'RESTORE_FAILED', error: inspection.error };
  }

  const root = path.resolve(project.extractionPath);
  const destination = inspection.originalPath;
  const trashFile = inspection.trashPath;
  try {
    await ensureSafeDirectoryTree(root, path.dirname(destination));
    // Exclusive creation prevents a race from overwriting a file created after preview.
    await fsp.copyFile(trashFile, destination, fs.constants.COPYFILE_EXCL);
    const restoredHash = await hashFile(destination);
    if (record.sha256 && restoredHash !== record.sha256) {
      await fsp.unlink(destination).catch(() => {});
      throw new Error('Restored file failed SHA-256 integrity verification. Safe Trash copy was retained.');
    }
    await fsp.unlink(trashFile);
    return { cleanupId: recordId(record), fileName: record.fileName, originalPath: record.originalPath, fileSize: record.fileSize, status: 'RESTORED' };
  } catch (err) {
    if (err.code === 'EEXIST') return { cleanupId: recordId(record), fileName: record.fileName, originalPath: record.originalPath, status: 'RESTORE_SKIPPED', error: 'A file already exists at the destination. Existing file was not overwritten.' };
    const message = err.code === 'EACCES' || err.code === 'EPERM'
      ? 'Permission denied while restoring the file.'
      : err.code === 'ENOSPC'
        ? 'Not enough disk space to restore the file.'
        : err.message || 'File could not be restored.';
    return { cleanupId: recordId(record), fileName: record.fileName, originalPath: record.originalPath, status: 'RESTORE_FAILED', error: message };
  }
}

async function executeRestore(projectId, cleanupIds) {
  const state = getSelection(projectId, cleanupIds);
  if (state.error) return state;
  const results = [];
  for (const record of state.selected) results.push(await restoreOne(state.project, record));

  const attemptedAt = new Date().toISOString();
  const resultById = new Map(results.map((result) => [result.cleanupId, result]));
  updateRecords(projectId, (records) => records.map((record) => {
    const id = recordId(record);
    const outcome = resultById.get(id);
    if (!outcome) return record;
    return {
      ...record,
      cleanupRecordId: id,
      status: outcome.status,
      restoreAttemptAt: attemptedAt,
      ...(outcome.status === 'RESTORED' ? { restoredAt: attemptedAt, restoreError: null } : { restoreError: outcome.error || null }),
    };
  }));
  const restoredIds = new Set(results.filter((result) => result.status === 'RESTORED').map((result) => result.cleanupId));
  if (restoredIds.size) {
    projectStore.updateProject(projectId, {
      analysisStale: true,
      analysisStaleAt: attemptedAt,
      lastRestoreAt: attemptedAt,
    });
  }
  return {
    projectId,
    success: results.every((result) => result.status === 'RESTORED'),
    results,
    totalRestored: results.filter((result) => result.status === 'RESTORED').length,
    totalSkipped: results.filter((result) => result.status === 'RESTORE_SKIPPED').length,
    totalFailed: results.filter((result) => result.status === 'RESTORE_FAILED').length,
    totalRestoredSize: results.filter((result) => result.status === 'RESTORED').reduce((sum, item) => sum + (Number(item.fileSize) || 0), 0),
    analysisStale: restoredIds.size > 0,
  };
}

module.exports = { previewRestore, executeRestore };
