const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { ZipFile } = require('yazl');
const { fail } = require('./errors.cjs');

const BACKUP_NAME = /^ovi-backup-\d{8}-\d{9}-[a-f0-9]{8}\.zip$/;
const DATA_FILE = /^(?:auth\.json|portfolio(?:\.before-[a-z0-9-]+)?\.json(?:\.bak)?)$/i;
const inside = (parent, child) => child === parent || child.startsWith(parent + path.sep);

function createBackups({ dataDir, read, backupDir = path.join(dataDir, 'backups'), staticDir = '' }) {
  dataDir = path.resolve(dataDir);
  backupDir = path.resolve(backupDir);
  if (inside(path.join(dataDir, 'uploads'), backupDir) || (staticDir && inside(path.resolve(staticDir), backupDir)))
    throw new Error('CMS_BACKUP_DIR must be outside uploads and the public site directory.');
  let job = null;
  let lastError = '';
  let lastCreatedId = null;

  function ensureDirectory() {
    fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
    if (fs.lstatSync(backupDir).isSymbolicLink()) fail('Папка резервных копий не должна быть ссылкой.');
    // A terminated CMS may leave an incomplete archive. It must never appear as a finished backup.
    for (const entry of fs.readdirSync(backupDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.tmp') && BACKUP_NAME.test(entry.name.slice(0, -4)))
        fs.unlinkSync(path.join(backupDir, entry.name));
    }
  }
  function backupFile(id) {
    if (!BACKUP_NAME.test(id)) fail('Резервная копия не найдена.', 404);
    const file = path.join(backupDir, id);
    try {
      const stat = fs.lstatSync(file);
      if (!stat.isFile() || stat.isSymbolicLink()) fail('Резервная копия не найдена.', 404);
      return { file, stat };
    } catch (error) {
      if (error.code === 'ENOENT') fail('Резервная копия не найдена.', 404);
      throw error;
    }
  }
  function describe(id, stat) {
    const stamp = id.slice(11, 29).replace('-', '');
    const createdAt = `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(8, 10)}:${stamp.slice(10, 12)}:${stamp.slice(12, 14)}.${stamp.slice(14, 17)}Z`;
    return { id, createdAt, sizeBytes: stat.size };
  }
  function list() {
    const items = fs.existsSync(backupDir)
      ? fs.readdirSync(backupDir, { withFileTypes: true })
        .filter(entry => entry.isFile() && BACKUP_NAME.test(entry.name))
        .map(entry => describe(entry.name, fs.statSync(path.join(backupDir, entry.name))))
        .sort((a, b) => b.id.localeCompare(a.id))
      : [];
    return { items, creating: !!job, error: lastError, lastCreatedId };
  }

  function snapshot() {
    // JSON is captured synchronously together. Later saves cannot change this snapshot. Uploads are immutable.
    const projects = read().projects;
    const files = [];
    for (const name of fs.readdirSync(dataDir)) {
      if (!DATA_FILE.test(name)) continue;
      const source = path.join(dataDir, name);
      const stat = fs.lstatSync(source);
      if (!stat.isFile() || stat.isSymbolicLink()) fail('Не удалось включить файл данных в резервную копию.');
      files.push({ name: 'data/' + name, buffer: fs.readFileSync(source), mtime: stat.mtime });
    }
    if (!files.some(file => file.name === 'data/portfolio.json')) fail('Файл проектов не найден.');
    function uploads(dir, relative) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === '.variants') continue;
        if (entry.isSymbolicLink()) fail('В загруженных файлах обнаружена ссылка. Создание копии остановлено.');
        const source = path.join(dir, entry.name);
        const name = relative + '/' + entry.name;
        if (entry.isDirectory()) uploads(source, name);
        else if (entry.isFile()) {
          const stat = fs.statSync(source);
          files.push({ name, source, size: stat.size, mtime: stat.mtime });
        }
      }
    }
    const uploadsDir = path.join(dataDir, 'uploads');
    if (fs.lstatSync(uploadsDir).isSymbolicLink()) fail('Папка загруженных файлов не должна быть ссылкой.');
    uploads(uploadsDir, 'data/uploads');
    return { files, projectsCount: projects.length };
  }

  async function writeArchive(id, createdAt, snapshot) {
    const target = path.join(backupDir, id);
    const temporary = target + '.tmp';
    const zip = new ZipFile();
    const streams = new Set();
    zip.on('error', error => zip.outputStream.destroy(error));
    const output = fs.createWriteStream(temporary, { flags: 'wx', mode: 0o600 });
    const writing = pipeline(zip.outputStream, output);
    // Attach a handler immediately; an input may fail before all archive entries have been registered.
    writing.catch(error => zip.emit('error', error));
    try {
      for (const file of snapshot.files) {
        const options = { mtime: file.mtime, mode: 0o100600 };
        if (file.buffer) zip.addBuffer(file.buffer, file.name, options);
        else zip.addReadStreamLazy(file.name, { ...options, size: file.size, compress: /\.svg$/i.test(file.name) }, callback => {
          const input = fs.createReadStream(file.source);
          streams.add(input);
          input.on('close', () => streams.delete(input));
          input.on('error', error => zip.emit('error', error));
          callback(null, input);
        });
      }
      zip.addBuffer(Buffer.from(JSON.stringify({
        format: 'ovi-data-backup', version: 1, createdAt,
        projectsCount: snapshot.projectsCount, filesCount: snapshot.files.length,
        includesAccount: snapshot.files.some(file => file.name === 'data/auth.json')
      }, null, 2)), 'manifest.json');
      zip.addBuffer(Buffer.from(
        'Резервная копия данных Ovi Lab\n\n' +
        'В архиве: сохранённые проекты, черновики, публикации, оригиналы загруженных файлов и локальная учётная запись (если она настроена).\n' +
        'Несохранённые правки в браузере, исходники приложения, переменные окружения, кэш и другие резервные копии в архив не входят.\n\n' +
        'Восстановление:\n1. Остановите CMS. Сохраните текущую папку data отдельно.\n' +
        '2. Распакуйте архив и перенесите содержимое папки data в папку данных проекта (CMS_DATA_DIR).\n' +
        '3. Запустите CMS. Если доступ задавался переменными CMS_ADMIN_USER/CMS_ADMIN_PASSWORD, настройте их отдельно.\n' +
        'Отложенные публикации обрабатываются по сохранённым датам. После восстановления потребуется снова войти.\n'
      ), 'RESTORE.txt');
      zip.end();
      await writing;
      fs.renameSync(temporary, target);
    } catch (error) {
      zip.outputStream.destroy();
      output.destroy();
      for (const stream of streams) stream.destroy();
      await writing.catch(() => {});
      try { fs.unlinkSync(temporary); } catch (cleanupError) { if (cleanupError.code !== 'ENOENT') console.error('Backup cleanup failed:', cleanupError.code); }
      throw error;
    }
  }

  function start() {
    if (job) fail('Резервная копия уже создаётся. Дождитесь завершения.', 409);
    ensureDirectory();
    const captured = snapshot();
    const size = captured.files.reduce((sum, file) => sum + (file.buffer?.length ?? file.size), 0);
    const disk = fs.statfsSync(backupDir);
    if (disk.bavail * disk.bsize < size + 16 * 1024 * 1024) fail('Недостаточно свободного места для резервной копии.', 507);
    const createdAt = new Date().toISOString();
    const stamp = createdAt.replace(/\D/g, '');
    const id = `ovi-backup-${stamp.slice(0, 8)}-${stamp.slice(8)}-${crypto.randomUUID().slice(0, 8)}.zip`;
    lastError = '';
    lastCreatedId = null;
    job = { id };
    const finished = writeArchive(id, createdAt, captured).then(() => {
      lastCreatedId = id;
    }).catch(error => {
      console.error('Backup failed:', error.code || error.message);
      lastError = error.code === 'ENOSPC'
        ? 'На диске закончилось место. Удалите ненужные копии и попробуйте ещё раз.'
        : 'Не удалось создать резервную копию. Проверьте свободное место и права на папку копий.';
    }).finally(() => { job = null; });
    return { id, finished };
  }
  function remove(id) {
    fs.unlinkSync(backupFile(id).file);
    if (lastCreatedId === id) lastCreatedId = null;
  }
  async function download(id, req, res) {
    const { file, stat } = backupFile(id);
    res.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${id}"`,
      'Content-Length': stat.size,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    if (req.method === 'HEAD') { res.end(); return; }
    await pipeline(fs.createReadStream(file), res);
  }
  return { list, start, remove, download };
}

module.exports = { createBackups };
