const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/app/responsive-images.ts'), 'utf8'),
  {
    compilerOptions: { module: ts.ModuleKind.CommonJS }
  }
).outputText;
const loaded = { exports: {} };
new Function('module', 'exports', source)(loaded, loaded.exports);
const { imageSrcset, isScalable, neededImageWidth } = loaded.exports;
const name = '0162d21c-fe33-4a94-8281-87972c2881f1';

test('only uploaded PNGs are asked for in a scaled copy, and only for a sensible width', () => {
  assert.equal(imageSrcset('/media/' + name + '.png', 406), '/media/' + name + '.png?w=406 406w');
  for (const other of [
    '/media/' + name + '.jpg',
    '/media/' + name + '.svg',
    'assets/shared/a.png',
    '/assets/a.png',
    '',
    null,
    undefined
  ])
    assert.equal(imageSrcset(other, 406), null);
  for (const width of [0, 63, 4097, 400.5, NaN])
    assert.equal(imageSrcset('/media/' + name + '.png', width), null);
  assert.equal(isScalable('/media/' + name + '.png'), true);
  assert.equal(isScalable('/media/' + name + '.png?w=3'), false);
});

test('the requested width is what the screen can show 1:1', () => {
  const box = { width: 406, height: 358 };
  const natural = { width: 822, height: 918 };
  assert.equal(neededImageWidth(box, natural, 'fill', 1), 406);
  assert.equal(
    neededImageWidth(box, natural, 'contain', 2),
    812,
    'a double density screen needs twice the pixels'
  );
  assert.equal(neededImageWidth({ width: 404.67, height: 100 }, natural, 'contain', 1), 405);
  // 493 x 353 box showing a 1256 x 706 picture with cover: the picture is scaled to 628 wide and cropped
  assert.equal(neededImageWidth({ width: 493, height: 353 }, { width: 1256, height: 706 }, 'cover', 1), 628);
  assert.equal(
    neededImageWidth({ width: 493, height: 353 }, { width: 0, height: 0 }, 'cover', 1),
    493,
    'before the picture has loaded'
  );
  assert.equal(neededImageWidth({ width: 600, height: 100 }, { width: 100, height: 100 }, 'cover', 1), 600);
});
