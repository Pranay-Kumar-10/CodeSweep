const fs = require('fs');
const path = require('path');
const config = require('../config');

// Same pattern as projectStore.js: a small CRUD API over a single JSON
// file, so a later phase can swap the internals for a real `scans` table
// without any calling code changing.

const DB_FILE = path.join(config.DATA_DIR, 'scans.json');

function ensureDataFile() {
  fs.mkdirSync(config.DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ scans: [] }, null, 2));
  }
}

function readAll() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.scans) ? parsed.scans : [];
  } catch {
    return [];
  }
}

function writeAll(scans) {
  ensureDataFile();
  fs.writeFileSync(DB_FILE, JSON.stringify({ scans }, null, 2));
}

function createScan(scan) {
  const scans = readAll();
  scans.unshift(scan);
  writeAll(scans);
  return scan;
}

function updateScan(id, patch) {
  const scans = readAll();
  const idx = scans.findIndex((s) => s.id === id);
  if (idx === -1) return null;
  scans[idx] = { ...scans[idx], ...patch };
  writeAll(scans);
  return scans[idx];
}

function getScanById(id) {
  return readAll().find((s) => s.id === id) || null;
}

function listScansForProject(projectId) {
  return readAll()
    .filter((s) => s.projectId === projectId)
    .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
}

function getLatestScanForProject(projectId) {
  return listScansForProject(projectId)[0] || null;
}

module.exports = { createScan, updateScan, getScanById, listScansForProject, getLatestScanForProject };
