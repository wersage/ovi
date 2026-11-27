const fs = require('node:fs');
const path = require('node:path');

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const MEDIA = /^\/media\/([a-f0-9-]+\.(?:png|jpg|webp|svg))$/;
// The picture of a block and the ones a tablet or a phone shows instead of it.
const SOURCES = { 'image-src': 'image-ratio', 'image-tablet-src': 'image-tablet-ratio', 'image-phone-src': 'image-phone-ratio' };
// The size is in the first bytes of a PNG and a WebP; a JPEG keeps it after its metadata, which can be long.
const HEAD_BYTES = 256 * 1024;

function pngSize(head) {
  if (head.length < 24 || !head.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

// JPEG: the size is in the first "start of frame" marker.
function jpegSize(head) {
  if (head.length < 4 || head[0] !== 0xff || head[1] !== 0xd8) return null;
  let at = 2;
  while (at + 9 < head.length) {
    if (head[at] !== 0xff) {
      at++;
      continue;
    }
    const marker = head[at + 1];
    if (marker === 0xff) {
      at++;
      continue;
    }
    // markers without a length: padding, restart markers, and the start of the image
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2;
      continue;
    }
    const length = head.readUInt16BE(at + 2);
    // start of frame (not the table markers C4, C8 and CC)
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { height: head.readUInt16BE(at + 5), width: head.readUInt16BE(at + 7) };
    at += 2 + length;
  }
  return null;
}

// WebP: lossy ("VP8 "), lossless ("VP8L") or extended ("VP8X").
function webpSize(head) {
  if (head.length < 30 || head.toString('ascii', 0, 4) !== 'RIFF' || head.toString('ascii', 8, 12) !== 'WEBP')
    return null;
  const kind = head.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return { width: head.readUInt16LE(26) & 0x3fff, height: head.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L' && head[20] === 0x2f) {
    const bits = head.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X')
    return {
      width: (head[24] | (head[25] << 8) | (head[26] << 16)) + 1,
      height: (head[27] | (head[28] << 8) | (head[29] << 16)) + 1
    };
  return null;
}

// SVG: the viewBox, else the width and height of the picture.
function svgSize(head) {
  const tag = /<svg\b[^>]*>/i.exec(head.toString('utf8', 0, 8192));
  if (!tag) return null;
  const box = /\bviewBox\s*=\s*"\s*[-\d.eE]+[\s,]+[-\d.eE]+[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)\s*"/.exec(tag[0]);
  const own = name => {
    const found = new RegExp('\\b' + name + '\\s*=\\s*"\\s*([\\d.]+)(?:px)?\\s*"').exec(tag[0]);
    return found ? Number(found[1]) : 0;
  };
  const width = box ? Number(box[1]) : own('width'),
    height = box ? Number(box[2]) : own('height');
  return width > 0 && height > 0 ? { width, height } : null;
}

// "width / height" of an image file, read from its header; null for anything else.
function sizeOf(head) {
  return pngSize(head) || jpegSize(head) || webpSize(head) || svgSize(head);
}

function imageRatio(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(HEAD_BYTES);
    const size = sizeOf(head.subarray(0, fs.readSync(fd, head, 0, HEAD_BYTES, 0)));
    return size && size.width && size.height ? size.width + ' / ' + size.height : null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

// Lets a page reserve the space of a picture before it has loaded, so the text below does not jump when it
// arrives. The ratios are worked out from the files each time the data is read, and always follow the picture.
function fillImageRatios(data, uploadsDir) {
  const cache = new Map();
  const ratio = src => {
    const name = MEDIA.exec(src || '')?.[1];
    if (!name) return null;
    if (!cache.has(name)) cache.set(name, imageRatio(path.join(uploadsDir, name)));
    return cache.get(name);
  };
  for (const record of data.projects) {
    for (const content of [record.draft, record.published, record.scheduled?.content]) {
      for (const block of content?.blocks || []) {
        for (const [source, key] of Object.entries(SOURCES)) {
          const value = ratio(block.fields[source]);
          if (value) block.fields[key] = value;
          else delete block.fields[key];
        }
      }
    }
  }
}

module.exports = { fillImageRatios, imageRatio, sizeOf };
