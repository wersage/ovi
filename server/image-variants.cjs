const zlib = require('node:zlib');

// Downscaled copies of uploaded PNGs. Browsers shrink large images with a cheap filter, which makes small text
// soft; resizing once with a Lanczos filter keeps edges and text crisp. Only 8/16-bit and palette PNGs without
// interlacing are handled; anything else is served as uploaded.
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const MAX_PIXELS = 16e6;
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

// Width and height from the header, without decoding the image.
function pngSize(buffer) {
  if (buffer.length < 24 || !buffer.subarray(0, 8).equals(SIGNATURE)) return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function readChunks(buffer) {
  const chunks = { idat: [] };
  let pos = 8;
  while (pos + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const data = buffer.subarray(pos + 8, pos + 8 + length);
    pos += 12 + length;
    if (type === 'IHDR') chunks.header = data;
    else if (type === 'PLTE') chunks.palette = data;
    else if (type === 'tRNS') chunks.transparency = data;
    else if (type === 'IDAT') chunks.idat.push(data);
    else if (type === 'IEND') break;
  }
  return chunks;
}

function unfilter(raw, width, height, stride, bpp) {
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    const prev = dst - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0;
      const b = y ? out[prev + x] : 0;
      const c = y && x >= bpp ? out[prev + x - bpp] : 0;
      let value = raw[src + x];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) return null;
      out[dst + x] = value & 255;
    }
  }
  return out;
}

// RGBA, 8 bits per channel: { width, height, data: Uint8Array }
function decodePng(buffer) {
  if (!pngSize(buffer)) return null;
  const { header, palette, transparency, idat } = readChunks(buffer);
  if (!header || !idat.length) return null;
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  const depth = header[8];
  const color = header[9];
  const channels = CHANNELS[color];
  if (!channels || ![1, 2, 4, 8, 16].includes(depth) || header[12] !== 0) return null;
  if (!width || !height || width * height > MAX_PIXELS || (color === 3 && !palette)) return null;
  const bitsPerPixel = channels * depth;
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(idat));
  } catch {
    return null;
  }
  if (raw.length < (stride + 1) * height) return null;
  const bytes = unfilter(raw, width, height, stride, Math.max(1, bitsPerPixel >> 3));
  if (!bytes) return null;

  const max = (1 << depth) - 1;
  const sample =
    depth === 8
      ? (row, i) => bytes[row + i]
      : depth === 16
        ? (row, i) => (bytes[row + 2 * i] << 8) | bytes[row + 2 * i + 1]
        : (row, i) => (bytes[row + ((i * depth) >> 3)] >> (8 - depth - ((i * depth) & 7))) & max;
  const to8 = value => (depth === 8 ? value : depth === 16 ? value >> 8 : Math.round((value * 255) / max));
  const keyGray = color === 0 && transparency?.length >= 2 ? transparency.readUInt16BE(0) : null;
  const keyRgb =
    color === 2 && transparency?.length >= 6
      ? [transparency.readUInt16BE(0), transparency.readUInt16BE(2), transparency.readUInt16BE(4)]
      : null;

  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    for (let x = 0; x < width; x++) {
      const i = x * channels;
      const o = (y * width + x) * 4;
      let r,
        g,
        b,
        a = 255;
      if (color === 0) {
        const v = sample(row, i);
        r = g = b = to8(v);
        if (keyGray === v) a = 0;
      } else if (color === 2) {
        const rv = sample(row, i),
          gv = sample(row, i + 1),
          bv = sample(row, i + 2);
        r = to8(rv);
        g = to8(gv);
        b = to8(bv);
        if (keyRgb && keyRgb[0] === rv && keyRgb[1] === gv && keyRgb[2] === bv) a = 0;
      } else if (color === 3) {
        const index = sample(row, i);
        r = palette[index * 3];
        g = palette[index * 3 + 1];
        b = palette[index * 3 + 2];
        if (transparency && index < transparency.length) a = transparency[index];
      } else if (color === 4) {
        r = g = b = to8(sample(row, i));
        a = to8(sample(row, i + 1));
      } else {
        r = to8(sample(row, i));
        g = to8(sample(row, i + 1));
        b = to8(sample(row, i + 2));
        a = to8(sample(row, i + 3));
      }
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = a;
    }
  }
  return { width, height, data };
}

const lanczos3 = x => {
  if (x === 0) return 1;
  if (x <= -3 || x >= 3) return 0;
  const px = Math.PI * x;
  return (3 * Math.sin(px) * Math.sin(px / 3)) / (px * px);
};

// For every output pixel: the first source pixel and the normalised filter weights.
function filterWeights(inSize, outSize) {
  const scale = inSize / outSize;
  const stretch = Math.max(1, scale);
  const rows = [];
  for (let o = 0; o < outSize; o++) {
    const center = (o + 0.5) * scale;
    const start = Math.max(0, Math.floor(center - 3 * stretch));
    const end = Math.min(inSize - 1, Math.ceil(center + 3 * stretch));
    const weights = [];
    let sum = 0;
    for (let i = start; i <= end; i++) {
      const weight = lanczos3((i + 0.5 - center) / stretch);
      weights.push(weight);
      sum += weight;
    }
    rows.push({ start, weights: weights.map(weight => weight / sum) });
  }
  return rows;
}

// Colour is weighted by alpha so transparent pixels do not bleed into their neighbours.
function resize(image, width, height) {
  const { width: inW, height: inH, data } = image;
  const premultiplied = new Float32Array(inW * inH * 4);
  for (let i = 0; i < inW * inH; i++) {
    const a = data[i * 4 + 3] / 255;
    premultiplied[i * 4] = data[i * 4] * a;
    premultiplied[i * 4 + 1] = data[i * 4 + 1] * a;
    premultiplied[i * 4 + 2] = data[i * 4 + 2] * a;
    premultiplied[i * 4 + 3] = data[i * 4 + 3];
  }
  const horizontal = filterWeights(inW, width);
  const wide = new Float32Array(width * inH * 4);
  for (let y = 0; y < inH; y++) {
    for (let x = 0; x < width; x++) {
      const { start, weights } = horizontal[x];
      let c0 = 0,
        c1 = 0,
        c2 = 0,
        c3 = 0;
      for (let k = 0; k < weights.length; k++) {
        const s = (y * inW + start + k) * 4;
        c0 += premultiplied[s] * weights[k];
        c1 += premultiplied[s + 1] * weights[k];
        c2 += premultiplied[s + 2] * weights[k];
        c3 += premultiplied[s + 3] * weights[k];
      }
      const d = (y * width + x) * 4;
      wide[d] = c0;
      wide[d + 1] = c1;
      wide[d + 2] = c2;
      wide[d + 3] = c3;
    }
  }
  const vertical = filterWeights(inH, height);
  const out = new Uint8Array(width * height * 4);
  const clamp = value => (value < 0 ? 0 : value > 255 ? 255 : Math.round(value));
  for (let y = 0; y < height; y++) {
    const { start, weights } = vertical[y];
    for (let x = 0; x < width; x++) {
      let c0 = 0,
        c1 = 0,
        c2 = 0,
        c3 = 0;
      for (let k = 0; k < weights.length; k++) {
        const s = ((start + k) * width + x) * 4;
        c0 += wide[s] * weights[k];
        c1 += wide[s + 1] * weights[k];
        c2 += wide[s + 2] * weights[k];
        c3 += wide[s + 3] * weights[k];
      }
      const alpha = clamp(c3);
      const d = (y * width + x) * 4;
      const scale = alpha > 0 ? 255 / alpha : 0;
      out[d] = clamp(c0 * scale);
      out[d + 1] = clamp(c1 * scale);
      out[d + 2] = clamp(c2 * scale);
      out[d + 3] = alpha;
    }
  }
  return { width, height, data: out };
}

const chunk = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
};

const signed = byte => (byte < 128 ? byte : 256 - byte);

// PNG row filtering: the filter that leaves the smallest absolute values compresses best.
function filterRow(row, previous, bpp) {
  const length = row.length;
  const costs = [0, 0, 0, 0, 0];
  for (let x = 0; x < length; x++) {
    const raw = row[x];
    const a = x >= bpp ? row[x - bpp] : 0;
    const b = previous ? previous[x] : 0;
    const c = previous && x >= bpp ? previous[x - bpp] : 0;
    costs[0] += signed(raw);
    costs[1] += signed((raw - a) & 255);
    costs[2] += signed((raw - b) & 255);
    costs[3] += signed((raw - ((a + b) >> 1)) & 255);
    costs[4] += signed((raw - paeth(a, b, c)) & 255);
  }
  const type = costs.indexOf(Math.min(...costs));
  const out = Buffer.alloc(length + 1);
  out[0] = type;
  for (let x = 0; x < length; x++) {
    const a = x >= bpp ? row[x - bpp] : 0;
    const b = previous ? previous[x] : 0;
    const c = previous && x >= bpp ? previous[x - bpp] : 0;
    const predictor =
      type === 0 ? 0 : type === 1 ? a : type === 2 ? b : type === 3 ? (a + b) >> 1 : paeth(a, b, c);
    out[x + 1] = (row[x] - predictor) & 255;
  }
  return out;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

// 8-bit RGB when the image is fully opaque, RGBA otherwise.
function encodePng(image) {
  const { width, height, data } = image;
  let opaque = true;
  for (let i = 3; i < data.length; i += 4)
    if (data[i] !== 255) {
      opaque = false;
      break;
    }
  const channels = opaque ? 3 : 4;
  const rows = [];
  let previous = null;
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(width * channels);
    for (let x = 0; x < width; x++) {
      const s = (y * width + x) * 4;
      const d = x * channels;
      row[d] = data[s];
      row[d + 1] = data[s + 1];
      row[d + 2] = data[s + 2];
      if (!opaque) row[d + 3] = data[s + 3];
    }
    rows.push(filterRow(row, previous, channels));
    previous = row;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = opaque ? 2 : 6;
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 6 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

// A copy of the PNG scaled to `width`, or null when it is already that small or cannot be decoded.
function pngVariant(buffer, width) {
  const size = pngSize(buffer);
  if (!size || size.width <= width) return null;
  const image = decodePng(buffer);
  if (!image) return null;
  return encodePng(resize(image, width, Math.max(1, Math.round((image.height * width) / image.width))));
}

// Scaled copies are made again when asked for, so they only stay while they are used: a copy of a picture that is
// gone, or one nobody has asked for in `days` days, is removed. Returns how many were removed.
function pruneVariants(variantsDir, uploadsDir, days, now = Date.now()) {
  const fs = require('node:fs');
  const path = require('node:path');
  let removed = 0;
  let entries = [];
  try {
    entries = fs.readdirSync(variantsDir);
  } catch {
    return 0;
  }
  for (const entry of entries) {
    const file = path.join(variantsDir, entry);
    const original = entry.replace(/-\d+\.png$/, '.png');
    try {
      if (!fs.existsSync(path.join(uploadsDir, original)) || now - fs.statSync(file).mtimeMs > days * 864e5) {
        fs.unlinkSync(file);
        removed++;
      }
    } catch {
      /* a copy that cannot be removed is left for the next time */
    }
  }
  return removed;
}

module.exports = { pngSize, decodePng, encodePng, resize, pngVariant, pruneVariants };
