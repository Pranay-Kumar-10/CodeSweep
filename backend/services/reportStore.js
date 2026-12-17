const fs = require('fs');
const path = require('path');
const config = require('../config');
const ROOT = path.join(config.DATA_DIR, 'reports');
function ensure() { fs.mkdirSync(ROOT, { recursive: true }); }
function fileFor(projectId) { return path.join(ROOT, `${projectId}.json`); }
function list(projectId) {
  ensure();
  try { const data = JSON.parse(fs.readFileSync(fileFor(projectId), 'utf8')); return Array.isArray(data.reports) ? data.reports : []; }
  catch { return []; }
}
function add(projectId, report) { const reports = [report, ...list(projectId)]; fs.writeFileSync(fileFor(projectId), JSON.stringify({ reports }, null, 2)); return report; }
function get(projectId, reportId) { return list(projectId).find((item) => item.id === reportId) || null; }
module.exports = { list, add, get };
