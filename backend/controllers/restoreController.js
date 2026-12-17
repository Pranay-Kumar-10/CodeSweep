const restoreService = require('../services/restoreService');

async function previewRestore(req, res) {
  const cleanupIds = req.body?.cleanupIds;
  if (!Array.isArray(cleanupIds) || cleanupIds.length === 0) {
    res.status(400).json({ success: false, error: 'Select at least one file to preview restoration.' });
    return;
  }
  let result;
  try {
    result = await restoreService.previewRestore(req.params.id, cleanupIds);
  } catch (err) {
    console.error('Restore preview failed:', err);
    res.status(500).json({ success: false, error: 'Could not prepare the restore preview. Please try again.' });
    return;
  }
  if (result.error) {
    res.status(result.status || 400).json({ success: false, error: result.error });
    return;
  }
  res.json({ success: true, ...result });
}

async function executeRestore(req, res) {
  const cleanupIds = req.body?.cleanupIds;
  if (!Array.isArray(cleanupIds) || cleanupIds.length === 0) {
    res.status(400).json({ success: false, error: 'Select at least one file to restore.' });
    return;
  }
  if (req.body?.confirmation !== true) {
    res.status(400).json({ success: false, error: 'Explicit confirmation is required before restoring files.' });
    return;
  }
  let result;
  try {
    result = await restoreService.executeRestore(req.params.id, cleanupIds);
  } catch (err) {
    console.error('Restore operation failed:', err);
    res.status(500).json({ success: false, error: 'Could not complete restoration. Please check Safe Trash and try again.' });
    return;
  }
  if (result.error) {
    res.status(result.status || 400).json({ success: false, error: result.error });
    return;
  }
  res.json({ success: result.success, ...result, message: result.totalFailed || result.totalSkipped
    ? 'Restore completed with warnings. Review the result for skipped or failed files.'
    : 'Restore completed. Your files have been returned to their original locations.' });
}

module.exports = { previewRestore, executeRestore };
