const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const zlib = require('node:zlib');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pngSize, decodePng, encodePng, resize, pngVariant } = require('./image-variants.cjs');

const image = (width, height, pixel) => {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(pixel(x, y), (y * width + x) * 4);
  return { width, height, data };
};
const chunk = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
};
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
// A hand-made PNG with any colour type, depth and interlace flag; rows use filter 0.
const rawPng = ({ width, height, depth, color, interlace = 0, rows, extra = [] }) => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = depth;
  header[9] = color;
  header[12] = interlace;
  const scanlines = Buffer.concat(rows.map(row => Buffer.concat([Buffer.from([0]), Buffer.from(row)])));
  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    ...extra,
    chunk('IDAT', zlib.deflateSync(scanlines)),
    chunk('IEND', Buffer.alloc(0))
  ]);
};

test('encoding and decoding keep every pixel, including transparency', () => {
  const source = image(7, 5, (x, y) => [x * 30, y * 40, (x * y) % 256, x === 3 ? 100 : 255]);
  const decoded = decodePng(encodePng(source));
  assert.equal(decoded.width, 7);
  assert.equal(decoded.height, 5);
  assert.deepEqual([...decoded.data], [...source.data]);
  const opaque = image(4, 4, (x, y) => [x * 60, y * 60, 9, 255]);
  const png = encodePng(opaque);
  assert.equal(png[25], 2, 'a fully opaque image is stored without an alpha channel');
  assert.deepEqual([...decodePng(png).data], [...opaque.data]);
  assert.deepEqual(pngSize(png), { width: 4, height: 4 });
});

test('palette, grey and low bit depth PNGs decode to the right colours', () => {
  const palette = rawPng({
    width: 4,
    height: 1,
    depth: 2,
    color: 3,
    rows: [[0b00011011]],
    extra: [
      chunk('PLTE', Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 10, 20, 30])),
      chunk('tRNS', Buffer.from([255, 128]))
    ]
  });
  assert.deepEqual(
    [...decodePng(palette).data],
    [255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 255, 10, 20, 30, 255]
  );
  const grey = rawPng({ width: 2, height: 1, depth: 8, color: 0, rows: [[0, 200]] });
  assert.deepEqual([...decodePng(grey).data], [0, 0, 0, 255, 200, 200, 200, 255]);
  const grey16 = rawPng({ width: 1, height: 1, depth: 16, color: 4, rows: [[0x80, 0x00, 0x40, 0x00]] });
  assert.deepEqual([...decodePng(grey16).data], [128, 128, 128, 64]);
});

test('files that cannot be handled are left alone', () => {
  const interlaced = rawPng({ width: 1, height: 1, depth: 8, color: 0, interlace: 1, rows: [[7]] });
  assert.equal(decodePng(interlaced), null);
  assert.equal(pngVariant(interlaced, 1), null);
  assert.equal(decodePng(Buffer.from('not a png at all, just text')), null);
  assert.equal(decodePng(signature), null);
  const truncated = encodePng(image(8, 8, () => [1, 2, 3, 255])).subarray(0, 50);
  assert.equal(decodePng(truncated), null);
  const big = encodePng(image(40, 40, () => [1, 2, 3, 255]));
  assert.equal(pngVariant(big, 64), null, 'never enlarged');
  assert.deepEqual(
    pngSize(pngVariant(big, 39)),
    { width: 39, height: 39 },
    'any width below the original is made'
  );
  assert.equal(pngVariant(big, 40), null, 'the original width needs no copy');
});

test('downscaling keeps edges crisp and does not spread transparency', () => {
  const step = image(200, 20, x => (x < 100 ? [0, 0, 0, 255] : [255, 255, 255, 255]));
  const small = resize(step, 50, 5);
  const row = x => small.data[x * 4];
  assert.equal(small.width, 50);
  assert.equal(small.height, 5);
  assert.ok(
    row(23) <= 2 && row(24) < 32 && row(25) > 224 && row(26) >= 253,
    'the edge falls within one pixel, without a grey band'
  );
  assert.ok(row(10) <= 1 && row(40) >= 254, 'flat areas keep their value despite ringing');
  const hole = image(40, 40, x => (x < 20 ? [200, 30, 30, 255] : [0, 255, 0, 0]));
  const pixel = resize(hole, 10, 10);
  const solid = [...pixel.data.subarray(2 * 4, 2 * 4 + 4)];
  [200, 30, 30, 255].forEach((value, channel) =>
    assert.ok(Math.abs(solid[channel] - value) <= 2, 'solid pixels keep their colour')
  );
  assert.ok(pixel.data[8 * 4 + 3] <= 2);
  assert.ok(pixel.data[8 * 4] <= 2, 'hidden colour does not tint the visible edge');
  const mix = resize(
    image(2, 1, x => (x ? [0, 0, 0, 0] : [255, 0, 0, 255])),
    1,
    1
  );
  assert.ok(mix.data[0] >= 253, 'an edge pixel keeps its own colour, not a blend with transparent black');
});

test('the CMS serves scaled copies of PNGs, caches them and ignores other widths', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-variants-test-'));
  fs.mkdirSync(path.join(dir, 'uploads'));
  fs.writeFileSync(path.join(dir, 'portfolio.json'), JSON.stringify({ projects: [] }));
  const wide = encodePng(image(900, 300, (x, y) => [x % 256, y % 256, 80, 255]));
  const small = encodePng(image(200, 100, (x, y) => [x, y, 80, 255]));
  const name = 'aaaaaaaa-0000-4000-8000-000000000001.png';
  const little = 'aaaaaaaa-0000-4000-8000-000000000002.png';
  fs.writeFileSync(path.join(dir, 'uploads', name), wide);
  fs.writeFileSync(path.join(dir, 'uploads', little), small);
  const server = spawn(process.execPath, [path.join(__dirname, 'cms.cjs')], {
    env: { ...process.env, CMS_DATA_DIR: dir, CMS_PORT: '4394' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const get = async url => {
    const response = await fetch('http://127.0.0.1:4394' + url);
    return {
      status: response.status,
      type: response.headers.get('content-type'),
      cache: response.headers.get('cache-control'),
      bytes: Buffer.from(await response.arrayBuffer())
    };
  };
  try {
    await once(server.stdout, 'data');
    const original = await get('/media/' + name);
    assert.deepEqual(original.bytes, wide);
    assert.match(original.cache, /immutable/);
    const scaled = await get('/media/' + name + '?w=480');
    assert.equal(scaled.type, 'image/png');
    assert.deepEqual(pngSize(scaled.bytes), { width: 480, height: 160 });
    assert.ok(fs.existsSync(path.join(dir, 'uploads', '.variants', name.slice(0, -4) + '-480.png')));
    assert.deepEqual(
      (await get('/media/' + name + '?w=480')).bytes,
      scaled.bytes,
      'the cached copy is served again'
    );
    assert.deepEqual(
      pngSize((await get('/media/' + name + '?w=479')).bytes),
      { width: 479, height: 160 },
      'any sensible width can be asked for'
    );
    for (const odd of ['63', '5000', '480.5', 'abc'])
      assert.deepEqual(
        (await get('/media/' + name + '?w=' + odd)).bytes,
        wide,
        'width ' + odd + ' is ignored'
      );
    assert.deepEqual((await get('/media/' + name + '?w=1280')).bytes, wide, 'never enlarged');
    assert.deepEqual(
      (await get('/media/' + little + '?w=640')).bytes,
      small,
      'small files are served as they are'
    );
    assert.equal((await get('/media/..%2Fportfolio.json?w=480')).status, 404);
    assert.equal((await get('/media/' + name.replace('.png', '.xpng') + '?w=480')).status, 404);
  } finally {
    server.kill();
    await once(server, 'exit');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('scaled copies of a picture that is gone or that nobody uses are removed, the others stay', () => {
  const { pruneVariants } = require('./image-variants.cjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'variants-'));
  const variants = path.join(root, '.variants');
  fs.mkdirSync(variants);
  fs.writeFileSync(path.join(root, 'aaaa-1111.png'), 'x');
  const put = (name, ageDays) => {
    const file = path.join(variants, name);
    fs.writeFileSync(file, 'x');
    const time = new Date(Date.now() - ageDays * 864e5);
    fs.utimesSync(file, time, time);
  };
  put('aaaa-1111-400.png', 1);
  put('aaaa-1111-800.png', 30);
  put('gone-2222-400.png', 1);
  assert.equal(pruneVariants(variants, root, 14), 2);
  assert.deepEqual(fs.readdirSync(variants), ['aaaa-1111-400.png']);
  assert.equal(pruneVariants(path.join(root, 'missing'), root, 14), 0);
  fs.rmSync(root, { recursive: true, force: true });
});
