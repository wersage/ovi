const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

test('a scheduled project is published at its time while the server runs, without polling', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-schedule-test-'));
  const content = title => ({
    title,
    slug: 'scheduled-test',
    category: '',
    description: '',
    cover: 'assets/shared.png',
    blocks: [{ id: 'b', type: 'heading', fields: { title: 'Заголовок' } }]
  });
  const dueIn = Date.now() + 1500;
  const record = {
    id: '44444444-4444-4444-8444-444444444444',
    revision: 1,
    draft: content('Draft'),
    published: null,
    scheduled: { at: new Date(dueIn).toISOString(), content: content('Scheduled') }
  };
  fs.writeFileSync(path.join(dir, 'portfolio.json'), JSON.stringify({ projects: [record] }));
  const server = spawn(process.execPath, [path.join(__dirname, 'cms.cjs')], {
    env: { ...process.env, CMS_DATA_DIR: dir, CMS_PORT: '4396' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const get = async url => {
    const response = await fetch('http://127.0.0.1:4396' + url);
    return { status: response.status, data: await response.json() };
  };
  try {
    await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => {
        throw new Error('CMS failed to start');
      })
    ]);
    assert.equal((await get('/api/projects')).data.length, 0, 'nothing is public before the time');
    await sleep(Math.max(0, dueIn - Date.now()) + 600);
    // The file changed without any request having touched the server since startup.
    const stored = JSON.parse(fs.readFileSync(path.join(dir, 'portfolio.json'), 'utf8')).projects[0];
    assert.equal(stored.published?.title, 'Scheduled');
    assert.equal(stored.scheduled, null);
    assert.equal(stored.revision, 2);
    assert.equal((await get('/api/projects/scheduled-test')).data.title, 'Scheduled');
  } finally {
    if (server.exitCode === null) {
      server.kill();
      await once(server, 'exit');
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a project that came due while the server was off is published at startup', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-schedule-test-'));
  const page = {
    title: 'Late',
    slug: 'late-test',
    category: '',
    description: '',
    cover: 'assets/shared.png',
    blocks: [{ id: 'b', type: 'heading', fields: { title: 'Заголовок' } }]
  };
  const record = {
    id: '55555555-5555-4555-8555-555555555555',
    revision: 1,
    draft: page,
    published: null,
    scheduled: { at: new Date(Date.now() - 60000).toISOString(), content: page }
  };
  fs.writeFileSync(path.join(dir, 'portfolio.json'), JSON.stringify({ projects: [record] }));
  const server = spawn(process.execPath, [path.join(__dirname, 'cms.cjs')], {
    env: { ...process.env, CMS_DATA_DIR: dir, CMS_PORT: '4395' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try {
    await once(server.stdout, 'data');
    const stored = JSON.parse(fs.readFileSync(path.join(dir, 'portfolio.json'), 'utf8')).projects[0];
    assert.equal(stored.published?.slug, 'late-test');
    assert.equal(stored.scheduled, null);
  } finally {
    server.kill();
    await once(server, 'exit');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
