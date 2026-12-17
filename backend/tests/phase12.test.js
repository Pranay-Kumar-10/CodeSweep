const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'codesweep-phase12-'));
process.env.DATA_DIR = path.join(root, 'data');
process.env.UPLOAD_ROOT = path.join(root, 'uploads');
const projectStore = require('../services/projectStore');
const scanStore = require('../services/scanStore');
const fileStore = require('../services/fileStore');
const phase8Store = require('../services/phase8Store');
const phase7Store = require('../services/phase7Store');
const reportService = require('../services/reportService');
const historyService = require('../services/historyService');

test('Phase 12 records projects and multiple scan history entries independently', () => {
  const projectId = crypto.randomUUID();
  projectStore.createProject({ id: projectId, name: 'History Test', uploadedAt: new Date().toISOString(), importType: 'GITHUB', extractedSizeBytes: 42, extractedFileCount: 2, status: 'COMPLETED' });
  const first = { id: crypto.randomUUID(), projectId, startedAt: '2026-11-17T10:00:00.000Z', completedAt: '2026-11-17T10:00:01.000Z', status: 'COMPLETED', totalFiles: 1, totalSize: 20 };
  const second = { id: crypto.randomUUID(), projectId, startedAt: '2026-11-18T10:00:00.000Z', completedAt: '2026-11-18T10:00:01.000Z', status: 'COMPLETED_WITH_WARNINGS', totalFiles: 2, totalSize: 42 };
  scanStore.createScan(first); scanStore.createScan(second);
  assert.equal(historyService.projectHistory().find((p) => p.id === projectId).importType, 'GITHUB');
  assert.deepEqual(historyService.scansForProject(projectId).map((s) => s.scanId), [second.id, first.id]);
});

test('Phase 12 generates downloadable PDF and CSV report files for a selected completed scan', async () => {
  const projectId = crypto.randomUUID();
  const scanId = crypto.randomUUID();
  projectStore.createProject({ id: projectId, name: 'Report Test Project', uploadedAt: new Date().toISOString(), importType: 'ZIP', status: 'COMPLETED' });
  scanStore.createScan({ id: scanId, projectId, startedAt: new Date().toISOString(), completedAt: new Date().toISOString(), status: 'COMPLETED', totalFiles: 1, totalSize: 128 });
  fileStore.saveFiles(scanId, [{ id: crypto.randomUUID(), scanId, name: 'index.js', path: 'index.js', size: 128, type: 'JavaScript', status: 'SCANNED' }]);
  phase7Store.savePhase7(scanId, { sourceFiles: [], assets: [], totalPotentiallyUnused: 0, totalBrokenReferences: 0, brokenReferences: [] });
  phase8Store.savePhase8(scanId, { storage: { totalBytes: 128, potentialSavingsBytes: 0, breakdown: [{ label: 'Source Code', bytes: 128, percentage: 100 }], largestFiles: [], counts: { duplicateFiles: 0 } }, health: { score: 100, label: 'Healthy' } });
  const pdf = await reportService.generate(projectId, { scanId, reportType: 'PROJECT_ANALYSIS', format: 'PDF' });
  const csv = await reportService.generate(projectId, { scanId, reportType: 'FILE_FINDINGS', format: 'CSV' });
  const pdfPath = path.join(process.env.DATA_DIR, 'reports', projectId, pdf.filename);
  const csvPath = path.join(process.env.DATA_DIR, 'reports', projectId, csv.filename);
  assert.equal(fs.readFileSync(pdfPath).subarray(0, 8).toString('latin1'), '%PDF-1.4');
  assert.match(fs.readFileSync(csvPath, 'utf8'), /\"File\",\"Path\",\"Size Bytes\"/);
  assert.equal(reportService.reportStore.list(projectId).length, 2);
});

test('Phase 12 refuses reports when no completed scan is selected', async () => {
  const projectId = crypto.randomUUID();
  projectStore.createProject({ id: projectId, name: 'Unscanned', uploadedAt: new Date().toISOString(), status: 'READY_TO_SCAN' });
  await assert.rejects(() => reportService.generate(projectId, { reportType: 'PROJECT_ANALYSIS', format: 'PDF' }), /valid scan/);
});
