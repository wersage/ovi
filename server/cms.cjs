const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { fail } = require('./errors.cjs');
const { sanitizeSvgIcon, sanitizeSvgImage } = require('./svg-icon.cjs');
const { removeRow } = require('./inline-elements.cjs');
const { splitFeatureVisual } = require('./split-feature-visual.cjs');
const { validateProject } = require('./validation.cjs');
const { pngVariant, pruneVariants } = require('./image-variants.cjs');
const { createStore } = require('./store.cjs');
const { createAuth } = require('./auth.cjs');
const { createBackups } = require('./backups.cjs');

const dataDir = process.env.CMS_DATA_DIR || path.resolve(__dirname, '../data');
const port = Number(process.env.CMS_PORT || 4302);
// On a server (see DEPLOY.md): CMS_HOST is the address to listen on, CMS_STATIC_DIR is the built site to serve, and
// CMS_PUBLIC_ORIGIN is the address of the site (https://example.com). Once a public address is set the editor
// API needs a session. Locally the login page creates the first account; a public server must have credentials.
const host = process.env.CMS_HOST || '127.0.0.1';
// The built site stands next to the server folder (`site`) in the package for a hosting.
const staticDir = process.env.CMS_STATIC_DIR
  ? path.resolve(process.env.CMS_STATIC_DIR)
  : fs.existsSync(path.resolve(__dirname, '../site/index.html'))
    ? path.resolve(__dirname, '../site')
    : '';
const publicOrigins = (process.env.CMS_PUBLIC_ORIGIN || '')
  .split(',')
  .map(origin => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const adminUser = process.env.CMS_ADMIN_USER || 'admin';
const adminPassword = process.env.CMS_ADMIN_PASSWORD || '';
const auth = createAuth({
  dataDir,
  username: adminUser,
  password: adminPassword,
  allowSetup: !publicOrigins.length && host === '127.0.0.1',
  secureCookies: publicOrigins.some(origin => new URL(origin).protocol === 'https:')
});
if ((publicOrigins.length || host !== '127.0.0.1') && !auth.configured()) {
  console.error('Configure the editor locally or set CMS_ADMIN_PASSWORD before opening the site to other computers.');
  process.exit(1);
}
const store = createStore({ dataDir, seedFile: path.join(__dirname, 'seed.json') });
const { read, save, uploadsDir } = store;
const backups = createBackups({ dataDir, read, staticDir, backupDir: process.env.CMS_BACKUP_DIR || path.join(dataDir, 'backups') });

const EDITOR_ORIGINS = [
  'http://127.0.0.1:4202',
  'http://localhost:4202',
  `http://127.0.0.1:${port}`,
  ...publicOrigins
];
const PUBLIC_HOSTS = ['127.0.0.1', 'localhost', ...publicOrigins.map(origin => new URL(origin).hostname)];
const MEDIA_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const PROJECT_ACTIONS = ['save', 'publish', 'unpublish', 'schedule', 'cancelSchedule'];
const ADMIN_PROJECT_ROUTE = /^\/api\/admin\/projects\/([a-f0-9-]+)(?:\/blocks\/([^/]+)(?:\/(image))?)?$/;

async function body(req, limit = 2 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) fail('Файл или проект слишком большой.', 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

const readJson = async (req, limit) => JSON.parse((await body(req, limit)).toString());

// Only the local editor may call the API, and writes must carry the editor's header.
function guardRequest(req) {
  if (!PUBLIC_HOSTS.includes((req.headers.host || '').split(':')[0]))
    fail('Доступ только с этого компьютера.', 403);
  if (['GET', 'HEAD'].includes(req.method)) return;
  if (req.headers['x-cms-request'] !== 'portfolio-editor') fail('Недопустимый запрос.', 403);
  if (req.headers.origin && !EDITOR_ORIGINS.includes(req.headers.origin))
    fail('Недопустимый источник запроса.', 403);
}

// Upload names are unique and never change, so copies can be cached for a long time.
const IMMUTABLE = 'public, max-age=31536000, immutable';
// A page asks for the exact width an image is shown at, so the browser never has to scale it again.
const MIN_VARIANT_WIDTH = 64;
const MAX_VARIANT_WIDTH = 4096;
const MAX_VARIANTS_PER_IMAGE = 24;
const VARIANT_KEEP_DAYS = 14;

// A scaled copy of an uploaded PNG, made once and kept in uploads/.variants; null if the original is best.
function variantFile(name, width) {
  if (!name.endsWith('.png') || !Number.isInteger(width)) return null;
  if (width < MIN_VARIANT_WIDTH || width > MAX_VARIANT_WIDTH) return null;
  const dir = path.join(uploadsDir, '.variants');
  const prefix = name.slice(0, -4) + '-';
  const file = path.join(dir, prefix + width + '.png');
  if (fs.existsSync(file)) {
    // the time of the last use: a copy that is not used for a while is removed (see pruneVariants)
    const now = new Date();
    fs.utimesSync(file, now, now);
    return file;
  }
  const bytes = pngVariant(fs.readFileSync(path.join(uploadsDir, name)), width);
  if (!bytes) return null;
  fs.mkdirSync(dir, { recursive: true });
  // Dragging a handle asks for many widths. Past the limit the oldest copy goes, so the width asked for is
  // always made exactly (the original would be scaled down by the browser, which looks soft).
  const kept = fs
    .readdirSync(dir)
    .filter(entry => entry.startsWith(prefix))
    .map(entry => ({ entry, time: fs.statSync(path.join(dir, entry)).mtimeMs }))
    .sort((a, b) => a.time - b.time);
  for (const { entry } of kept.slice(0, Math.max(0, kept.length - MAX_VARIANTS_PER_IMAGE + 1)))
    fs.unlinkSync(path.join(dir, entry));
  fs.writeFileSync(file, bytes);
  return file;
}

function serveMedia(name, width, res) {
  if (!/^[a-f0-9-]+\.(png|jpg|webp|svg)$/.test(name)) fail('Файл не найден.', 404);
  const original = path.join(uploadsDir, name);
  if (!fs.existsSync(original)) fail('Файл не найден.', 404);
  const ext = name.split('.').pop();
  const headers = {
    'Content-Type': MEDIA_TYPES[ext],
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': IMMUTABLE
  };
  if (ext === 'svg') headers['Content-Security-Policy'] = "default-src 'none'; sandbox";
  res.writeHead(200, headers);
  fs.createReadStream((width && variantFile(name, width)) || original).pipe(res);
}

// The file type comes from the content, never from the client; icons may also be SVG.
function detectUpload(bytes, icon) {
  if (bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return { ext: 'png', output: bytes };
  if (icon) return { ext: 'svg', output: sanitizeSvgIcon(bytes) };
  // a scheme or an illustration drawn as vectors; it is rewritten from a list of what is allowed
  if (/<svg[\s>]/i.test(bytes.subarray(0, 4096).toString('utf8')) && !/<html/i.test(bytes.subarray(0, 4096).toString('utf8')))
    return { ext: 'svg', output: sanitizeSvgImage(bytes) };
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return { ext: 'jpg', output: bytes };
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
    return { ext: 'webp', output: bytes };
  return fail('Поддерживаются PNG, JPG, WebP и SVG.');
}

async function saveUpload(req, icon) {
  const { ext, output } = detectUpload(await body(req, 10 * 1024 * 1024), icon);
  const name = crypto.randomUUID() + '.' + ext;
  fs.writeFileSync(path.join(uploadsDir, name), output);
  return '/media/' + name;
}

function createProject(data) {
  const id = crypto.randomUUID();
  const project = {
    id,
    revision: 1,
    draft: {
      title: 'Новый проект',
      slug: 'project-' + id.slice(0, 8),
      category: '',
      description: '',
      cover: '',
      blocks: []
    },
    published: null
  };
  data.projects.unshift(project);
  save(data);
  return project;
}

// Removes a block (or only its image) from the draft, the published page and a scheduled version.
function removeBlock(current, blockId, imageOnly, imageKey) {
  const snapshots = [current.draft, current.published, current.scheduled?.content].filter(Boolean);
  if (!snapshots.some(content => content.blocks.some(block => block.id === blockId)))
    fail('Блок не найден.', 404);
  if (imageOnly && !/^image-(?:src|tablet-src|phone-src)$/.test(imageKey)) fail('Некорректное изображение.');
  const remove = content =>
    content && {
      ...content,
      blocks: imageOnly
        ? content.blocks.map(block =>
            block.id === blockId ? { ...block, fields: { ...block.fields, [imageKey]: '' } } : block
          )
        : removeRow(content.blocks, blockId)
    };
  const updated = {
    ...current,
    revision: current.revision + 1,
    draft: remove(current.draft),
    published: remove(current.published) ?? null
  };
  if (current.scheduled)
    updated.scheduled = { ...current.scheduled, content: remove(current.scheduled.content) };
  return updated;
}

function applyAction(current, input, data) {
  if (!PROJECT_ACTIONS.includes(input.action)) fail('Неизвестное действие.');
  const draft = splitFeatureVisual(input.draft);
  validateProject(draft, input.action === 'publish' || input.action === 'schedule', data, current.id);
  const updated = { ...current, draft, revision: current.revision + 1 };
  switch (input.action) {
    case 'publish':
      updated.published = structuredClone(draft);
      updated.scheduled = null;
      break;
    case 'unpublish':
      updated.published = null;
      updated.scheduled = null;
      break;
    case 'cancelSchedule':
      updated.scheduled = null;
      break;
    case 'schedule': {
      const time = typeof input.publishAt === 'string' ? Date.parse(input.publishAt) : NaN;
      if (!Number.isFinite(time) || time <= Date.now()) fail('Выберите дату и время в будущем.');
      updated.scheduled = { at: new Date(time).toISOString(), content: structuredClone(draft) };
      break;
    }
  }
  return updated;
}

async function updateProject(req, match) {
  const input = await readJson(req);
  const data = read();
  const index = data.projects.findIndex(p => p.id === match[1]);
  if (index < 0) fail('Проект не найден.', 404);
  const current = data.projects[index];
  if (input.revision !== current.revision)
    fail('Проект изменён в другой вкладке. Обновите список перед сохранением.', 409);
  const [, , blockPart, imagePart] = match;
  if (blockPart) {
    if (req.method !== 'DELETE') fail('Метод не поддерживается.', 405);
    let blockId;
    try {
      blockId = decodeURIComponent(blockPart);
    } catch {
      fail('Некорректный блок.');
    }
    data.projects[index] = removeBlock(
      current,
      blockId,
      imagePart === 'image',
      input.imageKey ?? 'image-src'
    );
  } else if (req.method === 'DELETE') {
    data.projects.splice(index, 1);
    save(data);
    return { ok: true };
  } else {
    data.projects[index] = applyAction(current, input, data);
  }
  save(data);
  return data.projects[index];
}

async function reorderProjects(req) {
  const input = await readJson(req);
  const data = read();
  const { ids } = input;
  if (
    !Array.isArray(ids) ||
    ids.length !== data.projects.length ||
    new Set(ids).size !== data.projects.length ||
    ids.some(id => !data.projects.some(p => p.id === id))
  )
    fail('Список изменился. Обновите страницу.', 409);
  data.projects = ids.map(id => data.projects.find(p => p.id === id));
  save(data);
  return data.projects;
}

const STATIC_TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  woff: 'font/woff',
  txt: 'text/plain; charset=utf-8'
};

// The built site; a path without a file is a page of the site, so index.html answers it.
function serveStatic(pathname, req, res) {
  let file = path.join(staticDir, decodeURIComponent(pathname));
  if (file !== staticDir && !file.startsWith(staticDir + path.sep)) fail('Не найдено.', 404);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (path.extname(pathname)) fail('Не найдено.', 404);
    file = path.join(staticDir, 'index.html');
  }
  const ext = path.extname(file).slice(1).toLowerCase();
  const hashed = /-[A-Z0-9]{8}\.(js|css|woff2?)$/i.test(file);
  res.writeHead(200, {
    'Content-Type': STATIC_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': hashed ? IMMUTABLE : 'no-cache',
    'X-Content-Type-Options': 'nosniff'
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

async function handle(req, res, send) {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const { pathname } = url;
  guardRequest(req);
  if (await auth.handle(req, res, pathname, readJson, send)) return;
  auth.requireLogin(req, pathname);
  if (pathname === '/api/admin/backups' && req.method === 'GET') return send(200, backups.list());
  if (pathname === '/api/admin/backups' && req.method === 'POST') {
    const { id } = backups.start();
    return send(202, { id });
  }
  const backupMatch = /^\/api\/admin\/backups\/([^/]+)$/.exec(pathname);
  if (backupMatch && ['GET', 'HEAD'].includes(req.method)) return backups.download(backupMatch[1], req, res);
  if (backupMatch && req.method === 'DELETE') {
    backups.remove(backupMatch[1]);
    return send(200, { ok: true });
  }
  if (pathname === '/api/health') return send(200, { ok: true });
  if (pathname.startsWith('/media/') && req.method === 'GET')
    return serveMedia(pathname.slice(7), Number(url.searchParams.get('w')) || 0, res);
  if (['/api/uploads', '/api/uploads/icons'].includes(pathname) && req.method === 'POST')
    return send(201, { url: await saveUpload(req, pathname.endsWith('/icons')) });
  if (pathname === '/api/projects' && req.method === 'GET')
    return send(
      200,
      read()
        .projects.filter(p => p.published)
        .map(p => ({ id: p.id, ...p.published }))
    );
  if (pathname.startsWith('/api/projects/') && req.method === 'GET') {
    const slug = decodeURIComponent(pathname.slice('/api/projects/'.length));
    const project = read().projects.find(p => p.published?.slug === slug);
    if (!project) fail('Проект не найден.', 404);
    return send(200, { id: project.id, ...project.published });
  }
  if (pathname === '/api/admin/projects' && req.method === 'GET') return send(200, read().projects);
  if (pathname === '/api/admin/projects' && req.method === 'POST') return send(201, createProject(read()));
  const match = pathname.match(ADMIN_PROJECT_ROUTE);
  if (match && ['PUT', 'DELETE'].includes(req.method)) return send(200, await updateProject(req, match));
  if (pathname === '/api/admin/order' && req.method === 'PUT') return send(200, await reorderProjects(req));
  if (staticDir && ['GET', 'HEAD'].includes(req.method) && !pathname.startsWith('/api/'))
    return serveStatic(pathname, req, res);
  return fail('Не найдено.', 404);
}

http
  .createServer(async (req, res) => {
    const send = (status, value) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(JSON.stringify(value));
    };
    try {
      await handle(req, res, send);
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      send(error.status || (error instanceof SyntaxError ? 400 : 500), {
        error: error.status ? error.message : 'Не удалось обработать запрос.'
      });
    }
  })
  .listen(port, host, () => console.log(`CMS: http://${host}:${port}`));

// Scaled copies nobody uses any more are removed (they are made again when a page asks for them).
pruneVariants(path.join(uploadsDir, '.variants'), uploadsDir, VARIANT_KEEP_DAYS);

// Publish anything that came due while the server was off, and arm the timer for the next one.
try {
  read();
} catch (error) {
  console.error('Could not read the project file:', error.message);
}
