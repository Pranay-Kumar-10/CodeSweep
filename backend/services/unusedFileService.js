const path = require('path');
const { BUILD_ARTIFACT_DIRECTORIES } = require('./findingConfig');

// Centralized, intentionally conservative rules. These names are entry points
// or project metadata rather than ordinary source files, so a lack of incoming
// imports is not enough to call them potentially unused.
const ENTRY_POINT_NAMES = new Set([
  'index.js', 'index.jsx', 'index.ts', 'index.tsx',
  'main.js', 'main.jsx', 'main.ts', 'main.tsx',
  'server.js', 'app.js', 'main.py', 'app.py', 'run.py', 'manage.py',
  'index.html',
]);

const CONFIG_FILE_NAMES = new Set([
  'package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml',
  'tsconfig.json', 'jsconfig.json', 'vite.config.js', 'vite.config.ts',
  'webpack.config.js', 'webpack.config.ts', '.eslintrc', '.eslintrc.json', '.eslintrc.js',
  'eslint.config.js', 'eslint.config.mjs', 'prettier.config.js', 'prettier.config.cjs',
  'babel.config.js', 'babel.config.json', 'requirements.txt', 'pyproject.toml',
  'Cargo.toml', 'pom.xml', 'Makefile', 'Dockerfile', 'docker-compose.yml',
]);

const DOCUMENTATION_NAMES = new Set([
  'readme.md', 'readme', 'license', 'license.md', 'changelog.md', 'contributing.md',
]);

const PROJECT_METADATA_NAMES = new Set(['.gitignore', '.gitattributes', '.editorconfig']);

const DEPENDENCY_DIRECTORIES = new Set(['node_modules', 'vendor', '.venv', 'venv', '__pycache__']);

const ASSET_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico',
  '.mp3', '.wav', '.mp4', '.webm',
]);

function normalizedPath(filePath) {
  return String(filePath || '').replace(/\\/g, '/');
}

function baseName(file) {
  return String(file.name || path.posix.basename(normalizedPath(file.path))).toLowerCase();
}

function pathSegments(file) {
  return normalizedPath(file.path).split('/').filter(Boolean).map((part) => part.toLowerCase());
}

function isInDirectory(file, directories) {
  return pathSegments(file).some((segment) => directories.has(segment));
}

function isBuildArtifact(file) {
  return pathSegments(file).some((segment) => BUILD_ARTIFACT_DIRECTORIES.has(segment));
}

function isAsset(file) {
  return ASSET_EXTENSIONS.has(String(file.extension || path.posix.extname(file.name || '')).toLowerCase());
}

function exclusionReason(file) {
  const name = baseName(file);
  if (isInDirectory(file, DEPENDENCY_DIRECTORIES)) return 'dependency directory';
  if (isBuildArtifact(file)) return 'build-artifact directory';
  if (ENTRY_POINT_NAMES.has(name)) return 'recognized entry point';
  if (CONFIG_FILE_NAMES.has(name)) return 'configuration file';
  if (DOCUMENTATION_NAMES.has(name)) return 'documentation file';
  if (PROJECT_METADATA_NAMES.has(name)) return 'project metadata';
  return null;
}

function isCandidate(file) {
  if (!file || file.status !== 'SCANNED') return false;
  return exclusionReason(file) === null;
}

function analyzeUnusedFiles(files, references) {
  const referencedFileIds = new Set(
    (references || [])
      .filter((ref) => ref.status === 'RESOLVED' && ref.resolvedFileId)
      .map((ref) => ref.resolvedFileId)
  );

  const sourceFiles = [];
  const assets = [];
  let totalSize = 0;

  for (const file of files || []) {
    if (!isCandidate(file) || referencedFileIds.has(file.id)) continue;

    const asset = isAsset(file);
    const finding = {
      id: `${asset ? 'POTENTIALLY_UNUSED_ASSET' : 'POTENTIALLY_UNUSED_SOURCE'}:${file.id}`,
      projectId: file.projectId || null,
      scanId: file.scanId || null,
      fileId: file.id,
      type: asset ? 'POTENTIALLY_UNUSED_ASSET' : 'POTENTIALLY_UNUSED_SOURCE',
      relativePath: file.path,
      name: file.name,
      extension: file.extension,
      size: file.size,
      formattedSize: file.sizeFormatted,
      reason: asset
        ? 'No detected static reference; dynamic/runtime usage may not be detected.'
        : 'No detected incoming static references and file is not a recognized entry point or configuration file.',
      confidence: 'LOW',
    };

    if (asset) assets.push(finding);
    else sourceFiles.push(finding);
    if (Number.isFinite(file.size)) totalSize += file.size;
  }

  return {
    sourceFiles,
    assets,
    totalPotentiallyUnused: sourceFiles.length + assets.length,
    potentiallyUnusedSize: totalSize,
  };
}

module.exports = {
  ENTRY_POINT_NAMES,
  CONFIG_FILE_NAMES,
  DOCUMENTATION_NAMES,
  PROJECT_METADATA_NAMES,
  DEPENDENCY_DIRECTORIES,
  ASSET_EXTENSIONS,
  analyzeUnusedFiles,
};
