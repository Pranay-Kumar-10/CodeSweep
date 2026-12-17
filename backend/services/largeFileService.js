const { LARGE_FILE_THRESHOLD } = require('./findingConfig');
const { formatBytes } = require('../utils/formatBytes');

function findLargeFiles(files) {
  return (files || [])
    .filter((file) => file.status === 'SCANNED' && typeof file.size === 'number' && file.size >= LARGE_FILE_THRESHOLD)
    .map((file) => ({
      id: `LARGE_FILE:${file.id}`,
      type: 'LARGE_FILE',
      fileId: file.id,
      relativePath: file.path,
      name: file.name,
      extension: file.extension,
      size: file.size,
      formattedSize: file.sizeFormatted || formatBytes(file.size),
      reason: `File exceeds the configured large-file threshold of ${formatBytes(LARGE_FILE_THRESHOLD)}`,
    }))
    .sort((a, b) => b.size - a.size);
}

module.exports = { findLargeFiles };
