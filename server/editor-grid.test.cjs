const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript');
const output = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/app/visual/editor-grid.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
).outputText;
const loaded = { exports: {} };
new Function('module', 'exports', output)(loaded, loaded.exports);
const {
  normalizeGrid,
  normalizeGridPreferences,
  gridForDevice,
  updateGrid,
  gridGeometry,
  snapGridLength,
  dragGridLength,
  stepGridLength
} = loaded.exports;
const grid = (patch = {}) =>
  normalizeGrid({ enabled: true, snap: true, columns: 4, gutter: 20, margin: 40, rowStep: 16, ...patch });

test('invalid stored settings are sanitized, and viewport profiles remain independent', () => {
  const clean = normalizeGrid({
    columns: 100,
    gutter: -4,
    margin: Infinity,
    color: 'url(unsafe)',
    rowStep: 0,
    opacity: 100,
    snap: 'true'
  });
  assert.equal(clean.columns, 24);
  assert.equal(clean.gutter, 0);
  assert.equal(clean.margin, 80);
  assert.equal(clean.color, '#4d82de');
  assert.equal(clean.rowStep, 4);
  assert.equal(clean.opacity, 40);
  assert.equal(clean.snap, false);
  const prefs = updateGrid(normalizeGridPreferences(null), 'desktop', {
    enabled: true,
    columns: 10,
    rowStep: 24
  });
  assert.equal(gridForDevice(prefs, 'desktop').columns, 10);
  assert.equal(gridForDevice(prefs, 'phone').columns, 4);
  assert.equal(gridForDevice(prefs, 'phone').rowStep, 8);
  assert.equal(gridForDevice(prefs, 'phone').enabled, true);
  assert.deepEqual(normalizeGridPreferences(JSON.parse(JSON.stringify(prefs))), prefs);
});
test('column guides fit the canvas including its margins and gutters at any viewport width', () => {
  const geometry = gridGeometry(grid(), 1000);
  assert.equal(geometry.columnWidth, 215);
  assert.equal(geometry.lines[0], 40);
  assert.equal(geometry.lines.at(-1), 960);
  assert.equal(geometry.pitch, 235);
  for (const width of [1, 320, 390, 768, 1265]) {
    const narrow = gridGeometry(grid({ columns: 24, margin: 240, gutter: 96 }), width);
    assert.ok(narrow.columnWidth > 0);
    assert.ok(narrow.gutter >= 0);
    assert.ok(narrow.lines[0] >= 0);
    assert.ok(narrow.lines.at(-1) <= width + 0.00001);
  }
});
test('horizontal gaps snap their final edge to document rows, including nonaligned origins', () => {
  assert.deepEqual(snapGridLength(52, grid(), 1000, 'horizontal', 5), { value: 59, line: 64 });
  assert.deepEqual(snapGridLength(51, grid(), 1000, 'horizontal', 5), { value: 43, line: 48 });
  assert.equal(snapGridLength(599, grid(), 1000, 'horizontal', 5).value, 587);
  assert.deepEqual(snapGridLength(51, grid({ enabled: false }), 1000, 'horizontal', 5), {
    value: 51,
    line: null
  });
  assert.deepEqual(snapGridLength(51, grid({ snap: false }), 1000, 'horizontal', 5), {
    value: 51,
    line: null
  });
  assert.equal(snapGridLength(51, grid(), 1000, 'horizontal', 5, 8, 600, true).value, 51);
  assert.equal(snapGridLength(51, grid({ showRows: false }), 1000, 'horizontal', 5).line, null);
});
test('column-gap snapping accounts for the movement of neighbouring flexible columns', () => {
  const result = snapGridLength(390, grid(), 1000, 'vertical', 80, 8, 600, false, -0.5);
  assert.deepEqual(result, { value: 390, line: 275 });
  assert.ok(Math.abs(80 + result.value * 0.5 - result.line) < 0.5);
  const fractional = snapGridLength(
    150,
    grid({ columns: 12, gutter: 24, margin: 80 }),
    1265,
    'vertical',
    632.5,
    8,
    600,
    false,
    -0.5
  );
  assert.ok(fractional.line !== null);
  assert.ok(Math.abs(632.5 + fractional.value * 0.5 - fractional.line) <= 0.5);
  assert.equal(snapGridLength(12, grid(), 1000, 'vertical', 1200).line, null);
});
test('keyboard resizing advances to the next guide and supports Shift and Alt', () => {
  assert.equal(stepGridLength(59, 1, grid(), 1000, 'horizontal', 5), 75);
  assert.equal(stepGridLength(59, 1, grid(), 1000, 'horizontal', 5, true), 123);
  assert.equal(stepGridLength(59, -1, grid(), 1000, 'horizontal', 5), 43);
  assert.equal(stepGridLength(59, 1, grid(), 1000, 'horizontal', 5, false, true), 67);
  assert.equal(stepGridLength(350, 1, grid(), 1000, 'vertical', 80, false, false, -0.5), 390);
});

test('dragging the goal/task gap follows the pointer and snaps its right edge to the intended column', () => {
  const settings = grid({ columns: 12, gutter: 24, margin: 80 }),
    width = 1265,
    slope = -519 / 930;
  const origin = 101.5 + (1062 * 519) / 930,
    start = 101,
    delta = gridGeometry(settings, width).pitch;
  const desiredEdge = origin + start * (1 + slope) + delta;
  const snapped = dragGridLength(start, delta, settings, width, 'vertical', origin, 4, 600, false, slope);
  const nearest = gridGeometry(settings, width).lines.reduce((best, line) =>
    Math.abs(line - desiredEdge) < Math.abs(best - desiredEdge) ? line : best
  );
  assert.equal(snapped.line, nearest);
  assert.ok(
    Math.abs(origin + snapped.value * (1 + slope) - nearest) < 0.5,
    'the rendered edge lands on the guide'
  );
  assert.ok(snapped.value > 300, 'pointer movement must account for shrinking neighbouring columns');
  for (const ratio of [-0.5, -470 / 880, -5 / 9, -6 / 11, -2 / 3]) {
    const raw = dragGridLength(100, 60, settings, width, 'vertical', 400, 4, 600, true, ratio);
    assert.ok(
      Math.abs((raw.value - 100) * (1 + ratio) - 60) < 0.5,
      'Alt keeps edge travel equal to pointer travel'
    );
  }
  assert.equal(dragGridLength(48, 21, settings, width, 'horizontal', 5, 4, 600, true).value, 69);
  assert.equal(dragGridLength(100, -10000, settings, width, 'vertical', 400, 4, 600, true, slope).value, 4);
  assert.equal(dragGridLength(100, 10000, settings, width, 'vertical', 400, 4, 600, true, slope).value, 600);
});

test('default brief and results gaps use their flexible layout origin on the first resize', () => {
  const source = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, '../src/app/visual/grid-anchor.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } }
  ).outputText;
  const anchors = { exports: {} };
  new Function('module', 'exports', source)(anchors, anchors.exports);
  for (const [kind, ratio] of [
    ['brief', 519 / 930],
    ['results', 470 / 880]
  ]) {
    const parent = {
      classList: { contains: name => name === kind },
      getBoundingClientRect: () => ({ left: 24, width: 705 })
    };
    const divider = {
      parentElement: parent,
      ownerDocument: { defaultView: { scrollX: 0, scrollY: 300 } },
      getBoundingClientRect: () => ({ left: 344.5, top: 80, width: 64 })
    };
    const anchor = anchors.exports.dividerGridAnchor(divider, 'vertical');
    assert.equal(anchor.origin, 24 + 705 * ratio);
    assert.equal(anchor.slope, -ratio);
    assert.deepEqual(anchors.exports.dividerGridAnchor(divider, 'horizontal'), { origin: 380, slope: 0 });
  }
});

test('the left column-gap grip follows and snaps its own edge, including negative track slopes', () => {
  const settings = grid({ columns: 12, gutter: 24, margin: 80 }),
    width = 1265;
  for (const slope of [-519 / 930, -470 / 880, -0.5, -5 / 9, -2 / 3]) {
    const origin = 680,
      start = 101,
      delta = -80,
      target = origin + start * slope + delta;
    const snapped = dragGridLength(
      start,
      delta,
      settings,
      width,
      'vertical',
      origin,
      4,
      600,
      false,
      slope,
      'start'
    );
    const nearest = gridGeometry(settings, width)
      .lines.filter(line => {
        const size = (line - origin) / slope;
        return size >= 4 && size <= 600;
      })
      .reduce((best, line) => (Math.abs(line - target) < Math.abs(best - target) ? line : best));
    assert.equal(snapped.line, nearest);
    assert.ok(Math.abs(origin + snapped.value * slope - nearest) < 0.5);
    const free = dragGridLength(
      start,
      -30,
      settings,
      width,
      'vertical',
      origin,
      4,
      600,
      true,
      slope,
      'start'
    );
    assert.ok(Math.abs((free.value - start) * slope + 30) < 0.5);
    const next = stepGridLength(
      snapped.value,
      1,
      settings,
      width,
      'vertical',
      origin,
      false,
      false,
      slope,
      'start'
    );
    assert.ok(next > snapped.value);
    assert.ok(gridGeometry(settings, width).lines.some(line => Math.abs(origin + next * slope - line) < 0.5));
  }
});

test('height grips resize a flowing spacer with row snapping, Alt and size limits', () => {
  const settings = grid();
  assert.deepEqual(dragGridLength(48, -20, settings, 1000, 'horizontal', 5, 4, 600, false, 0, 'start'), {
    value: 75,
    line: 80
  });
  assert.equal(dragGridLength(48, 20, settings, 1000, 'horizontal', 5, 4, 600, true, 0, 'start').value, 28);
  assert.equal(
    dragGridLength(48, -10000, settings, 1000, 'horizontal', 5, 4, 600, true, 0, 'start').value,
    600
  );
  assert.equal(dragGridLength(48, 10000, settings, 1000, 'horizontal', 5, 4, 600, true, 0, 'start').value, 4);
});

test('992-1199 stands on 40px margins; a saved 80 was a short-lived default, other margins are kept', () => {
  assert.equal(normalizeGridPreferences(null).profiles.laptop.margin, 40);
  const old = { profiles: { laptop: { columns: 12, gutter: 24, margin: 80, rowStep: 8 } } };
  assert.equal(normalizeGridPreferences(old).profiles.laptop.margin, 40);
  const own = { profiles: { laptop: { columns: 12, gutter: 24, margin: 56, rowStep: 8 } } };
  assert.equal(normalizeGridPreferences(own).profiles.laptop.margin, 56);
  assert.equal(normalizeGridPreferences({ profiles: { tablet: { margin: 40 } } }).profiles.tablet.margin, 40);
});
