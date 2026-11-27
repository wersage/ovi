const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript');
const output = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/app/internal-dividers.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
).outputText;
const columnSource = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, '../src/app/column-layout.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } }
  ).outputText,
  columnModule = { exports: {} };
new Function('module', 'exports', columnSource)(columnModule, columnModule.exports);
const loaded = { exports: {} };
new Function('module', 'exports', 'require', output)(loaded, loaded.exports, key =>
  key.endsWith('breakpoints') ? require('./breakpoints-module.cjs') : columnModule.exports
);
const { changeDivider, dividerSlots, dividerSize, resolvedDividerSize } = loaded.exports;
test('intro spacing starts at zero and supports horizontal and vertical manual dividers', () => {
  assert.deepEqual(
    dividerSlots('project-lead').map(slot => [slot.key, slot.axis]),
    [
      ['before', 'horizontal'],
      ['after', 'horizontal'],
      ['paragraphs', 'horizontal']
    ]
  );
  assert.equal(
    dividerSlots('project-lead', { 'text-layout': 'horizontal' }).find(slot => slot.key === 'paragraphs')
      .axis,
    'vertical'
  );
  const fields = {
    first: 'Основной текст',
    second: 'Дополнительный текст',
    'padding-top': '128',
    'padding-bottom': '96'
  };
  for (const width of [390, 768, 1280])
    for (const slot of dividerSlots('project-lead'))
      assert.equal(
        resolvedDividerSize('project-lead', fields, slot.key, width),
        null,
        'legacy and implicit spacing cannot return'
      );
  for (const slot of dividerSlots('project-lead')) {
    const added = changeDivider('project-lead', fields, { slot: slot.key, size: 48, white: true });
    assert.equal(resolvedDividerSize('project-lead', added, slot.key), 48);
    assert.equal(added.first, fields.first);
    const removed = changeDivider('project-lead', added, { slot: slot.key, size: null, white: false });
    assert.equal(removed['divider-' + slot.key], '0');
    assert.equal(resolvedDividerSize('project-lead', removed, slot.key), null);
  }
});

test('each component offers relevant insertion points', () => {
  assert.deepEqual(dividerSlots('spacer'), []);
  assert.deepEqual(
    dividerSlots('heading').map(slot => slot.key),
    ['before', 'after']
  );
  assert.ok(dividerSlots('text-image-section').some(s => s.key === 'columns' && s.axis === 'vertical'));
});
test('section headings have no implicit gaps and removed dividers cannot restore legacy padding', () => {
  const fields = { title: 'Заголовок раздела', white: 'true', 'padding-top': '128', 'padding-bottom': '96' };
  for (const width of [390, 768, 1440])
    for (const slot of dividerSlots('heading')) {
      assert.equal(slot.axis, 'horizontal');
      assert.equal(resolvedDividerSize('heading', fields, slot.key, width), null);
      const added = changeDivider('heading', fields, { slot: slot.key, size: 48, white: false });
      // a 48 before or after a component is 32 on a phone
      assert.equal(resolvedDividerSize('heading', added, slot.key, width), width < 768 && slot.key !== 'copy-columns' ? 32 : 48);
      const removed = changeDivider('heading', added, { slot: slot.key, size: null, white: false });
      assert.equal(removed['divider-' + slot.key], '0');
      assert.equal(resolvedDividerSize('heading', removed, slot.key, width), null);
      assert.equal(removed.title, fields.title);
      assert.equal(removed.white, 'true');
    }
});
test('full-width images have no implicit spacing and retain manual divider removal and orientation', () => {
  const fields = {
    'image-src': 'assets/example.png',
    note: 'Заметка',
    white: 'true',
    'padding-top': '128',
    'padding-bottom': '96'
  };
  assert.deepEqual(
    dividerSlots('edge-visual').map(slot => [slot.key, slot.axis]),
    [
      ['before', 'horizontal'],
      ['after', 'horizontal'],
      ['image-note', 'horizontal']
    ]
  );
  assert.equal(
    dividerSlots('edge-visual', { 'note-layout': 'horizontal' }).find(slot => slot.key === 'image-note').axis,
    'vertical'
  );
  for (const width of [390, 768, 1280])
    for (const slot of dividerSlots('edge-visual'))
      assert.equal(resolvedDividerSize('edge-visual', fields, slot.key, width), null);
  for (const slot of dividerSlots('edge-visual')) {
    const added = changeDivider('edge-visual', fields, { slot: slot.key, size: 64, white: true });
    assert.equal(resolvedDividerSize('edge-visual', added, slot.key), 64);
    assert.equal(added.note, 'Заметка');
    assert.equal(added.white, 'true');
    const removed = changeDivider('edge-visual', added, { slot: slot.key, size: null, white: false });
    assert.equal(removed['divider-' + slot.key], '0');
    assert.equal(resolvedDividerSize('edge-visual', removed, slot.key), null);
  }
});
test('adding and removing a divider preserves content and removes its background override', () => {
  const fields = { body: 'Текст', 'body-rich': 'Документ', 'image-src': 'assets/image.png' };
  const added = changeDivider('text-image-section', fields, { slot: 'columns', size: 96, white: true });
  assert.equal(added['divider-columns'], '96');
  assert.equal(added['divider-columns-white'], 'true');
  assert.deepEqual(fields, { body: 'Текст', 'body-rich': 'Документ', 'image-src': 'assets/image.png' });
  assert.deepEqual(
    changeDivider('text-image-section', added, { slot: 'columns', size: null, white: false }),
    { ...fields, 'divider-columns': '0' }
  );
  assert.equal(
    changeDivider('text-image-section', added, { slot: 'columns', size: 96, white: true }),
    added,
    'unchanged values do not create an undo entry'
  );
  assert.deepEqual(
    changeDivider('text-image-section', fields, { slot: 'columns', size: null, white: false }),
    { ...fields, 'divider-columns': '0' }
  );
});
test('text and image spacing starts at zero in both axes and removal clears saved column geometry', () => {
  const fields = {
    title: 'Заголовок',
    description: 'Описание',
    body: 'Текст',
    'image-src': 'assets/example.png',
    note: 'Заметка',
    white: 'true',
    'padding-top': '128',
    'padding-bottom': '96'
  };
  assert.deepEqual(
    dividerSlots('text-image-section').map(slot => [slot.key, slot.axis]),
    [
      ['before', 'horizontal'],
      ['after', 'horizontal'],
      ['copy-columns', 'vertical'],
      ['content', 'horizontal'],
      ['columns', 'vertical'],
      ['image-note', 'horizontal']
    ]
  );
  for (const { key } of dividerSlots('text-image-section')) {
    for (const width of [390, 768, 1440])
      assert.equal(resolvedDividerSize('text-image-section', fields, key, width), null);
    const added = changeDivider('text-image-section', fields, { slot: key, size: 64, white: true });
    assert.equal(resolvedDividerSize('text-image-section', added, key), 64);
    const removed = changeDivider('text-image-section', added, { slot: key, size: null, white: false });
    assert.equal(removed['divider-' + key], '0');
    assert.equal(resolvedDividerSize('text-image-section', removed, key), null);
    assert.equal(removed['divider-' + key + '-white'], undefined);
    assert.equal(removed.note, 'Заметка');
    assert.equal(removed.white, 'true');
  }
  const positioned = {
    ...fields,
    'divider-columns': '64',
    'column-layouts': JSON.stringify({ desktop: { columns: { frameWidth: 1280, edges: [600, 664] } } })
  };
  assert.equal(
    changeDivider('text-image-section', positioned, { slot: 'columns', size: null, white: false })[
      'column-layouts'
    ],
    undefined
  );
});
test('invalid sizes and unknown insertion points cannot create a divider', () => {
  const fields = { title: 'Заголовок' };
  for (const size of [-1, 0, 3, 601, Infinity, NaN, 48.5])
    assert.equal(
      changeDivider('text-image-section', fields, { slot: 'columns', size, white: false }),
      fields
    );
  assert.equal(changeDivider('heading', fields, { slot: 'columns', size: 48, white: false }), fields);
  for (const value of [undefined, null, '', 'auto', '-48', '8px', '900'])
    assert.equal(dividerSize(value), null);
  assert.equal(dividerSize('4'), 4);
  assert.equal(dividerSize('8'), 8);
  assert.equal(dividerSize('600'), 600);
  assert.equal(
    changeDivider('text-image-section', fields, { slot: 'columns', size: 4, white: false })[
      'divider-columns'
    ],
    '4'
  );
});

test('divider presets and removal clear saved column edges while background changes preserve them', () => {
  const layout = JSON.stringify({
    desktop: {
      columns: { frameWidth: 1105, edges: [500, 580] },
      notes: { frameWidth: 1105, edges: [450, 510] }
    }
  });
  const fields = { 'divider-columns': '80', 'divider-columns-white': 'false', 'column-layouts': layout };
  const background = changeDivider('project-brief', fields, { slot: 'columns', size: 80, white: true });
  assert.equal(background['column-layouts'], layout);
  for (const size of [96, null]) {
    const changed = changeDivider('project-brief', fields, { slot: 'columns', size, white: false });
    const saved = JSON.parse(changed['column-layouts']);
    assert.equal(saved.desktop.columns, undefined);
    assert.ok(saved.desktop.notes);
  }
});

test('brief defaults preserve desktop, tablet and phone spacing as editable dividers', () => {
  assert.deepEqual(
    dividerSlots('project-brief').map(slot => slot.key),
    ['before', 'after', 'columns', 'goal-text', 'task-text']
  );
  for (const [width, before, columns] of [
    [1280, 96, 132],
    [768, 96, 64],
    [390, 56, 40]
  ]) {
    assert.equal(resolvedDividerSize('project-brief', {}, 'before', width), before);
    assert.equal(resolvedDividerSize('project-brief', {}, 'after', width), 48);
    assert.equal(resolvedDividerSize('project-brief', {}, 'columns', width), columns);
    for (const slot of ['goal-text', 'task-text'])
      assert.equal(resolvedDividerSize('project-brief', {}, slot, width), 16);
  }
  const legacy = { 'padding-top': '24', 'padding-bottom': '0' };
  assert.equal(resolvedDividerSize('project-brief', legacy, 'before'), 24);
  assert.equal(resolvedDividerSize('project-brief', legacy, 'after'), null);
  assert.equal(resolvedDividerSize('project-brief', { ...legacy, 'divider-before': '64' }, 'before'), 64);
  assert.equal(resolvedDividerSize('text-image-section', {}, 'columns'), null);
});

test('removing every brief divider clears the gap instead of restoring a default or legacy padding', () => {
  const original = { goal: 'Цель', task: 'Задача', 'padding-top': '128', 'padding-bottom': '96' };
  for (const slot of dividerSlots('project-brief')) {
    const removed = changeDivider(
      'project-brief',
      { ...original, ['divider-' + slot.key]: '48', ['divider-' + slot.key + '-white']: 'true' },
      { slot: slot.key, size: null, white: false }
    );
    assert.equal(removed['divider-' + slot.key], '0');
    assert.equal(resolvedDividerSize('project-brief', removed, slot.key), null);
    assert.equal(removed['divider-' + slot.key + '-white'], undefined);
    assert.equal(removed.goal, original.goal);
    assert.equal(
      changeDivider('project-brief', removed, { slot: slot.key, size: null, white: false }),
      removed
    );
    const restored = changeDivider('project-brief', removed, { slot: slot.key, size: 4, white: false });
    assert.equal(resolvedDividerSize('project-brief', restored, slot.key), 4);
  }
  assert.equal(
    resolvedDividerSize(
      'project-brief',
      changeDivider('project-brief', original, { slot: 'before', size: null, white: false }),
      'before'
    ),
    null
  );
});

test('migrated heading keeps the legacy twelve-column copy gap and responsive spacing', () => {
  const fields = { title: 'Заголовок', description: 'Описание', 'legacy-copy-gap': 'true' };
  assert.deepEqual(
    dividerSlots('heading-description').map(slot => slot.key),
    ['before', 'after', 'copy-columns']
  );
  assert.equal(resolvedDividerSize('heading-description', fields, 'copy-columns', 1280, 900, 1265), 118);
  assert.equal(resolvedDividerSize('heading-description', fields, 'copy-columns', 390), 24);
  assert.equal(
    resolvedDividerSize(
      'heading-description',
      { title: 'Только заголовок', 'legacy-copy-gap': 'true' },
      'copy-columns'
    ),
    null
  );
  assert.equal(
    resolvedDividerSize('heading-description', { ...fields, 'divider-copy-columns': '0' }, 'copy-columns'),
    null,
    'removal persists'
  );
  assert.equal(
    resolvedDividerSize('heading-description', { ...fields, 'divider-copy-columns': '64' }, 'copy-columns'),
    64,
    'a manual size overrides the legacy gap'
  );
  assert.equal(
    resolvedDividerSize(
      'heading-description',
      { title: 'Заголовок', description: 'Описание' },
      'copy-columns'
    ),
    null,
    'new headings have no implicit gap'
  );
});

test('heading spacing removal persists for every slot and presets override responsive defaults', () => {
  const fields = {
    title: 'Галерея',
    description: 'Описание',
    'image-src': 'assets/a.png',
    'image-note': 'Заметка',
    'padding-top': '128',
    'padding-bottom': '96'
  };
  for (const { key } of dividerSlots('heading-description')) {
    const removed = changeDivider('heading-description', fields, { slot: key, size: null, white: false });
    for (const width of [390, 768, 1280])
      assert.equal(resolvedDividerSize('heading-description', removed, key, width), null);
    for (const size of [4, 8, 16, 24, 32, 48, 64, 96, 128]) {
      const restored = changeDivider('heading-description', removed, { slot: key, size, white: true });
      assert.equal(resolvedDividerSize('heading-description', restored, key), size);
      assert.equal(restored['divider-' + key + '-white'], 'true');
    }
    assert.equal(removed['image-note'], fields['image-note'], 'spacing changes preserve image notes');
  }
});

test('with the goal above the task the gap between them is 48px, and a size set by hand still wins', () => {
  for (const width of [390, 768, 1280]) {
    assert.equal(resolvedDividerSize('project-brief', { 'brief-layout': 'vertical' }, 'columns', width), 48);
    assert.notEqual(resolvedDividerSize('project-brief', {}, 'columns', width), 48);
  }
  assert.equal(resolvedDividerSize('project-brief', { 'brief-layout': 'vertical', 'divider-columns': '80' }, 'columns', 1280), 80);
});

test('a divider may have a size of its own on a small computer, a tablet and a phone', () => {
  const fields = { 'divider-columns': '96', 'divider-columns-tablet': '24', 'divider-columns-phone': '16' };
  const size = width => resolvedDividerSize('project-brief', fields, 'columns', width);
  assert.equal(size(1440), 96);
  assert.equal(size(1100), 96, 'a small computer without its own size keeps the main one');
  assert.equal(size(800), 24);
  assert.equal(size(390), 16);
  assert.equal(resolvedDividerSize('project-brief', { ...fields, 'divider-columns': '0' }, 'columns', 800), null, 'a removed divider stays removed');
  const set = changeDivider('project-brief', fields, { slot: 'columns', size: 64, white: false, screen: 'laptop' });
  assert.equal(set['divider-columns-laptop'], '64');
  assert.equal(set['divider-columns'], '96');
  assert.equal(changeDivider('project-brief', set, { slot: 'columns', size: null, white: false, screen: 'laptop' })['divider-columns-laptop'], undefined);
  const removed = changeDivider('project-brief', set, { slot: 'columns', size: null, white: false });
  assert.equal(removed['divider-columns'], '0');
  assert.equal(removed['divider-columns-tablet'], undefined, 'removing the divider removes the sizes of the screens');
});

test('a divider of 96 before or after a component is 64 on a phone, 48 is 32; its own phone size wins', () => {
  const size = (fields, key, width) => resolvedDividerSize('heading-description', fields, key, width);
  const fields = { 'divider-before': '96', 'divider-after': '48' };
  assert.equal(size(fields, 'before', 390), 64);
  assert.equal(size(fields, 'after', 390), 32);
  assert.equal(size(fields, 'before', 768), 96, 'a tablet keeps the size');
  assert.equal(size(fields, 'after', 1440), 48);
  assert.equal(size({ ...fields, 'divider-before-phone': '96' }, 'before', 390), 96);
  assert.equal(size({ 'divider-before': '24' }, 'before', 390), 24, 'other sizes stay');
});

test('a width set between the heading and the description of a computer is not a gap where they stand one under another', () => {
  const fields = { 'divider-copy-columns': '118' };
  assert.equal(resolvedDividerSize('heading-description', fields, 'copy-columns', 1440), 118);
  assert.equal(resolvedDividerSize('heading-description', fields, 'copy-columns', 768), 24);
  assert.equal(resolvedDividerSize('heading-description', fields, 'copy-columns', 390), 24);
  assert.equal(resolvedDividerSize('heading-description', { ...fields, 'divider-copy-columns-phone': '16' }, 'copy-columns', 390), 16);
});

test('the gap between an image and its note is 16 on a phone instead of 24; its own phone size wins', () => {
  const size = (fields, width) => resolvedDividerSize('image-block', fields, 'image-note', width);
  assert.equal(size({}, 1440), 24);
  assert.equal(size({}, 390), 16, 'the default');
  assert.equal(size({ 'divider-image-note': '24' }, 390), 16);
  assert.equal(size({ 'divider-image-note': '24' }, 768), 24, 'a tablet keeps it');
  assert.equal(size({ 'divider-image-note': '32' }, 390), 32, 'other sizes stay');
  assert.equal(size({ 'divider-image-note': '24', 'divider-image-note-phone': '24' }, 390), 24);
});

test('a divider may be 0 px on one screen: the space is gone there and the card stays', () => {
  const fields = changeDivider('advantages-section', { 'divider-before': '96' }, {
    slot: 'before', size: 0, white: false, screen: 'phone'
  });
  assert.equal(fields['divider-before-phone'], '0');
  assert.equal(resolvedDividerSize('advantages-section', fields, 'before', 390), 0);
  assert.equal(resolvedDividerSize('advantages-section', fields, 'before', 1440), 96);
});
