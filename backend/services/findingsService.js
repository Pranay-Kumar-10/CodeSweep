const { findLargeFiles } = require('./largeFileService');
const { findTemporaryFiles } = require('./temporaryFileService');
const { findBackupFiles } = require('./backupFileService');
const { findBuildArtifacts } = require('./buildArtifactService');

const FINDING_TYPES = Object.freeze({
  LARGE_FILE: 'LARGE_FILE',
  TEMPORARY_FILE: 'TEMPORARY_FILE',
  BACKUP_FILE: 'BACKUP_FILE',
  BUILD_ARTIFACT: 'BUILD_ARTIFACT',
});

function analyzeBasicFindings(files) {
  const largeFiles = findLargeFiles(files);
  const temporaryFiles = findTemporaryFiles(files);
  const backupFiles = findBackupFiles(files);
  const buildArtifacts = findBuildArtifacts(files);

  return {
    largeFiles,
    temporaryFiles,
    backupFiles,
    buildArtifacts,
    counts: {
      largeFiles: largeFiles.length,
      temporaryFiles: temporaryFiles.length,
      backupFiles: backupFiles.length,
      buildArtifacts: buildArtifacts.length,
    },
  };
}

function getFindingsByType(files, type) {
  const findings = analyzeBasicFindings(files);
  const map = {
    [FINDING_TYPES.LARGE_FILE]: findings.largeFiles,
    [FINDING_TYPES.TEMPORARY_FILE]: findings.temporaryFiles,
    [FINDING_TYPES.BACKUP_FILE]: findings.backupFiles,
    [FINDING_TYPES.BUILD_ARTIFACT]: findings.buildArtifacts,
  };
  return map[type] || [];
}

module.exports = { FINDING_TYPES, analyzeBasicFindings, getFindingsByType };
