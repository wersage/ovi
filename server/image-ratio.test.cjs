const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { sizeOf, imageRatio, fillImageRatios } = require('./image-ratio.cjs');

const png = (width, height) => {
  const head = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(head);
  head.writeUInt32BE(13, 8);
  head.write('IHDR', 12, 'ascii');
  head.writeUInt32BE(width, 16);
  head.writeUInt32BE(height, 20);
  return head;
};

// a JPEG with a long metadata segment before the frame header
const jpeg = (width, height, metadata = 40000) => {
  const app = Buffer.alloc(metadata + 2);
  app.writeUInt16BE(metadata + 2, 0);
  const frame = Buffer.alloc(19);
  frame[0] = 0xff;
  frame[1] = 0xc2; // progressive
  frame.writeUInt16BE(17, 2);
  frame[4] = 8;
  frame.writeUInt16BE(height, 5);
  frame.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1]), app, frame]);
};

const webp = (kind, width, height) => {
  const head = Buffer.alloc(40);
  head.write('RIFF', 0, 'ascii');
  head.write('WEBP', 8, 'ascii');
  head.write(kind, 12, 'ascii');
  if (kind === 'VP8 ') {
    head.writeUInt16LE(width, 26);
    head.writeUInt16LE(height, 28);
  } else if (kind === 'VP8L') {
    head[20] = 0x2f;
    head.writeUInt32LE((width - 1) | ((height - 1) << 14), 21);
  } else {
    head.writeUIntLE(width - 1, 24, 3);
    head.writeUIntLE(height - 1, 27, 3);
  }
  return head;
};

test('the size of a PNG, a JPEG and a WebP is read from the start of the file', () => {
  assert.deepEqual(sizeOf(png(822, 640)), { width: 822, height: 640 });
  assert.deepEqual(sizeOf(jpeg(1600, 900)), { width: 1600, height: 900 });
  for (const kind of ['VP8 ', 'VP8L', 'VP8X']) assert.deepEqual(sizeOf(webp(kind, 1280, 720)), { width: 1280, height: 720 }, kind);
});

test('other data has no size', () => {
  assert.equal(sizeOf(Buffer.from('not a picture at all, just some text')), null);
  assert.equal(sizeOf(Buffer.alloc(0)), null);
  assert.equal(sizeOf(Buffer.from([0xff, 0xd8, 0xff])), null);
  assert.equal(sizeOf(jpeg(10, 10).subarray(0, 100)), null, 'a cut JPEG without its frame header');
});

test('pages get the ratio of every kind of picture, and it follows the file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratio-'));
  try {
    const write = (name, bytes) => fs.writeFileSync(path.join(dir, name), bytes);
    write('aaaa-1.png', png(800, 400));
    write('bbbb-2.jpg', jpeg(1200, 600));
    write('cccc-3.webp', webp('VP8X', 900, 300));
    const fields = {
      'image-src': '/media/aaaa-1.png',
      'image-tablet-src': '/media/bbbb-2.jpg',
      'image-phone-src': '/media/cccc-3.webp',
      'image-ratio': 'stale'
    };
    const data = { projects: [{ draft: { blocks: [{ fields }] }, published: null }] };
    fillImageRatios(data, dir);
    assert.equal(fields['image-ratio'], '800 / 400');
    assert.equal(fields['image-tablet-ratio'], '1200 / 600');
    assert.equal(fields['image-phone-ratio'], '900 / 300');
    assert.equal(imageRatio(path.join(dir, 'missing.png')), null);
    fields['image-src'] = '/media/missing-0.png';
    fillImageRatios(data, dir);
    assert.equal('image-ratio' in fields, false, 'no file, no ratio');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the size of an SVG comes from its viewBox, else from its width and height', () => {
  const svg = text => Buffer.from(text);
  assert.deepEqual(sizeOf(svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 480"><path/></svg>')), { width: 1280, height: 480 });
  assert.deepEqual(sizeOf(svg('<?xml version="1.0"?><svg viewBox="10 20 300.5 150" width="9" height="9"/>')), { width: 300.5, height: 150 });
  assert.deepEqual(sizeOf(svg('<svg width="640px" height="360"/>')), { width: 640, height: 360 });
  assert.equal(sizeOf(svg('<svg/>')), null);
});
