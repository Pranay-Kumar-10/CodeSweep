const path = require('path');

// Central place for every configurable limit/value used by the backend.
// Nothing else in the codebase should hard-code these — read them from here
// so Phase 3+ (and ops) can tune behavior via environment variables alone.

function intFromEnv(name, fallback) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const MB = 1024 * 1024;

const config = {
  PORT: intFromEnv('PORT', 4000),
  // Bind locally by default; expose to a LAN only when explicitly configured.
  HOST: process.env.HOST || '127.0.0.1',

  // Where uploaded archives and extracted projects are stored on disk.
  // Everything CodeSweep touches must stay inside UPLOAD_ROOT.
  UPLOAD_ROOT: process.env.UPLOAD_ROOT
    ? path.resolve(process.env.UPLOAD_ROOT)
    : path.join(__dirname, '..', 'uploads'),

  // Where the lightweight JSON project store is persisted.
  DATA_DIR: process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(__dirname, '..', 'data'),

  // --- Upload / extraction limits (Phase 2, section 5 & 6) -----------------
  // Max size of the uploaded .zip itself, in bytes.
  MAX_UPLOAD_SIZE: intFromEnv('MAX_UPLOAD_SIZE', 200 * MB),

  // Max number of entries (files + folders) an archive may extract to.
  MAX_EXTRACTED_FILES: intFromEnv('MAX_EXTRACTED_FILES', 5000),

  // Max total bytes an archive may expand to once extracted, in bytes.
  // Enforced against ACTUAL decompressed bytes written, not the archive's
  // (spoofable) declared uncompressed-size field, to defend against zip bombs.
  MAX_EXTRACTED_SIZE: intFromEnv('MAX_EXTRACTED_SIZE', 500 * MB),

  // Defensive ceiling on any single file's decompressed size, in bytes.
  MAX_SINGLE_FILE_SIZE: intFromEnv('MAX_SINGLE_FILE_SIZE', 100 * MB),

  ALLOWED_UPLOAD_EXTENSION: '.zip',
};

module.exports = config;
