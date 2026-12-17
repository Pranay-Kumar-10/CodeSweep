const projectStore = require('../services/projectStore');
const scanStore = require('../services/scanStore');
const fileStore = require('../services/fileStore');
const referenceStore = require('../services/referenceStore');
const phase7Store = require('../services/phase7Store');
const { analyzeUnusedFiles } = require('../services/unusedFileService');
const { findBuildArtifacts } = require('../services/buildArtifactService');

const SCANNABLE = new Set(['COMPLETED', 'COMPLETED_WITH_WARNINGS']);

function isLocalReference(ref) {
  const value = String(ref.referenceText || '').split(/[?#]/, 1)[0];
  if (!value || /^(https?:|data:|mailto:|#|\/\/)/i.test(value)) return false;

  // JS/TS/CSS/HTML/PHP local references are path-like. Python imports are
  // module names; Phase 6 already classifies known stdlib/external modules.
  if (['IMPORT', 'REQUIRE', 'INCLUDE', 'SCRIPT', 'STYLESHEET_IMPORT', 'PHP_INCLUDE'].includes(ref.referenceType)) {
    if (ref.referenceType === 'IMPORT' && /^[A-Za-z_][\w.]*$/.test(value) && !value.startsWith('.')) {
      return false;
    }
    if (ref.referenceType === 'REQUIRE' && /^[A-Za-z_@][\w.@/-]*$/.test(value) && !value.startsWith('.')) {
      return false;
    }
    return value.startsWith('.') || value.startsWith('/') || value.includes('/') || ref.referenceType === 'INCLUDE';
  }
  return false;
}

function analyzeBrokenReferences(references) {
  return (references || [])
    .filter((ref) => ref.status === 'UNRESOLVED' && isLocalReference(ref))
    .map((ref) => ({
      id: `BROKEN_REFERENCE:${ref.id}`,
      projectId: ref.projectId,
      scanId: ref.scanId,
      type: 'BROKEN_REFERENCE',
      sourceFileId: ref.sourceFileId,
      sourcePath: ref.sourcePath,
      referenceText: ref.referenceText,
      referenceType: ref.referenceType,
      lineNumber: ref.lineNumber,
      reason: 'Local reference could not be resolved to a project file',
      status: 'BROKEN',
    }));
}

async function analyzeForProject(project, scan) {
  const files = fileStore.readFiles(scan.id);
  const referencesResult = referenceStore.readReferences(scan.id) || { references: [] };
  const references = referencesResult.references || [];
  const unused = analyzeUnusedFiles(files, references);
  const brokenReferences = analyzeBrokenReferences(references);

  // Reuse Phase 5's build-artifact detector as an exclusion rule. The result
  // is not merged with Phase 7 findings because the two findings are distinct.
  const buildArtifactIds = new Set(findBuildArtifacts(files).map((f) => f.fileId));
  unused.sourceFiles = unused.sourceFiles.filter((f) => !buildArtifactIds.has(f.fileId));
  unused.assets = unused.assets.filter((f) => !buildArtifactIds.has(f.fileId));
  unused.totalPotentiallyUnused = unused.sourceFiles.length + unused.assets.length;
  for (const finding of [...unused.sourceFiles, ...unused.assets]) {
    finding.projectId = project.id;
    finding.scanId = scan.id;
  }

  const result = {
    projectId: project.id,
    scanId: scan.id,
    sourceFiles: unused.sourceFiles,
    assets: unused.assets,
    totalPotentiallyUnused: unused.totalPotentiallyUnused,
    potentiallyUnusedSourceFiles: unused.sourceFiles.length,
    potentiallyUnusedAssets: unused.assets.length,
    potentiallyUnusedSize: [...unused.sourceFiles, ...unused.assets].reduce((sum, f) => sum + (Number.isFinite(f.size) ? f.size : 0), 0),
    totalBrokenReferences: brokenReferences.length,
    brokenReferences,
    analyzedAt: new Date().toISOString(),
  };

  phase7Store.savePhase7(scan.id, result);
  return result;
}

function getLatest(projectId) {
  const project = projectStore.getProjectById(projectId);
  if (!project) return { project: null, scan: null, result: null };
  const scan = scanStore.getLatestScanForProject(project.id);
  if (!scan || !SCANNABLE.has(scan.status)) return { project, scan, result: null };
  let result = phase7Store.readPhase7(scan.id);
  if (!result) {
    // This is analysis over already-persisted Phase 3/6 data; it never starts
    // another filesystem scan.
    return { project, scan, result: null };
  }
  return { project, scan, result };
}

async function getUnused(req, res) {
  const { project, scan, result } = getLatest(req.params.id);
  if (!project) return res.status(404).json({ success: false, error: 'Project not found.' });
  if (!scan || !SCANNABLE.has(scan.status)) {
    return res.status(200).json({ success: false, message: 'Please scan the project before analyzing potentially unused files.' });
  }

  let data = result;
  if (!data) data = await analyzeForProject(project, scan);

  const type = String(req.query.type || '').toUpperCase();
  let findings = [...data.sourceFiles, ...data.assets];
  if (type === 'SOURCE' || type === 'POTENTIALLY_UNUSED_SOURCE') findings = data.sourceFiles;
  if (type === 'ASSET' || type === 'POTENTIALLY_UNUSED_ASSET') findings = data.assets;

  res.json({
    success: true,
    projectId: project.id,
    scanId: scan.id,
    potentiallyUnusedSourceFiles: data.potentiallyUnusedSourceFiles,
    potentiallyUnusedAssets: data.potentiallyUnusedAssets,
    totalPotentiallyUnused: data.totalPotentiallyUnused,
    potentiallyUnusedSize: data.potentiallyUnusedSize,
    findings,
  });
}

async function getBrokenReferences(req, res) {
  const { project, scan, result } = getLatest(req.params.id);
  if (!project) return res.status(404).json({ success: false, error: 'Project not found.' });
  if (!scan || !SCANNABLE.has(scan.status)) {
    return res.status(200).json({ success: false, message: 'Please scan the project before analyzing broken references.' });
  }

  let data = result;
  if (!data) data = await analyzeForProject(project, scan);
  res.json({
    success: true,
    projectId: project.id,
    scanId: scan.id,
    totalBrokenReferences: data.totalBrokenReferences,
    references: data.brokenReferences,
  });
}

async function getSummary(req, res) {
  const { project, scan, result } = getLatest(req.params.id);
  if (!project) return res.status(404).json({ success: false, error: 'Project not found.' });
  if (!scan || !SCANNABLE.has(scan.status) || !result) {
    return res.json({ success: true, phase7: null });
  }
  res.json({
    success: true,
    phase7: {
      potentiallyUnusedSourceFiles: result.potentiallyUnusedSourceFiles,
      potentiallyUnusedAssets: result.potentiallyUnusedAssets,
      totalPotentiallyUnused: result.totalPotentiallyUnused,
      potentiallyUnusedSize: result.potentiallyUnusedSize,
      totalBrokenReferences: result.totalBrokenReferences,
    },
  });
}

module.exports = { analyzeForProject, getUnused, getBrokenReferences, getSummary };
