const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const config = require('../config');
const { sanitizeFilename } = require('../utils/pathSecurity');

function isInside(parent, target) {
  const relative = path.relative(path.resolve(parent), path.resolve(target));
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

async function collectProjectFiles(root, current = root, files = []) {
  const entries = await fsp.readdir(current, { withFileTypes: true });
  for (const entry of entries) {
    // Git metadata is not part of the exported source snapshot.
    if (entry.name === '.git') continue;
    const absolute = path.join(current, entry.name);
    const stat = await fsp.lstat(absolute);
    if (stat.isSymbolicLink()) {
      throw new Error('Project export stopped because the project contains a symbolic link.');
    }
    if (stat.isDirectory()) {
      await collectProjectFiles(root, absolute, files);
    } else if (stat.isFile()) {
      files.push(path.relative(root, absolute));
    } else {
      throw new Error('Project export stopped because the project contains an unsupported file type.');
    }
  }
  return files;
}

function runZip(archivePath, root, relativeFiles) {
  return new Promise((resolve, reject) => {
    // Paths are collected from the project tree and passed as individual
    // arguments (not shell text), so spaces/special characters are safe.
    const child = spawn('zip', ['-q', archivePath, '--', ...relativeFiles], {
      cwd: root,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('error', (error) => {
      if (error.code === 'ENOENT') reject(new Error('The ZIP utility is not installed on the server. Install the zip package and try again.'));
      else reject(error);
    });
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || 'Could not create the project ZIP file.'));
    });
  });
}

async function createProjectExport(project) {
  if (!project || typeof project.id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(project.id)) {
    throw new Error('Invalid project.');
  }

  const projectRoot = path.join(config.UPLOAD_ROOT, 'projects', project.id);
  const expected = { root: projectRoot, extractedDir: path.join(projectRoot, 'extracted') };
  const extractionPath = path.resolve(String(project.extractionPath || ''));
  if (extractionPath !== path.resolve(expected.extractedDir) || !isInside(expected.root, extractionPath)) {
    throw new Error('Project storage path failed security validation.');
  }

  const rootStat = await fsp.lstat(expected.root);
  const extractedStat = await fsp.lstat(extractionPath);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || !extractedStat.isDirectory() || extractedStat.isSymbolicLink()) {
    throw new Error('Project folder is not available for export.');
  }

  const [realUploadRoot, realProjectRoot, realExtraction] = await Promise.all([
    fsp.realpath(config.UPLOAD_ROOT),
    fsp.realpath(expected.root),
    fsp.realpath(extractionPath),
  ]);
  if (!isInside(realUploadRoot, realProjectRoot) || !isInside(realProjectRoot, realExtraction)) {
    throw new Error('Project storage path failed security validation.');
  }

  const files = await collectProjectFiles(extractionPath);
  if (!files.length) throw new Error('This project has no files to export.');

  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'codesweep-export-'));
  const archivePath = path.join(tempDir, `${crypto.randomUUID()}.zip`);
  try {
    await runZip(archivePath, extractionPath, files);
    return {
      archivePath,
      filename: `${sanitizeFilename(project.name, 'project')}-modified.zip`,
      cleanup: () => fsp.rm(tempDir, { recursive: true, force: true }),
    };
  } catch (error) {
    await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}

module.exports = { createProjectExport, collectProjectFiles };
