const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sanitizeSvgIcon } = require('./svg-icon.cjs');

test('SVG icons preserve exported paths, viewBox, local references and presentation styles', () => {
  const icon = fs.readFileSync(path.join(__dirname, '../assets/shared/icons/diamond-01.svg'));
  const result = sanitizeSvgIcon(icon).toString();
  assert.match(result, /<svg[^>]*viewBox=/);
  assert.match(result, /<path/);
  const gradient = sanitizeSvgIcon(
    Buffer.from(
      '<svg viewBox="0 0 32 32"><defs><linearGradient id="paint"><stop offset="0" stop-color="#fff"/></linearGradient></defs><path d="M0 0h32v32H0z" style="fill:url(#paint);stroke:#000;stroke-width:2"/></svg>'
    )
  ).toString();
  assert.match(gradient, /fill="url\(#paint\)"/);
  assert.match(gradient, /stroke-width="2"/);
  assert.doesNotMatch(gradient, /style=/);
});

test('SVG icon uploads reject active content and external resources', () => {
  for (const source of [
    '<svg><script>alert(1)</script></svg>',
    '<svg onload="alert(1)"><path/></svg>',
    '<svg><foreignObject><div/></foreignObject></svg>',
    '<svg><use href="https://example.com/icon.svg#icon"/></svg>',
    '<svg><path fill="url(https://example.com/icon.svg)"/></svg>',
    '<svg><path style="fill:url(&#104;ttps://example.com/icon.svg)"/></svg>',
    '<!DOCTYPE svg [<!ENTITY remote SYSTEM "file:///secret">]><svg/>',
    '<html><body>not an icon</body></html>'
  ])
    assert.throws(
      () => sanitizeSvgIcon(Buffer.from(source)),
      error => error.status === 400
    );
});

const { sanitizeSvgImage } = require('./svg-icon.cjs');
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('an SVG picture may hold raster images written into the file, an icon may not', () => {
  const source = `<svg viewBox="0 0 10 10"><image href="${png}" width="10" height="10"/></svg>`;
  assert.match(sanitizeSvgImage(Buffer.from(source)).toString(), /<image[^>]*href="data:image\/png;base64,/);
  assert.throws(() => sanitizeSvgIcon(Buffer.from(source)), error => error.status === 400);
});

test('an SVG picture keeps what a scheme exported from a design tool needs', () => {
  const result = sanitizeSvgImage(
    Buffer.from(
      '<svg width="640" height="360" viewBox="0 0 640 360" fill="none"><defs><filter id="f" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="a"/><feGaussianBlur stdDeviation="2"/></filter><clipPath id="c"><rect width="640" height="360"/></clipPath></defs><g clip-path="url(#c)" filter="url(#f)"><path d="M0 0h640v360H0z" fill="#EFF1F6"/><text x="10" y="20" font-family="Inter" font-size="14">Схема</text></g></svg>'
    )
  ).toString();
  assert.match(result, /color-interpolation-filters="sRGB"/);
  assert.match(result, /clip-path="url\(#c\)"/);
  assert.match(result, /Схема/);
});

test('an SVG picture rejects scripts, outside addresses and pictures that are not written into the file', () => {
  for (const source of [
    '<svg><script>alert(1)</script></svg>',
    '<svg onload="alert(1)"><path/></svg>',
    '<svg><foreignObject><div/></foreignObject></svg>',
    '<svg><image href="https://example.com/a.png"/></svg>',
    '<svg><image href="data:image/svg+xml;base64,PHN2Zy8+"/></svg>',
    '<svg><image href="data:text/html;base64,PGgxPg=="/></svg>',
    '<svg><image href="javascript:alert(1)"/></svg>',
    '<svg><use href="https://example.com/a.svg#x"/></svg>',
    '<svg><path style="fill:url(https://example.com/a.svg)"/></svg>',
    '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///secret">]><svg/>',
    '<html><body><svg/></body></html>'
  ])
    assert.throws(
      () => sanitizeSvgImage(Buffer.from(source)),
      error => error.status === 400,
      source
    );
});
