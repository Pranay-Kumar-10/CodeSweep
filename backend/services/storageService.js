const { findDuplicates } = require('./duplicateService');
const { findLargeFiles } = require('./largeFileService');
const { findTemporaryFiles } = require('./temporaryFileService');
const { findBackupFiles } = require('./backupFileService');
const { findBuildArtifacts } = require('./buildArtifactService');
const phase7Store = require('./phase7Store');
const { formatBytes } = require('../utils/formatBytes');

const DEPENDENCY_DIRECTORIES = new Set(['node_modules', 'vendor', '.venv', 'venv', '__pycache__']);
const ASSET_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico',
  '.mp3', '.wav', '.mp4', '.webm', '.woff', '.woff2', '.ttf', '.otf',
]);
const SOURCE_TYPES = new Set([
  'JavaScript', 'JavaScript/React', 'TypeScript', 'TypeScript/React',
  'CSS', 'HTML', 'Python', 'Java',
]);

function isInsideDirectory(file, directoryNames) {
  const segments = String(file.path || '').split('/');
  return segments.slice(0, -1).some((segment) => directoryNames.has(segment.toLowerCase()));
}

function categoryForFile(file, buildIds, temporaryIds) {
  if (buildIds.has(file.id)) return 'Build Artifacts';
  if (temporaryIds.has(file.id)) return 'Temporary / Logs';
  if (isInsideDirectory(file, DEPENDENCY_DIRECTORIES)) return 'Dependencies';
  if (ASSET_EXTENSIONS.has(String(file.extension || '').toLowerCase()) || String(file.type || '').startsWith('Image')) {
    return 'Images / Assets';
  }
  if (SOURCE_TYPES.has(file.type)) return 'Source Code';
  return 'Other';
}

function sortLargest(a, b) {
  return b.size - a.size;
}

/**
 * Calculate storage from persisted Phase 3 file records. No filesystem scan,
 * hashing, or code execution is performed here.
 */
function analyzeStorage(files, scanId) {
  const scannedFiles = (files || []).filter((file) => file.status === 'SCANNED' && typeof file.size === 'number');

  const buildArtifacts = findBuildArtifacts(scannedFiles);
  const temporaryFiles = findTemporaryFiles(scannedFiles);
  const backupFiles = findBackupFiles(scannedFiles);
  const largeFiles = findLargeFiles(scannedFiles);
  const duplicates = findDuplicates(scannedFiles);
  const phase7 = scanId ? phase7Store.readPhase7(scanId) : null;

  const buildIds = new Set(buildArtifacts.map((f) => f.fileId));
  const temporaryIds = new Set(temporaryFiles.map((f) => f.fileId));

  const categoryBytes = new Map([
    ['Source Code', 0],
    ['Images / Assets', 0],
    ['Dependencies', 0],
    ['Build Artifacts', 0],
    ['Temporary / Logs', 0],
    ['Other', 0],
  ]);

  for (const file of scannedFiles) {
    const category = categoryForFile(file, buildIds, temporaryIds);
    categoryBytes.set(category, categoryBytes.get(category) + file.size);
  }

  const totalBytes = scannedFiles.reduce((sum, file) => sum + file.size, 0);
  const breakdown = [...categoryBytes.entries()].map(([label, bytes]) => ({
    label,
    bytes,
    formattedSize: formatBytes(bytes),
    percentage: totalBytes > 0 ? Number(((bytes / totalBytes) * 100).toFixed(1)) : 0,
  }));

  // Duplicate savings: only the extra copies in each duplicate group count.
  // The first path in every group is logically retained.
  const duplicateRemovablePaths = new Set();
  const duplicateSavings = duplicates.duplicateGroups.reduce((sum, group) => {
    group.files.slice(1).forEach((file) => duplicateRemovablePaths.add(file.path));
    return sum + group.potentialSaving;
  }, 0);

  const fileById = new Map(scannedFiles.map((file) => [file.id, file]));
  const flaggedByCategory = [
    { label: 'Temporary / Logs', findings: temporaryFiles },
    { label: 'Backup Files', findings: backupFiles },
    { label: 'Build Artifacts', findings: buildArtifacts },
    {
      label: 'Potentially Unused',
      findings: phase7 ? [...(phase7.sourceFiles || []), ...(phase7.assets || [])] : [],
    },
  ];

  // Savings are based on unique file paths. Duplicate-removable copies have
  // priority, so an overlapping temporary/backup/build/unused finding cannot
  // add the same bytes a second time.
  const countedPaths = new Set(duplicateRemovablePaths);
  const savingsBreakdown = [
    { label: 'Duplicate copies', bytes: duplicateSavings },
    { label: 'Temporary / Logs', bytes: 0 },
    { label: 'Backup Files', bytes: 0 },
    { label: 'Build Artifacts', bytes: 0 },
    { label: 'Potentially Unused', bytes: 0 },
  ];

  const savingsIndex = new Map(savingsBreakdown.map((row) => [row.label, row]));
  for (const group of flaggedByCategory) {
    const row = savingsIndex.get(group.label);
    if (!row) continue;
    for (const finding of group.findings) {
      const file = finding.fileId ? fileById.get(finding.fileId) : null;
      const filePath = finding.relativePath || finding.path || file?.path;
      const size = Number.isFinite(finding.size) ? finding.size : file?.size;
      if (!filePath || !Number.isFinite(size) || countedPaths.has(filePath)) continue;
      countedPaths.add(filePath);
      row.bytes += size;
    }
  }

  const potentialSavingsBytes = savingsBreakdown.reduce((sum, row) => sum + row.bytes, 0);

  return {
    scanId,
    totalBytes,
    totalFormatted: formatBytes(totalBytes),
    breakdown,
    largestFiles: [...scannedFiles].sort(sortLargest).slice(0, 10).map((file) => ({
      fileId: file.id,
      name: file.name,
      relativePath: file.path,
      size: file.size,
      formattedSize: file.sizeFormatted || formatBytes(file.size),
      type: file.type,
      category: categoryForFile(file, buildIds, temporaryIds),
    })),
    potentialSavingsBytes,
    potentialSavingsFormatted: formatBytes(potentialSavingsBytes),
    savingsBreakdown: savingsBreakdown.map((row) => ({
      ...row,
      formattedSize: formatBytes(row.bytes),
    })),
    counts: {
      scannedFiles: scannedFiles.length,
      duplicateGroups: duplicates.totalDuplicateGroups,
      duplicateFiles: duplicates.totalDuplicateFiles,
      largeFiles: largeFiles.length,
      temporaryFiles: temporaryFiles.length,
      backupFiles: backupFiles.length,
      buildArtifacts: buildArtifacts.length,
      potentiallyUnused: phase7?.totalPotentiallyUnused || 0,
    },
  };
}

module.exports = { analyzeStorage, DEPENDENCY_DIRECTORIES, ASSET_EXTENSIONS, SOURCE_TYPES };
