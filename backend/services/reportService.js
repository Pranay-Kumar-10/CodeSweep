const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const projectStore = require('./projectStore');
const scanStore = require('./scanStore');
const fileStore = require('./fileStore');
const phase7Store = require('./phase7Store');
const phase8Store = require('./phase8Store');
const { analyzeBasicFindings } = require('./findingsService');
const { findDuplicates } = require('./duplicateService');
const { findBuildArtifacts } = require('./buildArtifactService');
const { findTemporaryFiles } = require('./temporaryFileService');
const history = require('./historyService');
const reportStore = require('./reportStore');

const PDF_TYPES = new Set(['PROJECT_ANALYSIS', 'STORAGE', 'CLEANUP', 'COMPLETE_PROJECT']);
const CSV_TYPES = new Set(['SCAN_HISTORY', 'FILE_FINDINGS', 'CLEANUP_HISTORY', 'STORAGE_ANALYSIS']);
const safeName = (value) => String(value || 'project').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'project';
const bytes = (value) => `${(Number(value || 0) / 1048576).toFixed(2)} MB`;
const csvCell = (value) => {
  let text = String(value ?? '');
  if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

function buildData(project, scan) {
  const files = fileStore.readFiles(scan.id);
  const basic = analyzeBasicFindings(files);
  const phase7 = phase7Store.readPhase7(scan.id);
  const phase8 = phase8Store.readPhase8(scan.id);
  if (!phase7) throw new Error('Reference and unused-file analysis is incomplete for this scan. Run a new scan before generating this report.');
  if (!phase8?.storage) throw new Error('Storage analysis is incomplete for this scan. Run a new scan before generating this report.');
  const cleanup = history.cleanupRecords(project.id);
  return { files, basic, phase7, phase8, cleanup };
}

function reportLines(project, scan, data, reportType) {
  const { basic, phase7, phase8, cleanup } = data;
  const storage = phase8.storage;
  const lines = [
    'CodeSweep — Project Report',
    `Project: ${project.name}`,
    `Project ID: ${project.id}`,
    `Import method: ${project.importType || 'ZIP'}`,
    `Scan date: ${scan.completedAt || scan.startedAt}`,
    `Report generated: ${new Date().toISOString()}`,
    `Report type: ${reportType.replace(/_/g, ' ')}`,
    '',
    'SCAN SUMMARY',
    `Scan status: ${scan.status}`,
    `Total files scanned: ${scan.totalFiles || 0}`,
    `Total project size: ${bytes(scan.totalSize)}`,
    `Duplicate files: ${storage.counts?.duplicateFiles || 0}`,
    `Large files: ${basic.counts.largeFiles}`,
    `Temporary files: ${basic.counts.temporaryFiles}`,
    `Backup files: ${basic.counts.backupFiles}`,
    `Build artifacts: ${basic.counts.buildArtifacts}`,
    `Potentially unused files: ${phase7?.totalPotentiallyUnused || 0}`,
    `Broken references: ${phase7?.totalBrokenReferences || 0}`,
    `Health score: ${phase8.health?.score ?? 'Unavailable'} ${phase8.health?.label || ''}`,
    `Potential storage savings: ${bytes(storage.potentialSavingsBytes)}`,
  ];
  if (['PROJECT_ANALYSIS', 'COMPLETE_PROJECT'].includes(reportType)) {
    lines.push('', 'FINDINGS DETAIL');
    const groups = [
      ['Large files', basic.largeFiles], ['Temporary files', basic.temporaryFiles],
      ['Backup files', basic.backupFiles], ['Build artifacts', basic.buildArtifacts],
      ['Potentially unused files', [...(phase7?.sourceFiles || []), ...(phase7?.assets || [])]],
    ];
    const fileById = new Map(data.files.map((file) => [file.id, file]));
    for (const [label, findings] of groups) {
      lines.push(label + ':');
      for (const finding of findings || []) {
        const file = fileById.get(finding.fileId);
        lines.push(`  ${finding.path || finding.relativePath || file?.path || finding.name || 'Unknown file'} | ${bytes(finding.size ?? file?.size)}`);
      }
    }
    lines.push('Duplicate groups:');
    for (const group of findDuplicates(data.files).duplicateGroups || []) {
      lines.push(`  ${group.files.map((file) => file.path).join(' | ')}`);
    }
  }
  if (['STORAGE', 'PROJECT_ANALYSIS', 'COMPLETE_PROJECT'].includes(reportType)) {
    lines.push('', 'STORAGE BREAKDOWN');
    const buildIds = new Set(findBuildArtifacts(data.files).map((f) => f.fileId));
    const temporaryIds = new Set(findTemporaryFiles(data.files).map((f) => f.fileId));
    for (const row of storage.breakdown || []) {
      const count = data.files.filter((file) => file.status === 'SCANNED' && storageCategory(file, buildIds, temporaryIds) === row.label).length;
      lines.push(`${row.label}: ${count} files | ${bytes(row.bytes)} (${row.percentage}%)`);
    }
    lines.push('', 'LARGEST FILES');
    for (const file of storage.largestFiles || []) lines.push(`${file.relativePath || file.name}: ${bytes(file.size)}`);
  }
  if (['CLEANUP', 'COMPLETE_PROJECT'].includes(reportType)) {
    const inTrash = cleanup.filter((r) => ['IN_TRASH', 'MOVED_TO_TRASH', 'RESTORE_FAILED', 'RESTORE_SKIPPED'].includes(r.status));
    const restored = cleanup.filter((r) => r.status === 'RESTORED');
    const deleted = cleanup.filter((r) => r.status === 'PERMANENTLY_DELETED');
    lines.push('', 'CLEANUP SUMMARY', `Total files moved to Safe Trash: ${cleanup.length}`, `Total recorded size moved to Safe Trash: ${bytes(cleanup.reduce((sum, r) => sum + r.fileSize, 0))}`, `Files currently in Safe Trash: ${inTrash.length}`, `Remaining Safe Trash storage: ${bytes(inTrash.reduce((sum, r) => sum + r.fileSize, 0))}`, `Files restored: ${restored.length}`, `Files permanently deleted: ${deleted.length}`);
    for (const row of cleanup) lines.push(`${row.fileName} | ${row.originalPath} | ${row.status} | ${row.createdAt || ''}`);
  }
  if (reportType === 'COMPLETE_PROJECT') {
    lines.push('', 'RESTORE HISTORY');
    for (const row of cleanup.filter((r) => r.restoredAt)) lines.push(`${row.fileName} | ${row.originalPath} | ${row.restoredAt}`);
    lines.push('', 'PERMANENT DELETION HISTORY');
    for (const row of cleanup.filter((r) => r.permanentlyDeletedAt)) lines.push(`${row.fileName} | ${row.originalPath} | ${row.permanentlyDeletedAt} | ${row.deletionMethod || 'Recorded deletion'}`);
  }
  return lines;
}

function makePdf(lines) {
  const pages = [];
  let current = [];
  for (const line of lines) {
    const text = String(line).replace(/[^\x20-\x7E]/g, '-');
    const chunks = text.match(/.{1,92}/g) || [''];
    for (const chunk of chunks) {
      if (current.length >= 48) { pages.push(current); current = []; }
      current.push(chunk);
    }
  }
  if (current.length || !pages.length) pages.push(current);
  const objects = [];
  const add = (value) => { objects.push(value); return objects.length; };
  const catalogId = add('');
  const pagesId = add('');
  const fontId = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const pageIds = [];
  pages.forEach((pageLines, index) => {
    let stream = 'BT\n/F1 10 Tf\n50 790 Td\n14 TL\n';
    pageLines.forEach((line) => { const escaped = line.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); stream += `(${escaped}) Tj\nT*\n`; });
    stream += `\n(Generated by CodeSweep | Page ${index + 1} of ${pages.length}) Tj\nET`;
    const streamId = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
    const pageId = add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${streamId} 0 R >>`);
    pageIds.push(pageId);
  });
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf, 'latin1')); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

function storageCategory(file, buildIds = new Set(), temporaryIds = new Set()) {
  const p = String(file.path || '').toLowerCase();
  const ext = path.extname(p);
  if (buildIds.has(file.id)) return 'Build Artifacts';
  if (temporaryIds.has(file.id)) return 'Temporary / Logs';
  if (/(^|\/)(node_modules|vendor|\.venv|venv|__pycache__)(\/|$)/.test(p)) return 'Dependencies';
  if (/\.(png|jpe?g|gif|svg|webp|ico|mp3|wav|mp4|webm|woff2?|ttf|otf)$/.test(ext)) return 'Images / Assets';
  if (/\.(js|jsx|ts|tsx|css|html|py|java)$/.test(ext)) return 'Source Code';
  return 'Other';
}

function makeCsv(project, scan, data, reportType) {
  let rows;
  if (reportType === 'SCAN_HISTORY') rows = [['Scan ID', 'Project', 'Started At', 'Completed At', 'Files', 'Size Bytes', 'Status'], ...history.scansForProject(project.id).map((s) => [s.scanId, project.name, s.startedAt, s.completedAt, s.totalFiles, s.totalSize, s.status])];
  else if (reportType === 'FILE_FINDINGS') {
    const findingMap = new Map();
    const add = (items, label) => (items || []).forEach((item) => {
      const id = item.fileId || item.id;
      if (id) findingMap.set(id, [...(findingMap.get(id) || []), label]);
    });
    add(data.basic.largeFiles, 'Large file'); add(data.basic.temporaryFiles, 'Temporary');
    add(data.basic.backupFiles, 'Backup'); add(data.basic.buildArtifacts, 'Build artifact');
    add(data.phase7?.sourceFiles, 'Potentially unused source'); add(data.phase7?.assets, 'Potentially unused asset');
    const byPath = new Map(data.files.map((file) => [file.path, file]));
    for (const group of findDuplicates(data.files).duplicateGroups || []) for (const duplicate of group.files || []) { const file = byPath.get(duplicate.path); if (file) add([{ fileId: file.id }], 'Duplicate'); }
    rows = [['File', 'Path', 'Size Bytes', 'File Type', 'Finding Types'], ...data.files.filter((f) => findingMap.has(f.id)).map((f) => [f.name, f.path, f.size, f.type, [...new Set(findingMap.get(f.id))].join('; ')])];
  }
  else if (reportType === 'CLEANUP_HISTORY') rows = [['File', 'Original Path', 'Size Bytes', 'Reason', 'Created At', 'Status', 'Restored At', 'Permanently Deleted At'], ...data.cleanup.map((r) => [r.fileName, r.originalPath, r.fileSize, r.reason, r.createdAt, r.status, r.restoredAt, r.permanentlyDeletedAt])];
  else {
    const buildIds = new Set(findBuildArtifacts(data.files).map((f) => f.fileId));
    const temporaryIds = new Set(findTemporaryFiles(data.files).map((f) => f.fileId));
    rows = [['Category', 'File Count', 'Size Bytes', 'Percentage'], ...(data.phase8.storage.breakdown || []).map((r) => [r.label, data.files.filter((f) => f.status === 'SCANNED' && storageCategory(f, buildIds, temporaryIds) === r.label).length, r.bytes, r.percentage])];
  }
  return `${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

async function generate(projectId, { scanId, reportType, format }) {
  if (typeof projectId !== 'string' || !/^[A-Za-z0-9_-]+$/.test(projectId)) throw Object.assign(new Error('Invalid project ID.'), { status: 400 });
  const project = projectStore.getProjectById(projectId);
  if (!project) throw Object.assign(new Error('Project not found.'), { status: 404 });
  const scan = scanId ? scanStore.getScanById(scanId) : scanStore.getLatestScanForProject(projectId);
  if (!scan || scan.projectId !== projectId) throw Object.assign(new Error('Select a valid scan for this project. This project may not have been scanned yet.'), { status: 400 });
  if (!['COMPLETED', 'COMPLETED_WITH_WARNINGS'].includes(scan.status)) throw Object.assign(new Error('Reports can only be generated from a completed scan.'), { status: 409 });
  const normalizedFormat = String(format || '').toUpperCase();
  const normalizedType = String(reportType || '').toUpperCase();
  if (normalizedFormat === 'PDF' && !PDF_TYPES.has(normalizedType)) throw Object.assign(new Error('Choose a supported PDF report type.'), { status: 400 });
  if (normalizedFormat === 'CSV' && !CSV_TYPES.has(normalizedType)) throw Object.assign(new Error('Choose a supported CSV report type.'), { status: 400 });
  if (!['PDF', 'CSV'].includes(normalizedFormat)) throw Object.assign(new Error('Choose PDF or CSV format.'), { status: 400 });
  const data = buildData(project, scan);
  const content = normalizedFormat === 'PDF' ? makePdf(reportLines(project, scan, data, normalizedType)) : Buffer.from(makeCsv(project, scan, data, normalizedType), 'utf8');
  const id = crypto.randomUUID();
  const extension = normalizedFormat.toLowerCase();
  const filename = `${safeName(project.name)}-${normalizedType.toLowerCase().replace(/_/g, '-')}-${id.slice(0, 8)}.${extension}`;
  const directory = path.join(config.DATA_DIR, 'reports', projectId);
  fs.mkdirSync(directory, { recursive: true });
  const outputPath = path.join(directory, filename);
  fs.writeFileSync(outputPath, content);
  const record = { id, projectId, scanId: scan.id, reportType: normalizedType, format: normalizedFormat, filename, fileSize: content.length, createdAt: new Date().toISOString() };
  reportStore.add(projectId, record);
  return record;
}
module.exports = { generate, reportStore };
