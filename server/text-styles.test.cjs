const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const walk = dir =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
const sources = [...walk(path.join(root, 'src')), path.join(root, 'styles.css')].filter(file =>
  /\.(ts|html|css)$/.test(file)
);

// A text style is applied in several places (editors, headings, notes, body text). Every place that knows
// the "15/24" style must know the "18/24 Medium" style too, or text would silently lose its look.
test('every place that handles the 15/24 text style also handles 18/24 Medium', () => {
  const missing = sources
    .map(file => ({ file: path.relative(root, file), text: fs.readFileSync(file, 'utf8') }))
    .filter(({ text }) => /text-15|text--15/.test(text) && !/text-18-medium|text--18-medium/.test(text))
    .map(({ file }) => file);
  assert.deepEqual(missing, []);
});

test('every place that handles the 15/24 text style also handles 24/36', () => {
  const missing = sources
    .map(file => ({ file: path.relative(root, file), text: fs.readFileSync(file, 'utf8') }))
    .filter(({ text }) => /text-15|text--15/.test(text) && !/text-24|text--24/.test(text))
    .map(({ file }) => file);
  assert.deepEqual(missing, []);
});

test('every place that handles the 15/24 text style also handles 18/28 Regular', () => {
  const missing = sources
    .map(file => ({ file: path.relative(root, file), text: fs.readFileSync(file, 'utf8') }))
    .filter(({ text }) => /text-15|text--15/.test(text) && !/text-18-regular|text--18-regular/.test(text))
    .map(({ file }) => file);
  assert.deepEqual(missing, []);
});

test('the 18/28 Regular style is 18px on a 28px line, weight 400 in Geometria', () => {
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  const rule = css.match(/\.content-text--18-regular\s*\{([^}]*)\}/)[1];
  assert.match(rule, /font-size:\s*18px\s*!important/);
  assert.match(rule, /line-height:\s*28px\s*!important/);
  assert.match(rule, /font-weight:\s*400\s*!important/);
  assert.match(rule, /Geometria/);
});

test('the 24/36 style is 24px on a 36px line', () => {
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  const rule = css.match(/\.content-text--24\s*\{([^}]*)\}/)[1];
  assert.match(rule, /font-size:\s*24px\s*!important/);
  assert.match(rule, /line-height:\s*36px\s*!important/);
});

test('the 18/24 Medium style is 18px, 24px and weight 500 in Geometria', () => {
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  const rule = css.match(/\.content-text--18-medium\s*\{([^}]*)\}/)[1];
  assert.match(rule, /font-size:\s*18px\s*!important/);
  assert.match(rule, /line-height:\s*24px\s*!important/);
  assert.match(rule, /font-weight:\s*500\s*!important/);
  assert.match(rule, /Geometria/);
});
