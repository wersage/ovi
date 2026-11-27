const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

test('removing an image persists without removing the block or changing other content', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-image-delete-test-'));
  const id = '33333333-3333-4333-8333-333333333333';
  const published = {
    title: 'Published',
    slug: 'image-delete-test',
    category: '',
    description: '',
    cover: 'assets/shared.png',
    blocks: [
      {
        id: 'visual',
        type: 'edge-visual',
        fields: { 'image-src': 'assets/shared.png', 'image-alt': 'Описание изображения', white: 'true' }
      },
      {
        id: 'feature',
        type: 'image-block',
        fields: {
          'image-src': 'assets/shared.png',
          'image-alt': 'Второе изображение',
          note: 'Заметка под изображением'
        }
      }
    ]
  };
  const draft = structuredClone(published);
  draft.title = 'Draft';
  draft.blocks[0].fields['image-alt'] = 'Описание в черновике';
  const scheduled = structuredClone(published);
  scheduled.title = 'Scheduled';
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
      env: { ...process.env, CMS_DATA_DIR: dir, CMS_PORT: '4397', CMS_ADMIN_USER: 'editor-test', CMS_ADMIN_PASSWORD: 'editor-test-password' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => {
        throw new Error('CMS failed to start');
      })
    ]);
    const login = await fetch('http://127.0.0.1:4397/api/auth/login', {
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
    const response = await fetch('http://127.0.0.1:4397' + url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-CMS-Request': 'portfolio-editor' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, data: await response.json() };
  };
  const endpoint = '/api/admin/projects/' + id + '/blocks/visual/image';
  try {
    await start();
    assert.equal((await request(endpoint, 'DELETE', { revision: 0 })).status, 409);
    assert.equal(
      (await request('/api/projects/image-delete-test')).data.blocks[0].fields['image-src'],
      'assets/shared.png'
    );
    const result = await request(endpoint, 'DELETE', { revision: 1 });
    assert.equal(result.status, 200);
    assert.equal(result.data.revision, 2);
    for (const [actual, original] of [
      [result.data.draft, draft],
      [result.data.published, published],
      [result.data.scheduled.content, scheduled]
    ]) {
      const expected = structuredClone(original);
      expected.blocks[0].fields['image-src'] = '';
      assert.deepEqual(actual, expected, 'only the selected image reference changes');
    }
    assert.equal(result.data.scheduled.at, initial.scheduled.at);
    await stop();
    await start();
    const record = (await request('/api/admin/projects')).data[0];
    assert.equal(record.draft.blocks[0].fields['image-src'], '');
    assert.equal(record.scheduled.content.blocks[0].fields['image-src'], '');
    const live = (await request('/api/projects/image-delete-test')).data;
    assert.equal(live.blocks.length, 2);
    assert.equal(live.blocks[0].fields['image-src'], '');
    assert.equal(live.blocks[1].fields['image-src'], 'assets/shared.png', 'another use of the image remains');
    assert.equal(live.cover, 'assets/shared.png', 'the project cover remains');
    assert.equal(
      (
        await request('/api/admin/projects/' + id + '/blocks/missing/image', 'DELETE', {
          revision: record.revision
        })
      ).status,
      404
    );
    const featureEndpoint = '/api/admin/projects/' + id + '/blocks/feature/image';
    assert.equal(
      (await request(featureEndpoint, 'DELETE', { revision: record.revision, imageKey: 'title' })).status,
      400
    );
    assert.equal(
      (await request(endpoint, 'DELETE', { revision: record.revision, imageKey: 'image-2-src' })).status,
      400
    );
    const unsafe = structuredClone(record.draft);
    unsafe.blocks[1].fields['image-src'] = 'https://example.com/image.png';
    assert.equal(
      (
        await request('/api/admin/projects/' + id, 'PUT', {
          revision: record.revision,
          action: 'save',
          draft: unsafe
        })
      ).status,
      400
    );
    const second = await request(featureEndpoint, 'DELETE', { revision: record.revision });
    assert.equal(second.status, 200);
    for (const content of [second.data.draft, second.data.published, second.data.scheduled.content]) {
      const fields = content.blocks[1].fields;
      assert.equal(fields['image-src'], '');
      assert.equal(fields['image-alt'], 'Второе изображение');
      assert.equal(fields.note, 'Заметка под изображением');
    }
    await stop();
    await start();
    const persisted = (await request('/api/admin/projects')).data[0];
    assert.equal(persisted.draft.blocks[1].fields['image-src'], '');
    assert.equal(persisted.scheduled.content.blocks[1].fields['image-src'], '');
    assert.equal((await request('/api/projects/image-delete-test')).data.blocks[1].fields['image-src'], '');
  } finally {
    await stop();
    if (
      path.dirname(path.resolve(dir)) === path.resolve(os.tmpdir()) &&
      path.basename(dir).startsWith('portfolio-image-delete-test-')
    )
      fs.rmSync(dir, { recursive: true, force: true });
  }
});
