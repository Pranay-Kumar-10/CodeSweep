const projectStore = require('../services/projectStore');
const scanStore = require('../services/scanStore');
const referenceStore = require('../services/referenceStore');
const { analyzeReferences } = require('../services/referenceService');
const fileStore = require('../services/fileStore');

const SCANNABLE = new Set(['COMPLETED', 'COMPLETED_WITH_WARNINGS']);

async function analyzeForProject(project, scan) {
  const files = fileStore.readFiles(scan.id);
  const result = await analyzeReferences(project, files);
  referenceStore.saveReferences(scan.id, result);
  return result;
}

async function getReferences(req, res) {
  const project = projectStore.getProjectById(req.params.id);
  if (!project) return res.status(404).json({ success: false, error: 'Project not found.' });
  const scan = scanStore.getLatestScanForProject(project.id);
  if (!scan || !SCANNABLE.has(scan.status)) {
    const message = 'Please scan the project before analyzing references.';
    return res.status(200).json({ success: false, message, error: message });
  }

  let result = referenceStore.readReferences(scan.id);
  if (!result) result = await analyzeForProject(project, scan);

  let refs = result.references || [];
  const status = String(req.query.status || '').toUpperCase();
  const type = String(req.query.type || '').toUpperCase();
  if (status) refs = refs.filter((r) => r.status === status);
  if (type) refs = refs.filter((r) => r.referenceType === type);

  res.json({
    success: true,
    projectId: project.id,
    scanId: scan.id,
    totalReferences: result.totalReferences,
    resolvedReferences: result.resolvedReferences,
    externalReferences: result.externalReferences,
    unresolvedReferences: result.unresolvedReferences,
    references: refs,
  });
}

module.exports = { getReferences, analyzeForProject };
