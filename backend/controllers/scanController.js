const crypto = require('crypto');
const projectStore = require('../services/projectStore');
const scanStore = require('../services/scanStore');
const fileStore = require('../services/fileStore');
const { scanProject, ScannerError } = require('../services/scannerService');
const { analyzeForProject: analyzeReferencesForProject } = require('./referenceController');
const { analyzeForProject: analyzePhase7ForProject } = require('./phase7Controller');
const { analyzeForProject: analyzePhase8ForProject } = require('./phase8Controller');

const ERROR_STATUS = {
  MISSING_DIRECTORY: 404,
  SERVER_ERROR: 500,
};

function toPublicScan(scan) {
  if (!scan) return null;
  return {
    id: scan.id,
    projectId: scan.projectId,
    startedAt: scan.startedAt,
    completedAt: scan.completedAt,
    duration: scan.durationMs,
    totalFiles: scan.totalFiles,
    totalSize: scan.totalSize,
    successfulFiles: scan.successfulFiles,
    unreadableFiles: scan.unreadableFiles,
    skippedSymlinks: scan.skippedSymlinks,
    status: scan.status,
  };
}

async function startScan(req, res) {
  const project = projectStore.getProjectById(req.params.id);
  if (!project) {
    res.status(404).json({ success: false, error: 'Project not found.' });
    return;
  }

  if (project.status === 'SCANNING') {
    res.status(409).json({ success: false, error: 'A scan is already in progress for this project.' });
    return;
  }

  const scanId = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  projectStore.updateProject(project.id, { status: 'SCANNING' });
  // Persist the scan record immediately so failed scans are retained in history.
  scanStore.createScan({ id: scanId, projectId: project.id, startedAt, completedAt: null, durationMs: null, totalFiles: 0, totalSize: 0, successfulFiles: 0, unreadableFiles: 0, skippedSymlinks: 0, status: 'RUNNING' });

  try {
    const { files, summary } = await scanProject(project);
    const completedAt = new Date().toISOString();

    const scan = scanStore.updateScan(scanId, {
      completedAt, durationMs: summary.durationMs, totalFiles: summary.totalFiles,
      totalSize: summary.totalSize, successfulFiles: summary.successfulFiles,
      unreadableFiles: summary.unreadableFiles, skippedSymlinks: summary.skippedSymlinks,
      status: summary.status,
    });

    fileStore.saveFiles(scanId, files.map((f) => ({ id: crypto.randomUUID(), scanId, ...f })));

    // Phase 6: analyze static references only after the scan and file records exist.
    let referenceAnalysisSucceeded = false;
    try {
      await analyzeReferencesForProject({ ...project, latestScanId: scanId }, scan);
      referenceAnalysisSucceeded = true;
    } catch (referenceErr) {
      // Reference analysis must not make an otherwise successful scan fail.
      console.error('Reference analysis failed:', referenceErr);
    }

    // Phase 7: analyze only the persisted Phase 3 file records and Phase 6
    // reference relationships. Never perform a second project scan here.
    if (referenceAnalysisSucceeded) {
      try {
        await analyzePhase7ForProject({ ...project, latestScanId: scanId }, scan);
      } catch (phase7Err) {
        // Phase 7 is additive; a failure here must not invalidate the scan.
        console.error('Phase 7 analysis failed:', phase7Err);
      }
    }

    // Phase 8: calculate storage and health from persisted Phase 3–7 data.
    // This never performs another filesystem scan and never modifies the uploaded project.
    try {
      await analyzePhase8ForProject({ ...project, latestScanId: scanId }, scan);
    } catch (phase8Err) {
      // Phase 8 is additive; a failure here must not invalidate the scan.
      console.error('Phase 8 analysis failed:', phase8Err);
    }

    projectStore.updateProject(project.id, {
      status: summary.status, // COMPLETED or COMPLETED_WITH_WARNINGS
      latestScanId: scanId,
      analysisStale: false,
      analysisStaleAt: null,
    });

    res.status(201).json({ success: true, scan: toPublicScan(scan) });
  } catch (err) {
    const failedAt = new Date().toISOString();
    scanStore.updateScan(scanId, { completedAt: failedAt, durationMs: Date.now() - new Date(startedAt).getTime(), status: 'FAILED', errorCode: err.code || 'SCAN_FAILED' });
    projectStore.updateProject(project.id, { status: 'FAILED' });

    if (err instanceof ScannerError) {
      res.status(ERROR_STATUS[err.code] || 500).json({ success: false, error: err.message });
      return;
    }

    // eslint-disable-next-line no-console
    console.error('Scan failed:', err);
    res.status(500).json({ success: false, error: 'Something went wrong while scanning the project. Please try again.' });
  }
}

async function getScan(req, res) {
  const project = projectStore.getProjectById(req.params.id);
  if (!project) {
    res.status(404).json({ success: false, error: 'Project not found.' });
    return;
  }

  const scan = scanStore.getLatestScanForProject(project.id);
  res.json({ success: true, scan: toPublicScan(scan) });
}

async function getProjectFiles(req, res) {
  const project = projectStore.getProjectById(req.params.id);
  if (!project) {
    res.status(404).json({ success: false, error: 'Project not found.' });
    return;
  }

  const scan = scanStore.getLatestScanForProject(project.id);
  if (!scan) {
    res.json({ success: true, files: [], total: 0, page: 1, pageSize: 50, totalPages: 1, scan: null });
    return;
  }

  const page = parseInt(req.query.page, 10) || 1;
  const pageSize = parseInt(req.query.pageSize, 10) || 50;
  const result = fileStore.getFilesPage(scan.id, { page, pageSize });

  res.json({
    success: true,
    files: result.items,
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    totalPages: result.totalPages,
    scan: toPublicScan(scan),
  });
}

module.exports = { startScan, getScan, getProjectFiles, toPublicScan };
