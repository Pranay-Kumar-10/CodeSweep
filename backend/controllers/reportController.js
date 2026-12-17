const fs = require('fs');
const path = require('path');
const config = require('../config');
const projectStore = require('../services/projectStore');
const reportService = require('../services/reportService');

async function generate(req, res) {
  try {
    const report = await reportService.generate(req.params.id, req.body || {});
    res.status(201).json({ success: true, report });
  } catch (error) {
    res.status(error.status || 500).json({ success: false, error: error.status ? error.message : 'Report generation failed. Please try again.' });
  }
}
function list(req, res) {
  if (!projectStore.getProjectById(req.params.id)) return res.status(404).json({ success: false, error: 'Project not found.' });
  res.json({ success: true, reports: reportService.reportStore.list(req.params.id) });
}
function download(req, res) {
  if (typeof req.params.id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(req.params.id)) return res.status(404).json({ success: false, error: 'Project not found.' });
  if (!projectStore.getProjectById(req.params.id)) return res.status(404).json({ success: false, error: 'Project not found.' });
  const report = reportService.reportStore.get(req.params.id, req.params.reportId);
  if (!report || !/^[a-z0-9_-]+\.(pdf|csv)$/i.test(report.filename || '')) return res.status(404).json({ success: false, error: 'Report was not found.' });
  const file = path.join(config.DATA_DIR, 'reports', req.params.id, report.filename);
  if (!fs.existsSync(file)) return res.status(404).json({ success: false, error: 'The generated report file is missing. Generate the report again.' });
  res.download(file, report.filename);
}
module.exports = { generate, list, download };
