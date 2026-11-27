const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript');
const source = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/app/visual/divider-drop.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } }
).outputText;
const loaded = { exports: {} };
new Function('module', 'exports', source)(loaded, loaded.exports);
const { dividerDropBounds } = loaded.exports;

test('a zero-height boundary between the upper copy and image accepts a spacer', () => {
  assert.deepEqual(
    dividerDropBounds(
      { left: 80, right: 1360, top: 100, bottom: 180 },
      { left: 80, right: 1360, top: 180, bottom: 680 },
      'horizontal'
    ),
    { left: 80, top: 168, width: 1280, height: 24 }
  );
});
test('zero and narrow column gaps remain reachable without changing layout dimensions', () => {
  const first = { left: 80, right: 600, top: 100, bottom: 300 };
  assert.deepEqual(dividerDropBounds(first, { left: 600, right: 1120, top: 100, bottom: 300 }, 'vertical'), {
    left: 588,
    top: 100,
    width: 24,
    height: 200
  });
  assert.equal(
    dividerDropBounds(first, { left: 604, right: 1120, top: 100, bottom: 300 }, 'vertical').width,
    24
  );
  assert.deepEqual(dividerDropBounds(first, { left: 648, right: 1120, top: 100, bottom: 300 }, 'vertical'), {
    left: 600,
    top: 100,
    width: 48,
    height: 200
  });
});
test('overlapping elements do not expose an insertion gap', () => {
  const first = { left: 80, right: 600, top: 100, bottom: 300 },
    next = { left: 500, right: 900, top: 200, bottom: 500 };
  assert.equal(dividerDropBounds(first, next, 'horizontal'), null);
  assert.equal(dividerDropBounds(first, next, 'vertical'), null);
});
