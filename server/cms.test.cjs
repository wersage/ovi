const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

test('CMS persists drafts, isolates publications, validates input and protects writes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-cms-test-'));
  let server;
  let sessionCookie = '';
  const fetch = (url, options = {}) => globalThis.fetch(url, {
    ...options, headers: { ...options.headers, Cookie: sessionCookie }
  });
  const start = async () => {
    server = spawn(process.execPath, [path.join(__dirname, 'cms.cjs')], {
      env: { ...process.env, CMS_DATA_DIR: dir, CMS_PORT: '4399', CMS_ADMIN_USER: 'editor-test', CMS_ADMIN_PASSWORD: 'editor-test-password' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => {
        throw new Error('CMS failed to start');
      })
    ]);
    const login = await fetch('http://127.0.0.1:4399/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CMS-Request': 'portfolio-editor' },
      body: JSON.stringify({ username: 'editor-test', password: 'editor-test-password' })
    });
    assert.equal(login.status, 200);
    sessionCookie = login.headers.get('set-cookie').split(';')[0];
  };
  const stop = async () => {
    if (server.exitCode === null) {
      server.kill();
      await once(server, 'exit');
    }
  };
  const request = async (url, method = 'GET', body, headers = {}) => {
    const response = await fetch('http://127.0.0.1:4399' + url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-CMS-Request': 'portfolio-editor', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, data: await response.json() };
  };
  try {
    await start();
    assert.equal((await request('/api/projects')).data.length, 1);
    let created = await request('/api/admin/projects', 'POST', {});
    assert.equal(created.status, 201);
    let record = created.data;
    assert.equal((await request('/api/projects')).data.length, 1, 'new drafts remain private');
    const headingFields = { title: 'Тест', white: 'true', 'divider-before': '0', 'divider-after': '48' };
    record.draft.title = 'Тестовый проект';
    record.draft.slug = 'test-project';
    record.draft.cover = 'assets/pages/corporate-reporting/images/hero-devices.png';
    record.draft.blocks = [{ id: 'test-heading', type: 'heading', fields: headingFields }];
    record.draft.blocks.push({
      id: 'test-results',
      type: 'results-section',
      fields: {
        title: 'Результат',
        'item-1': 'Первый',
        'item-2': 'Второй',
        'item-4': 'Добавленный результат',
        'item-4-icon': 'assets/shared/icons/diamond-01.svg',
        'description-enabled': 'true',
        description: 'Продолжаем сотрудничество.'
      }
    });
    const textImageFields = {
      title: 'Текст и изображение',
      description: 'Описание раздела',
      body: 'Текст рядом с картинкой',
      'body-rich': JSON.stringify({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Текст рядом с картинкой', marks: [{ type: 'bold' }] }]
          }
        ]
      }),
      'image-src': 'assets/shared.png',
      'image-alt': 'Пример',
      'image-position': 'left',
      note: 'Заметка',
      'divider-content': '4',
      'divider-columns': '80',
      'divider-columns-white': 'true'
    };
    textImageFields['divider-before'] = '0';
    textImageFields['divider-after'] = '64';
    textImageFields['divider-copy-columns'] = '0';
    textImageFields['divider-image-note'] = '0';
    textImageFields['column-layouts'] = JSON.stringify({
      desktop: { columns: { frameWidth: 1105, edges: [93, 430, 510, 1012] } }
    });
    textImageFields['element-positions'] = JSON.stringify({
      desktop: { title: { x: 80, y: -24, width: 360, referenceWidth: 519 }, body: { x: 0, y: 32 } },
      phone: { title: { x: 0, y: 8, width: 240, referenceWidth: 335 } }
    });
    record.draft.blocks.push({ id: 'test-text-image', type: 'text-image-section', fields: textImageFields });
    record.draft.blocks.push({ id: 'test-spacer', type: 'spacer', fields: { height: '4', white: 'true' } });
    const briefFields = {
      'goal-title': 'Цель проекта:',
      goal: 'Сохранить разделители',
      'task-title': 'Задача:',
      task: 'Проверить публикацию',
      'divider-before': '96',
      'divider-after': '0',
      'divider-columns': '0',
      'divider-goal-text': '16',
      'divider-task-text': '4'
    };
    record.draft.blocks.push({ id: 'test-brief', type: 'project-brief', fields: briefFields });
    const featureFields = {
      title: 'Заголовок',
      description: 'Описание',
      'divider-before': '96',
      'divider-after': '0',
      'divider-copy-columns': '0'
    };
    record.draft.blocks.push({ id: 'test-feature', type: 'heading-description', fields: featureFields });
    const leadFields = {
      first: 'Основной текст',
      second: 'Дополнительный текст',
      'text-layout': 'horizontal',
      'divider-before': '0',
      'divider-after': '48',
      'divider-paragraphs': '96'
    };
    leadFields['column-layouts'] = JSON.stringify({
      desktop: { paragraphs: { frameWidth: 1062, edges: [480, 576] } }
    });
    record.draft.blocks.push({ id: 'test-lead', type: 'project-lead', fields: leadFields });
    const edgeFields = {
      'image-src': 'assets/shared.png',
      note: 'Заметка к изображению',
      white: 'true',
      'note-layout': 'horizontal',
      'divider-before': '0',
      'divider-after': '64',
      'divider-image-note': '48',
      'column-layouts': JSON.stringify({ desktop: { 'image-note': { frameWidth: 1105, edges: [500, 548] } } })
    };
    record.draft.blocks.push({ id: 'test-edge', type: 'edge-visual', fields: edgeFields });
    const imageBlockFields = {
      'image-src': 'assets/shared.png',
      'image-alt': 'Самостоятельное изображение',
      'image-fit': 'contain',
      'element-positions': JSON.stringify({
        desktop: { 'image-src': { x: 80, y: 0, width: 500, height: 240 } },
        phone: { 'image-src': { x: 0, y: 0, height: 120 } }
      })
    };
    Object.assign(imageBlockFields, {
      'image-radius': '32',
      'image-border-width': '2',
      'image-border-color': '#B8CCD1'
    });
    imageBlockFields['row-parent'] = 'test-text-block';
    imageBlockFields['row-order'] = '1';
    const textBlockFields = {
      body: 'Отдельный текст',
      'body-rich': JSON.stringify({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Отдельный текст', marks: [{ type: 'bold' }] }]
          }
        ]
      }),
      'body-style': 'h3'
    };
    record.draft.blocks.push(
      { id: 'test-image-block', type: 'image-block', fields: imageBlockFields },
      { id: 'test-text-block', type: 'text-block', fields: textBlockFields }
    );
    let result = await request('/api/admin/projects/' + record.id, 'PUT', {
      revision: record.revision,
      draft: record.draft,
      action: 'publish'
    });
    assert.equal(result.status, 200);
    record = result.data;
    assert.equal((await request('/api/projects/test-project')).data.title, 'Тестовый проект');
    assert.equal(
      (await request('/api/projects/test-project')).data.blocks[1].fields['item-4'],
      'Добавленный результат'
    );
    record.draft.title = 'Неопубликованное изменение';
    result = await request('/api/admin/projects/' + record.id, 'PUT', {
      revision: record.revision,
      draft: record.draft,
      action: 'save'
    });
    assert.equal(result.status, 200);
    record = result.data;
    assert.equal(
      (await request('/api/projects/test-project')).data.title,
      'Тестовый проект',
      'saving does not change public content'
    );
    for (const size of [4, 8, 16, 24, 32, 48, 64, 96, 128]) {
      record.draft.blocks.find(b => b.id === 'test-spacer').fields.height = String(size);
      const saved = await request('/api/admin/projects/' + record.id, 'PUT', {
        revision: record.revision,
        draft: record.draft,
        action: 'save'
      });
      assert.equal(saved.status, 200, 'preset ' + size + ' persists');
      record = saved.data;
    }
    assert.equal(
      (
        await request('/api/admin/projects/' + record.id, 'PUT', {
          revision: 1,
          draft: record.draft,
          action: 'save'
        })
      ).status,
      409
    );
    const invalid = structuredClone(record.draft);
    invalid.slug = '../unsafe';
    assert.equal(
      (
        await request('/api/admin/projects/' + record.id, 'PUT', {
          revision: record.revision,
          draft: invalid,
          action: 'save'
        })
      ).status,
      400
    );
    const invalidSpacer = structuredClone(record.draft);
    invalidSpacer.blocks.find(block => block.id === 'test-spacer').fields.height = '900';
    assert.equal(
      (
        await request('/api/admin/projects/' + record.id, 'PUT', {
          revision: record.revision,
          draft: invalidSpacer,
          action: 'save'
        })
      ).status,
      400,
      'spacer height is bounded'
    );
    invalidSpacer.blocks.find(b => b.id === 'test-spacer').fields.height = '3';
    assert.equal(
      (
        await request('/api/admin/projects/' + record.id, 'PUT', {
          revision: record.revision,
          draft: invalidSpacer,
          action: 'save'
        })
      ).status,
      400,
      'sizes below 4px are rejected'
    );
    const invalidDivider = structuredClone(record.draft);
    invalidDivider.blocks.find(block => block.id === 'test-text-image').fields['divider-columns'] = '900';
    assert.equal(
      (
        await request('/api/admin/projects/' + record.id, 'PUT', {
          revision: record.revision,
          draft: invalidDivider,
          action: 'save'
        })
      ).status,
      400,
      'internal divider size is bounded'
    );
    for (const [key, value] of [
      ['image-radius', '241'],
      ['image-border-width', '21'],
      ['image-border-color', 'red']
    ]) {
      const invalidImage = structuredClone(record.draft);
      invalidImage.blocks.find(block => block.id === 'test-image-block').fields[key] = value;
      assert.equal(
        (
          await request('/api/admin/projects/' + record.id, 'PUT', {
            revision: record.revision,
            draft: invalidImage,
            action: 'save'
          })
        ).status,
        400,
        'invalid image appearance is rejected'
      );
    }
    invalidDivider.blocks.find(block => block.id === 'test-text-image').fields['divider-columns'] = '0';
    invalidDivider.blocks.find(block => block.id === 'test-text-image').fields['divider-unknown'] = '0';
    assert.equal(
      (
        await request('/api/admin/projects/' + record.id, 'PUT', {
          revision: record.revision,
          draft: invalidDivider,
          action: 'save'
        })
      ).status,
      400,
      'zero is only a removal marker for known managed dividers'
    );
    const invalidPosition = structuredClone(record.draft);
    invalidPosition.blocks.find(block => block.id === 'test-text-image').fields['element-positions'] =
      '{"desktop":{"title":{"x":9999,"y":0}}}';
    assert.equal(
      (
        await request('/api/admin/projects/' + record.id, 'PUT', {
          revision: record.revision,
          draft: invalidPosition,
          action: 'save'
        })
      ).status,
      400,
      'element position is validated before persistence'
    );
    const invalidColumns = structuredClone(record.draft);
    invalidColumns.blocks.find(block => block.id === 'test-text-image').fields['column-layouts'] =
      '{"desktop":{"columns":{"frameWidth":1105,"edges":[800,400]}}}';
    assert.equal(
      (
        await request('/api/admin/projects/' + record.id, 'PUT', {
          revision: record.revision,
          draft: invalidColumns,
          action: 'save'
        })
      ).status,
      400,
      'inverted divider boundaries are rejected'
    );
    const invalidWidth = structuredClone(record.draft);
    invalidWidth.blocks.find(block => block.id === 'test-text-image').fields['element-positions'] =
      '{"desktop":{"title":{"x":0,"y":0,"width":9999}}}';
    assert.equal(
      (
        await request('/api/admin/projects/' + record.id, 'PUT', {
          revision: record.revision,
          draft: invalidWidth,
          action: 'save'
        })
      ).status,
      400,
      'element width is validated before persistence'
    );
    const invalidHeight = structuredClone(record.draft);
    invalidHeight.blocks.find(block => block.id === 'test-image-block').fields['element-positions'] =
      '{"desktop":{"image-src":{"x":0,"y":0,"height":9999}}}';
    assert.equal(
      (
        await request('/api/admin/projects/' + record.id, 'PUT', {
          revision: record.revision,
          draft: invalidHeight,
          action: 'save'
        })
      ).status,
      400,
      'image height is validated before persistence'
    );
    assert.equal(
      (await request('/api/admin/projects', 'POST', {}, { Origin: 'https://untrusted.example' })).status,
      403
    );
    const noToken = await fetch('http://127.0.0.1:4399/api/admin/projects', { method: 'POST' });
    assert.equal(noToken.status, 403);
    const records = (await request('/api/admin/projects')).data;
    const ids = records.map(p => p.id).reverse();
    assert.equal((await request('/api/admin/order', 'PUT', { ids })).status, 200);
    assert.deepEqual(
      (await request('/api/admin/projects')).data.map(p => p.id),
      ids
    );
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP1sAAAAASUVORK5CYII=',
      'base64'
    );
    const upload = await fetch('http://127.0.0.1:4399/api/uploads', {
      method: 'POST',
      headers: { 'X-CMS-Request': 'portfolio-editor' },
      body: png
    });
    assert.equal(upload.status, 201);
    const image = (await upload.json()).url;
    assert.equal((await fetch('http://127.0.0.1:4399' + image)).status, 200);
    const invalidUpload = await fetch('http://127.0.0.1:4399/api/uploads', {
      method: 'POST',
      headers: { 'X-CMS-Request': 'portfolio-editor' },
      body: '<script>alert(1)</script>'
    });
    assert.equal(invalidUpload.status, 400);
    const iconUpload = await fetch('http://127.0.0.1:4399/api/uploads/icons', {
      method: 'POST',
      headers: { 'X-CMS-Request': 'portfolio-editor' },
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M4 4h24v24H4z" fill="#789"/></svg>'
    });
    assert.equal(iconUpload.status, 201);
    const icon = (await iconUpload.json()).url;
    const iconResponse = await fetch('http://127.0.0.1:4399' + icon);
    assert.equal(iconResponse.headers.get('content-type'), 'image/svg+xml');
    assert.match(iconResponse.headers.get('content-security-policy'), /sandbox/);
    assert.match(await iconResponse.text(), /viewBox="0 0 32 32"/);
    const pngIcon = await fetch('http://127.0.0.1:4399/api/uploads/icons', {
      method: 'POST',
      headers: { 'X-CMS-Request': 'portfolio-editor' },
      body: png
    });
    assert.equal(pngIcon.status, 201);
    const unsafeIcon = await fetch('http://127.0.0.1:4399/api/uploads/icons', {
      method: 'POST',
      headers: { 'X-CMS-Request': 'portfolio-editor' },
      body: '<svg onload="alert(1)"/>'
    });
    assert.equal(unsafeIcon.status, 400);
    await stop();
    await start();
    assert.equal(
      (await request('/api/projects/test-project')).data.title,
      'Тестовый проект',
      'published project survives restart'
    );
    assert.deepEqual(
      (await request('/api/projects/test-project')).data.blocks.find(block => block.id === 'test-heading')
        .fields,
      headingFields,
      'heading divider sizes and removal survive publication and restart'
    );
    assert.equal(
      (await request('/api/admin/projects')).data.find(p => p.id === record.id).draft.title,
      'Неопубликованное изменение',
      'draft survives restart'
    );
    assert.equal((await fetch('http://127.0.0.1:4399' + image)).status, 200, 'upload survives restart');
    assert.equal((await fetch('http://127.0.0.1:4399' + icon)).status, 200, 'SVG icon survives restart');
    const savedResults = (await request('/api/projects/test-project')).data.blocks[1].fields;
    assert.equal(savedResults['item-4-icon'], 'assets/shared/icons/diamond-01.svg');
    assert.equal(savedResults['description-enabled'], 'true');
    assert.equal(savedResults.description, 'Продолжаем сотрудничество.');
    assert.deepEqual(
      (await request('/api/projects/test-project')).data.blocks.find(block => block.id === 'test-text-image')
        .fields,
      textImageFields,
      'new text/image block and rich text survive publication and restart'
    );
    assert.deepEqual(
      (await request('/api/projects/test-project')).data.blocks.find(block => block.id === 'test-spacer')
        .fields,
      { height: '4', white: 'true' },
      'spacer height and background survive publication and restart'
    );
    assert.deepEqual(
      (await request('/api/projects/test-project')).data.blocks.find(block => block.id === 'test-brief')
        .fields,
      briefFields,
      'brief divider sizes and removed gaps survive publication and restart'
    );
    assert.deepEqual(
      (await request('/api/projects/test-project')).data.blocks.find(block => block.id === 'test-feature')
        .fields,
      featureFields,
      'feature dividers, removed gaps and per-image notes survive publication and restart'
    );
    assert.deepEqual(
      (await request('/api/projects/test-project')).data.blocks.find(block => block.id === 'test-lead')
        .fields,
      leadFields,
      'intro dividers and horizontal layout survive publication and restart'
    );
    assert.deepEqual(
      (await request('/api/projects/test-project')).data.blocks.find(block => block.id === 'test-edge')
        .fields,
      edgeFields,
      'full-width image spacing, white background and divider edges survive publication and restart'
    );
    assert.deepEqual(
      (await request('/api/projects/test-project')).data.blocks.find(block => block.id === 'test-image-block')
        .fields,
      imageBlockFields,
      'standalone image dimensions and positions survive publication and restart'
    );
    assert.deepEqual(
      (await request('/api/projects/test-project')).data.blocks.find(block => block.id === 'test-text-block')
        .fields,
      textBlockFields,
      'standalone rich text survives publication and restart'
    );

    assert.equal(
      (
        await request('/api/admin/projects/' + record.id, 'PUT', {
          revision: record.revision,
          draft: record.draft,
          action: 'schedule',
          publishAt: 'invalid'
        })
      ).status,
      400
    );
    result = await request('/api/admin/projects/' + record.id, 'PUT', {
      revision: record.revision,
      draft: record.draft,
      action: 'schedule',
      publishAt: new Date(Date.now() + 3600000).toISOString()
    });
    assert.equal(result.status, 200);
    record = result.data;
    assert.ok(record.scheduled);
    assert.equal(
      (await request('/api/projects/test-project')).data.title,
      'Тестовый проект',
      'scheduled edits remain hidden'
    );
    result = await request('/api/admin/projects/' + record.id, 'PUT', {
      revision: record.revision,
      draft: record.draft,
      action: 'cancelSchedule'
    });
    record = result.data;
    assert.equal(record.scheduled, null);
    result = await request('/api/admin/projects/' + record.id, 'PUT', {
      revision: record.revision,
      draft: record.draft,
      action: 'schedule',
      publishAt: new Date(Date.now() + 3600000).toISOString()
    });
    record = result.data;
    const scheduledTitle = record.draft.title;
    record.draft.title = 'Later draft';
    result = await request('/api/admin/projects/' + record.id, 'PUT', {
      revision: record.revision,
      draft: record.draft,
      action: 'save'
    });
    record = result.data;
    assert.equal(
      record.scheduled.content.title,
      scheduledTitle,
      'draft edits do not change scheduled snapshot'
    );
    await stop();
    const stored = JSON.parse(fs.readFileSync(path.join(dir, 'portfolio.json'), 'utf8'));
    stored.projects.find(p => p.id === record.id).scheduled.at = new Date(Date.now() - 1000).toISOString();
    fs.writeFileSync(path.join(dir, 'portfolio.json'), JSON.stringify(stored));
    await start();
    assert.equal(
      (await request('/api/projects/test-project')).data.title,
      scheduledTitle,
      'overdue schedule publishes after restart'
    );
    record = (await request('/api/admin/projects')).data.find(p => p.id === record.id);
    assert.equal(record.scheduled, null);
    assert.equal(record.draft.title, 'Later draft');
    result = await request('/api/admin/projects/' + record.id, 'PUT', {
      revision: record.revision,
      draft: record.draft,
      action: 'unpublish'
    });
    assert.equal(result.status, 200);
    record = result.data;
    assert.equal((await request('/api/projects/test-project')).status, 404);
    assert.equal(
      (await request('/api/admin/projects/' + record.id, 'DELETE', { revision: record.revision })).status,
      200
    );
    assert.equal((await request('/api/admin/projects')).data.length, 1);
    assert.ok(fs.existsSync(path.join(dir, 'portfolio.json.bak')));
  } finally {
    if (server) await stop();
    if (
      path.resolve(dir).startsWith(path.resolve(os.tmpdir()) + path.sep) &&
      path.basename(dir).startsWith('portfolio-cms-test-')
    )
      fs.rmSync(dir, { recursive: true, force: true });
  }
});
