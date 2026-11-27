const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const output = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/app/visual/palette-drag.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
).outputText;
const loaded = { exports: {} };
new Function('module', 'exports', output)(loaded, loaded.exports);
const { palettePlacement } = loaded.exports;

test('palette insertion chooses the start, middle and end for blocks of different heights', () => {
  const blocks = [
    { id: 'cover', top: 100, bottom: 500 },
    { id: 'heading', top: 500, bottom: 580 },
    { id: 'gallery', top: 580, bottom: 1600 }
  ];
  assert.deepEqual(palettePlacement(blocks, 20, 0), { beforeId: 'cover', top: 100 });
  assert.deepEqual(palettePlacement(blocks, 420, 0), { beforeId: 'heading', top: 500 });
  assert.deepEqual(palettePlacement(blocks, 560, 0), { beforeId: 'gallery', top: 580 });
  assert.deepEqual(palettePlacement(blocks, 1500, 0), { beforeId: null, top: 1600 });
});

test('scrolled blocks keep the same insertion target, and an empty page accepts its first block', () => {
  const blocks = [
    { id: 'cover', top: -600, bottom: -200 },
    { id: 'body', top: -200, bottom: 600 }
  ];
  assert.deepEqual(palettePlacement(blocks, 100, 0), { beforeId: 'body', top: -200 });
  assert.deepEqual(palettePlacement([], 100, 36), { beforeId: null, top: 36 });
});
