const projectStore = require('../services/projectStore');
const scanStore = require('../services/scanStore');
const fileStore = require('../services/fileStore');
const {
  FINDING_TYPES,
  analyzeBasicFindings,
  getFindingsByType,
} = require('../services/findingsService');

const SCANNABLE_STATUSES = new Set(['COMPLETED', 'COMPLETED_WITH_WARNINGS']);

function getBasicFindingsForProject(project) {
  const scan = scanStore.getLatestScanForProject(project.id);
  if (!scan || !SCANNABLE_STATUSES.has(scan.status)) {
    return { scan: scan || null, findings: null };
  }

  const files = fileStore.readFiles(scan.id);
  return { scan, findings: analyzeBasicFindings(files) };
}

function respondNotScanned(res) {
  const message = 'Project has not been scanned yet.';
  res.status(200).json({ success: false, message, error: message });
}

function toResponse(projectId, scan, type, files) {
  return {
    success: true,
    projectId,
    scanId: scan.id,
    type,
    count: files.length,
    files,
  };
}

async function getFindings(req, res) {
  const project = projectStore.getProjectById(req.params.id);
  if (!project) {
    res.status(404).json({ success: false, error: 'Project not found.' });
    return;
  }

  const { scan } = getBasicFindingsForProject(project);
  if (!scan || !SCANNABLE_STATUSES.has(scan.status)) {
    respondNotScanned(res);
    return;
  }

  const requestedType = String(req.query.type || '').toUpperCase();
  if (!requestedType) {
    const { findings } = getBasicFindingsForProject(project);
    res.json({
      success: true,
      projectId: project.id,
      scanId: scan.id,
      counts: findings.counts,
      findings: {
        largeFiles: findings.largeFiles,
        temporaryFiles: findings.temporaryFiles,
        backupFiles: findings.backupFiles,
        buildArtifacts: findings.buildArtifacts,
      },
    });
    return;
  }

  if (!Object.values(FINDING_TYPES).includes(requestedType)) {
    res.status(400).json({
      success: false,
      error: 'Unknown finding type. Use LARGE_FILE, TEMPORARY_FILE, BACKUP_FILE, or BUILD_ARTIFACT.',
    });
    return;
  }

  const files = fileStore.readFiles(scan.id);
  const results = getFindingsByType(files, requestedType);
  res.json(toResponse(project.id, scan, requestedType, results));
}

async function getTypedFindings(req, res) {
  const project = projectStore.getProjectById(req.params.id);
  if (!project) {
    res.status(404).json({ success: false, error: 'Project not found.' });
    return;
  }

  const { scan, findings } = getBasicFindingsForProject(project);
  if (!scan || !findings) {
    respondNotScanned(res);
    return;
  }

  const key = req.params.type;
  const typeMap = {
    'large-files': [FINDING_TYPES.LARGE_FILE, findings.largeFiles],
    'temporary-files': [FINDING_TYPES.TEMPORARY_FILE, findings.temporaryFiles],
    'backup-files': [FINDING_TYPES.BACKUP_FILE, findings.backupFiles],
    'build-artifacts': [FINDING_TYPES.BUILD_ARTIFACT, findings.buildArtifacts],
  };
  const selected = typeMap[key];

  if (!selected) {
    res.status(404).json({ success: false, error: 'Finding category not found.' });
    return;
  }

  res.json(toResponse(project.id, scan, selected[0], selected[1]));
}

module.exports = { getFindings, getTypedFindings, getBasicFindingsForProject };
