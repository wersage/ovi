const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript');
const source = ts.transpileModule(
  fs.readFileSync(path.join(__dirname, '../src/app/image-appearance.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } }
).outputText;
const loaded = { exports: {} };
new Function('module', 'exports', source)(loaded, loaded.exports);
const { imageAppearanceKey, readImageAppearance } = loaded.exports;
test('existing images get the requested defaults without adding borders to icons', () => {
  assert.deepEqual(readImageAppearance({}, 'image-src'), {
    radius: 16,
    borderWidth: 1,
    borderColor: '#b8ccd1'
  });
  assert.equal(imageAppearanceKey('item-1-icon', 'radius'), null);
  assert.equal(imageAppearanceKey('image-2-src', 'border-color'), 'image-2-border-color');
});
test('each gallery image has independent styling and supports square corners and no border', () => {
  const fields = {
    'image-radius': '0',
    'image-border-width': '0',
    'image-2-radius': '32',
    'image-2-border-width': '2',
    'image-2-border-color': '#AABBCC'
  };
  assert.deepEqual(readImageAppearance(fields, 'image-src'), {
    radius: 0,
    borderWidth: 0,
    borderColor: '#b8ccd1'
  });
  assert.deepEqual(readImageAppearance(fields, 'image-2-src'), {
    radius: 32,
    borderWidth: 2,
    borderColor: '#aabbcc'
  });
});
test('invalid or cleared saved settings fall back to safe defaults', () => {
  for (const value of ['', '-1', '241', '4.5', 'NaN', 'red'])
    assert.equal(readImageAppearance({ 'image-radius': value }, 'image-src').radius, 16);
  assert.equal(
    readImageAppearance({ 'image-border-width': '21', 'image-border-color': 'url(example)' }, 'image-src')
      .borderWidth,
    1
  );
  assert.equal(readImageAppearance({ 'image-border-color': 'red' }, 'image-src').borderColor, '#b8ccd1');
});

const { readImageCorners, imageCornerKey, imageRadiusCss, IMAGE_CORNERS } = loaded.exports;

test('without separate corners one radius applies to all of them', () => {
  assert.deepEqual(readImageCorners({}, 'image-src'), {
    independent: false,
    topLeft: 16,
    topRight: 16,
    bottomRight: 16,
    bottomLeft: 16
  });
  assert.equal(imageRadiusCss({}, 'image-src'), '16px');
  assert.equal(imageRadiusCss({ 'image-radius': '0' }, 'image-src'), '0px');
});

test('once a corner is set the corners are separate and the others follow the uniform radius', () => {
  const fields = { 'image-radius': '8', 'image-radius-top-left': '0', 'image-radius-bottom-right': '40' };
  assert.deepEqual(readImageCorners(fields, 'image-src'), {
    independent: true,
    topLeft: 0,
    topRight: 8,
    bottomRight: 40,
    bottomLeft: 8
  });
  assert.equal(
    imageRadiusCss(fields, 'image-src'),
    '0px 8px 40px 8px',
    'top-left, top-right, bottom-right, bottom-left'
  );
});

test('corners belong to one picture of a gallery and invalid values are ignored', () => {
  assert.deepEqual(IMAGE_CORNERS, ['top-left', 'top-right', 'bottom-right', 'bottom-left']);
  assert.equal(imageCornerKey('image-2-src', 'bottom-left'), 'image-2-radius-bottom-left');
  assert.equal(imageCornerKey('item-1-icon', 'top-left'), null, 'icons have no corners');
  const fields = { 'image-2-radius-top-right': '24', 'image-radius-top-left': '3' };
  assert.equal(readImageCorners(fields, 'image-2-src').topRight, 24);
  assert.equal(readImageCorners(fields, 'image-2-src').topLeft, 16, 'the first image has its own corner');
  for (const value of ['', '-1', '241', '4.5', 'x'])
    assert.equal(readImageCorners({ 'image-radius-top-left': value }, 'image-src').independent, false);
});

const { readImageSides, imageSideKey, imageBorderWidthCss, IMAGE_SIDES } = loaded.exports;

test('without separate sides one border width applies to all of them', () => {
  assert.deepEqual(readImageSides({}, 'image-src'), {
    independent: false,
    top: 1,
    right: 1,
    bottom: 1,
    left: 1
  });
  assert.equal(imageBorderWidthCss({}, 'image-src'), '1px');
  assert.equal(imageBorderWidthCss({ 'image-border-width': '0' }, 'image-src'), '0px');
});

test('once a side is set the sides are separate and the others follow the uniform width', () => {
  const fields = {
    'image-border-width': '2',
    'image-border-width-left': '0',
    'image-border-width-bottom': '8'
  };
  assert.deepEqual(readImageSides(fields, 'image-src'), {
    independent: true,
    top: 2,
    right: 2,
    bottom: 8,
    left: 0
  });
  assert.equal(imageBorderWidthCss(fields, 'image-src'), '2px 2px 8px 0px', 'top, right, bottom, left');
});

test('sides belong to one picture of a gallery and invalid values are ignored', () => {
  assert.deepEqual(IMAGE_SIDES, ['top', 'right', 'bottom', 'left']);
  assert.equal(imageSideKey('image-2-src', 'right'), 'image-2-border-width-right');
  assert.equal(imageSideKey('item-1-icon', 'top'), null, 'icons have no border');
  const fields = { 'image-2-border-width-top': '5', 'image-border-width-top': '3' };
  assert.equal(readImageSides(fields, 'image-2-src').top, 5);
  assert.equal(readImageSides(fields, 'image-2-src').left, 1, 'the second picture follows its own width');
  for (const value of ['', '-1', '21', '1.5', 'x'])
    assert.equal(readImageSides({ 'image-border-width-top': value }, 'image-src').independent, false);
});
