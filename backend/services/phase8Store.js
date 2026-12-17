const fs = require('fs');
const path = require('path');
const config = require('../config');

const DIR = path.join(config.DATA_DIR, 'phase8');

function ensureDir() {
  fs.mkdirSync(DIR, { recursive: true });
}

function fileForScan(scanId) {
  return path.join(DIR, `${scanId}.json`);
}

function savePhase8(scanId, result) {
  ensureDir();
  fs.writeFileSync(fileForScan(scanId), JSON.stringify(result, null, 2));
  return result;
}

function readPhase8(scanId) {
  try {
    return JSON.parse(fs.readFileSync(fileForScan(scanId), 'utf8'));
  } catch {
    return null;
  }
}

module.exports = { savePhase8, readPhase8 };
