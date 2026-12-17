const fs = require('fs');
const path = require('path');
const config = require('../config');

const DIR = path.join(config.DATA_DIR, 'cleanup');

function ensureDir() {
  fs.mkdirSync(DIR, { recursive: true });
}

function fileForProject(projectId) {
  return path.join(DIR, `${projectId}.json`);
}

function readAll(projectId) {
  ensureDir();
  try {
    const parsed = JSON.parse(fs.readFileSync(fileForProject(projectId), 'utf8'));
    return Array.isArray(parsed.records) ? parsed.records : [];
  } catch {
    return [];
  }
}

function writeAll(projectId, records) {
  ensureDir();
  fs.writeFileSync(fileForProject(projectId), JSON.stringify({ records }, null, 2));
}

function updateRecords(projectId, updater) {
  const existing = readAll(projectId);
  const updated = updater(existing);
  ensureDir();
  const target = fileForProject(projectId);
  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify({ records: updated }, null, 2), { flag: 'wx' });
  fs.renameSync(temporary, target);
  return updated;
}

function createRecords(projectId, records) {
  const existing = readAll(projectId);
  writeAll(projectId, [...records, ...existing]);
  return records;
}

function listRecords(projectId) {
  return readAll(projectId);
}

module.exports = { createRecords, listRecords, updateRecords };
