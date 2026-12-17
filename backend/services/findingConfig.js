// Phase 5 finding configuration.
// Keep thresholds/patterns in one place so detectors remain easy to tune.
const LARGE_FILE_THRESHOLD = 50 * 1024 * 1024;

const TEMPORARY_EXTENSIONS = new Set(['.tmp', '.temp', '.log', '.cache', '.swp']);
const TEMPORARY_NAME_PATTERNS = [
  /(^|[-_.])npm-debug\.log$/i,
  /(^|[-_.])yarn-debug\.log$/i,
  /(^|[-_.])debug\.log$/i,
];

const BACKUP_EXTENSIONS = new Set(['.bak', '.backup', '.old', '.orig']);
const BACKUP_NAME_PATTERNS = [
  /(?:^|[-_.])(?:backup|copy|old)(?:$|[-_.])/i,
  /(?:^|[-_.])backup(?:$|[-_.])/i,
];

const BUILD_ARTIFACT_DIRECTORIES = new Set([
  'dist',
  'build',
  'out',
  'target',
  'coverage',
  '.next',
  '.nuxt',
]);

module.exports = {
  LARGE_FILE_THRESHOLD,
  TEMPORARY_EXTENSIONS,
  TEMPORARY_NAME_PATTERNS,
  BACKUP_EXTENSIONS,
  BACKUP_NAME_PATTERNS,
  BUILD_ARTIFACT_DIRECTORIES,
};
