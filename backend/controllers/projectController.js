const fs = require('fs');
const fsp = fs.promises;
const crypto = require('crypto');
const config = require('../config');
const projectStore = require('../services/projectStore');
const scanStore = require('../services/scanStore');
const { assertValidZip, extractZip, removeDir, ZipValidationError } = require('../services/zipService');
const { deriveProjectName, projectPaths } = require('../services/uploadService');
const { getDuplicatesForProject } = require('./duplicateController');
const cleanupService = require('../services/cleanupService');
const { getBasicFindingsForProject } = require('./findingsController');
const referenceStore = require('../services/referenceStore');
const phase7Store = require('../services/phase7Store');
const phase8Store = require('../services/phase8Store');
const { importPublicRepository } = require('../services/githubImportService');
const { createProjectExport } = require('../services/exportService');

// Maps a ZipValidationError code (or a known failure) to an HTTP status.
// Every message here is written to be shown to the end user as-is —
// no stack traces or filesystem paths ever leave this controller.
const ERROR_STATUS = {
  NOT_A_ZIP: 400,
  CORRUPTED: 400,
  UNSAFE_PATH: 400,
  TOO_MANY_FILES: 413,
  EXTRACTED_TOO_LARGE: 413,
  SERVER_ERROR: 500,
};

async function cleanupTempFile(tempPath) {
  if (!tempPath) return;
  await fsp.unlink(tempPath).catch(() => {});
}

async function uploadProject(req, res) {
  const tempFile = req.file;

  if (!tempFile) {
    res.status(400).json({ success: false, error: 'Please upload a valid ZIP file.' });
    return;
  }

  try {
    // 1. Prove the bytes are actually a ZIP — never trust the extension alone.
    await assertValidZip(tempFile.path);

    // 2. Create the project's isolated storage location.
    const projectId = crypto.randomUUID();
    const { root, archivePath, extractedDir } = projectPaths(projectId);
    await fsp.mkdir(root, { recursive: true });
    await fsp.rename(tempFile.path, archivePath);

    // 3. Safely extract, enforcing file-count / size limits as we go.
    let extraction;
    try {
      extraction = await extractZip(archivePath, extractedDir, {
        maxFiles: config.MAX_EXTRACTED_FILES,
        maxTotalSize: config.MAX_EXTRACTED_SIZE,
        maxSingleFileSize: config.MAX_SINGLE_FILE_SIZE,
      });
    } catch (extractErr) {
      // Extraction failed after the archive was already moved into place —
      // remove the whole project directory so nothing partial is left behind.
      await removeDir(root);
      throw extractErr;
    }

    // 4. Persist the project record (Phase 3 will attach scan results here).
    const project = {
      id: projectId,
      name: deriveProjectName(tempFile.originalname),
      zipFilename: tempFile.originalname,
      uploadPath: archivePath,
      extractionPath: extractedDir,
      uploadedAt: new Date().toISOString(),
      status: 'READY_TO_SCAN',
      extractedFileCount: extraction.fileCount,
      extractedSizeBytes: extraction.totalBytes,
      // Phase 3 attaches scan results by ID once a scan runs.
      latestScanId: null,
    };
    projectStore.createProject(project);

    res.status(201).json({
      success: true,
      project: toPublicProject(project),
    });
  } catch (err) {
    await cleanupTempFile(tempFile.path);

    if (err instanceof ZipValidationError) {
      res.status(ERROR_STATUS[err.code] || 400).json({ success: false, error: err.message });
      return;
    }

    // eslint-disable-next-line no-console
    console.error('Upload failed:', err);
    res.status(500).json({
      success: false,
      error: 'Something went wrong while processing the project. Please try again.',
    });
  }
}

function toPublicProject(project) {
  const scan = project.latestScanId ? scanStore.getScanById(project.latestScanId) : null;

  // Phase 4: a lightweight duplicate summary, computed on demand from the
  // latest scan's already-saved file records — nothing is persisted here,
  // and nothing is recalculated (hashes come straight from Phase 3's data).
  // Full groups with per-file paths are served separately by
  // GET /api/projects/:id/duplicates to keep this response small.
  let duplicates = null;
  let findings = null;
  if (scan) {
    const { result } = getDuplicatesForProject(project);
    if (result) {
      duplicates = {
        totalDuplicateGroups: result.totalDuplicateGroups,
        totalDuplicateFiles: result.totalDuplicateFiles,
        potentialSavings: result.potentialSavings,
      };
    }

    const basic = getBasicFindingsForProject(project);
    if (basic.findings) {
      findings = {
        largeFiles: basic.findings.counts.largeFiles,
        temporaryFiles: basic.findings.counts.temporaryFiles,
        backupFiles: basic.findings.counts.backupFiles,
        buildArtifacts: basic.findings.counts.buildArtifacts,
      };
    }
  }

  let references = null;
  if (scan) {
    const referenceResult = referenceStore.readReferences(scan.id);
    if (referenceResult) {
      references = {
        totalReferences: referenceResult.totalReferences,
        resolvedReferences: referenceResult.resolvedReferences,
        externalReferences: referenceResult.externalReferences,
        unresolvedReferences: referenceResult.unresolvedReferences,
      };
    }
  }


  let phase7 = null;
  if (scan) {
    const phase7Result = phase7Store.readPhase7(scan.id);
    if (phase7Result) {
      phase7 = {
        potentiallyUnusedSourceFiles: phase7Result.potentiallyUnusedSourceFiles,
        potentiallyUnusedAssets: phase7Result.potentiallyUnusedAssets,
        totalPotentiallyUnused: phase7Result.totalPotentiallyUnused,
        potentiallyUnusedSize: phase7Result.potentiallyUnusedSize,
        totalBrokenReferences: phase7Result.totalBrokenReferences,
      };
    }
  }

  let phase8 = null;
  if (scan) {
    const phase8Result = phase8Store.readPhase8(scan.id);
    if (phase8Result) {
      phase8 = {
        storage: {
          totalBytes: phase8Result.storage.totalBytes,
          totalFormatted: phase8Result.storage.totalFormatted,
          potentialSavingsBytes: phase8Result.storage.potentialSavingsBytes,
          potentialSavingsFormatted: phase8Result.storage.potentialSavingsFormatted,
          breakdown: phase8Result.storage.breakdown,
          savingsBreakdown: phase8Result.storage.savingsBreakdown,
          largestFiles: phase8Result.storage.largestFiles,
        },
        health: phase8Result.health,
      };
    }
  }


  const safeTrash = cleanupService.listTrash(project.id);

  // Never leak absolute filesystem paths to the client.
  return {
    id: project.id,
    name: project.name,
    zipFilename: project.zipFilename,
    importType: project.importType || 'ZIP',
    sourceReference: project.sourceReference || null,
    defaultBranch: project.defaultBranch || null,
    uploadedAt: project.uploadedAt,
    status: project.status,
    analysisStale: Boolean(project.analysisStale),
    analysisStaleAt: project.analysisStaleAt || null,
    lastCleanupAt: project.lastCleanupAt || null,
    safeTrash: { totalFiles: safeTrash.totalFiles, totalSize: safeTrash.totalSize },
    extractedFileCount: project.extractedFileCount,
    extractedSizeBytes: project.extractedSizeBytes,
    scan: scan
      ? {
          id: scan.id,
          startedAt: scan.startedAt,
          completedAt: scan.completedAt,
          duration: scan.durationMs,
          totalFiles: scan.totalFiles,
          totalSize: scan.totalSize,
          successfulFiles: scan.successfulFiles,
          unreadableFiles: scan.unreadableFiles,
          skippedSymlinks: scan.skippedSymlinks,
          status: scan.status,
        }
      : null,
    duplicates,
    findings,
    references,
    phase7,
    phase8,
  };
}

async function importGitHubProject(req, res) {
  try {
    const project = await importPublicRepository(req.body?.repositoryUrl);
    res.status(201).json({ success: true, project: toPublicProject(project) });
  } catch (err) {
    if (err instanceof ZipValidationError) {
      const status = ({ TOO_MANY_FILES: 413, EXTRACTED_TOO_LARGE: 413, UNSAFE_PATH: 400, NOT_A_ZIP: 400, CORRUPTED: 400 })[err.code] || 400;
      res.status(status).json({ success: false, error: err.message });
      return;
    }
    const message = err.message || 'Could not import this GitHub repository.';
    const status = /valid GitHub|repository URL|Only public|Use a repository URL|not valid|private|not found/i.test(message) ? 400 : 502;
    res.status(status).json({ success: false, error: message });
  }
}

async function exportProject(req, res) {
  const project = projectStore.getProjectById(req.params.id);
  if (!project) {
    res.status(404).json({ success: false, error: 'Project not found.' });
    return;
  }

  let exported;
  try {
    exported = await createProjectExport(project);
    res.download(exported.archivePath, exported.filename, async (error) => {
      await exported.cleanup().catch(() => {});
      if (error && !res.headersSent) {
        res.status(500).json({ success: false, error: 'Could not download the exported project.' });
      }
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Project export failed:', err);
    const message = err.message || 'Could not export this project.';
    const status = /no files to export/i.test(message) ? 409 : /not installed/i.test(message) ? 500 : 400;
    res.status(status).json({ success: false, error: message });
  }
}

async function getProject(req, res) {
  const project = projectStore.getProjectById(req.params.id);
  if (!project) {
    res.status(404).json({ success: false, error: 'Project not found.' });
    return;
  }
  res.json({ success: true, project: toPublicProject(project) });
}

async function listProjects(req, res) {
  const projects = projectStore.listProjects().map(toPublicProject);
  res.json({ success: true, projects });
}

async function getLatestProject(req, res) {
  const project = projectStore.getLatestProject();
  res.json({ success: true, project: project ? toPublicProject(project) : null });
}

module.exports = { uploadProject, importGitHubProject, exportProject, getProject, listProjects, getLatestProject };
