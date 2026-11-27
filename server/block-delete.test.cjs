const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

test('deleting a block persists across all snapshots without publishing other edits', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-block-delete-test-'));
  const id = '22222222-2222-4222-8222-222222222222';
  const published = {
    title: 'Published title',
    slug: 'block-delete-test',
    category: '',
    description: '',
    cover: 'assets/cover.png',
    blocks: [
      { id: 'remove-me', type: 'project-roadmap-showcase', fields: { title: 'Удаляемые этапы' } },
      { id: 'keep-me', type: 'heading', fields: { title: 'Published heading' } }
    ]
  };
  const draft = structuredClone(published);
  draft.title = 'Unpublished draft';
  draft.blocks[1].fields.title = 'Draft heading';
  const scheduled = structuredClone(published);
  scheduled.title = 'Scheduled title';
  scheduled.blocks[1].fields.title = 'Scheduled heading';
  const initial = {
    id,
    revision: 1,
    draft,
    published,
    scheduled: { at: new Date(Date.now() + 3600000).toISOString(), content: scheduled }
  };
  fs.writeFileSync(path.join(dir, 'portfolio.json'), JSON.stringify({ projects: [initial] }));
  let server;
  let sessionCookie = '';
  const fetch = (url, options = {}) => globalThis.fetch(url, {
    ...options, headers: { ...options.headers, Cookie: sessionCookie }
  });
  const start = async () => {
    server = spawn(process.execPath, [path.join(__dirname, 'cms.cjs')], {
      env: { ...process.env, CMS_DATA_DIR: dir, CMS_PORT: '4398', CMS_ADMIN_USER: 'editor-test', CMS_ADMIN_PASSWORD: 'editor-test-password' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => {
        throw new Error('CMS failed to start');
      })
    ]);
    const login = await fetch('http://127.0.0.1:4398/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CMS-Request': 'portfolio-editor' },
      body: JSON.stringify({ username: 'editor-test', password: 'editor-test-password' })
    });
    assert.equal(login.status, 200);
    sessionCookie = login.headers.get('set-cookie').split(';')[0];
  };
  const stop = async () => {
    if (server?.exitCode === null) {
      server.kill();
      await once(server, 'exit');
    }
  };
  const request = async (url, method = 'GET', body) => {
    const response = await fetch('http://127.0.0.1:4398' + url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-CMS-Request': 'portfolio-editor' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, data: await response.json() };
  };
  const endpoint = '/api/admin/projects/' + id + '/blocks/';
  try {
    await start();
    assert.equal((await request(endpoint + 'remove-me', 'DELETE', { revision: 0 })).status, 409);
    assert.equal((await request(endpoint + 'unknown', 'DELETE', { revision: 1 })).status, 404);
    assert.equal((await request(endpoint + '%E0%A4', 'DELETE', { revision: 1 })).status, 400);
    const unauthorized = await fetch('http://127.0.0.1:4398' + endpoint + 'remove-me', {
      method: 'DELETE',
      body: JSON.stringify({ revision: 1 })
    });
    assert.equal(unauthorized.status, 403);
    assert.equal((await request('/api/projects/block-delete-test')).data.blocks.length, 2);

    const result = await request(endpoint + 'remove-me', 'DELETE', { revision: 1 });
    assert.equal(result.status, 200);
    let record = result.data;
    assert.equal(record.revision, 2);
    for (const key of ['draft', 'published'])
      assert.deepEqual(record[key], { ...initial[key], blocks: [initial[key].blocks[1]] });
    assert.deepEqual(record.scheduled, {
      ...initial.scheduled,
      content: { ...scheduled, blocks: [scheduled.blocks[1]] }
    });
    assert.equal(
      (await request('/api/projects/block-delete-test')).data.blocks[0].fields.title,
      'Published heading'
    );
    assert.equal(
      (await request(endpoint + 'keep-me', 'DELETE', { revision: 1 })).status,
      409,
      'a stale editor cannot delete another block'
    );
    await stop();
    await start();
    record = (await request('/api/admin/projects')).data[0];
    assert.equal(record.draft.blocks.length, 1, 'deletion survives a restart in the draft');
    assert.equal(record.published.blocks.length, 1, 'deletion survives a restart on the website');
    assert.equal(record.scheduled.content.blocks.length, 1, 'scheduled publication cannot restore the block');

    await stop();
    record.scheduled.at = new Date(Date.now() - 1000).toISOString();
    fs.writeFileSync(path.join(dir, 'portfolio.json'), JSON.stringify({ projects: [record] }));
    await start();
    const live = (await request('/api/projects/block-delete-test')).data;
    assert.equal(live.title, 'Scheduled title');
    assert.deepEqual(
      live.blocks.map(block => block.id),
      ['keep-me']
    );
    record = (await request('/api/admin/projects')).data[0];
    assert.equal(record.draft.title, 'Unpublished draft');
    const empty = await request(endpoint + 'keep-me', 'DELETE', { revision: record.revision });
    assert.equal(empty.status, 200);
    assert.equal(empty.data.draft.blocks.length, 0);
    assert.equal(empty.data.published.blocks.length, 0);
    assert.equal(
      (await request('/api/projects/block-delete-test')).status,
      200,
      'removing the last block keeps the project'
    );
  } finally {
    await stop();
    if (
      path.dirname(path.resolve(dir)) === path.resolve(os.tmpdir()) &&
      path.basename(dir).startsWith('portfolio-block-delete-test-')
    )
      fs.rmSync(dir, { recursive: true, force: true });
  }
});
