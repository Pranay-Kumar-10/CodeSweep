const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const config = require('../config');
const { sanitizeFilename } = require('../utils/pathSecurity');

const TMP_DIR = path.join(config.UPLOAD_ROOT, 'tmp');
fs.mkdirSync(TMP_DIR, { recursive: true });

// Multer handles the raw multipart upload only. It does a cheap extension
// check up front to fail fast on obviously-wrong files; the real proof that
// the bytes are a valid ZIP happens afterwards in zipService (magic bytes +
// a full parse), since filenames can always lie.
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, TMP_DIR),
  filename: (_req, file, cb) => {
    const unique = crypto.randomUUID();
    cb(null, `${unique}.zip`);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ext !== config.ALLOWED_UPLOAD_EXTENSION) {
    const err = new Error('INVALID_EXTENSION');
    err.code = 'INVALID_EXTENSION';
    cb(err);
    return;
  }
  cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: config.MAX_UPLOAD_SIZE,
    files: 1,
  },
});

/** Derive a display-friendly project name from an uploaded ZIP's filename. */
function deriveProjectName(zipFilename) {
  const base = sanitizeFilename(zipFilename, 'project').replace(/\.zip$/i, '');
  return base.trim().length > 0 ? base.trim() : 'untitled-project';
}

/** Absolute paths for everything belonging to one project ID, under UPLOAD_ROOT. */
function projectPaths(projectId) {
  const root = path.join(config.UPLOAD_ROOT, 'projects', projectId);
  return {
    root,
    archivePath: path.join(root, 'original.zip'),
    extractedDir: path.join(root, 'extracted'),
  };
}

module.exports = { upload, TMP_DIR, deriveProjectName, projectPaths };
