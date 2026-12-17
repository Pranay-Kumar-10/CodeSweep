const projectStore = require('./projectStore');
const scanStore = require('./scanStore');
const fileStore = require('./fileStore');
const cleanupStore = require('./cleanupStore');
const phase7Store = require('./phase7Store');
const phase8Store = require('./phase8Store');
const { analyzeBasicFindings } = require('./findingsService');

function projectHistory() {
  return projectStore.listProjects().map((project) => {
    const scans = scanStore.listScansForProject(project.id);
    const latest = scans[0] || null;
    return {
      id: project.id,
      name: project.name,
      importType: project.importType || 'ZIP',
      sourceReference: project.sourceReference || null,
      importedAt: project.uploadedAt,
      projectSize: project.extractedSizeBytes || 0,
      totalFiles: project.extractedFileCount || 0,
      lastScanAt: latest?.completedAt || null,
      status: project.status,
      scanCount: scans.length,
    };
  });
}

function scanSummary(projectId, scan) {
  const files = fileStore.readFiles(scan.id);
  const basic = ['COMPLETED', 'COMPLETED_WITH_WARNINGS'].includes(scan.status) ? analyzeBasicFindings(files) : null;
  const phase7 = phase7Store.readPhase7(scan.id);
  const phase8 = phase8Store.readPhase8(scan.id);
  const counts = basic?.counts || {};
  return {
    id: scan.id,
    scanId: scan.id,
    projectId,
    startedAt: scan.startedAt,
    completedAt: scan.completedAt || null,
    totalFiles: scan.totalFiles || 0,
    totalSize: scan.totalSize || 0,
    duplicateFiles: phase8?.storage?.counts?.duplicateFiles || 0,
    largeFiles: counts.largeFiles || 0,
    temporaryFiles: counts.temporaryFiles || 0,
    backupFiles: counts.backupFiles || 0,
    buildArtifacts: counts.buildArtifacts || 0,
    potentiallyUnused: phase7?.totalPotentiallyUnused || 0,
    brokenReferences: phase7?.totalBrokenReferences || 0,
    healthScore: phase8?.health?.score ?? null,
    potentialStorageSavings: phase8?.storage?.potentialSavingsBytes || 0,
    status: scan.status,
    durationMs: scan.durationMs || null,
    unreadableFiles: scan.unreadableFiles || 0,
  };
}

function scansForProject(projectId) {
  return scanStore.listScansForProject(projectId).map((scan) => scanSummary(projectId, scan));
}

function scanDetail(projectId, scanId) {
  const scan = scanStore.getScanById(scanId);
  if (!scan || scan.projectId !== projectId) return null;
  const summary = scanSummary(projectId, scan);
  const files = fileStore.readFiles(scanId);
  const basic = ['COMPLETED', 'COMPLETED_WITH_WARNINGS'].includes(scan.status) ? analyzeBasicFindings(files) : null;
  const phase7 = phase7Store.readPhase7(scanId);
  const phase8 = phase8Store.readPhase8(scanId);
  return { ...summary, findings: basic ? {
    largeFiles: basic.largeFiles || [], temporaryFiles: basic.temporaryFiles || [],
    backupFiles: basic.backupFiles || [], buildArtifacts: basic.buildArtifacts || [],
  } : null, potentiallyUnusedFiles: phase7 ? [...(phase7.sourceFiles || []), ...(phase7.assets || [])] : [],
  brokenReferenceItems: phase7?.brokenReferences || [], storage: phase8?.storage || null, health: phase8?.health || null,
  fileRecordCount: files.length, fileRecords: files.slice(0, 100).map(({ id, scanId: _scanId, ...file }) => file) };
}

function cleanupRecords(projectId) {
  const project = projectStore.getProjectById(projectId);
  return cleanupStore.listRecords(projectId).map((record) => ({
    id: record.cleanupRecordId || `${record.cleanupId}:${record.fileId}`,
    cleanupId: record.cleanupId,
    projectId,
    projectName: project?.name || 'Unknown project',
    fileName: record.fileName || record.name || '',
    originalPath: record.originalPath || '',
    fileSize: Number(record.fileSize ?? record.size) || 0,
    reason: record.reason || '',
    createdAt: record.cleanedAt || record.createdAt || record.timestamp || null,
    status: record.status,
    restoredAt: record.restoredAt || null,
    permanentlyDeletedAt: record.permanentlyDeletedAt || null,
    deletionMethod: record.deletionMethod || (record.permanentDeleteMethod || null),
  }));
}

function allCleanupHistory() {
  return projectStore.listProjects().flatMap((project) => cleanupRecords(project.id));
}

module.exports = { projectHistory, scansForProject, scanDetail, cleanupRecords, allCleanupHistory, scanSummary };
