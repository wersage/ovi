const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript');
function load(file, imports = {}) {
  const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/app', file), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
    }).outputText,
    module = { exports: {} };
  new Function('module', 'exports', 'require', source)(module, module.exports, key => imports[key] ?? (key.endsWith('breakpoints') ? require('./breakpoints-module.cjs') : undefined));
  return module.exports;
}
const model = load('column-layout.ts'),
  grid = load('visual/editor-grid.ts'),
  resize = load('visual/column-resize.ts', { './editor-grid': grid });
const { validColumnLayouts } = require('./column-layouts.cjs');
const settings = grid.normalizeGrid({ enabled: true, snap: true, columns: 12, gutter: 24, margin: 80 });
const initial = {
  layout: { frameWidth: 1105, edges: [560.5, 606.5] },
  frame: { left: 80, width: 1105 },
  container: { left: 101.5, width: 1062 },
  index: 0,
  device: 'desktop',
  slot: 'columns'
};

test('snapping one divider edge keeps the opposite edge exactly fixed, including fractional grid lines', () => {
  const right = resize.dragColumnEdge(initial, 'end', 60, settings, 1265);
  assert.equal(right.layout.edges[0], initial.layout.edges[0]);
  assert.ok(grid.gridGeometry(settings, 1265).lines.includes(right.layout.edges[1] + 80));
  const left = resize.dragColumnEdge({ ...initial, layout: right.layout }, 'start', -90, settings, 1265);
  assert.equal(
    left.layout.edges[1],
    right.layout.edges[1],
    'moving the left handle must not shift the previously snapped right handle'
  );
  assert.ok(grid.gridGeometry(settings, 1265).lines.includes(left.layout.edges[0] + 80));
  const again = resize.dragColumnEdge({ ...initial, layout: left.layout }, 'end', 80, settings, 1265);
  assert.equal(again.layout.edges[0], left.layout.edges[0]);
  const stored = model.writeColumnLayout('', 'desktop', 'columns', left.layout),
    restored = model.readColumnLayouts(JSON.parse(JSON.stringify(stored))).desktop.columns;
  assert.deepEqual(restored, left.layout);
  assert.equal(validColumnLayouts(stored), true);
  const wide = model.columnEdgesOnPage(restored, { left: 207.5, width: 1280 });
  const wideLines = grid.gridGeometry({ ...settings, margin: 207.5 }, 1695).lines;
  assert.ok(
    wide.every(edge => wideLines.some(line => Math.abs(edge - line) < 0.00001)),
    'both edges retain their column guides after publication on a wider page'
  );
});

test('keyboard, Alt and bounds preserve the fixed edge and all other tracks in a gallery or five-track layout', () => {
  const multi = { ...initial, index: 1, layout: { frameWidth: 1105, edges: [93, 500, 580, 1012] } };
  const free = resize.dragColumnEdge(multi, 'start', -23, settings, 1265, true);
  assert.deepEqual(free.layout.edges, [93, 477, 580, 1012]);
  assert.equal(free.size, 103);
  const key = resize.stepColumnEdge(multi, 'start', -1, settings, 1265);
  assert.equal(key.layout.edges[2], 580);
  assert.ok(key.layout.edges[1] < 500);
  for (const edge of ['start', 'end'])
    for (const delta of [-10000, 10000]) {
      const bounded = resize.dragColumnEdge(multi, edge, delta, settings, 1265, true);
      const size = bounded.layout.edges[2] - bounded.layout.edges[1];
      assert.ok(size >= 4 && size <= 600);
      assert.equal(
        bounded.layout.edges[edge === 'start' ? 2 : 1],
        multi.layout.edges[edge === 'start' ? 2 : 1]
      );
      assert.equal(bounded.layout.edges[0], 93);
      assert.equal(bounded.layout.edges[3], 1012);
    }
});

test('malformed layouts cannot render CSS; profiles are independent and removal resets only the chosen divider', () => {
  for (const raw of [
    'invalid',
    '[]',
    'null',
    '{"phone":{}}',
    '{"desktop":{"columns":{"frameWidth":0,"edges":[10,20]}}}',
    '{"desktop":{"columns":{"frameWidth":1105,"edges":[20,10]}}}',
    '{"desktop":{"columns":{"frameWidth":1105,"edges":["url(x)",30]}}}'
  ]) {
    assert.deepEqual(model.readColumnLayouts(raw), {});
    assert.equal(validColumnLayouts(raw), false);
  }
  let value = model.writeColumnLayout('', 'desktop', 'columns', initial.layout);
  value = model.writeColumnLayout(value, 'tablet', 'columns', { frameWidth: 673, edges: [240, 304] });
  value = model.writeColumnLayout(value, 'desktop', 'notes', { frameWidth: 1105, edges: [500, 580] });
  const cleared = model.readColumnLayouts(model.clearColumnLayout(value, 'columns'));
  assert.equal(cleared.desktop.columns, undefined);
  assert.equal(cleared.tablet, undefined);
  assert.ok(cleared.desktop.notes);
  const template = model.columnTemplate(initial.layout, initial.container, initial.frame);
  assert.match(template, /46px/);
  assert.equal(template.split('minmax').length - 1, 3);
});
