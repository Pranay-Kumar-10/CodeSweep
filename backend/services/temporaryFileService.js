const {
  TEMPORARY_EXTENSIONS,
  TEMPORARY_NAME_PATTERNS,
} = require('./findingConfig');

function detectTemporaryReason(file) {
  const extension = (file.extension || '').toLowerCase();
  if (TEMPORARY_EXTENSIONS.has(extension)) {
    return `Temporary/log file detected from ${extension} extension`;
  }

  if (TEMPORARY_NAME_PATTERNS.some((pattern) => pattern.test(file.name || ''))) {
    return 'Temporary/log file detected from filename pattern';
  }

  const segments = String(file.path || '').split('/');
  const directoryHit = segments.slice(0, -1).some((segment) =>
    ['temp', 'tmp', 'logs', 'cache'].includes(segment.toLowerCase())
  );

  return directoryHit ? 'File is located inside a recognized temporary/log directory' : null;
}

function findTemporaryFiles(files) {
  return (files || [])
    .filter((file) => file.status === 'SCANNED')
    .map((file) => ({ file, reason: detectTemporaryReason(file) }))
    .filter(({ reason }) => reason)
    .map(({ file, reason }) => ({
      id: `TEMPORARY_FILE:${file.id}`,
      type: 'TEMPORARY_FILE',
      fileId: file.id,
      relativePath: file.path,
      name: file.name,
      extension: file.extension,
      size: file.size,
      formattedSize: file.sizeFormatted,
      reason,
    }));
}

module.exports = { findTemporaryFiles };
