const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const config = require('../config');
const { createProjectExport } = require('../services/exportService');

const execFileAsync = promisify(execFile);

async function makeProject(id, name = 'demo-project') {
  const root = path.join(config.UPLOAD_ROOT, 'projects', id);
  const paths = { root, extractedDir: path.join(root, 'extracted') };
  await fs.mkdir(paths.extractedDir, { recursive: true });
  await fs.mkdir(path.join(paths.extractedDir, 'src'), { recursive: true });
  await fs.writeFile(path.join(paths.extractedDir, 'src', 'hello world.js'), 'console.log("updated");');
  await fs.mkdir(path.join(paths.extractedDir, '.git', 'objects'), { recursive: true });
  await fs.writeFile(path.join(paths.extractedDir, '.git', 'objects', 'ignored'), 'git metadata');
  return { id, name, extractionPath: paths.extractedDir, root: paths.root };
}

test('exports the current extracted project and excludes .git metadata', async () => {
  const id = `export-test-${Date.now()}`;
  const project = await makeProject(id);
  let exported;
  try {
    exported = await createProjectExport(project);
    const { stdout } = await execFileAsync('unzip', ['-l', exported.archivePath]);
    assert.match(stdout, /src\/hello world\.js/);
    assert.doesNotMatch(stdout, /\.git/);
    assert.equal(exported.filename, 'demo-project-modified.zip');
  } finally {
    if (exported) await exported.cleanup();
    await fs.rm(project.root, { recursive: true, force: true });
  }
});

test('refuses to export a project containing symbolic links', async () => {
  const id = `export-symlink-${Date.now()}`;
  const project = await makeProject(id);
  try {
    await fs.symlink('/etc/passwd', path.join(project.extractionPath, 'outside-link'));
    await assert.rejects(() => createProjectExport(project), /symbolic link/i);
  } finally {
    await fs.rm(project.root, { recursive: true, force: true });
  }
});
