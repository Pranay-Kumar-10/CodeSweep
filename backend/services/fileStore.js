const fs = require('fs');
const path = require('path');
const config = require('../config');

// File records are kept one JSON file per scan (data/files/<scanId>.json)
// rather than one giant shared file — scans can involve thousands of file
// records, and this keeps reads/writes proportional to a single scan's size.

const FILES_DIR = path.join(config.DATA_DIR, 'files');

function ensureFilesDir() {
  fs.mkdirSync(FILES_DIR, { recursive: true });
}

function fileForScan(scanId) {
  return path.join(FILES_DIR, `${scanId}.json`);
}

/** Persist every file record collected for one scan. Overwrites if called again for the same scan ID. */
function saveFiles(scanId, files) {
  ensureFilesDir();
  fs.writeFileSync(fileForScan(scanId), JSON.stringify({ files }, null, 2));
}

function readFiles(scanId) {
  try {
    const raw = fs.readFileSync(fileForScan(scanId), 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.files) ? parsed.files : [];
  } catch {
    return [];
  }
}

/**
 * Return one page of a scan's file records. Never loads more than one
 * scan's worth of records at a time, and only slices out the requested page.
 */
function getFilesPage(scanId, { page = 1, pageSize = 50 } = {}) {
  const all = readFiles(scanId);
  const safePageSize = Math.min(Math.max(pageSize, 1), 200);
  const safePage = Math.max(page, 1);
  const start = (safePage - 1) * safePageSize;
  const items = all.slice(start, start + safePageSize);

  return {
    items,
    total: all.length,
    page: safePage,
    pageSize: safePageSize,
    totalPages: Math.max(Math.ceil(all.length / safePageSize), 1),
  };
}

module.exports = { saveFiles, readFiles, getFilesPage };
