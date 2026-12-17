const projectStore = require('../services/projectStore');
const scanStore = require('../services/scanStore');
const fileStore = require('../services/fileStore');
const phase7Store = require('../services/phase7Store');
const phase8Store = require('../services/phase8Store');
const { analyzeStorage } = require('../services/storageService');
const { calculateHealthScore } = require('../services/healthService');
const { findTemporaryFiles } = require('../services/temporaryFileService');
const { findBackupFiles } = require('../services/backupFileService');
const { findBuildArtifacts } = require('../services/buildArtifactService');
const { findLargeFiles } = require('../services/largeFileService');

const SCANNABLE = new Set(['COMPLETED', 'COMPLETED_WITH_WARNINGS']);

function getLatest(projectId) {
  const project = projectStore.getProjectById(projectId);
  if (!project) return { project: null, scan: null, result: null };
  const scan = scanStore.getLatestScanForProject(project.id);
  if (!scan || !SCANNABLE.has(scan.status)) return { project, scan, result: null };
  return { project, scan, result: phase8Store.readPhase8(scan.id) };
}

async function analyzeForProject(project, scan) {
  const files = fileStore.readFiles(scan.id);
  const storage = analyzeStorage(files, scan.id);
  const phase7 = phase7Store.readPhase7(scan.id);

  const scannedFiles = files.filter((file) => file.status === 'SCANNED');
  const findings = {
    largeFiles: findLargeFiles(scannedFiles).length,
    temporaryFiles: findTemporaryFiles(scannedFiles).length,
    backupFiles: findBackupFiles(scannedFiles).length,
    buildArtifacts: findBuildArtifacts(scannedFiles).length,
  };

  const health = phase7 && storage.totalBytes > 0
    ? calculateHealthScore({
        totalBytes: storage.totalBytes,
        storage,
        phase7,
        findings,
      })
    : null;

  const result = {
    projectId: project.id,
    scanId: scan.id,
    storage,
    health,
    analyzedAt: new Date().toISOString(),
  };

  phase8Store.savePhase8(scan.id, result);
  return result;
}

async function getPhase8(req, res) {
  const { project, scan, result } = getLatest(req.params.id);
  if (!project) return res.status(404).json({ success: false, error: 'Project not found.' });
  if (!scan || !SCANNABLE.has(scan.status)) {
    return res.status(200).json({ success: false, message: 'Please scan the project before running Phase 8 analysis.' });
  }
  const data = result || await analyzeForProject(project, scan);
  res.json({ success: true, projectId: project.id, scanId: scan.id, storage: data.storage, health: data.health });
}

async function getStorage(req, res) {
  const { project, scan, result } = getLatest(req.params.id);
  if (!project) return res.status(404).json({ success: false, error: 'Project not found.' });
  if (!scan || !SCANNABLE.has(scan.status)) {
    return res.status(200).json({ success: false, message: 'Please scan the project before analyzing storage.' });
  }
  const data = result || await analyzeForProject(project, scan);
  res.json({ success: true, projectId: project.id, scanId: scan.id, storage: data.storage });
}

async function getHealth(req, res) {
  const { project, scan, result } = getLatest(req.params.id);
  if (!project) return res.status(404).json({ success: false, error: 'Project not found.' });
  if (!scan || !SCANNABLE.has(scan.status)) {
    return res.status(200).json({ success: false, message: 'Please scan the project before calculating the health score.' });
  }
  const data = result || await analyzeForProject(project, scan);
  if (!data.health) {
    return res.status(200).json({ success: false, message: 'Health score is waiting for Phase 7 analysis.' });
  }
  res.json({ success: true, projectId: project.id, scanId: scan.id, health: data.health });
}

async function getSummary(req, res) {
  const { project, scan, result } = getLatest(req.params.id);
  if (!project) return res.status(404).json({ success: false, error: 'Project not found.' });
  if (!scan || !SCANNABLE.has(scan.status) || !result) {
    return res.json({ success: true, phase8: null });
  }
  res.json({
    success: true,
    phase8: {
      storage: {
        totalBytes: result.storage.totalBytes,
        totalFormatted: result.storage.totalFormatted,
        potentialSavingsBytes: result.storage.potentialSavingsBytes,
        potentialSavingsFormatted: result.storage.potentialSavingsFormatted,
      },
      health: result.health,
    },
  });
}

module.exports = { analyzeForProject, getPhase8, getStorage, getHealth, getSummary };
