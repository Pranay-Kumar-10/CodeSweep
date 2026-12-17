const projectStore = require('../services/projectStore');
const scanStore = require('../services/scanStore');
const fileStore = require('../services/fileStore');
const { findDuplicates } = require('../services/duplicateService');

const SCANNABLE_STATUSES = new Set(['COMPLETED', 'COMPLETED_WITH_WARNINGS']);

/**
 * Compute duplicate results for a project's latest completed scan, using
 * only the file records Phase 3 already collected — never touches the
 * filesystem and never recalculates a hash.
 *
 * @returns {{ scan: object|null, result: object|null }} `result` is null
 *   when there's no completed scan to analyze yet.
 */
function getDuplicatesForProject(project) {
  const scan = scanStore.getLatestScanForProject(project.id);
  if (!scan || !SCANNABLE_STATUSES.has(scan.status)) {
    return { scan: scan || null, result: null };
  }

  const files = fileStore.readFiles(scan.id);
  const result = findDuplicates(files);
  return { scan, result };
}

async function getDuplicates(req, res) {
  const project = projectStore.getProjectById(req.params.id);
  if (!project) {
    res.status(404).json({ success: false, error: 'Project not found.' });
    return;
  }

  const { result } = getDuplicatesForProject(project);

  if (!result) {
    const message = 'Project has not been scanned yet.';
    res.status(200).json({ success: false, message, error: message });
    return;
  }

  res.json({
    success: true,
    duplicateGroups: result.duplicateGroups,
    totalDuplicateGroups: result.totalDuplicateGroups,
    totalDuplicateFiles: result.totalDuplicateFiles,
    potentialSavings: result.potentialSavings,
  });
}

module.exports = { getDuplicates, getDuplicatesForProject };
