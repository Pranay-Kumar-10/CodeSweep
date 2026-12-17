const {
  BACKUP_EXTENSIONS,
  BACKUP_NAME_PATTERNS,
} = require('./findingConfig');

function detectBackupReason(file) {
  const extension = (file.extension || '').toLowerCase();
  if (BACKUP_EXTENSIONS.has(extension)) {
    return `Backup file detected from ${extension} extension`;
  }

  const nameWithoutExtension = String(file.name || '').replace(/\.[^.]+$/, '');
  if (/(?:^|[-_.])(backup|copy|old)(?:$|[-_.])/i.test(nameWithoutExtension)) {
    return 'Backup file detected from a clear filename pattern';
  }

  if (BACKUP_NAME_PATTERNS.some((pattern) => pattern.test(file.name || ''))) {
    return 'Backup file detected from a clear filename pattern';
  }

  return null;
}

function findBackupFiles(files) {
  return (files || [])
    .filter((file) => file.status === 'SCANNED')
    .map((file) => ({ file, reason: detectBackupReason(file) }))
    .filter(({ reason }) => reason)
    .map(({ file, reason }) => ({
      id: `BACKUP_FILE:${file.id}`,
      type: 'BACKUP_FILE',
      fileId: file.id,
      relativePath: file.path,
      name: file.name,
      extension: file.extension,
      size: file.size,
      formattedSize: file.sizeFormatted,
      reason,
    }));
}

module.exports = { findBackupFiles };
