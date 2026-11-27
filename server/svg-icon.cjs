const { parseDocument } = require('htmlparser2');

const tags = new Set(
  'svg g defs symbol use path rect circle ellipse line polyline polygon title desc text tspan linearGradient radialGradient stop clipPath mask pattern filter feGaussianBlur feOffset feColorMatrix feBlend feComposite feFlood feMerge feMergeNode feMorphology feDropShadow'.split(
    ' '
  )
);
// A picture may have raster images inside it (a scheme with a photo); an icon may not.
const imageTags = new Set(['image']);
const attributes = new Set(
  'id viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points transform preserveAspectRatio fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset stroke-opacity opacity color vector-effect clip-path clip-rule mask maskUnits maskContentUnits gradientUnits gradientTransform spreadMethod offset stop-color stop-opacity fx fy fr patternUnits patternContentUnits patternTransform filterUnits primitiveUnits in in2 result stdDeviation dx dy type values mode operator k1 k2 k3 k4 flood-color flood-opacity radius font-family font-size font-weight text-anchor dominant-baseline letter-spacing color-interpolation-filters clipPathUnits mix-blend-mode image-rendering font-style text-decoration'.split(
    ' '
  )
);
const presentation = new Set(
  'fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset stroke-opacity opacity color vector-effect clip-path clip-rule mask stop-color stop-opacity flood-color flood-opacity font-family font-size font-weight text-anchor dominant-baseline letter-spacing color-interpolation-filters mix-blend-mode image-rendering font-style text-decoration'.split(
    ' '
  )
);
// The only address a picture inside an SVG may have: the picture itself, written into the file.
const DATA_IMAGE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/;
const escape = value =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ICON_MESSAGE = 'Выберите PNG или SVG со статической графикой, без скриптов и внешних ссылок.';
const IMAGE_MESSAGE = 'Выберите SVG со статической графикой, без скриптов и внешних ссылок.';
const invalid = (message = ICON_MESSAGE) => {
  throw Object.assign(new Error(message), { status: 400 });
};

function safeValue(value, fail) {
  if (/[\\\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) fail();
  const urls = [...value.matchAll(/url\s*\(([^)]*)\)/gi)];
  if (/url\s*\(/i.test(value.replace(/url\s*\([^)]*\)/gi, ''))) fail();
  for (const [, url] of urls) if (!/^\s*(['"]?)#[\w:.-]+\1\s*$/.test(url)) fail();
  return value;
}

function sanitize(bytes, images) {
  const fail = () => invalid(images ? IMAGE_MESSAGE : ICON_MESSAGE);
  const source = bytes
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trim();
  if (/<!\s*(DOCTYPE|ENTITY)/i.test(source)) fail();
  const document = parseDocument(source, { xmlMode: true, decodeEntities: true });
  const roots = document.children.filter(
    node =>
      node.type !== 'comment' && node.type !== 'directive' && !(node.type === 'text' && !node.data.trim())
  );
  if (roots.length !== 1 || roots[0].name !== 'svg') fail();
  let count = 0;
  function serialize(node, depth = 0) {
    if (++count > 20000 || depth > 64) fail();
    if (node.type === 'comment' || node.type === 'directive') return '';
    if (node.type === 'text') return escape(node.data);
    if (!tags.has(node.name) && !(images && imageTags.has(node.name))) fail();
    const output = {};
    for (const [name, value] of Object.entries(node.attribs || {})) {
      if (/^on/i.test(name)) fail();
      if (name === 'href' || name === 'xlink:href') {
        const own = /^#[\w:.-]+$/.test(value);
        const inside = images && node.name === 'image' && DATA_IMAGE.test(value);
        if (!own && !inside) fail();
        output[name] = value;
      } else if (attributes.has(name)) output[name] = safeValue(value, fail);
    }
    // Convert presentation styles to attributes; arbitrary CSS never reaches the file.
    for (const declaration of (node.attribs?.style || '').split(';')) {
      const colon = declaration.indexOf(':');
      const name = declaration.slice(0, colon).trim();
      if (colon > 0 && presentation.has(name))
        output[name] = safeValue(declaration.slice(colon + 1).trim(), fail);
    }
    if (depth === 0) {
      output.xmlns = 'http://www.w3.org/2000/svg';
      output['xmlns:xlink'] = 'http://www.w3.org/1999/xlink';
    }
    const attrs = Object.entries(output)
      .map(([name, value]) => ` ${name}="${escape(value)}"`)
      .join('');
    return `<${node.name}${attrs}>${(node.children || []).map(child => serialize(child, depth + 1)).join('')}</${node.name}>`;
  }
  return Buffer.from(serialize(roots[0]), 'utf8');
}

// An icon: static shapes only. A picture: the same, and it may also hold raster images written into the file.
const sanitizeSvgIcon = bytes => sanitize(bytes, false);
const sanitizeSvgImage = bytes => sanitize(bytes, true);

module.exports = { sanitizeSvgIcon, sanitizeSvgImage };
