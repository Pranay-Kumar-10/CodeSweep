const express = require('express');
const multer = require('multer');
const { upload } = require('../services/uploadService');
const controller = require('../controllers/projectController');
const scanController = require('../controllers/scanController');
const duplicateController = require('../controllers/duplicateController');
const findingsController = require('../controllers/findingsController');
const referenceController = require('../controllers/referenceController');
const phase7Controller = require('../controllers/phase7Controller');
const phase8Controller = require('../controllers/phase8Controller');
const cleanupController = require('../controllers/cleanupController');
const restoreController = require('../controllers/restoreController');
const historyController = require('../controllers/historyController');
const reportController = require('../controllers/reportController');

const router = express.Router();

// Express 4 needs explicit forwarding for rejected async controller promises.
const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

// Wraps multer's single-file middleware so its errors (wrong extension,
// too large, no file, etc.) become the same clean JSON shape as every
// other error in this API instead of an unhandled exception / default HTML page.
function handleUpload(req, res, next) {
  upload.single('projectZip')(req, res, (err) => {
    if (!err) {
      next();
      return;
    }

    if (err.code === 'INVALID_EXTENSION') {
      res.status(400).json({ success: false, error: 'Please upload a valid ZIP file.' });
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ success: false, error: 'File exceeds the maximum upload size.' });
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_UNEXPECTED_FILE') {
      res.status(400).json({ success: false, error: 'Please upload exactly one ZIP file.' });
      return;
    }

    // eslint-disable-next-line no-console
    console.error('Upload middleware error:', err);
    res.status(500).json({
      success: false,
      error: 'Something went wrong while processing the project. Please try again.',
    });
  });
}

router.post('/upload', handleUpload, asyncHandler(controller.uploadProject));
router.post('/github', asyncHandler(controller.importGitHubProject));
router.get('/latest', asyncHandler(controller.getLatestProject));
router.get('/history/projects', historyController.listProjects);

// Phase 3 — scanning. Must come before '/:id' below only in the sense that
// they're distinct path shapes (Express matches these independently of the
// bare '/:id' route), so order relative to it doesn't actually matter here.
router.post('/:id/scan', asyncHandler(scanController.startScan));
router.get('/:id/history/scans', asyncHandler(historyController.listScans));
router.get('/:id/history/scans/:scanId', asyncHandler(historyController.getScan));
router.get('/:id/history/cleanup', asyncHandler(historyController.listCleanup));
router.get('/:id/history/restore', asyncHandler(historyController.listRestore));
router.get('/:id/history/permanent-deletions', asyncHandler(historyController.listPermanentDeletion));
router.post('/:id/reports/generate', asyncHandler(reportController.generate));
router.get('/:id/reports', reportController.list);
router.get('/:id/reports/:reportId/download', reportController.download);
router.get('/:id/scan', asyncHandler(scanController.getScan));
router.get('/:id/export', asyncHandler(controller.exportProject));
router.get('/:id/files', asyncHandler(scanController.getProjectFiles));
router.get('/:id/duplicates', asyncHandler(duplicateController.getDuplicates));
router.get('/:id/findings', asyncHandler(findingsController.getFindings));
router.get('/:id/findings/:type', asyncHandler(findingsController.getTypedFindings));
router.get('/:id/references', asyncHandler(referenceController.getReferences));
router.get('/:id/unused', asyncHandler(phase7Controller.getUnused));
router.get('/:id/broken-references', asyncHandler(phase7Controller.getBrokenReferences));
router.get('/:id/phase7', asyncHandler(phase7Controller.getSummary));
router.get('/:id/storage', asyncHandler(phase8Controller.getStorage));
router.get('/:id/health', asyncHandler(phase8Controller.getHealth));
router.get('/:id/phase8', asyncHandler(phase8Controller.getSummary));
router.post('/:id/cleanup/preview', asyncHandler(cleanupController.previewCleanup));
router.post('/:id/cleanup', asyncHandler(cleanupController.executeCleanup));
router.get('/:id/safe-trash', asyncHandler(cleanupController.getSafeTrash));
router.get('/:id/trash/stats', asyncHandler(cleanupController.getSafeTrashStats));
router.delete('/:id/trash/:cleanupId', asyncHandler(cleanupController.permanentlyDeleteFile));
router.delete('/:id/trash', asyncHandler(cleanupController.emptySafeTrash));
router.get('/:id/trash', asyncHandler(cleanupController.getSafeTrash));
router.post('/:id/restore/preview', asyncHandler(restoreController.previewRestore));
router.post('/:id/restore', asyncHandler(restoreController.executeRestore));

router.get('/:id', asyncHandler(controller.getProject));
router.get('/', asyncHandler(controller.listProjects));

module.exports = router;
