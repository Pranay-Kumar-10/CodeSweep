const fs = require('fs');
const path = require('path');
const config = require('../config');

const REFS_DIR = path.join(config.DATA_DIR, 'references');

function ensureDir() {
  fs.mkdirSync(REFS_DIR, { recursive: true });
}

function fileForScan(scanId) {
  return path.join(REFS_DIR, `${scanId}.json`);
}

function saveReferences(scanId, result) {
  ensureDir();
  fs.writeFileSync(fileForScan(scanId), JSON.stringify(result, null, 2));
  return result;
}

function readReferences(scanId) {
  try {
    const parsed = JSON.parse(fs.readFileSync(fileForScan(scanId), 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

module.exports = { saveReferences, readReferences };
