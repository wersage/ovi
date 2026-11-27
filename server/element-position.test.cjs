const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript');
function load(file, imports = {}) {
  const output = ts.transpileModule(
      fs.readFileSync(path.join(__dirname, '../src/app/visual', file), 'utf8'),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
    ).outputText,
    loaded = { exports: {} };
  new Function('module', 'exports', 'require', output)(loaded, loaded.exports, key => imports[key] ?? (key.endsWith('breakpoints') ? require('./breakpoints-module.cjs') : undefined));
  return loaded.exports;
}
const gridModule = load('editor-grid.ts'),
  model = load('element-position.ts', { './editor-grid': gridModule });
const {
  elementPosition,
  writeElementPosition,
  readElementPositions,
  positionDevice,
  moveElementHorizontally,
  resizeElementHorizontally,
  resizeElementHeight
} = model;
const { validElementPositions } = require('./element-positions.cjs');
const columns = load('../column-layout.ts');
const {
  scaleBriefPosition,
  briefReferenceWidth,
  briefPositionOnPage,
  briefPositionFromPage,
  mapBriefGridCoordinate,
  resultsReferenceWidth,
  resultsPositionOnPage,
  resultsPositionFromPage
} = load('brief-layout.ts', { './element-position': model, '../column-layout': columns });
test('elements inside a horizontal row scale their stored width and position with the same cell after publication', () => {
  const { positionForElement, positionToStore } = load('brief-layout.ts', {
    './element-position': model,
    '../column-layout': columns
  });
  const fields = {
    'element-positions': writeElementPosition('', 'desktop', 'image-src', {
      x: 94,
      y: 0,
      width: 376,
      height: 240,
      referenceWidth: 540
    })
  };
  const element = {
    closest: selector =>
      selector === '.inline-row-cell' ? { getBoundingClientRect: () => ({ width: 270 }) } : null
  };
  const position = positionForElement(fields, 'desktop', 'image-src', element);
  assert.equal(position.x, 47);
  assert.equal(position.width, 188);
  assert.equal(position.height, 240);
  assert.equal(positionToStore(position, fields, 'desktop', 'image-src', element).referenceWidth, 270);
});

test('a moved heading persists independently for each viewport, and reset preserves other elements', () => {
  let value = writeElementPosition('', 'desktop', 'goal-title', { x: 80, y: 32 });
  value = writeElementPosition(value, 'phone', 'goal-title', { x: 24, y: 16 });
  value = writeElementPosition(value, 'desktop', 'task-title', { x: -24, y: 0 });
  assert.deepEqual(elementPosition(value, 'desktop', 'goal-title'), { x: 80, y: 0 });
  assert.deepEqual(elementPosition(value, 'tablet', 'goal-title'), { x: 0, y: 0 });
  const reset = writeElementPosition(value, 'desktop', 'goal-title', { x: 0, y: 0 });
  assert.deepEqual(elementPosition(reset, 'desktop', 'goal-title'), { x: 0, y: 0 });
  assert.deepEqual(elementPosition(reset, 'desktop', 'task-title'), { x: -24, y: 0 });
  assert.deepEqual(elementPosition(reset, 'phone', 'goal-title'), { x: 24, y: 0 });
  assert.equal(validElementPositions(reset), true);
  assert.equal(writeElementPosition('', 'desktop', 'goal-title', { x: 0, y: 0 }), '');
});
test('malformed or unsafe stored coordinates are rejected without producing CSS', () => {
  for (const value of [
    'invalid',
    '[]',
    'null',
    '{"desktop":{"title":{"x":"10px","y":2}}}',
    '{"desktop":{"title":{"x":1.5,"y":2}}}',
    '{"desktop":{"title":{"x":9999,"y":2}}}',
    '{"desktop":{"__proto__":{"x":1,"y":2}}}'
  ]) {
    assert.deepEqual(readElementPositions(value), {});
    assert.equal(validElementPositions(value), false);
  }
  assert.equal(validElementPositions(''), true);
  assert.equal(validElementPositions('{"unknown":{}}'), false);
});
test('viewport selection follows the same CSS breakpoints used by the public page', () => {
  assert.equal(positionDevice(767), 'phone');
  assert.equal(positionDevice(768), 'tablet');
  assert.equal(positionDevice(991), 'tablet');
  assert.equal(positionDevice(992), 'laptop');
  assert.equal(positionDevice(1199), 'laptop');
  assert.equal(positionDevice(1200), 'desktop');
});

test('a small computer (992-1199) keeps its own shift and width and never changes the computer', () => {
  let value = writeElementPosition('', 'desktop', 'body', { x: 88, y: 0, width: 675 });
  // nothing set for the small computer yet: it uses what the computer has
  assert.deepEqual(elementPosition(value, 'laptop', 'body'), { x: 88, y: 0, width: 675 });
  // a width set there is kept there
  value = writeElementPosition(value, 'laptop', 'body', { x: 0, y: 0, width: 760 });
  assert.deepEqual(elementPosition(value, 'laptop', 'body'), { x: 0, y: 0, width: 760 });
  assert.deepEqual(elementPosition(value, 'desktop', 'body'), { x: 88, y: 0, width: 675 }, 'the computer is as it was');
  assert.deepEqual(elementPosition(value, 'tablet', 'body'), { x: 0, y: 0 });
  assert.equal(validElementPositions(value), true);
  assert.equal(validElementPositions(JSON.stringify({ watch: {} })), false);
});

test('independent image height survives moving, width changes, device switching and height reset', () => {
  let value = writeElementPosition('', 'desktop', 'image-src', { x: 0, y: 0, height: 240 });
  assert.deepEqual(elementPosition(value, 'desktop', 'image-src'), { x: 0, y: 0, height: 240 });
  assert.equal(validElementPositions(value), true);
  value = writeElementPosition(value, 'desktop', 'image-src', {
    ...elementPosition(value, 'desktop', 'image-src'),
    x: 80,
    width: 500
  });
  value = writeElementPosition(value, 'phone', 'image-src', { x: 0, y: 0, height: 120 });
  assert.deepEqual(elementPosition(value, 'desktop', 'image-src'), { x: 80, y: 0, width: 500, height: 240 });
  assert.equal(elementPosition(value, 'phone', 'image-src').height, 120);
  assert.equal(elementPosition(value, 'tablet', 'image-src').height, undefined);
  const { height, ...reset } = elementPosition(value, 'desktop', 'image-src');
  value = writeElementPosition(value, 'desktop', 'image-src', reset);
  assert.deepEqual(elementPosition(value, 'desktop', 'image-src'), { x: 80, y: 0, width: 500 });
  assert.equal(elementPosition(value, 'phone', 'image-src').height, 120);
  for (const invalid of [0, 47, 4097, 100.5, '100']) {
    const raw = JSON.stringify({ desktop: { 'image-src': { x: 0, y: 0, height: invalid } } });
    assert.equal(validElementPositions(raw), false);
    assert.deepEqual(readElementPositions(raw), {});
  }
});

test('image bottom grip changes only height, snaps document rows and respects Alt and bounds', () => {
  const settings = gridModule.normalizeGrid({ enabled: true, snap: true, rowStep: 16 });
  assert.deepEqual(resizeElementHeight(113, 13, settings), { height: 99, guideY: 112 });
  assert.deepEqual(resizeElementHeight(113, 13, settings, true), { height: 100, guideY: null });
  assert.equal(resizeElementHeight(-999, 13, settings, true).height, 48);
  assert.equal(resizeElementHeight(99999, 13, settings, true).height, 4096);
  assert.equal(resizeElementHeight(113, 13, { ...settings, showRows: false }).guideY, null);
});

test('brief and results positions use the independently resized columns as their publication reference', () => {
  const fields = {
    'divider-columns': '188',
    'column-layouts': JSON.stringify({
      desktop: { columns: { frameWidth: 1105, edges: [540.5, 728.6666666667] } }
    })
  };
  assert.ok(Math.abs(briefReferenceWidth(fields, 'desktop', 'goal') - 519) < 0.001);
  assert.ok(Math.abs(briefReferenceWidth(fields, 'desktop', 'task') - (1163.5 - 808.6666666667)) < 0.001);
  assert.equal(
    resultsReferenceWidth(fields, 'desktop', 'title'),
    briefReferenceWidth(fields, 'desktop', 'goal')
  );
  assert.equal(
    resultsReferenceWidth(fields, 'desktop', 'item-1'),
    briefReferenceWidth(fields, 'desktop', 'task')
  );
  const position = { x: 40, y: 0, width: 300, referenceWidth: 519 },
    column = { left: 101.5, width: 519 },
    frame = { left: 80, width: 1105 };
  const stored = briefPositionFromPage(position, fields, 'goal', column, frame);
  const rendered = briefPositionOnPage(stored, fields, 'goal', column, frame);
  assert.ok(Math.abs(rendered.x - position.x) < 0.001);
  assert.ok(Math.abs(rendered.width - position.width) < 0.001);
});
test('dragging only changes horizontal position and keeps column snapping and boundaries', () => {
  const grid = gridModule.normalizeGrid({
      enabled: true,
      snap: true,
      columns: 4,
      gutter: 20,
      margin: 40,
      rowStep: 16
    }),
    bounds = { left: 0, right: 1000 };
  const moved = moveElementHorizontally(270, 200, bounds, grid, 1000);
  assert.deepEqual(moved, { left: 275, guideX: 275 });
  const clamped = moveElementHorizontally(-200, 200, bounds, grid, 1000);
  assert.equal(clamped.left, 40);
  const free = moveElementHorizontally(270, 200, bounds, grid, 1000, true);
  assert.deepEqual(free, { left: 270, guideX: null });
  const hidden = moveElementHorizontally(270, 200, bounds, { ...grid, enabled: false }, 1000);
  assert.deepEqual(hidden, free);
});

test('legacy vertical offsets are ignored on every viewport and cleared on the next position edit', () => {
  const legacy = JSON.stringify({
    desktop: { title: { x: 80, y: -24 }, body: { x: 0, y: 200 } },
    tablet: { title: { x: -16, y: 40 } },
    phone: { title: { x: 0, y: 96 } }
  });
  assert.deepEqual(elementPosition(legacy, 'desktop', 'title'), { x: 80, y: 0 });
  assert.deepEqual(elementPosition(legacy, 'desktop', 'body'), { x: 0, y: 0 });
  assert.deepEqual(elementPosition(legacy, 'tablet', 'title'), { x: -16, y: 0 });
  assert.deepEqual(elementPosition(legacy, 'phone', 'title'), { x: 0, y: 0 });
  const updated = JSON.parse(writeElementPosition(legacy, 'desktop', 'title', { x: 96, y: 500 }));
  assert.deepEqual(updated, { desktop: { title: { x: 96, y: 0 } }, tablet: { title: { x: -16, y: 0 } } });
});

test('width survives position edits, is independent per viewport and can be reset separately', () => {
  let value = writeElementPosition('', 'desktop', 'task-title', { x: 0, y: 0, width: 360 });
  value = writeElementPosition(value, 'phone', 'task-title', { x: 16, y: 0, width: 240 });
  value = writeElementPosition(value, 'desktop', 'task-title', {
    ...elementPosition(value, 'desktop', 'task-title'),
    x: 80
  });
  assert.deepEqual(elementPosition(value, 'desktop', 'task-title'), { x: 80, y: 0, width: 360 });
  assert.deepEqual(elementPosition(value, 'phone', 'task-title'), { x: 16, y: 0, width: 240 });
  assert.deepEqual(elementPosition(value, 'tablet', 'task-title'), { x: 0, y: 0 });
  value = writeElementPosition(value, 'desktop', 'task-title', { x: 80, y: 0 });
  assert.deepEqual(elementPosition(value, 'desktop', 'task-title'), { x: 80, y: 0 });
  assert.deepEqual(elementPosition(value, 'phone', 'task-title'), { x: 16, y: 0, width: 240 });
  assert.equal(validElementPositions(value), true);
  for (const width of [0, 47, 4097, 120.5, '100px', null]) {
    const invalid = JSON.stringify({ desktop: { title: { x: 0, y: 0, width } } });
    assert.deepEqual(readElementPositions(invalid), {});
    assert.equal(validElementPositions(invalid), false);
  }
});

test('side handles snap the dragged edge and keep the opposite edge fixed', () => {
  const grid = gridModule.normalizeGrid({ enabled: true, snap: true, columns: 4, gutter: 20, margin: 40 }),
    rect = { left: 275, width: 215 },
    bounds = { left: 0, right: 1000 };
  assert.deepEqual(resizeElementHorizontally('right', 733, rect, bounds, grid, 1000), {
    left: 275,
    width: 450,
    guideX: 725
  });
  const left = resizeElementHorizontally('left', 50, rect, bounds, grid, 1000);
  assert.deepEqual(left, { left: 40, width: 450, guideX: 40 });
  assert.equal(left.left + left.width, rect.left + rect.width);
  assert.deepEqual(resizeElementHorizontally('right', 733, rect, bounds, grid, 1000, true), {
    left: 275,
    width: 458,
    guideX: null
  });
  assert.equal(
    resizeElementHorizontally('right', -100, rect, bounds, { ...grid, enabled: false }, 1000).width,
    48
  );
  const clamped = resizeElementHorizontally('right', 2000, rect, bounds, grid, 1000, true);
  assert.equal(clamped.left + clamped.width, 1000);
  assert.equal(resizeElementHorizontally('left', 900, rect, bounds, grid, 1000, true).width, 48);
});

test('published goal/task content scales with its column and preserves the editor layout', () => {
  const goal = { x: -21, y: 0, width: 541 },
    task = { x: -14, y: 0, width: 446 };
  assert.deepEqual(scaleBriefPosition(goal, {}, 'desktop', 'goal', 519), { ...goal, referenceWidth: 519 });
  assert.deepEqual(scaleBriefPosition(task, {}, 'desktop', 'task', 411), { ...task, referenceWidth: 411 });
  const narrowGoal = scaleBriefPosition(goal, {}, 'desktop', 'goal', 420),
    narrowTask = scaleBriefPosition(task, {}, 'desktop', 'task', 420);
  assert.ok(
    60 + narrowGoal.x + narrowGoal.width < 544 + narrowTask.x,
    'the text columns no longer overlap at 1024px'
  );
  assert.ok(544 + narrowTask.x + narrowTask.width <= 1024, 'task text stays inside the page');
  const edited = { x: 40, y: 0, width: 300, referenceWidth: 400 };
  assert.deepEqual(scaleBriefPosition(edited, {}, 'desktop', 'goal-title', 320), {
    x: 32,
    y: 0,
    width: 240,
    referenceWidth: 320
  });
  const saved = writeElementPosition('', 'desktop', 'goal-title', edited);
  assert.deepEqual(elementPosition(saved, 'desktop', 'goal-title'), edited);
  assert.equal(validElementPositions(saved), true);
  for (const referenceWidth of [0, -1, 4097, '400px', null])
    assert.equal(
      validElementPositions(
        JSON.stringify({ desktop: { title: { x: 0, y: 0, width: 300, referenceWidth } } })
      ),
      false
    );
});

test('reference widths respect internal dividers and separate mobile/tablet layouts', () => {
  assert.equal(briefReferenceWidth({}, 'tablet', 'task'), 320.5);
  assert.equal(briefReferenceWidth({ 'divider-columns': '96' }, 'desktop', 'goal'), (966 * 519) / 930);
  assert.equal(briefReferenceWidth({ 'divider-columns': '96' }, 'desktop', 'task'), (966 * 411) / 930);
  assert.equal(briefReferenceWidth({ 'divider-columns': '96' }, 'phone', 'task'), 335);
  assert.deepEqual(scaleBriefPosition({ x: 16, y: 0, width: 240 }, {}, 'phone', 'task', 268), {
    x: 12.8,
    y: 0,
    width: 192,
    referenceWidth: 268
  });
});

test('a goal aligned with the cover in the editor stays on its column after publication', () => {
  const goal = { x: 73, y: 0, width: 447, referenceWidth: 519 },
    task = { x: -14, y: 0, width: 446 };
  const editor = briefPositionOnPage(
    goal,
    {},
    'goal',
    { left: 101.5, width: 519 },
    { left: 80, width: 1105 }
  );
  assert.deepEqual(editor, goal, 'the existing editor arrangement is preserved');
  for (const [pageWidth, coverWidth] of [
    [1440, 1280],
    [1604, 1280],
    [1920, 1280],
    [1024, 1024]
  ]) {
    const coverLeft = (pageWidth - coverWidth) / 2,
      frame = { left: coverLeft, width: coverWidth },
      pitch = (coverWidth + 24) / 12;
    const briefLeft = (pageWidth - Math.min(1062, pageWidth - 120)) / 2;
    const actualColumn = pageWidth < 1200 ? 420 : 519,
      taskLeft = pageWidth < 1200 ? 544 : briefLeft + 651;
    const publishedGoal = briefPositionOnPage(
      goal,
      {},
      'goal',
      { left: briefLeft, width: actualColumn },
      frame
    );
    const publishedTask = briefPositionOnPage(
      task,
      {},
      'task',
      { left: taskLeft, width: pageWidth < 1200 ? 420 : 411 },
      frame
    );
    assert.ok(
      Math.abs(briefLeft + publishedGoal.x - (coverLeft + pitch)) < 0.001,
      'goal follows cover column 2 at ' + pageWidth
    );
    assert.ok(
      Math.abs(taskLeft + publishedTask.x - (coverLeft + 7 * pitch)) < 0.001,
      'task follows column 8 at ' + pageWidth
    );
    assert.ok(
      briefLeft + publishedGoal.x + publishedGoal.width < taskLeft + publishedTask.x,
      'columns remain separated'
    );
    assert.ok(taskLeft + publishedTask.x + publishedTask.width <= pageWidth + 0.001, 'text fits the page');
  }
});

test('grid mapping keeps gutters fixed and preserves positions between guides', () => {
  const target = { left: 162, width: 1280 };
  const start = 80 + (1105 + 24) / 12,
    end = start + (1105 - 11 * 24) / 12;
  assert.ok(Math.abs(mapBriefGridCoordinate(start, target) - (162 + (1280 + 24) / 12)) < 0.001);
  assert.ok(
    Math.abs(mapBriefGridCoordinate(start - 12, target) - (162 + (1280 + 24) / 12 - 12)) < 0.001,
    'half a gutter remains 12px'
  );
  assert.ok(
    Math.abs(
      mapBriefGridCoordinate((start + end) / 2, target) - (162 + (1280 + 24) / 12 + (1280 - 11 * 24) / 24)
    ) < 0.001,
    'free movement within a column stays proportional'
  );
});

test('editing with or without a scrollbar stores the same canonical grid coordinates', () => {
  for (const [frame, column] of [
    [
      { left: 80, width: 1105 },
      { left: 101.5, width: 519 }
    ],
    [
      { left: 80, width: 1120 },
      { left: 109, width: 519 }
    ],
    [
      { left: 162, width: 1280 },
      { left: 271, width: 519 }
    ]
  ]) {
    const source = { x: 73, y: 0, width: 446, referenceWidth: 519 };
    const runtime = briefPositionOnPage(source, {}, 'goal-title', column, frame);
    const saved = briefPositionFromPage(runtime, {}, 'goal-title', column, frame);
    assert.equal(Math.round(saved.x), source.x);
    assert.equal(Math.round(saved.width), source.width);
    const moved = briefPositionFromPage({ ...runtime, x: runtime.x + 8 }, {}, 'goal-title', column, frame);
    const rendered = briefPositionOnPage(
      { ...moved, x: Math.round(moved.x), width: Math.round(moved.width) },
      {},
      'goal-title',
      column,
      frame
    );
    assert.ok(Math.abs(rendered.x - runtime.x - 8) < 1, 'keyboard movement remains 8px in the preview');
  }
});

test('results title, rows with icons and description keep their editor grid columns on wide and narrow pages', () => {
  const title = { x: 73, y: 0, width: 446 },
    row = { x: -15, y: 0, width: 446 };
  assert.deepEqual(
    resultsPositionOnPage(title, {}, 'title', { left: 101.5, width: 470 }, { left: 80, width: 1105 }),
    { ...title, referenceWidth: 470 }
  );
  for (const pageWidth of [1024, 1440, 1604, 1920]) {
    const coverWidth = pageWidth < 1200 ? pageWidth : 1280,
      coverLeft = (pageWidth - coverWidth) / 2,
      frame = { left: coverLeft, width: coverWidth },
      pitch = (coverWidth + 24) / 12;
    const titleColumn = {
      left: pageWidth < 1200 ? 60 : (pageWidth - 1062) / 2,
      width: pageWidth < 1200 ? 480 : 470
    };
    const contentColumn = {
      left: pageWidth < 1200 ? 604 : titleColumn.left + 652,
      width: pageWidth < 1200 ? 360 : 410
    };
    const renderedTitle = resultsPositionOnPage(title, {}, 'title', titleColumn, frame);
    assert.ok(
      Math.abs(titleColumn.left + renderedTitle.x - (coverLeft + pitch)) < 0.001,
      'title stays on column 2'
    );
    for (const key of ['item-1', 'item-2', 'item-3', 'description']) {
      const rendered = resultsPositionOnPage(row, {}, key, contentColumn, frame);
      assert.ok(
        Math.abs(contentColumn.left + rendered.x - (coverLeft + 7 * pitch)) < 0.001,
        key + ' stays on column 8'
      );
      assert.ok(contentColumn.left + rendered.x + rendered.width <= pageWidth + 0.001, 'row fits the page');
      assert.ok(
        titleColumn.left + renderedTitle.x + renderedTitle.width < contentColumn.left + rendered.x,
        'columns remain separated'
      );
    }
  }
});

test('results layout supports separate device widths, internal dividers and edits without a scrollbar', () => {
  assert.equal(resultsReferenceWidth({}, 'desktop', 'title'), 470);
  assert.equal(resultsReferenceWidth({}, 'desktop', 'description'), 410);
  assert.equal(resultsReferenceWidth({}, 'tablet', 'title'), 361);
  assert.equal(resultsReferenceWidth({}, 'tablet', 'item-1'), 280);
  assert.equal(resultsReferenceWidth({}, 'phone', 'item-1'), 335);
  assert.equal(resultsReferenceWidth({ 'divider-columns': '96' }, 'desktop', 'title'), (966 * 470) / 880);
  const frame = { left: 80, width: 1120 },
    column = { left: 761, width: 410 },
    stored = { x: -15, y: 0, width: 446 };
  const runtime = resultsPositionOnPage(stored, {}, 'item-1', column, frame),
    saved = resultsPositionFromPage(runtime, {}, 'item-1', column, frame);
  assert.equal(Math.round(saved.x), stored.x);
  assert.equal(Math.round(saved.width), stored.width);
  const widened = resultsPositionFromPage(
    { ...runtime, width: runtime.width + 8 },
    {},
    'item-1',
    column,
    frame
  );
  const next = resultsPositionOnPage(
    { ...widened, x: Math.round(widened.x), width: Math.round(widened.width) },
    {},
    'item-1',
    column,
    frame
  );
  assert.ok(Math.abs(next.width - runtime.width - 8) < 1, 'resize remains stable after serialization');
});

test('a snapped side handle can reach the edge of the content frame when the grid is wider than it', () => {
  const grid = gridModule.normalizeGrid({ enabled: true, snap: true, columns: 4, gutter: 20, margin: 40 }),
    rect = { left: 275, width: 215 };
  const frame = { left: 100, right: 900 };
  const right = resizeElementHorizontally('right', 895, rect, frame, grid, 1000);
  assert.deepEqual(
    right,
    { left: 275, width: 625, guideX: 900 },
    'right edge reaches the frame edge instead of the last grid line'
  );
  const left = resizeElementHorizontally('left', 104, rect, frame, grid, 1000);
  assert.equal(left.left, 100);
  assert.equal(left.left + left.width, 490, 'left edge reaches the frame edge');
  assert.equal(
    resizeElementHorizontally('right', 733, rect, frame, grid, 1000).guideX,
    725,
    'ordinary grid snapping is unchanged'
  );
});

test('an element can be aligned to the edges of the image above it', () => {
  const grid = gridModule.normalizeGrid({ enabled: true, snap: true, columns: 4, gutter: 20, margin: 40 }),
    rect = { left: 100, width: 215 };
  const bounds = { left: 0, right: 1000, snaps: [100, 788] };
  assert.deepEqual(
    resizeElementHorizontally('right', 780, rect, bounds, grid, 1000),
    { left: 100, width: 688, guideX: 788 },
    'the right edge lines up with the image'
  );
  assert.equal(
    resizeElementHorizontally('right', 733, rect, bounds, grid, 1000).guideX,
    725,
    'the grid still wins when it is closer'
  );
  const moved = moveElementHorizontally(560, 200, bounds, grid, 1000);
  assert.equal(moved.left + 200, 788, 'a moved element lines its right edge up with the image');
  assert.equal(moveElementHorizontally(104, 200, bounds, grid, 1000).left, 100, 'and its left edge too');
  assert.deepEqual(
    moveElementHorizontally(270, 200, { left: 0, right: 1000 }, grid, 1000),
    { left: 275, guideX: 275 },
    'without extra edges nothing changes'
  );
});
