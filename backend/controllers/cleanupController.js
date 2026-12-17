const projectStore = require('../services/projectStore');
const cleanupService = require('../services/cleanupService');
const permanentDeleteService = require('../services/permanentDeleteService');

async function previewCleanup(req, res) {
  const projectId = req.params.id;
  const fileIds = req.body?.fileIds;
  if (!Array.isArray(fileIds) || fileIds.length === 0) {
    res.status(400).json({ success: false, error: 'Select at least one eligible file to preview cleanup.' });
    return;
  }

  const result = await cleanupService.previewCleanup(projectId, fileIds);
  if (result.error) {
    res.status(result.status || 400).json({ success: false, error: result.error });
    return;
  }

  res.json({
    success: true,
    projectId,
    files: result.preview.files,
    totalFiles: result.preview.totalFiles,
    totalSize: result.preview.totalSize,
    warnings: result.preview.warnings,
  });
}

async function executeCleanup(req, res) {
  const projectId = req.params.id;
  const fileIds = req.body?.fileIds;
  if (!Array.isArray(fileIds) || fileIds.length === 0) {
    res.status(400).json({ success: false, error: 'Select at least one eligible file to move to Safe Trash.' });
    return;
  }
  if (req.body?.confirmation !== true) {
    res.status(400).json({ success: false, error: 'Explicit confirmation is required before moving files to Safe Trash.' });
    return;
  }

  const result = await cleanupService.executeCleanup(projectId, fileIds);
  if (result.error) {
    res.status(result.status || 400).json({ success: false, error: result.error });
    return;
  }

  res.json({
    success: result.success,
    projectId,
    cleanupId: result.cleanupId || null,
    totalFiles: result.totalFiles,
    totalSize: result.totalSize,
    results: [
      ...result.moved.map((item) => ({
        fileId: item.fileId,
        status: item.status,
        originalPath: item.originalPath,
      })),
      ...result.failed.map((item) => ({
        fileId: item.fileId,
        status: item.status,
        originalPath: item.originalPath,
        error: item.error,
      })),
    ],
    moved: result.moved,
    failed: result.failed,
    warnings: result.warnings,
    message: result.failed.length
      ? 'Cleanup completed with warnings. Some selected files could not be moved.'
      : 'Cleanup complete. Selected files were moved to Safe Trash; nothing was permanently deleted.',
  });
}

async function getSafeTrash(req, res) {
  const project = projectStore.getProjectById(req.params.id);
  if (!project) {
    res.status(404).json({ success: false, error: 'Project not found.' });
    return;
  }
  const result = cleanupService.listTrash(project.id);
  res.json({ success: true, projectId: project.id, ...result });
}


async function getSafeTrashStats(req, res) {
  const result = permanentDeleteService.getSafeTrashStats(req.params.id);
  if (result.error) {
    res.status(result.status || 400).json({ success: false, error: result.error });
    return;
  }
  res.json({ success: true, ...result });
}

async function permanentlyDeleteFile(req, res) {
  if (req.body?.confirmation !== true) {
    res.status(400).json({ success: false, error: 'Explicit confirmation is required before permanently deleting a file.' });
    return;
  }
  try {
    const result = await permanentDeleteService.permanentlyDeleteFile(req.params.id, req.params.cleanupId);
    if (result.error) {
      res.status(result.status || 400).json({ success: false, error: result.error });
      return;
    }
    res.status(result.success ? 200 : 409).json({ success: result.success, ...result });
  } catch (error) {
    console.error('Permanent delete failed:', error);
    res.status(500).json({ success: false, error: 'Could not permanently delete the Safe Trash file.' });
  }
}

async function emptySafeTrash(req, res) {
  if (req.body?.confirmation !== true) {
    res.status(400).json({ success: false, error: 'Explicit confirmation is required before emptying Safe Trash.' });
    return;
  }
  try {
    const result = await permanentDeleteService.emptySafeTrash(req.params.id);
    if (result.error) {
      res.status(result.status || 400).json({ success: false, error: result.error });
      return;
    }
    res.status(result.success ? 200 : 207).json({ success: result.success, ...result });
  } catch (error) {
    console.error('Empty Safe Trash failed:', error);
    res.status(500).json({ success: false, error: 'Could not empty Safe Trash.' });
  }
}

module.exports = { previewCleanup, executeCleanup, getSafeTrash, getSafeTrashStats, permanentlyDeleteFile, emptySafeTrash };

