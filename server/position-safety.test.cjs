const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const output = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/app/visual/position-safety.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
).outputText;
const loaded = { exports: {} };
new Function('module', 'exports', 'require', output)(loaded, loaded.exports, key =>
  key.endsWith('breakpoints') ? require('./breakpoints-module.cjs') : undefined
);
const { positionIgnored, offsetIgnored, shiftIntoPage } = loaded.exports;

// an element that is inside one of the given selectors
const inside = (...selectors) => ({
  closest: list => (list.split(',').some(selector => selectors.includes(selector.trim())) ? {} : null)
});

test('the elements of a stacking component do not use the position saved for columns below the desktop width', () => {
  for (const name of ['heading-description', 'project-brief', 'text-image-section', 'results-section', 'project-lead'])
    assert.equal(positionIgnored(768, inside(name)), true, name);
  assert.equal(positionIgnored(375, inside('heading-description')), true);
  assert.equal(positionIgnored(992, inside('heading-description')), false, 'a computer keeps its positions');
  assert.equal(positionIgnored(768, inside()), false, 'other components keep theirs');
  // the heading and the description of "Заголовок и описание" are on the page's columns everywhere
  assert.equal(positionIgnored(1440, inside('heading-description'), 'title'), true);
  assert.equal(positionIgnored(1440, inside('heading-description'), 'description'), true);
  assert.equal(positionIgnored(1440, inside('heading-description'), 'other'), false);
  assert.equal(positionIgnored(1440, inside('project-brief'), 'goal'), true, 'the brief stands on the columns too');
  assert.equal(positionIgnored(1440, inside('results-section'), 'item-1'), true);
  assert.equal(positionIgnored(1440, inside('text-image-section'), 'title'), false);
  assert.equal(positionIgnored(768, inside('hero-banner')), false);
  assert.equal(positionIgnored(1024, inside('hero-banner'), 'title'), true, 'the heading of the cover stands on the columns');
  assert.equal(positionIgnored(1440, inside('hero-banner'), 'image-src'), false);
});

test('the elements of a stacked row ignore a shift sideways', () => {
  const cell = inside('.inline-row');
  assert.equal(offsetIgnored(768, cell), true);
  assert.equal(offsetIgnored(991, cell), true);
  assert.equal(offsetIgnored(992, cell), false, 'from 992 the saved shift of the page applies');
  assert.equal(offsetIgnored(1199, cell), false);
  assert.equal(offsetIgnored(1200, cell), false);
  assert.equal(offsetIgnored(768, inside()), false);
});

test('a shift keeps the box inside the page', () => {
  const page = { left: 0, right: 700 };
  // 400px wide box at x=100 with a shift of 58 to the left: left edge at 42
  assert.equal(shiftIntoPage(-58, { left: 42, right: 442 }, page), -58, 'inside: unchanged');
  // pushed 58px out on the left
  assert.equal(shiftIntoPage(-100, { left: -58, right: 342 }, page), -42);
  // pushed out on the right
  assert.equal(shiftIntoPage(200, { left: 400, right: 800 }, page), 100);
  // wider than the page: the left edge wins
  assert.equal(shiftIntoPage(50, { left: 50, right: 850 }, page), 0);
});
