const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateProject } = require('./validation.cjs');

const project = fields => ({
  title: 'Проект',
  slug: 'validation-test',
  category: '',
  description: '',
  cover: 'assets/shared.png',
  blocks: [{ id: 'image', type: 'image-block', fields: { 'image-src': 'assets/shared.png', ...fields } }]
});
const check = fields => validateProject(project(fields), false, { projects: [] }, 'id');

test('every corner of an image can have its own radius from 0 to 240', () => {
  const corners = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];
  for (const corner of corners) {
    assert.doesNotThrow(() => check({ ['image-radius-' + corner]: '0' }));
    assert.doesNotThrow(() => check({ ['image-radius-' + corner]: '240' }));
    assert.doesNotThrow(() => check({ ['image-radius-' + corner]: '' }), 'a cleared corner is allowed');
    for (const bad of ['241', '-1', '4.5', 'big'])
      assert.throws(() => check({ ['image-radius-' + corner]: bad }), { status: 400 });
  }
  assert.doesNotThrow(() => check({ 'image-2-radius-top-left': '12' }));
});

test('radius and border width keep their own limits', () => {
  assert.doesNotThrow(() => check({ 'image-radius': '240', 'image-border-width': '20' }));
  assert.throws(() => check({ 'image-radius': '241' }), { status: 400 });
  assert.throws(() => check({ 'image-border-width': '21' }), { status: 400 });
});

test('every side of an image border can have its own width from 0 to 20', () => {
  for (const side of ['top', 'right', 'bottom', 'left']) {
    assert.doesNotThrow(() => check({ ['image-border-width-' + side]: '0' }));
    assert.doesNotThrow(() => check({ ['image-border-width-' + side]: '20' }));
    assert.doesNotThrow(() => check({ ['image-border-width-' + side]: '' }), 'a cleared side is allowed');
    for (const bad of ['21', '-1', '1.5', 'thick'])
      assert.throws(() => check({ ['image-border-width-' + side]: bad }), { status: 400 });
  }
  assert.doesNotThrow(() => check({ 'image-3-border-width-left': '4' }));
  assert.throws(
    () => check({ 'image-radius-top-left': '241' }),
    { status: 400 },
    'corner limits are unchanged'
  );
});

test('a layer name may be up to 100 characters', () => {
  assert.doesNotThrow(() => check({ 'layer-name': 'Шапка раздела' }));
  assert.doesNotThrow(() => check({ 'layer-name': '' }), 'an empty name means "no custom name"');
  assert.doesNotThrow(() => check({ 'layer-name': 'я'.repeat(100) }));
  assert.throws(() => check({ 'layer-name': 'я'.repeat(101) }), { status: 400 });
});

test('a tablet or phone picture must be a stored image path', () => {
  for (const key of ['image-tablet-src', 'image-phone-src']) {
    assert.doesNotThrow(() => check({ [key]: '/media/0a1b2c3d-0000-4000-8000-000000000000.png' }));
    assert.throws(() => check({ [key]: 'https://example.com/a.png' }), { status: 400 });
  }
});

test('the heights of a spacer for a tablet and a phone are 4 to 600 px or empty', () => {
  const spacer = fields => ({
    ...project({}),
    blocks: [{ id: 'space', type: 'spacer', fields: { height: '48', ...fields } }]
  });
  const run = fields => validateProject(spacer(fields), false, { projects: [] }, 'id');
  for (const key of ['height-laptop', 'height-tablet', 'height-phone']) {
    assert.doesNotThrow(() => run({ [key]: '24' }));
    assert.doesNotThrow(() => run({ [key]: '' }));
    for (const bad of ['3', '601', '4.5', 'big', '-1']) assert.throws(() => run({ [key]: bad }), { status: 400 });
  }
});

test('the corner radius of the cover is set for each width, 0 to 240 px or empty', () => {
  const cover = fields => ({
    ...project({}),
    blocks: [{ id: 'hero', type: 'hero-banner', fields: { title: 'Обложка', 'image-src': 'assets/shared.png', ...fields } }]
  });
  const run = fields => validateProject(cover(fields), false, { projects: [] }, 'id');
  for (const key of ['hero-radius', 'hero-radius-laptop', 'hero-radius-tablet', 'hero-radius-phone']) {
    for (const good of ['0', '16', '240', '']) assert.doesNotThrow(() => run({ [key]: good }), key + good);
    for (const bad of ['241', '-1', '4.5', 'big']) assert.throws(() => run({ [key]: bad }), { status: 400 });
  }
});

test('the brief can stand in two columns or one above the other', () => {
  const brief = fields => ({
    ...project({}),
    blocks: [{ id: 'brief', type: 'project-brief', fields: { 'goal-title': 'Цель', goal: 'Текст', ...fields } }]
  });
  const run = fields => validateProject(brief(fields), false, { projects: [] }, 'id');
  for (const good of ['horizontal', 'vertical']) assert.doesNotThrow(() => run({ 'brief-layout': good }));
  assert.doesNotThrow(() => run({}));
  for (const bad of ['', 'diagonal', 'VERTICAL']) assert.throws(() => run({ 'brief-layout': bad }), { status: 400 });
});

test('a bulleted list has a heading that can be switched off', () => {
  const list = fields => ({
    ...project({}),
    blocks: [{ id: 'list', type: 'bullet-list', fields: { title: 'Список', body: 'Один\nДва', ...fields } }]
  });
  const run = fields => validateProject(list(fields), false, { projects: [] }, 'id');
  for (const good of ['true', 'false']) assert.doesNotThrow(() => run({ 'title-enabled': good }));
  assert.doesNotThrow(() => run({}));
  for (const bad of ['', 'yes', 'TRUE']) assert.throws(() => run({ 'title-enabled': bad }), { status: 400 });
});

test('the height of the cover is set for each width, 120 to 1600 px or empty', () => {
  const cover = fields => ({
    ...project({}),
    blocks: [{ id: 'hero', type: 'hero-banner', fields: { title: 'Обложка', 'image-src': 'assets/shared.png', ...fields } }]
  });
  const run = fields => validateProject(cover(fields), false, { projects: [] }, 'id');
  for (const key of ['hero-height', 'hero-height-laptop', 'hero-height-tablet', 'hero-height-phone']) {
    for (const good of ['120', '420', '1600', '']) assert.doesNotThrow(() => run({ [key]: good }), key + good);
    for (const bad of ['119', '1601', '-1', '420.5', 'tall']) assert.throws(() => run({ [key]: bad }), { status: 400 });
  }
});

test('the centre of the frame of the cover is two numbers from 0 to 100, or empty', () => {
  const cover = fields => ({
    ...project({}),
    blocks: [{ id: 'hero', type: 'hero-banner', fields: { title: 'Обложка', 'image-src': 'assets/shared.png', ...fields } }]
  });
  const run = fields => validateProject(cover(fields), false, { projects: [] }, 'id');
  for (const key of ['hero-focus', 'hero-focus-laptop', 'hero-focus-tablet', 'hero-focus-phone']) {
    for (const good of ['0 0', '100 50', '37 100', '']) assert.doesNotThrow(() => run({ [key]: good }), key + good);
    for (const bad of ['101 50', '50', '50 50 50', '-1 5', 'right', '50,50', '5.5 5']) assert.throws(() => run({ [key]: bad }), { status: 400 });
  }
});

test('the look of an inner block: radius, border width, colour and padding', () => {
  const box = fields => ({
    ...project({}),
    blocks: [
      { id: 'outer', type: 'container', fields: {} },
      { id: 'inner', type: 'container', fields: { 'row-parent': 'outer', ...fields } }
    ]
  });
  const run = fields => validateProject(box(fields), false, { projects: [] }, 'id');
  assert.doesNotThrow(() => run({ 'box-radius': '16', 'box-border-width': '2', 'box-border-color': '#3B82F6', 'box-padding': '24', 'box-padding-left': '40', 'box-padding-right': '0' }));
  assert.doesNotThrow(() => run({ 'box-radius': '', 'box-border-color': '' }));
  for (const bad of [{ 'box-radius': '241' }, { 'box-border-width': '21' }, { 'box-border-width': '1.5' }, { 'box-border-color': 'blue' }, { 'box-padding': '-1' }, { 'box-padding-left': '241' }, { 'box-padding-right': '-1' }])
    assert.throws(() => run(bad), { status: 400 });
});
