const { BUILD_ARTIFACT_DIRECTORIES } = require('./findingConfig');

function findBuildArtifacts(files) {
  return (files || [])
    .filter((file) => {
      if (file.status !== 'SCANNED') return false;
      const segments = String(file.path || '').split('/');
      return segments.slice(0, -1).some((segment) =>
        BUILD_ARTIFACT_DIRECTORIES.has(segment.toLowerCase())
      );
    })
    .map((file) => ({
      id: `BUILD_ARTIFACT:${file.id}`,
      type: 'BUILD_ARTIFACT',
      fileId: file.id,
      relativePath: file.path,
      name: file.name,
      extension: file.extension,
      size: file.size,
      formattedSize: file.sizeFormatted,
      reason: 'File is located inside a recognized build-artifact directory',
    }));
}

module.exports = { findBuildArtifacts };
