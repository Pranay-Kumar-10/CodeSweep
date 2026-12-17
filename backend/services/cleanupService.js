const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const { safeJoin } = require('../utils/pathSecurity');
const projectStore = require('./projectStore');
const scanStore = require('./scanStore');
const fileStore = require('./fileStore');
const referenceStore = require('./referenceStore');
const phase7Store = require('./phase7Store');
const { findDuplicates } = require('./duplicateService');
const { analyzeBasicFindings } = require('./findingsService');
const { createRecords, listRecords } = require('./cleanupStore');

const SCANNABLE = new Set(['COMPLETED', 'COMPLETED_WITH_WARNINGS']);
const SUPPORTED_TYPES = new Set([
  'DUPLICATE_FILE',
  'TEMPORARY_FILE',
  'BACKUP_FILE',
  'BUILD_ARTIFACT',
  'POTENTIALLY_UNUSED_SOURCE',
  'POTENTIALLY_UNUSED_ASSET',
]);

function trashRoot(projectId) {
  return path.join(config.UPLOAD_ROOT, 'trash', projectId);
}

function normalizeIds(fileIds) {
  if (!Array.isArray(fileIds)) return [];
  return [...new Set(fileIds.filter((id) => typeof id === 'string' && id.length > 0))];
}

function warningForTypes(types) {
  const warnings = [];
  if (types.includes('POTENTIALLY_UNUSED_SOURCE')) {
    warnings.push('This file is only potentially unused based on static analysis. CodeSweep cannot guarantee that it is safe to remove.');
  }
  if (types.includes('POTENTIALLY_UNUSED_ASSET')) {
    warnings.push('This asset may be referenced dynamically or at runtime. Review before cleanup.');
  }
  if (types.includes('BUILD_ARTIFACT')) {
    warnings.push('Build artifacts may be required for deployment or distribution.');
  }
  if (types.includes('DUPLICATE_FILE')) {
    warnings.push('This file is a duplicate. At least one copy will be retained.');
  }
  if (types.includes('BACKUP_FILE')) {
    warnings.push('This file appears to be a backup file. Review it before moving it to Safe Trash.');
  }
  return warnings;
}

function reasonLabel(types) {
  const labels = {
    DUPLICATE_FILE: 'Duplicate',
    TEMPORARY_FILE: 'Temporary / Log',
    BACKUP_FILE: 'Backup',
    BUILD_ARTIFACT: 'Build Artifact',
    POTENTIALLY_UNUSED_SOURCE: 'Potentially Unused Source',
    POTENTIALLY_UNUSED_ASSET: 'Potentially Unused Asset',
  };
  return types.map((type) => labels[type] || type).join(' · ');
}

function addCandidate(map, file, type, extra = {}) {
  if (!file || !file.id || !SUPPORTED_TYPES.has(type)) return;
  const existing = map.get(file.id);
  if (existing) {
    if (!existing.types.includes(type)) existing.types.push(type);
    existing.warnings = warningForTypes(existing.types);
    existing.reason = reasonLabel(existing.types);
    if (extra.duplicateGroupId && !existing.duplicateGroupIds.includes(extra.duplicateGroupId)) {
      existing.duplicateGroupIds.push(extra.duplicateGroupId);
    }
    return;
  }
  const types = [type];
  map.set(file.id, {
    fileId: file.id,
    path: file.path,
    name: file.name,
    size: Number.isFinite(file.size) ? file.size : 0,
    hash: file.hash || null,
    types,
    reason: reasonLabel(types),
    warnings: warningForTypes(types),
    duplicateGroupIds: extra.duplicateGroupId ? [extra.duplicateGroupId] : [],
  });
}

function buildCleanupIndex(project, scan) {
  if (!scan || !SCANNABLE.has(scan.status)) return null;
  const files = fileStore.readFiles(scan.id).filter((file) => file.status === 'SCANNED');
  const fileById = new Map(files.map((file) => [file.id, file]));
  const fileByPath = new Map(files.map((file) => [file.path, file]));
  const candidates = new Map();

  const basic = analyzeBasicFindings(files);
  for (const finding of basic.temporaryFiles) addCandidate(candidates, fileById.get(finding.fileId), 'TEMPORARY_FILE');
  for (const finding of basic.backupFiles) addCandidate(candidates, fileById.get(finding.fileId), 'BACKUP_FILE');
  for (const finding of basic.buildArtifacts) addCandidate(candidates, fileById.get(finding.fileId), 'BUILD_ARTIFACT');

  const phase7 = phase7Store.readPhase7(scan.id);
  for (const finding of phase7?.sourceFiles || []) addCandidate(candidates, fileById.get(finding.fileId), 'POTENTIALLY_UNUSED_SOURCE');
  for (const finding of phase7?.assets || []) addCandidate(candidates, fileById.get(finding.fileId), 'POTENTIALLY_UNUSED_ASSET');

  const duplicateResult = findDuplicates(files);
  const duplicateGroups = duplicateResult.duplicateGroups.map((group) => {
    const ids = [];
    for (const duplicateFile of group.files) {
      const file = fileByPath.get(duplicateFile.path);
      if (file) {
        ids.push(file.id);
        addCandidate(candidates, file, 'DUPLICATE_FILE', { duplicateGroupId: group.groupId });
      }
    }
    return {
      groupId: group.groupId,
      hash: group.hash,
      fileSize: group.fileSize,
      duplicateCount: group.duplicateCount,
      fileIds: ids,
    };
  });

  return { files, fileById, candidates, duplicateGroups };
}

function validateProjectAndScan(projectId) {
  const project = projectStore.getProjectById(projectId);
  if (!project) return { error: 'Project not found.', status: 404 };
  const scan = scanStore.getLatestScanForProject(projectId);
  if (!scan || !SCANNABLE.has(scan.status)) {
    return { error: 'Project must have a completed scan before cleanup.', status: 400 };
  }
  return { project, scan };
}

async function validateSelectedFiles(projectId, fileIds) {
  const state = validateProjectAndScan(projectId);
  if (state.error) return { ...state, files: [], warnings: [] };

  const { project, scan } = state;
  const index = buildCleanupIndex(project, scan);
  const selectedIds = normalizeIds(fileIds);
  const selected = [];
  const warnings = [];

  for (const fileId of selectedIds) {
    const candidate = index.candidates.get(fileId);
    const file = index.fileById.get(fileId);
    if (!candidate || !file) {
      selected.push({ fileId, eligible: false, error: 'File is not an eligible Phase 10 cleanup candidate.' });
      continue;
    }

    const absolutePath = safeJoin(project.extractionPath, file.path);
    if (!absolutePath) {
      selected.push({ ...candidate, eligible: false, error: 'File path failed project-root security validation.' });
      continue;
    }

    try {
      const stat = await fsp.lstat(absolutePath);
      if (!stat.isFile() || stat.isSymbolicLink()) {
        selected.push({ ...candidate, eligible: false, error: 'File is no longer a regular project file.' });
        continue;
      }
      if (stat.size !== file.size) {
        selected.push({ ...candidate, eligible: false, error: 'File changed since the last scan.' });
        continue;
      }
    } catch {
      selected.push({ ...candidate, eligible: false, error: 'File no longer exists in the project.' });
      continue;
    }

    selected.push({ ...candidate, eligible: true });
    warnings.push(...candidate.warnings);
  }

  // Backend-enforced duplicate safety: every duplicate group must retain at least one copy.
  const selectedSet = new Set(selected.filter((item) => item.eligible).map((item) => item.fileId));
  for (const group of index.duplicateGroups) {
    const selectedCount = group.fileIds.filter((id) => selectedSet.has(id)).length;
    if (selectedCount >= group.fileIds.length && group.fileIds.length > 0) {
      for (const item of selected) {
        if (group.fileIds.includes(item.fileId)) {
          item.eligible = false;
          item.error = 'At least one copy of this duplicate group must remain.';
        }
      }
      warnings.push(`Duplicate group ${group.groupId} cannot have every copy moved to Safe Trash.`);
    }
  }

  return {
    project,
    scan,
    index,
    files: selected,
    warnings: [...new Set(warnings)],
  };
}

function makePreview(projectId, selected) {
  const eligible = selected.filter((file) => file.eligible);
  return {
    projectId,
    files: selected,
    totalFiles: eligible.length,
    totalSize: eligible.reduce((sum, file) => sum + file.size, 0),
    warnings: [...new Set(selected.flatMap((file) => file.warnings || []))],
  };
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

async function moveToTrash(project, file, cleanupId) {
  const source = safeJoin(project.extractionPath, file.path);
  if (!source) throw new Error('File path failed project-root security validation.');

  const root = path.resolve(project.extractionPath);
  const resolvedSource = path.resolve(source);
  const relative = path.relative(root, resolvedSource);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error('File is outside the project directory.');
  }

  const stat = await fsp.lstat(source);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('File is no longer a regular project file.');
  if (stat.size !== file.size) throw new Error('File changed since preview. Cleanup was skipped.');

  const currentHash = await hashFile(source);
  if (file.hash && currentHash !== file.hash) throw new Error('File changed since preview. Cleanup was skipped.');

  const cleanRelative = relative.split(path.sep).join('/');
  const trashBase = trashRoot(project.id);
  const destination = safeJoin(path.join(trashBase, cleanupId), cleanRelative);
  if (!destination) throw new Error('Safe Trash destination failed path validation.');

  await fsp.mkdir(path.dirname(destination), { recursive: true });

  try {
    await fsp.rename(source, destination);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    await fsp.copyFile(source, destination);
    const copiedHash = await hashFile(destination);
    if (file.hash && copiedHash !== file.hash) {
      await fsp.rm(destination, { force: true });
      throw new Error('Safe Trash copy failed hash verification.');
    }
    await fsp.unlink(source);
  }

  const destinationHash = await hashFile(destination);
  if (file.hash && destinationHash !== file.hash) {
    // Best-effort rollback: restore the file to its original path if verification fails.
    try {
      await fsp.mkdir(path.dirname(source), { recursive: true });
      await fsp.rename(destination, source);
    } catch {
      // The record below is deliberately not marked moved when verification fails.
    }
    throw new Error('Safe Trash verification failed. The file was not accepted as moved.');
  }

  return {
    destination,
    trashRelativePath: path.relative(trashBase, destination).split(path.sep).join('/'),
    sha256: destinationHash,
  };
}

async function previewCleanup(projectId, fileIds) {
  const result = await validateSelectedFiles(projectId, fileIds);
  if (result.error) return result;
  return { ...result, preview: makePreview(projectId, result.files) };
}

async function executeCleanup(projectId, fileIds) {
  const result = await validateSelectedFiles(projectId, fileIds);
  if (result.error) return result;

  const eligible = result.files.filter((file) => file.eligible);
  if (!eligible.length) {
    return { ...result, moved: [], failed: [], totalFiles: 0, totalSize: 0 };
  }

  const cleanupId = `cleanup-${crypto.randomUUID()}`;
  const moved = [];
  const failed = [];

  for (const file of eligible) {
    try {
      const movedInfo = await moveToTrash(result.project, file, cleanupId);
      moved.push({
        cleanupId,
        cleanupRecordId: `${cleanupId}:${file.fileId}`,
        projectId,
        scanId: result.scan.id,
        fileId: file.fileId,
        originalPath: file.path,
        trashPath: movedInfo.trashRelativePath,
        fileName: file.name,
        fileSize: file.size,
        sha256: movedInfo.sha256,
        reason: file.reason,
        findingTypes: file.types,
        status: 'IN_TRASH',
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      failed.push({
        fileId: file.fileId,
        originalPath: file.path,
        status: 'FAILED',
        error: err.message || 'File could not be moved to Safe Trash.',
      });
    }
  }

  if (moved.length) createRecords(projectId, moved);

  if (moved.length) {
    projectStore.updateProject(projectId, {
      analysisStale: true,
      analysisStaleAt: new Date().toISOString(),
      lastCleanupAt: new Date().toISOString(),
    });
  }

  return {
    projectId,
    cleanupId,
    success: failed.length === 0,
    moved,
    failed,
    totalFiles: moved.length,
    totalSize: moved.reduce((sum, file) => sum + file.fileSize, 0),
    warnings: [...new Set(result.files.flatMap((file) => file.warnings || []))],
  };
}

function listTrash(projectId) {
  const records = listRecords(projectId).map((record) => ({
    ...record,
    cleanupRecordId: record.cleanupRecordId || `${record.cleanupId}:${record.fileId}`,
  })).filter((record) => ['IN_TRASH', 'MOVED_TO_TRASH', 'RESTORE_FAILED', 'RESTORE_SKIPPED'].includes(record.status));
  return {
    files: records,
    totalFiles: records.length,
    totalSize: records.reduce((sum, record) => sum + (Number(record.fileSize) || 0), 0),
  };
}

module.exports = {
  previewCleanup,
  executeCleanup,
  listTrash,
  SUPPORTED_TYPES,
};
