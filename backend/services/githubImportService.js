const https = require('https');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const { assertValidZip, extractZip, removeDir, ZipValidationError } = require('./zipService');
const projectStore = require('./projectStore');
const { projectPaths } = require('./uploadService');

const MAX_REDIRECTS = 4;
const REQUEST_TIMEOUT_MS = 30000;

function parsePublicGitHubUrl(input) {
  let url;
  try { url = new URL(String(input || '').trim()); } catch { throw new Error('Enter a valid GitHub repository URL.'); }
  if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'github.com' || url.username || url.password) {
    throw new Error('Only public GitHub repository URLs from https://github.com are supported.');
  }
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length !== 2 || parts.some((part) => part === '.' || part === '..')) {
    throw new Error('Use a repository URL in this format: https://github.com/owner/repository');
  }
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repo)) {
    throw new Error('The GitHub repository URL is not valid.');
  }
  return { owner, repo };
}

function requestBuffer(urlString, maxBytes, redirects = 0) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const allowedHosts = new Set(['api.github.com', 'codeload.github.com']);
    if (url.protocol !== 'https:' || !allowedHosts.has(url.hostname)) return reject(new Error('GitHub returned an unsupported download location.'));
    const req = https.get(url, { headers: { 'User-Agent': 'CodeSweep-Repository-Importer', Accept: 'application/vnd.github+json' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
        const location = res.headers.location;
        res.resume();
        if (!location || redirects >= MAX_REDIRECTS) return reject(new Error('GitHub download redirected too many times.'));
        const next = new URL(location, url).toString();
        return requestBuffer(next, maxBytes, redirects + 1).then(resolve, reject);
      }
      if (res.statusCode === 404) { res.resume(); return reject(new Error('Repository not found or it is private. Only public repositories are supported.')); }
      if (res.statusCode < 200 || res.statusCode >= 300) { res.resume(); return reject(new Error(`GitHub request failed (HTTP ${res.statusCode}).`)); }
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total > maxBytes) {
          req.destroy(new Error('GitHub repository archive exceeds the maximum download size.'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.setTimeout(REQUEST_TIMEOUT_MS, () => req.destroy(new Error('GitHub request timed out.')));
    req.on('error', reject);
  });
}

async function importPublicRepository(repositoryUrl) {
  const { owner, repo } = parsePublicGitHubUrl(repositoryUrl);
  const metadataBuffer = await requestBuffer(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, 1024 * 1024);
  let metadata;
  try { metadata = JSON.parse(metadataBuffer.toString('utf8')); } catch { throw new Error('Could not read repository information from GitHub.'); }
  if (metadata.private) throw new Error('This repository is private. Only public repositories are supported.');
  const branch = metadata.default_branch;
  if (!branch || typeof branch !== 'string') throw new Error('Could not determine the repository default branch.');

  const archive = await requestBuffer(`https://codeload.github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zip/refs/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, config.MAX_UPLOAD_SIZE);
  const projectId = crypto.randomUUID();
  const { root, archivePath, extractedDir } = projectPaths(projectId);
  await fsp.mkdir(root, { recursive: true });
  try {
    await fsp.writeFile(archivePath, archive, { flag: 'wx' });
    await assertValidZip(archivePath);
    const extraction = await extractZip(archivePath, extractedDir, {
      maxFiles: config.MAX_EXTRACTED_FILES,
      maxTotalSize: config.MAX_EXTRACTED_SIZE,
      maxSingleFileSize: config.MAX_SINGLE_FILE_SIZE,
    });
    const project = {
      id: projectId,
      name: metadata.name || repo,
      zipFilename: `${repo}-${branch.replace(/[^A-Za-z0-9._-]/g, '-')}.zip`,
      uploadPath: archivePath,
      extractionPath: extractedDir,
      uploadedAt: new Date().toISOString(),
      status: 'READY_TO_SCAN',
      extractedFileCount: extraction.fileCount,
      extractedSizeBytes: extraction.totalBytes,
      latestScanId: null,
      importType: 'GITHUB',
      sourceReference: `https://github.com/${owner}/${repo}`,
      defaultBranch: branch,
    };
    projectStore.createProject(project);
    return project;
  } catch (err) {
    await removeDir(root);
    throw err;
  }
}

module.exports = { parsePublicGitHubUrl, importPublicRepository, ZipValidationError };
