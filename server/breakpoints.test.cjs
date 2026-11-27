const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BREAKPOINT, deviceForWidth, isStacked } = require('./breakpoints-module.cjs');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const steps = new Set(Object.values(BREAKPOINT));

// The style sheets of the public page, and the styles inside components, cannot read src/app/breakpoints.ts,
// so they must only use its widths.
function unknownWidths(text, label) {
  const unknown = [];
  for (const media of text.matchAll(/@media[^{]*/g))
    for (const [, edge, value] of media[0].matchAll(/\((min|max)-width:\s*(\d+(?:\.\d+)?)px\)/g)) {
      const width = Number(value);
      // the upper edge is the step minus 0.02px (a screen of 991.5px is in no gap between 991px and 992px)
      const known = edge === 'min' ? width === 0 || steps.has(width) : /.98$/.test(value) && steps.has(Math.ceil(width));
      if (!known) unknown.push(`${label}: ${media[0].trim()}`);
    }
  return unknown;
}

test('the page style sheets only change at widths of the ladder', () => {
  const unknown = ['breakpoints.css', 'internal-dividers.css', 'styles.css'].flatMap(file =>
    unknownWidths(read(file), file)
  );
  assert.deepEqual(unknown, [], 'every width must be a step of BREAKPOINT (a max-width is the step minus one)');
});

test('styles written in TypeScript only change at widths of the ladder', () => {
  const files = [
    ...fs.readdirSync(path.join(root, 'src/app/components')).map(name => 'src/app/components/' + name),
    'src/app/visual/block-row.ts'
  ].filter(file => file.endsWith('.ts'));
  assert.deepEqual(files.flatMap(file => unknownWidths(read(file), file)), []);
});

test('scripts do not compare the width with numbers of their own', () => {
  const numbers = /(?:innerWidth|viewportWidth|width)(?:\(\))?\s*(?:<|>=|<=|>)\s*(?:375|577|768|992|1200|1280|1400)\b/;
  const found = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = dir + '/' + entry.name;
      if (entry.isDirectory()) walk(file);
      else if (file.endsWith('.ts') && !file.endsWith('breakpoints.ts') && numbers.test(read(file))) found.push(file);
    }
  };
  walk('src/app');
  assert.deepEqual(found, []);
});

test('the ladder tells the devices apart at the edges of each step', () => {
  assert.equal(deviceForWidth(767), 'phone');
  assert.equal(deviceForWidth(768), 'tablet');
  assert.equal(deviceForWidth(991), 'tablet');
  assert.equal(deviceForWidth(992), 'desktop');
  assert.equal(isStacked(991), true);
  assert.equal(isStacked(992), false);
});

// Fluid sizes: clamp(min, calc(min + change * (100vw - from) / range), max). They have to start and end on steps
// of the ladder and reach exactly the full size at the end.
test('fluid sizes run between two steps of the ladder and end at their full size', () => {
  const pattern = /clamp\((\d+)px, calc\((\d+)px \+ (\d+) \* \(100vw - (\d+)px\) \/ (\d+)\), (\d+)px\)/g;
  const found = [];
  const wrong = [];
  for (const file of ['breakpoints.css', 'internal-dividers.css', 'styles.css'])
    for (const [text, min, base, change, from, range, max] of read(file).matchAll(pattern)) {
      found.push(text);
      const ok =
        min === base &&
        steps.has(Number(from)) &&
        steps.has(Number(from) + Number(range)) &&
        Number(max) === Number(min) + Number(change);
      if (!ok) wrong.push(`${file}: ${text}`);
    }
  // the type does not shrink on a phone: no fluid font sizes (only other fluid values may remain)
  assert.deepEqual(wrong, []);
  // no other use of 100vw in a font size
  for (const file of ['breakpoints.css', 'internal-dividers.css', 'styles.css'])
    for (const line of read(file).split('\n'))
      if (/font-size:.*vw/.test(line)) assert.match(line, /clamp\(\d+px, calc\(\d+px \+ \d+ \* \(100vw - 375px\) \/ 393\), \d+px\)/);
});
