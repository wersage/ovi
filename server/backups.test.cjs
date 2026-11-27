const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createBackups } = require('./backups.cjs');
const { createStore } = require('./store.cjs');
const { createAuth } = require('./auth.cjs');

// Read the standard central directory independently of the ZIP writer and check each extracted file's CRC.
function unzip(bytes) {
  const end = bytes.lastIndexOf(Buffer.from('504b0506', 'hex'));
  assert.ok(end >= 0, 'the ZIP has an end-of-central-directory record');
  let offset = bytes.readUInt32LE(end + 16);
  const files = new Map();
  for (let i = 0; i < bytes.readUInt16LE(end + 10); i++) {
    assert.equal(bytes.readUInt32LE(offset), 0x02014b50);
    const method = bytes.readUInt16LE(offset + 10);
    const compressedSize = bytes.readUInt32LE(offset + 20);
    const size = bytes.readUInt32LE(offset + 24);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const name = bytes.subarray(offset + 46, offset + 46 + nameLength).toString();
    const local = bytes.readUInt32LE(offset + 42);
    assert.equal(bytes.readUInt32LE(local), 0x04034b50);
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const data = bytes.subarray(start, start + compressedSize);
    const content = method === 0 ? data : zlib.inflateRawSync(data);
    assert.equal(content.length, size, name);
    assert.equal(zlib.crc32(content) >>> 0, bytes.readUInt32LE(offset + 16), name);
    assert.ok(!name.startsWith('/') && !name.split('/').includes('..'));
    files.set(name, content);
    offset += 46 + nameLength + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
  }
  return files;
}
function fixture(dir) {
  const dataDir = path.join(dir, 'data');
  fs.mkdirSync(path.join(dataDir, 'uploads', '.variants'), { recursive: true });
  const name = '11111111-1111-4111-8111-111111111111.png';
  const draft = { title: 'Исходный черновик', slug: 'backup-project', category: '', description: '', cover: '/media/' + name, blocks: [] };
  const data = { projects: [{ id: '22222222-2222-4222-8222-222222222222', revision: 5, draft, published: { ...draft, title: 'Опубликовано' }, scheduled: { at: '2099-01-01T00:00:00Z', content: { ...draft, title: 'Отложено' } } }] };
  const json = Buffer.from(JSON.stringify(data));
  fs.writeFileSync(path.join(dataDir, 'portfolio.json'), json);
  fs.writeFileSync(path.join(dataDir, 'portfolio.json.bak'), json);
  fs.writeFileSync(path.join(dataDir, 'portfolio.before-tags.json'), json);
  fs.writeFileSync(path.join(dataDir, 'portfolio.json.tmp'), 'unfinished');
  fs.writeFileSync(path.join(dataDir, 'uploads', name), crypto.randomBytes(256 * 1024));
  fs.writeFileSync(path.join(dataDir, 'uploads', '.variants', 'cache.png'), 'cached copy');
  const salt = 'ab'.repeat(16);
  fs.writeFileSync(path.join(dataDir, 'auth.json'), JSON.stringify({ version: 1, username: 'backup-user', salt, hash: crypto.scryptSync('private-test-password', salt, 64).toString('hex') }));
  return { dataDir, name, json, data };
}

test('ZIP captures a consistent snapshot, restores projects and access, and omits cache and other backups', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ovi-backup-test-'));
  try {
    const { dataDir, name, json, data } = fixture(dir);
    const manager = createBackups({ dataDir, read: () => data });
    assert.deepEqual(manager.list().items, []);
    fs.mkdirSync(path.join(dataDir, 'backups'));
    fs.writeFileSync(path.join(dataDir, 'backups', 'old.zip'), 'old archive');
    const job = manager.start();
    assert.equal(manager.list().creating, true);
    assert.equal(manager.list().items.length, 0, 'unfinished archives stay hidden');
    assert.throws(() => manager.start(), { status: 409 });
    fs.writeFileSync(path.join(dataDir, 'portfolio.json'), JSON.stringify({ projects: [] }));
    await job.finished;
    const status = manager.list();
    assert.equal(status.creating, false);
    assert.equal(status.error, '');
    assert.equal(status.items.length, 1);
    assert.ok(Number.isFinite(Date.parse(status.items[0].createdAt)));
    const files = unzip(fs.readFileSync(path.join(dataDir, 'backups', job.id)));
    assert.deepEqual([...files.keys()].sort(), ['RESTORE.txt', 'manifest.json', 'data/auth.json', 'data/portfolio.json', 'data/portfolio.json.bak', 'data/portfolio.before-tags.json', 'data/uploads/' + name].sort());
    assert.deepEqual(files.get('data/portfolio.json'), json, 'later edits do not enter an already started snapshot');
    assert.deepEqual(files.get('data/uploads/' + name), fs.readFileSync(path.join(dataDir, 'uploads', name)));
    assert.equal(JSON.parse(files.get('manifest.json')).includesAccount, true);
    const restored = path.join(dir, 'restored');
    for (const [name, content] of files) {
      if (!name.startsWith('data/')) continue;
      const target = path.join(restored, name.slice(5));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content);
    }
    assert.deepEqual(createStore({ dataDir: restored, seedFile: '' }).read(), data);
    assert.equal(createAuth({ dataDir: restored }).configured(), true);
    assert.equal(createBackups({ dataDir, read: () => data }).list().items.length, 1, 'copies remain listed after a restart');
    assert.throws(() => manager.remove('../portfolio.json'), { status: 404 });
    manager.remove(job.id);
    assert.equal(manager.list().items.length, 0);
    assert.ok(fs.existsSync(path.join(dataDir, 'portfolio.json')), 'deleting a backup preserves project data');
    assert.throws(() => createBackups({ dataDir, read: () => data, backupDir: path.join(dataDir, 'uploads', 'backups') }));
    assert.throws(() => createBackups({ dataDir, read: () => data, staticDir: path.join(dir, 'site'), backupDir: path.join(dir, 'site', 'backups') }));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('failed creation removes its partial archive and allows another attempt', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ovi-backup-failure-test-'));
  try {
    const { dataDir, name, data } = fixture(dir);
    const manager = createBackups({ dataDir, read: () => data });
    const job = manager.start();
    fs.unlinkSync(path.join(dataDir, 'uploads', name));
    await job.finished;
    assert.equal(manager.list().creating, false);
    assert.ok(manager.list().error);
    assert.equal(manager.list().items.length, 0);
    assert.deepEqual(fs.readdirSync(path.join(dataDir, 'backups')), []);
    const second = manager.start();
    await second.finished;
    assert.equal(manager.list().error, '');
    assert.equal(manager.list().items.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('backup creation, download and deletion require authentication and protect the live data', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ovi-backup-api-test-'));
  const { dataDir } = fixture(dir);
  const base = 'http://127.0.0.1:4391';
  const server = spawn(process.execPath, [path.join(__dirname, 'cms.cjs')], {
    env: { ...process.env, CMS_DATA_DIR: dataDir, CMS_BACKUP_DIR: '', CMS_PORT: '4391', CMS_HOST: '127.0.0.1', CMS_PUBLIC_ORIGIN: '', CMS_ADMIN_USER: 'backup-test', CMS_ADMIN_PASSWORD: 'backup-test-password' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let cookie = '';
  const request = (url, method = 'GET', body, headers = {}) => fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-CMS-Request': 'portfolio-editor', Cookie: cookie, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  try {
    await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw new Error('CMS failed to start'); })]);
    const file = '/api/admin/backups/ovi-backup-20260101-000000000-12345678.zip';
    for (const [url, method] of [['/api/admin/backups', 'GET'], ['/api/admin/backups', 'POST'], [file, 'GET'], [file, 'HEAD'], [file, 'DELETE']])
      assert.equal((await request(url, method)).status, 401, method + ' ' + url);
    const login = await request('/api/auth/login', 'POST', { username: 'backup-test', password: 'backup-test-password' });
    cookie = login.headers.get('set-cookie').split(';')[0];
    assert.equal((await request('/api/admin/backups', 'POST', {}, { Origin: 'https://outside.example' })).status, 403);
    const created = await request('/api/admin/backups', 'POST', {});
    assert.equal(created.status, 202);
    const { id } = await created.json();
    let status;
    for (let attempt = 0; attempt < 50; attempt++) {
      status = await (await request('/api/admin/backups')).json();
      if (!status.creating) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.equal(status.items[0].id, id);
    const head = await request('/api/admin/backups/' + id, 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-type'), 'application/zip');
    assert.match(head.headers.get('cache-control'), /no-store/);
    assert.match(head.headers.get('content-disposition'), /attachment/);
    const download = await request('/api/admin/backups/' + id);
    const bytes = Buffer.from(await download.arrayBuffer());
    assert.equal(bytes.length, Number(head.headers.get('content-length')));
    assert.ok(unzip(bytes).has('data/portfolio.json'));
    assert.equal((await request('/api/admin/backups/%2e%2e%2fportfolio.json', 'DELETE')).status, 404);
    assert.equal((await request('/api/admin/backups/' + id, 'DELETE')).status, 200);
    assert.equal((await (await request('/api/admin/backups')).json()).items.length, 0);
    assert.ok(fs.existsSync(path.join(dataDir, 'portfolio.json')));
  } finally {
    if (server.exitCode === null) { server.kill(); await once(server, 'exit'); }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('creation reports insufficient disk space before writing an archive', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ovi-backup-space-test-'));
  try {
    const { dataDir, data } = fixture(dir);
    const manager = createBackups({ dataDir, read: () => data });
    const disk = t.mock.method(fs, 'statfsSync', () => ({ bavail: 0, bsize: 4096 }));
    assert.throws(() => manager.start(), { status: 507 });
    assert.equal(manager.list().creating, false);
    assert.deepEqual(fs.readdirSync(path.join(dataDir, 'backups')), []);
    disk.mock.restore();
    const stale = 'ovi-backup-20260101-000000000-12345678.zip.tmp';
    fs.writeFileSync(path.join(dataDir, 'backups', stale), 'incomplete');
    const job = manager.start();
    await job.finished;
    assert.equal(manager.list().items.length, 1);
    assert.ok(!fs.existsSync(path.join(dataDir, 'backups', stale)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
