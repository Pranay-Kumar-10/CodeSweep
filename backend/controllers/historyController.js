const projectStore = require('../services/projectStore');
const history = require('../services/historyService');

function listProjects(_req, res) {
  res.json({ success: true, projects: history.projectHistory() });
}
function listScans(req, res) {
  if (!projectStore.getProjectById(req.params.id)) return res.status(404).json({ success: false, error: 'Project not found.' });
  res.json({ success: true, scans: history.scansForProject(req.params.id) });
}
function getScan(req, res) {
  if (!projectStore.getProjectById(req.params.id)) return res.status(404).json({ success: false, error: 'Project not found.' });
  const scan = history.scanDetail(req.params.id, req.params.scanId);
  if (!scan) return res.status(404).json({ success: false, error: 'Scan history record was not found.' });
  res.json({ success: true, scan });
}
function listCleanup(req, res) {
  if (!projectStore.getProjectById(req.params.id)) return res.status(404).json({ success: false, error: 'Project not found.' });
  res.json({ success: true, records: history.cleanupRecords(req.params.id) });
}
function listRestore(req, res) {
  if (!projectStore.getProjectById(req.params.id)) return res.status(404).json({ success: false, error: 'Project not found.' });
  res.json({ success: true, records: history.cleanupRecords(req.params.id).filter((r) => r.restoredAt || r.status === 'RESTORED') });
}
function listPermanentDeletion(req, res) {
  if (!projectStore.getProjectById(req.params.id)) return res.status(404).json({ success: false, error: 'Project not found.' });
  res.json({ success: true, records: history.cleanupRecords(req.params.id).filter((r) => r.status === 'PERMANENTLY_DELETED' && r.permanentlyDeletedAt) });
}
module.exports = { listProjects, listScans, getScan, listCleanup, listRestore, listPermanentDeletion };
