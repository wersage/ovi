const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { fail } = require('./errors.cjs');

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'ovi_editor_session';
const SESSION_MS = 12 * 60 * 60 * 1000;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

function createAuth({ dataDir, username = 'admin', password = '', allowSetup = false, secureCookies = false, now = Date.now }) {
  const file = path.join(dataDir, 'auth.json');
  let credentials = null;
  if (password) {
    const salt = crypto.randomBytes(16).toString('hex');
    credentials = { username, salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') };
  } else if (fs.existsSync(file)) {
    credentials = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (
      credentials.version !== 1 ||
      typeof credentials.username !== 'string' || !credentials.username.trim() ||
      !/^[a-f0-9]{32}$/.test(credentials.salt) || !/^[a-f0-9]{128}$/.test(credentials.hash)
    ) throw new Error('Invalid editor credentials in data/auth.json');
  }

  const sessions = new Map();
  const attempts = new Map();
  const tokenHash = token => crypto.createHash('sha256').update(token).digest('hex');
  const cookieToken = req => {
    const entry = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(COOKIE + '='));
    const token = entry?.slice(COOKIE.length + 1) || '';
    return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : '';
  };
  function currentSession(req) {
    const token = cookieToken(req);
    if (!token) return null;
    const key = tokenHash(token);
    const session = sessions.get(key);
    if (session && session.expiresAt > now()) return session;
    sessions.delete(key);
    return null;
  }
  function cookie(value, maxAge) {
    return `${COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureCookies ? '; Secure' : ''}`;
  }
  function beginSession(req, res) {
    const old = cookieToken(req);
    if (old) sessions.delete(tokenHash(old));
    for (const [key, session] of sessions) if (session.expiresAt <= now()) sessions.delete(key);
    while (sessions.size >= 100) sessions.delete(sessions.keys().next().value);
    const token = crypto.randomBytes(32).toString('base64url');
    const session = { username: credentials.username, expiresAt: now() + SESSION_MS };
    sessions.set(tokenHash(token), session);
    res.setHeader('Set-Cookie', cookie(token, SESSION_MS / 1000));
    return { authenticated: true, setupRequired: false, ...session };
  }
  const status = req => {
    const session = currentSession(req);
    return session
      ? { authenticated: true, setupRequired: false, ...session }
      : { authenticated: false, setupRequired: !credentials && allowSetup };
  };
  function checkAttempts(req) {
    for (const [key, value] of attempts) if (value.until <= now()) attempts.delete(key);
    const key = req.socket.remoteAddress || 'local';
    const previous = attempts.get(key);
    if (previous?.count >= MAX_ATTEMPTS) fail('Слишком много попыток. Попробуйте через 15 минут.', 429);
    return key;
  }

  async function handle(req, res, pathname, readJson, send) {
    if (!['/api/auth/session', '/api/auth/login', '/api/auth/setup', '/api/auth/logout'].includes(pathname)) return false;
    if (pathname === '/api/auth/session' && req.method === 'GET') {
      send(200, status(req));
      return true;
    }
    if (req.method !== 'POST' || pathname === '/api/auth/session') fail('Метод не поддерживается.', 405);
    if (pathname === '/api/auth/logout') {
      const token = cookieToken(req);
      if (token) sessions.delete(tokenHash(token));
      res.setHeader('Set-Cookie', cookie('', 0));
      send(200, { authenticated: false });
      return true;
    }
    const key = checkAttempts(req);
    const input = await readJson(req, 4096);
    const login = typeof input?.username === 'string' ? input.username.trim() : '';
    const secret = typeof input?.password === 'string' ? input.password : '';
    if (!login || login.length > 64 || /[\x00-\x1f\x7f]/.test(login) || !secret || secret.length > 256)
      fail('Введите логин и пароль.', 400);
    if (pathname === '/api/auth/setup') {
      if (credentials || !allowSetup) fail('Доступ уже настроен. Войдите с вашим логином и паролем.', 409);
      if (secret.length < 12) fail('Пароль должен содержать не меньше 12 символов.', 400);
      const salt = crypto.randomBytes(16).toString('hex');
      const next = { version: 1, username: login, salt, hash: (await scrypt(secret, salt, 64)).toString('hex') };
      fs.mkdirSync(dataDir, { recursive: true });
      try {
        fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      } catch (error) {
        if (error.code === 'EEXIST') fail('Доступ уже настроен. Обновите страницу и войдите.', 409);
        throw error;
      }
      credentials = next;
    } else {
      if (!credentials) fail('Сначала создайте доступ к редактору.', 409);
      const previous = attempts.get(key);
      if (!previous && attempts.size >= 1000) attempts.delete(attempts.keys().next().value);
      attempts.set(key, { count: (previous?.count || 0) + 1, until: previous?.until || now() + ATTEMPT_WINDOW_MS });
      const hash = await scrypt(secret, credentials.salt, 64);
      const validPassword = crypto.timingSafeEqual(hash, Buffer.from(credentials.hash, 'hex'));
      const validUsername = crypto.timingSafeEqual(Buffer.from(tokenHash(login), 'hex'), Buffer.from(tokenHash(credentials.username), 'hex'));
      if (!validUsername || !validPassword) {
        fail('Неверный логин или пароль.', 401);
      }
    }
    attempts.delete(key);
    send(200, beginSession(req, res));
    return true;
  }

  function requireLogin(req, pathname) {
    const protectedApi = pathname.startsWith('/api/') &&
      (!['GET', 'HEAD'].includes(req.method) || pathname.startsWith('/api/admin/'));
    if (protectedApi && !currentSession(req)) fail('Войдите в редактор, чтобы продолжить.', 401);
  }
  return { configured: () => !!credentials, handle, requireLogin };
}

module.exports = { createAuth };
