const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const config = require('../config');
const projectStore = require('./projectStore');
const { listRecords, updateRecords } = require('./cleanupStore');
const { safeJoin } = require('../utils/pathSecurity');

const ACTIVE_STATUSES = new Set(['IN_TRASH', 'MOVED_TO_TRASH', 'RESTORE_FAILED', 'RESTORE_SKIPPED']);

function recordId(record) {
  return record.cleanupRecordId || `${record.cleanupId}:${record.fileId}`;
}

function trashRoot(projectId) {
  return path.join(config.UPLOAD_ROOT, 'trash', projectId);
}

function isContained(root, target) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return Boolean(relative) && relative !== '.' && !relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative);
}

async function assertDirectoryWithoutSymlinks(directoryPath, stopAt) {
  const base = path.resolve(stopAt);
  const target = path.resolve(directoryPath);
  const relative = path.relative(base, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Safe Trash directory is outside the configured upload storage.');

  const baseStat = await fsp.lstat(base);
  if (!baseStat.isDirectory() || baseStat.isSymbolicLink()) throw new Error('Upload storage root is not a safe directory.');

  let current = base;
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    const stat = await fsp.lstat(current);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('A Safe Trash directory is not a real directory.');
  }
}

async function resolveSafeTrashFile(projectId, record) {
  if (typeof projectId !== 'string' || !/^[A-Za-z0-9_-]+$/.test(projectId)) {
    throw new Error('Invalid project ID.');
  }
  const root = trashRoot(projectId);
  await assertDirectoryWithoutSymlinks(root, config.UPLOAD_ROOT);

  if (typeof record.trashPath !== 'string' || !record.trashPath.trim()) throw new Error('Stored Safe Trash path is missing.');
  const target = safeJoin(root, record.trashPath);
  if (!target || !isContained(root, target)) throw new Error('Stored Safe Trash path failed security validation.');

  const relative = path.relative(path.resolve(root), path.resolve(target));
  let current = path.resolve(root);
  const segments = relative.split(path.sep).filter(Boolean);
  if (!segments.length) throw new Error('Stored Safe Trash path is invalid.');

  for (let index = 0; index < segments.length; index += 1) {
    current = path.join(current, segments[index]);
    const stat = await fsp.lstat(current);
    if (stat.isSymbolicLink()) throw new Error('Symbolic links are not allowed in Safe Trash.');
    if (index < segments.length - 1 && !stat.isDirectory()) throw new Error('Safe Trash path contains a non-directory parent.');
    if (index === segments.length - 1 && !stat.isFile()) throw new Error('Safe Trash entry is not a regular file.');
  }

  // Confirm the resolved parent still belongs to the same real Safe Trash tree.
  const [realRoot, realParent] = await Promise.all([fsp.realpath(root), fsp.realpath(path.dirname(target))]);
  const realRelative = path.relative(realRoot, realParent);
  if (realRelative.startsWith('..') || path.isAbsolute(realRelative)) throw new Error('Safe Trash file resolves outside its storage directory.');
  return target;
}

function findActiveRecord(projectId, cleanupId) {
  if (typeof cleanupId !== 'string' || !cleanupId.trim()) return { error: 'Invalid cleanup record ID.', status: 400 };
  const records = listRecords(projectId);
  const record = records.find((item) => recordId(item) === cleanupId);
  if (!record) return { error: 'Cleanup record was not found for this project.', status: 404 };
  if (!ACTIVE_STATUSES.has(record.status)) return { error: 'Only files currently in Safe Trash can be permanently deleted.', status: 409 };
  return { record };
}

async function permanentlyDeleteOne(projectId, record, deletionMethod = 'INDIVIDUAL') {
  const cleanupId = recordId(record);
  try {
    const filePath = await resolveSafeTrashFile(projectId, record);
    // unlink removes only the validated Safe Trash file; it never follows a final symlink.
    await fsp.unlink(filePath);
    const deletedAt = new Date().toISOString();
    updateRecords(projectId, (records) => records.map((item) => recordId(item) === cleanupId
      ? { ...item, status: 'PERMANENTLY_DELETED', permanentlyDeletedAt: deletedAt, permanentDeleteMethod: deletionMethod, permanentDeleteError: null }
      : item));
    return { cleanupId, fileName: record.fileName, originalPath: record.originalPath, fileSize: Number(record.fileSize) || 0, status: 'PERMANENTLY_DELETED', permanentlyDeletedAt: deletedAt };
  } catch (error) {
    const message = error.code === 'ENOENT'
      ? 'The file is missing from Safe Trash; its record was not marked as deleted.'
      : error.code === 'EACCES' || error.code === 'EPERM'
        ? 'Permission denied while permanently deleting this Safe Trash file.'
        : error.message || 'The file could not be permanently deleted.';
    return { cleanupId, fileName: record.fileName, originalPath: record.originalPath, fileSize: Number(record.fileSize) || 0, status: 'DELETE_FAILED', error: message };
  }
}

function getSafeTrashStats(projectId) {
  const project = projectStore.getProjectById(projectId);
  if (!project) return { error: 'Project not found.', status: 404 };
  const records = listRecords(projectId).filter((record) => ACTIVE_STATUSES.has(record.status));
  return {
    projectId,
    totalFiles: records.length,
    totalSize: records.reduce((sum, record) => sum + (Number(record.fileSize) || 0), 0),
  };
}

async function permanentlyDeleteFile(projectId, cleanupId) {
  const project = projectStore.getProjectById(projectId);
  if (!project) return { error: 'Project not found.', status: 404 };
  const state = findActiveRecord(projectId, cleanupId);
  if (state.error) return state;
  const result = await permanentlyDeleteOne(projectId, state.record, 'INDIVIDUAL');
  return {
    projectId,
    success: result.status === 'PERMANENTLY_DELETED',
    result,
    ...getSafeTrashStats(projectId),
  };
}

async function emptySafeTrash(projectId) {
  const project = projectStore.getProjectById(projectId);
  if (!project) return { error: 'Project not found.', status: 404 };
  const records = listRecords(projectId).filter((record) => ACTIVE_STATUSES.has(record.status));
  const results = [];
  // Process sequentially so each successful physical deletion is immediately reflected in JSON history.
  for (const record of records) results.push(await permanentlyDeleteOne(projectId, record, 'EMPTY_SAFE_TRASH'));
  const stats = getSafeTrashStats(projectId);
  const totalDeleted = results.filter((item) => item.status === 'PERMANENTLY_DELETED').length;
  const totalFailed = results.length - totalDeleted;
  return {
    projectId,
    success: totalFailed === 0,
    results,
    totalAttempted: results.length,
    totalDeleted,
    totalFailed,
    totalDeletedSize: results.filter((item) => item.status === 'PERMANENTLY_DELETED').reduce((sum, item) => sum + item.fileSize, 0),
    remainingFiles: stats.totalFiles,
    remainingSize: stats.totalSize,
  };
}

module.exports = { permanentlyDeleteFile, emptySafeTrash, getSafeTrashStats, ACTIVE_STATUSES };
