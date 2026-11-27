const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript');
const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/app/spacer.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS }
}).outputText;
const loaded = { exports: {} };
new Function('module', 'exports', source)(loaded, loaded.exports);
const { SPACER_PRESETS, spacerPreset, spacerHeight, spacerHeightFor, spacerField } = loaded.exports;

test('the requested presets include 4px and are preserved exactly by the height model', () => {
  assert.deepEqual([...SPACER_PRESETS], [4, 8, 16, 24, 32, 48, 64, 96, 128]);
  for (const size of SPACER_PRESETS) {
    assert.equal(spacerPreset(String(size)), size);
    assert.equal(spacerHeight(size), size);
  }
  assert.equal(spacerHeight(3), 4);
  assert.equal(spacerHeight(undefined), 48);
  assert.equal(spacerHeight(640), 600);
  assert.equal(spacerHeight(53), 53, 'custom sizes remain available');
  assert.equal(spacerPreset(53), null);
});

test('a spacer may have its own height on a tablet and on a phone', () => {
  const fields = { height: '96', 'height-tablet': '48', 'height-phone': '24' };
  assert.equal(spacerHeightFor(fields, 'desktop'), 96);
  assert.equal(spacerHeightFor(fields, 'tablet'), 48);
  assert.equal(spacerHeightFor(fields, 'phone'), 24);
  assert.equal(spacerHeightFor({ height: '96' }, 'phone'), 64, 'a spacer of 96 is 64 on a phone');
  assert.equal(spacerHeightFor({ height: '48' }, 'phone'), 32, '48 is 32 on a phone');
  assert.equal(spacerHeightFor({ height: '24' }, 'phone'), 24, 'the other sizes keep the main one');
  assert.equal(spacerHeightFor({ height: '96', 'height-phone': '96' }, 'phone'), 96, 'a height set by hand wins');
  assert.equal(spacerHeightFor({ height: '96' }, 'tablet'), 96);
  assert.equal(spacerHeightFor({ height: '96', 'height-tablet': '' }, 'tablet'), 96);
  assert.equal(spacerHeightFor({ 'height-phone': '24' }, 'desktop'), 48, 'a computer ignores the others');
  assert.equal(spacerHeightFor({ height: '96', 'height-phone': '9999' }, 'phone'), 600, 'the limits apply');
  assert.equal(spacerHeightFor({ height: '96', 'height-laptop': '64' }, 'laptop'), 64);
  assert.equal(spacerHeightFor({ height: '96' }, 'laptop'), 96);
  assert.deepEqual(['desktop', 'laptop', 'tablet', 'phone'].map(spacerField), ['height', 'height-laptop', 'height-tablet', 'height-phone']);
});
