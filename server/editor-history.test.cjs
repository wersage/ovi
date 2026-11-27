const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const output = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/app/visual/editor-history.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
).outputText;
const loaded = { exports: {} };
new Function('module', 'exports', output)(loaded, loaded.exports);
const { EditorHistory } = loaded.exports;
const project = () => ({
  title: 'Проект',
  slug: 'project',
  category: '',
  description: '',
  cover: '',
  blocks: [{ id: 'a', type: 'heading', fields: { title: 'До изменения' } }]
});

test('undo groups typing, preserves full snapshots and redo restores the final content', () => {
  const history = new EditorHistory(),
    value = project();
  history.remember(value, 'a:title', 1000);
  value.blocks[0].fields.title = 'П';
  history.remember(value, 'a:title', 1300);
  value.blocks[0].fields.title = 'После изменения';
  const previous = history.undo(value);
  assert.equal(previous.blocks[0].fields.title, 'До изменения');
  assert.equal(history.canUndo, false);
  assert.equal(history.canRedo, true);
  const next = history.redo(previous);
  assert.equal(next.blocks[0].fields.title, 'После изменения');
  assert.equal(history.canUndo, true);
  assert.equal(history.canRedo, false);
});

test('block deletion can be undone and a new edit discards the abandoned redo branch', () => {
  const history = new EditorHistory(),
    value = project();
  history.remember(value);
  value.blocks = [];
  const restored = history.undo(value);
  assert.equal(restored.blocks.length, 1);
  history.remember(restored, 'project:title', 5000);
  restored.title = 'Новая ветка';
  assert.equal(history.canRedo, false);
  assert.equal(history.redo(restored), null);
  assert.equal(history.undo(restored).title, 'Проект');
});

test('a continuous resize is one undo step and a second gesture remains separate', () => {
  const history = new EditorHistory(),
    value = project();
  value.blocks = [{ id: 'gap', type: 'spacer', fields: { height: '48' } }];
  for (const height of ['64', '96', '128']) {
    history.remember(value, 'resize:first', 1000);
    value.blocks[0].fields.height = height;
  }
  history.remember(value, 'resize:second', 5000);
  value.blocks[0].fields.height = '192';
  const first = history.undo(value);
  assert.equal(first.blocks[0].fields.height, '128');
  const initial = history.undo(first);
  assert.equal(initial.blocks[0].fields.height, '48');
  assert.equal(history.canUndo, false);
  assert.equal(history.redo(initial).blocks[0].fields.height, '128');
});
