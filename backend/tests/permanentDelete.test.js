const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');

let tempRoot;
let uploadRoot;
let dataDir;
let projectStore;
let cleanupStore;
let service;

const projectId = 'project-test-1';
const projectRoot = () => path.join(uploadRoot, 'projects', projectId);
const trashRoot = () => path.join(uploadRoot, 'trash', projectId);

function makeRecord(id, trashPath, status = 'MOVED_TO_TRASH', size = 5) {
  return {
    cleanupId: `cleanup-${id}`,
    cleanupRecordId: id,
    projectId,
    fileId: `file-${id}`,
    originalPath: `src/${id}.txt`,
    trashPath,
    fileName: `${id}.txt`,
    fileSize: size,
    sha256: null,
    reason: 'Test cleanup',
    status,
    createdAt: new Date().toISOString(),
  };
}

async function putTrashFile(relativePath, content = 'hello') {
  const target = path.join(trashRoot(), relativePath);
  await fsp.mkdir(path.dirname(target), { recursive: true });
  await fsp.writeFile(target, content);
  return target;
}

async function resetRecords(records) {
  cleanupStore.updateRecords(projectId, () => records);
}

 test('permanent deletion removes only the Safe Trash copy and preserves historical metadata', async () => {
  const original = path.join(projectRoot(), 'src', 'one.txt');
  await fsp.mkdir(path.dirname(original), { recursive: true });
  await fsp.writeFile(original, 'original');
  const trashFile = await putTrashFile('cleanup-a/one.txt');
  const record = makeRecord('record-a', 'cleanup-a/one.txt');
  await resetRecords([record]);

  const result = await service.permanentlyDeleteFile(projectId, record.cleanupRecordId);
  assert.equal(result.success, true);
  assert.equal(result.result.status, 'PERMANENTLY_DELETED');
  assert.equal(fs.existsSync(trashFile), false);
  assert.equal(fs.readFileSync(original, 'utf8'), 'original');
  const saved = cleanupStore.listRecords(projectId)[0];
  assert.equal(saved.status, 'PERMANENTLY_DELETED');
  assert.ok(saved.permanentlyDeletedAt);
  assert.equal(saved.originalPath, record.originalPath);
  assert.equal(saved.sha256, record.sha256);
});


test('canonical IN_TRASH records can be permanently deleted', async () => {
  const file = await putTrashFile('cleanup-in-trash/canonical.txt');
  const record = makeRecord('canonical-in-trash', 'cleanup-in-trash/canonical.txt', 'IN_TRASH');
  await resetRecords([record]);
  const result = await service.permanentlyDeleteFile(projectId, record.cleanupRecordId);
  assert.equal(result.success, true);
  assert.equal(fs.existsSync(file), false);
  assert.equal(cleanupStore.listRecords(projectId)[0].status, 'PERMANENTLY_DELETED');
});

test('restored and already permanently deleted records cannot be deleted again', async () => {
  await resetRecords([
    makeRecord('restored-record', 'cleanup-b/restored.txt', 'RESTORED'),
    makeRecord('deleted-record', 'cleanup-c/deleted.txt', 'PERMANENTLY_DELETED'),
  ]);
  const restored = await service.permanentlyDeleteFile(projectId, 'restored-record');
  const deleted = await service.permanentlyDeleteFile(projectId, 'deleted-record');
  assert.equal(restored.status, 409);
  assert.equal(deleted.status, 409);
});

test('missing Safe Trash file is not marked permanently deleted', async () => {
  const record = makeRecord('missing-record', 'cleanup-missing/not-here.txt');
  await resetRecords([record]);
  const result = await service.permanentlyDeleteFile(projectId, record.cleanupRecordId);
  assert.equal(result.success, false);
  assert.equal(cleanupStore.listRecords(projectId)[0].status, 'MOVED_TO_TRASH');
});

test('path traversal record is rejected and outside file is untouched', async () => {
  const outside = path.join(uploadRoot, 'outside.txt');
  await fsp.writeFile(outside, 'keep');
  const record = makeRecord('traversal-record', '../../outside.txt');
  await resetRecords([record]);
  const result = await service.permanentlyDeleteFile(projectId, record.cleanupRecordId);
  assert.equal(result.success, false);
  assert.equal(fs.readFileSync(outside, 'utf8'), 'keep');
  assert.equal(cleanupStore.listRecords(projectId)[0].status, 'MOVED_TO_TRASH');
});

test('symbolic-link entry is rejected without deleting its target', async (t) => {
  const outside = path.join(uploadRoot, 'symlink-target.txt');
  await fsp.writeFile(outside, 'keep');
  const link = path.join(trashRoot(), 'cleanup-link', 'link.txt');
  await fsp.mkdir(path.dirname(link), { recursive: true });
  try { await fsp.symlink(outside, link); } catch (error) {
    if (error.code === 'EPERM' || error.code === 'EACCES') return t.skip('Symlinks are not permitted in this test environment.');
    throw error;
  }
  const record = makeRecord('symlink-record', 'cleanup-link/link.txt');
  await resetRecords([record]);
  const result = await service.permanentlyDeleteFile(projectId, record.cleanupRecordId);
  assert.equal(result.success, false);
  assert.equal(fs.readFileSync(outside, 'utf8'), 'keep');
  assert.equal(fs.lstatSync(link).isSymbolicLink(), true);
});

test('Empty Safe Trash supports partial success and preserves non-active history', async () => {
  const goodFile = await putTrashFile('cleanup-good/good.txt', '12345');
  const good = makeRecord('good-record', 'cleanup-good/good.txt');
  const missing = makeRecord('missing-bulk', 'cleanup-bulk/missing.txt');
  const restored = makeRecord('restored-bulk', 'cleanup-restored/restored.txt', 'RESTORED');
  const alreadyDeleted = makeRecord('deleted-bulk', 'cleanup-deleted/deleted.txt', 'PERMANENTLY_DELETED');
  await resetRecords([good, missing, restored, alreadyDeleted]);

  const result = await service.emptySafeTrash(projectId);
  assert.equal(result.totalAttempted, 2);
  assert.equal(result.totalDeleted, 1);
  assert.equal(result.totalFailed, 1);
  assert.equal(result.remainingFiles, 1);
  assert.equal(fs.existsSync(goodFile), false);
  const saved = cleanupStore.listRecords(projectId);
  assert.equal(saved.find((item) => item.cleanupRecordId === good.cleanupRecordId).status, 'PERMANENTLY_DELETED');
  assert.equal(saved.find((item) => item.cleanupRecordId === missing.cleanupRecordId).status, 'MOVED_TO_TRASH');
  assert.equal(saved.find((item) => item.cleanupRecordId === restored.cleanupRecordId).status, 'RESTORED');
  assert.equal(saved.find((item) => item.cleanupRecordId === alreadyDeleted.cleanupRecordId).status, 'PERMANENTLY_DELETED');
});

test('Empty Safe Trash when already empty returns zero counts', async () => {
  await resetRecords([makeRecord('done-record', 'cleanup-done/done.txt', 'PERMANENTLY_DELETED')]);
  const result = await service.emptySafeTrash(projectId);
  assert.equal(result.totalAttempted, 0);
  assert.equal(result.totalDeleted, 0);
  assert.equal(result.totalFailed, 0);
  assert.equal(result.remainingFiles, 0);
});

test('invalid cleanup IDs are rejected', async () => {
  const result = await service.permanentlyDeleteFile(projectId, '../invalid');
  assert.equal(result.status, 404);
});


test('permission failure does not update the cleanup status', async () => {
  const file = await putTrashFile('cleanup-permission/blocked.txt');
  const record = makeRecord('permission-record', 'cleanup-permission/blocked.txt');
  await resetRecords([record]);
  const originalUnlink = fsp.unlink;
  fsp.unlink = async () => { throw Object.assign(new Error('permission denied'), { code: 'EACCES' }); };
  try {
    const result = await service.permanentlyDeleteFile(projectId, record.cleanupRecordId);
    assert.equal(result.success, false);
    assert.equal(cleanupStore.listRecords(projectId)[0].status, 'MOVED_TO_TRASH');
    assert.equal(fs.existsSync(file), true);
  } finally {
    fsp.unlink = originalUnlink;
  }
});

test('permanently deleted records are excluded from restore selection', async () => {
  const restoreService = require('../services/restoreService');
  const record = makeRecord('not-restorable', 'cleanup-never/not-restorable.txt', 'PERMANENTLY_DELETED');
  await resetRecords([record]);
  const preview = await restoreService.previewRestore(projectId, [record.cleanupRecordId]);
  assert.equal(preview.status, 404);
});

test('cleanup history remains persisted after reloading the JSON store module', async () => {
  const record = makeRecord('restart-record', 'cleanup-restart/restart.txt', 'PERMANENTLY_DELETED');
  record.permanentlyDeletedAt = new Date().toISOString();
  await resetRecords([record]);
  const modulePath = require.resolve('../services/cleanupStore');
  delete require.cache[modulePath];
  const reloadedStore = require('../services/cleanupStore');
  assert.equal(reloadedStore.listRecords(projectId)[0].status, 'PERMANENTLY_DELETED');
});

 test.before(async () => {
  tempRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'codesweep-trash-tests-'));
  uploadRoot = path.join(tempRoot, 'uploads');
  dataDir = path.join(tempRoot, 'data');
  process.env.UPLOAD_ROOT = uploadRoot;
  process.env.DATA_DIR = dataDir;
  await fsp.mkdir(projectRoot(), { recursive: true });
  await fsp.mkdir(trashRoot(), { recursive: true });
  projectStore = require('../services/projectStore');
  cleanupStore = require('../services/cleanupStore');
  service = require('../services/permanentDeleteService');
  projectStore.createProject({ id: projectId, name: 'Trash Test Project', extractionPath: projectRoot() });
});

test.after(async () => {
  if (tempRoot) await fsp.rm(tempRoot, { recursive: true, force: true });
});
